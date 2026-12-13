import { and, asc, eq, exists, inArray, lte, not, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  member,
  projects,
  rankCheckRuns,
  rankingAlertDeliveries,
  rankingAlertSubscriptions,
  rankTrackingConfigs,
  user,
} from "@/db/schema";
import type { RankingAlertFrequency } from "@/types/schemas/rankingSubscriptions";
import { parseUtcTimestampMs } from "./scheduleWindow";

export type DeliverableSubscriptionRow = {
  subscription: typeof rankingAlertSubscriptions.$inferSelect;
  email: string;
  projectName: string;
  projectDomain: string | null;
};

type ActiveRankConfigRow = {
  id: string;
  projectId: string;
  domain: string;
  locationCode: number;
  locationName: string | null;
  devices: "both" | "desktop" | "mobile";
};

function hasProjectAccessPredicate() {
  const memberOfProjectOrg = db
    .select({ one: sql`1` })
    .from(member)
    .where(
      and(
        eq(member.organizationId, projects.organizationId),
        eq(member.userId, rankingAlertSubscriptions.userId),
      ),
    );
  const orgHasMembers = db
    .select({ one: sql`1` })
    .from(member)
    .where(eq(member.organizationId, projects.organizationId));
  return or(exists(memberOfProjectOrg), not(exists(orgHasMembers)));
}

/**
 * Lists all active opt-in subscriptions whose owner currently has project
 * access and a verified account e-mail. Ordered by project so the scheduler
 * consolidates rank-tracking reads per project.
 */
async function listEnabledSubscriptions(): Promise<
  DeliverableSubscriptionRow[]
> {
  return db
    .select({
      subscription: rankingAlertSubscriptions,
      email: user.email,
      projectName: projects.name,
      projectDomain: projects.domain,
    })
    .from(rankingAlertSubscriptions)
    .innerJoin(projects, eq(projects.id, rankingAlertSubscriptions.projectId))
    .innerJoin(user, eq(user.id, rankingAlertSubscriptions.userId))
    .where(
      and(
        eq(rankingAlertSubscriptions.enabled, true),
        eq(user.emailVerified, true),
        hasProjectAccessPredicate(),
      ),
    )
    .orderBy(
      asc(rankingAlertSubscriptions.projectId),
      asc(rankingAlertSubscriptions.userId),
    );
}

/**
 * Re-validates opt-in, frequency, verified account e-mail and project access
 * right before invoking the external e-mail transport.
 */
