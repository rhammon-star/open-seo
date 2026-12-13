import { and, eq, exists, inArray, ne, not, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  member,
  projects,
  rankingAlertDeliveries,
  rankingAlertSubscriptions,
  user,
} from "@/db/schema";
import type {
  RankingAlertDeliveryStatus,
  RankingAlertFrequency,
  RankingSubscriptionPreferences,
} from "@/types/schemas/rankingSubscriptions";

export type RankingSubscriptionRow =
  typeof rankingAlertSubscriptions.$inferSelect;
export type RankingDeliveryRow = typeof rankingAlertDeliveries.$inferSelect;

async function findForUserProject(userId: string, projectId: string) {
  const [row] = await db
    .select()
    .from(rankingAlertSubscriptions)
    .where(
      and(
        eq(rankingAlertSubscriptions.userId, userId),
        eq(rankingAlertSubscriptions.projectId, projectId),
      ),
    )
    .limit(1);
  return row ?? null;
}

/**
 * Atomic insert-or-update on (user, project): concurrent saves never create a
 * second row, the last write wins.
 */
async function upsert(input: {
  userId: string;
  projectId: string;
  preferences: RankingSubscriptionPreferences;
  now: string;
}) {
  const { preferences, now } = input;
  const [row] = await db
    .insert(rankingAlertSubscriptions)
    .values({
      id: crypto.randomUUID(),
      userId: input.userId,
      projectId: input.projectId,
      ...preferences,
      cancelledAt: preferences.enabled ? null : now,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [
        rankingAlertSubscriptions.userId,
        rankingAlertSubscriptions.projectId,
      ],
      set: {
        ...preferences,
        // Keep the original cancellation time while it stays off.
        cancelledAt: preferences.enabled
          ? null
          : sql`coalesce(${rankingAlertSubscriptions.cancelledAt}, ${now})`,
        updatedAt: now,
      },
    })
    .returning();
  return row;
}

/** Turns the alert off but keeps the chosen settings for a later re-activation. */
async function cancel(userId: string, projectId: string, now: string) {
  const [row] = await db
    .update(rankingAlertSubscriptions)
    .set({ enabled: false, cancelledAt: now, updatedAt: now })
    .where(
      and(
        eq(rankingAlertSubscriptions.userId, userId),
        eq(rankingAlertSubscriptions.projectId, projectId),
        eq(rankingAlertSubscriptions.enabled, true),
      ),
    )
    .returning();
  return row ?? null;
}

/**
 * Enabled subscriptions whose user still has access to the project and a
 * verified account e-mail. Access is the member row in the project's
 * organization. Workspaces authorized outside OpenSEO (Cloudflare Access,
 * Every App, local) have no member rows at all, so for them the project's
 * organization is the boundary.
 */
async function listDeliverable(projectId: string) {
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

  return db
    .select({
      subscription: rankingAlertSubscriptions,
      email: user.email,
    })
    .from(rankingAlertSubscriptions)
    .innerJoin(projects, eq(projects.id, rankingAlertSubscriptions.projectId))
    .innerJoin(user, eq(user.id, rankingAlertSubscriptions.userId))
    .where(
      and(
        eq(rankingAlertSubscriptions.projectId, projectId),
        eq(rankingAlertSubscriptions.enabled, true),
        eq(user.emailVerified, true),
        or(exists(memberOfProjectOrg), not(exists(orgHasMembers))),
      ),
    );
}

/**
 * Claims the delivery for one user, project, period and frequency. The unique
 * index makes this safe under concurrency: exactly one caller inserts, the
 * others get the existing record back with `claimed: false`.
 */
async function claimDelivery(input: {
  userId: string;
  projectId: string;
  frequency: RankingAlertFrequency;
  periodKey: string;
  rankCheckRunId: string | null;
  now: string;
}) {
  const [inserted] = await db
    .insert(rankingAlertDeliveries)
    .values({
      id: crypto.randomUUID(),
      userId: input.userId,
      projectId: input.projectId,
      frequency: input.frequency,
      periodKey: input.periodKey,
      rankCheckRunId: input.rankCheckRunId,
      createdAt: input.now,
      updatedAt: input.now,
    })
    .onConflictDoNothing()
    .returning();
  if (inserted) return { claimed: true, delivery: inserted };

  const [existing] = await db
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
  return { claimed: false, delivery: existing };
}

/**
 * Moves a pending or failed delivery to `sending` and bumps the attempt. The
 * status condition lets only one worker start a given attempt.
 */
async function startDeliveryAttempt(deliveryId: string, now: string) {
  const [row] = await db
    .update(rankingAlertDeliveries)
    .set({
      status: "sending",
      attempt: sql`${rankingAlertDeliveries.attempt} + 1`,
      errorMessage: null,
      updatedAt: now,
    })
    .where(
      and(
        eq(rankingAlertDeliveries.id, deliveryId),
        inArray(rankingAlertDeliveries.status, ["pending", "failed"]),
      ),
    )
    .returning();
  return row ?? null;
}

async function finishDelivery(input: {
  deliveryId: string;
  status: Exclude<RankingAlertDeliveryStatus, "pending" | "sending">;
  providerMessageId?: string | null;
  errorMessage?: string | null;
  now: string;
}) {
  const [row] = await db
    .update(rankingAlertDeliveries)
    .set({
      status: input.status,
      providerMessageId: input.providerMessageId ?? null,
      errorMessage: input.errorMessage ?? null,
      sentAt: input.status === "sent" ? input.now : null,
      updatedAt: input.now,
    })
    .where(
      and(
        eq(rankingAlertDeliveries.id, input.deliveryId),
        // A sent e-mail is final; never downgrade it.
        ne(rankingAlertDeliveries.status, "sent"),
      ),
    )
    .returning();
  return row ?? null;
}

export const RankingSubscriptionRepository = {
  findForUserProject,
  upsert,
  cancel,
  listDeliverable,
  claimDelivery,
  startDeliveryAttempt,
  finishDelivery,
};
