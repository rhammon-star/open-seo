import { z } from "zod";
import { safeUrl } from "@/server/email/rankingDigest/rankingDigestHtml";
import {
  resolveRankingTransportFromEnv,
  type RankingEmailTransport,
} from "@/server/email/rankingTransport";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import {
  processDueSubscriber,
  type RankingDeliveryRunSummary,
} from "./deliverSubscriberDigest";
import type { ProjectDigestCandidate } from "./digestSelection";
import { loadProjectCandidates } from "./projectDigestLoader";
import { RankingDeliveryRepository } from "./RankingDeliveryRepository";
import { evaluateScheduleWindow } from "./scheduleWindow";

const STALE_SENDING_MS = 10 * 60_000;
const TICK_DEADLINE_MS = 2 * 60_000;

const baseUrlSchema = z
  .string()
  .trim()
  .min(1)
  .refine((value) => safeUrl(value) !== null, {
    message: "BETTER_AUTH_URL must be a safe http(s) origin",
  });

export type RankingDeliveryRunOptions = {
  now?: Date;
  transport?: RankingEmailTransport;
  baseUrl?: string | null;
};

export type { RankingDeliveryRunSummary };

function createEmptySummary(
  status: "ok" | "unconfigured",
  reason?: string,
): RankingDeliveryRunSummary {
  return {
    status,
    ...(reason ? { reason } : {}),
    due: 0,
    sent: 0,
    duplicates: 0,
    skippedNoMovements: 0,
    deferredNoNewRun: 0,
    alreadyDelivered: 0,
    failedTransient: 0,
    failedPermanent: 0,
    cancelled: 0,
    recoveredStale: 0,
    stoppedByDeadline: false,
  };
}

/**
 * Scheduled entrypoint (5-minute cron) for ranking digest e-mails.
 * Consolidates queries per project, enforces local timezone/hour/weekday and
 * threshold, re-validates access right before send, deduplicates in DB and
 * provider, and never declares delivery when the provider is absent.
 */
export async function runScheduledRankingDeliveries(
  options: RankingDeliveryRunOptions = {},
): Promise<RankingDeliveryRunSummary> {
  const now = options.now ?? new Date();
  const transport =
    options.transport ?? (await resolveRankingTransportFromEnv());

  if (!transport.isConfigured) {
    const reason =
      transport.unconfiguredReason ?? "Provedor de e-mail não configurado.";
    console.warn({ event: "ranking_delivery_unconfigured", reason });
    return createEmptySummary("unconfigured", reason);
  }

  const rawBaseUrl =
    options.baseUrl !== undefined
      ? options.baseUrl
      : await getOptionalEnvValue("BETTER_AUTH_URL");
  const parsedBaseUrl = baseUrlSchema.safeParse(rawBaseUrl ?? "");
  if (!parsedBaseUrl.success) {
    const reason = "BETTER_AUTH_URL ausente ou inválida para links do resumo.";
    console.warn({ event: "ranking_delivery_unconfigured", reason });
    return createEmptySummary("unconfigured", reason);
  }
  const baseOrigin = new URL(parsedBaseUrl.data).origin;

  const summary = createEmptySummary("ok");
  const nowIso = now.toISOString();
  const staleBeforeIso = new Date(
    now.getTime() - STALE_SENDING_MS,
  ).toISOString();

  summary.recoveredStale =
    await RankingDeliveryRepository.recoverStaleSendingDeliveries(
      staleBeforeIso,
      nowIso,
    );
  summary.cancelled =
    await RankingDeliveryRepository.cancelIneligibleOpenDeliveries(nowIso);

  const subscriptions =
    await RankingDeliveryRepository.listEnabledSubscriptions();
  const deadline = Date.now() + TICK_DEADLINE_MS;
  const projectCandidatesCache = new Map<string, ProjectDigestCandidate[]>();

  for (const row of subscriptions) {
    if (Date.now() >= deadline) {
      summary.stoppedByDeadline = true;
      break;
    }

    const window = evaluateScheduleWindow(row.subscription, now);
    if (!window.due) continue;
    summary.due += 1;

    try {
      const cacheKey = `${row.subscription.projectId}:${row.subscription.frequency}`;
      let candidates = projectCandidatesCache.get(cacheKey);
      if (!candidates) {
        candidates = await loadProjectCandidates({
          projectId: row.subscription.projectId,
          frequency: row.subscription.frequency,
          now,
        });
        projectCandidatesCache.set(cacheKey, candidates);
      }

      await processDueSubscriber({
        row,
        localDate: window.localDate,
        periodKey: window.periodKey,
        candidates,
        baseOrigin,
        transport,
        now,
        summary,
      });
    } catch (error) {
      summary.failedTransient += 1;
      console.error("[cron] Ranking digest delivery failed", {
        userId: row.subscription.userId,
        projectId: row.subscription.projectId,
        periodKey: window.periodKey,
        error,
      });
    }
  }

  if (summary.due > 0 || summary.cancelled > 0 || summary.recoveredStale > 0) {
    const log =
      summary.failedTransient + summary.failedPermanent > 0
        ? console.error
        : console.log;
    log({ event: "ranking_delivery_summary", ...summary });
  }

  return summary;
}