async function reverifyDeliverable(input: {
  userId: string;
  projectId: string;
  frequency: RankingAlertFrequency;
}): Promise<DeliverableSubscriptionRow | null> {
  const [row] = await db
    .select({
      subscription: rankingAlertSubscriptions,
      email: user.email,
      projectName: projects.name,
      projectDomain: projects.domain,
    })
    .from(rankingAlertSubscriptions)
    .innerJoin(projects, eq(projects.id, rankingAlertSubscriptions.projectId))
    .innerJoin(user, eq(user.id, rankingAlertSubscriptions.userId))
    .where(
      and(
        eq(rankingAlertSubscriptions.userId, input.userId),
        eq(rankingAlertSubscriptions.projectId, input.projectId),
        eq(rankingAlertSubscriptions.enabled, true),
        eq(rankingAlertSubscriptions.frequency, input.frequency),
        eq(user.emailVerified, true),
        hasProjectAccessPredicate(),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function listActiveConfigsForProject(
  projectId: string,
): Promise<ActiveRankConfigRow[]> {
  return db
    .select({
      id: rankTrackingConfigs.id,
      projectId: rankTrackingConfigs.projectId,
      domain: rankTrackingConfigs.domain,
      locationCode: rankTrackingConfigs.locationCode,
      locationName: rankTrackingConfigs.locationName,
      devices: rankTrackingConfigs.devices,
    })
    .from(rankTrackingConfigs)
    .where(
      and(
        eq(rankTrackingConfigs.projectId, projectId),
        eq(rankTrackingConfigs.isActive, true),
      ),
    )
    .orderBy(asc(rankTrackingConfigs.createdAt), asc(rankTrackingConfigs.id));
}

async function getDeliveryForPeriod(input: {
  userId: string;
  projectId: string;
  frequency: RankingAlertFrequency;
  periodKey: string;
}) {
  const [row] = await db
    .select()
    .from(rankingAlertDeliveries)
    .where(
      and(
        eq(rankingAlertDeliveries.userId, input.userId),
        eq(rankingAlertDeliveries.projectId, input.projectId),
        eq(rankingAlertDeliveries.frequency, input.frequency),
        eq(rankingAlertDeliveries.periodKey, input.periodKey),
      ),
    )
    .limit(1);
  return row ?? null;
}

async function getSentRunsForSubscriber(input: {
  userId: string;
  projectId: string;
  frequency: RankingAlertFrequency;
}): Promise<{ sentRunIds: Set<string>; latestSentRunAtMs: number | null }> {
  const rows = await db
    .select({
      rankCheckRunId: rankingAlertDeliveries.rankCheckRunId,
      startedAt: rankCheckRuns.startedAt,
    })
    .from(rankingAlertDeliveries)
    .leftJoin(
      rankCheckRuns,
      eq(rankCheckRuns.id, rankingAlertDeliveries.rankCheckRunId),
    )
    .where(
      and(
        eq(rankingAlertDeliveries.userId, input.userId),
        eq(rankingAlertDeliveries.projectId, input.projectId),
        eq(rankingAlertDeliveries.frequency, input.frequency),
        eq(rankingAlertDeliveries.status, "sent"),
      ),
    );

  const sentRunIds = new Set<string>();
  let latestSentRunAtMs: number | null = null;
  for (const row of rows) {
    if (row.rankCheckRunId) {
      sentRunIds.add(row.rankCheckRunId);
    }
    if (row.startedAt) {
      const ms = parseUtcTimestampMs(row.startedAt);
      if (
        !Number.isNaN(ms) &&
        (latestSentRunAtMs === null || ms > latestSentRunAtMs)
      ) {
        latestSentRunAtMs = ms;
      }
    }
  }
  return { sentRunIds, latestSentRunAtMs };
}

/**
 * Recovers deliveries left in `sending` after a worker crash/timeout so they
 * can retry on the next tick with the same provider Idempotency-Key.
 */
async function recoverStaleSendingDeliveries(
  staleBeforeIso: string,
  nowIso: string,
): Promise<number> {
  const recovered = await db
    .update(rankingAlertDeliveries)
    .set({
      status: "failed",
      errorMessage: "transient:stale_sending_recovered",
      updatedAt: nowIso,
    })
    .where(
      and(
        eq(rankingAlertDeliveries.status, "sending"),
        lte(rankingAlertDeliveries.updatedAt, staleBeforeIso),
      ),
    )
    .returning({ id: rankingAlertDeliveries.id });
  return recovered.length;
}

/**
 * Transitions open (`pending`/`failed`) deliveries to `cancelled` when the
 * user disabled the subscription, switched frequency, lost project access, or
 * no longer has a verified account e-mail.
 */
async function cancelIneligibleOpenDeliveries(nowIso: string): Promise<number> {
  const openRows = await db
    .select({
      id: rankingAlertDeliveries.id,
      userId: rankingAlertDeliveries.userId,
      projectId: rankingAlertDeliveries.projectId,
      frequency: rankingAlertDeliveries.frequency,
    })
    .from(rankingAlertDeliveries)
    .where(inArray(rankingAlertDeliveries.status, ["pending", "failed"]));

  let cancelled = 0;
  for (const row of openRows) {
    const stillEligible = await reverifyDeliverable({
      userId: row.userId,
      projectId: row.projectId,
      frequency: row.frequency,
    });
    if (stillEligible) continue;
    const updated = await db
      .update(rankingAlertDeliveries)
      .set({
        status: "cancelled",
        errorMessage: "subscription_inactive_or_revoked",
        updatedAt: nowIso,
      })
      .where(
        and(
          eq(rankingAlertDeliveries.id, row.id),
          inArray(rankingAlertDeliveries.status, ["pending", "failed"]),
        ),
      )
      .returning({ id: rankingAlertDeliveries.id });
    cancelled += updated.length;
  }
  return cancelled;
}

export const RankingDeliveryRepository = {
  listEnabledSubscriptions,
  reverifyDeliverable,
  listActiveConfigsForProject,
  getDeliveryForPeriod,
  getSentRunsForSubscriber,
  recoverStaleSendingDeliveries,
  cancelIneligibleOpenDeliveries,
};
