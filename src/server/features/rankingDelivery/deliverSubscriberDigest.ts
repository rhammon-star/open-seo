import { buildRankingDigestEmail } from "@/server/email/rankingDigest/rankingDigestEmail";
import type {
  RankingEmailTransport,
  RankingTransportSendResult,
} from "@/server/email/rankingTransport";
import { RankingSubscriptionService } from "@/server/features/rankingSubscriptions/RankingSubscriptionService";
import type { RankingAlertFrequency } from "@/types/schemas/rankingSubscriptions";
import {
  filterMovementsByThreshold,
  selectProjectCandidateForSubscriber,
  type ProjectDigestCandidate,
} from "./digestSelection";
import { buildDigestLinks } from "./projectDigestLoader";
import {
  RankingDeliveryRepository,
  type DeliverableSubscriptionRow,
} from "./RankingDeliveryRepository";
import {
  buildProviderIdempotencyKey,
  evaluateScheduleWindow,
} from "./scheduleWindow";

const MAX_DELIVERY_ATTEMPTS = 3;
const PERMANENT_ERROR_PREFIX = "permanent:";

export type RankingDeliveryRunSummary = {
  status: "ok" | "unconfigured";
  reason?: string;
  due: number;
  sent: number;
  duplicates: number;
  skippedNoMovements: number;
  deferredNoNewRun: number;
  alreadyDelivered: number;
  failedTransient: number;
  failedPermanent: number;
  cancelled: number;
  recoveredStale: number;
  stoppedByDeadline: boolean;
};

function isRetryableFailedDelivery(delivery: {
  attempt: number;
  errorMessage: string | null;
}): boolean {
  if (delivery.attempt >= MAX_DELIVERY_ATTEMPTS) return false;
  if (delivery.errorMessage?.startsWith(PERMANENT_ERROR_PREFIX)) return false;
  return true;
}

async function recordNoMovementsSkip(input: {
  userId: string;
  projectId: string;
  frequency: RankingAlertFrequency;
  periodKey: string;
  rankCheckRunId: string;
  nowIso: string;
}): Promise<boolean> {
  const { delivery } = await RankingSubscriptionService.claimDelivery({
    userId: input.userId,
    projectId: input.projectId,
    frequency: input.frequency,
    periodKey: input.periodKey,
    rankCheckRunId: input.rankCheckRunId,
    now: input.nowIso,
  });
  if (
    !delivery ||
    delivery.status === "sent" ||
    delivery.status === "skipped"
  ) {
    return false;
  }
  const updated = await RankingSubscriptionService.finishDelivery({
    deliveryId: delivery.id,
    status: "skipped",
    errorMessage: "no_movements",
    now: input.nowIso,
  });
  return Boolean(updated);
}

async function recordTransportOutcome(input: {
  deliveryId: string;
  sendResult: RankingTransportSendResult;
  nowIso: string;
  summary: RankingDeliveryRunSummary;
}): Promise<void> {
  const { deliveryId, sendResult, nowIso, summary } = input;
  if (sendResult.status === "sent") {
    await RankingSubscriptionService.finishDelivery({
      deliveryId,
      status: "sent",
      providerMessageId: sendResult.providerMessageId,
      now: nowIso,
    });
    summary.sent += 1;
    if (sendResult.duplicate) summary.duplicates += 1;
    return;
  }
  if (sendResult.status === "transient_error") {
    await RankingSubscriptionService.finishDelivery({
      deliveryId,
      status: "failed",
      errorMessage: `transient:${sendResult.message}`,
      now: nowIso,
    });
    summary.failedTransient += 1;
    return;
  }
  const reason =
    sendResult.status === "permanent_error"
      ? `${PERMANENT_ERROR_PREFIX}${sendResult.message}`
      : `${PERMANENT_ERROR_PREFIX}${sendResult.reason}`;
  await RankingSubscriptionService.finishDelivery({
    deliveryId,
    status: "failed",
    errorMessage: reason,
    now: nowIso,
  });
  summary.failedPermanent += 1;
}

async function dispatchClaimedDelivery(input: {
  deliveryId: string;
  subscription: DeliverableSubscriptionRow["subscription"];
  candidate: ProjectDigestCandidate;
  filteredMovements: ReturnType<typeof filterMovementsByThreshold>;
  localDate: string;
  periodKey: string;
  baseOrigin: string;
  transport: RankingEmailTransport;
  now: Date;
  summary: RankingDeliveryRunSummary;
}): Promise<void> {
  const { deliveryId, subscription, candidate, summary } = input;
  const nowIso = input.now.toISOString();

  // Final re-validation immediately before invoking the external provider.
  const fresh = await RankingDeliveryRepository.reverifyDeliverable({
    userId: subscription.userId,
    projectId: subscription.projectId,
    frequency: subscription.frequency,
  });
  const freshWindow = fresh
    ? evaluateScheduleWindow(fresh.subscription, input.now)
    : null;
  if (
    !fresh ||
    !freshWindow ||
    !freshWindow.due ||
    freshWindow.periodKey !== input.periodKey
  ) {
    await RankingSubscriptionService.finishDelivery({
      deliveryId,
      status: "cancelled",
      errorMessage: "revalidation_failed",
      now: nowIso,
    });
    summary.cancelled += 1;
    return;
  }

  const movementsForSend =
    fresh.subscription.minPositionChange === subscription.minPositionChange
      ? input.filteredMovements
      : filterMovementsByThreshold(
          candidate.movements,
          fresh.subscription.minPositionChange,
        );
  const links = buildDigestLinks({
    baseOrigin: input.baseOrigin,
    projectId: subscription.projectId,
    configId: candidate.configId,
    frequency: subscription.frequency,
    device: candidate.device,
  });
  const emailPayload = buildRankingDigestEmail({
    projectName: fresh.projectName,
    date: input.localDate,
    device: candidate.device,
    country: candidate.country,
    period: subscription.frequency,
    movements: {
      status: "ok",
      positionSource: "rank_tracking",
      currentRunAt: candidate.currentRunAt,
      previousRunAt: candidate.previousRunAt,
      ...movementsForSend,
    },
    reportUrl: links.reportUrl,
    preferencesUrl: links.preferencesUrl,
  });
  if (!emailPayload) {
    await RankingSubscriptionService.finishDelivery({
      deliveryId,
      status: "skipped",
      errorMessage: "no_movements",
      now: nowIso,
    });
    summary.skippedNoMovements += 1;
    return;
  }

  const idempotencyKey = await buildProviderIdempotencyKey({
    userId: subscription.userId,
    projectId: subscription.projectId,
    frequency: subscription.frequency,
    periodKey: input.periodKey,
  });

  let sendResult: RankingTransportSendResult;
  try {
    sendResult = await input.transport.send({
      to: fresh.email,
      idempotencyKey,
      subject: emailPayload.subject,
      text: emailPayload.text,
      html: emailPayload.html,
      projectName: fresh.projectName,
      date: input.localDate,
      period: subscription.frequency,
      reportUrl: links.reportUrl,
      preferencesUrl: links.preferencesUrl,
    });
  } catch (error) {
    sendResult = {
      status: "transient_error",
      statusCode: null,
      message: error instanceof Error ? error.message : "Erro no transporte",
    };
  }

  await recordTransportOutcome({ deliveryId, sendResult, nowIso, summary });
}

export async function processDueSubscriber(input: {
  row: DeliverableSubscriptionRow;
  localDate: string;
  periodKey: string;
  candidates: ProjectDigestCandidate[];
  baseOrigin: string;
  transport: RankingEmailTransport;
  now: Date;
  summary: RankingDeliveryRunSummary;
}): Promise<void> {
  const { subscription } = input.row;
  const nowIso = input.now.toISOString();

  const existing = await RankingDeliveryRepository.getDeliveryForPeriod({
    userId: subscription.userId,
    projectId: subscription.projectId,
    frequency: subscription.frequency,
    periodKey: input.periodKey,
  });
  if (existing) {
    if (existing.status === "sent") {
      input.summary.alreadyDelivered += 1;
      return;
    }
    if (
      existing.status === "skipped" ||
      existing.status === "cancelled" ||
      existing.status === "sending"
    ) {
      return;
    }
    if (existing.status === "failed" && !isRetryableFailedDelivery(existing)) {
      return;
    }
  }

  const sentHistory = await RankingDeliveryRepository.getSentRunsForSubscriber({
    userId: subscription.userId,
    projectId: subscription.projectId,
    frequency: subscription.frequency,
  });
  const selection = selectProjectCandidateForSubscriber(input.candidates, {
    minPositionChange: subscription.minPositionChange,
    sentRunIds: sentHistory.sentRunIds,
    latestSentRunAtMs: sentHistory.latestSentRunAtMs,
  });

  if (selection.kind === "no_new_run") {
    input.summary.deferredNoNewRun += 1;
    return;
  }
  if (selection.kind === "no_movements") {
    const skipped = await recordNoMovementsSkip({
      userId: subscription.userId,
      projectId: subscription.projectId,
      frequency: subscription.frequency,
      periodKey: input.periodKey,
      rankCheckRunId: selection.rankCheckRunId,
      nowIso,
    });
    if (skipped) input.summary.skippedNoMovements += 1;
    return;
  }

  const { delivery } = await RankingSubscriptionService.claimDelivery({
    userId: subscription.userId,
    projectId: subscription.projectId,
    frequency: subscription.frequency,
    periodKey: input.periodKey,
    rankCheckRunId: selection.candidate.currentRunId,
    now: nowIso,
  });
  if (!delivery || delivery.status === "sent") {
    input.summary.alreadyDelivered += 1;
    return;
  }

  const attemptRow = await RankingSubscriptionService.startDeliveryAttempt(
    delivery.id,
    nowIso,
  );
  if (!attemptRow) return;

  await dispatchClaimedDelivery({
    deliveryId: delivery.id,
    subscription,
    candidate: selection.candidate,
    filteredMovements: selection.filteredMovements,
    localDate: input.localDate,
    periodKey: input.periodKey,
    baseOrigin: input.baseOrigin,
    transport: input.transport,
    now: input.now,
    summary: input.summary,
  });
}
