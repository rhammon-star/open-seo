import { AppError } from "@/server/lib/errors";
import { RankingSubscriptionRepository } from "@/server/features/rankingSubscriptions/RankingSubscriptionRepository";
import {
  DEFAULT_RANKING_ALERT_PREFERENCES,
  type RankingSubscriptionPreferences,
} from "@/types/schemas/rankingSubscriptions";

// The caller's identity always comes from the authenticated request context,
// and `projectId` has already passed the request's org+project check. The
// subscription is keyed by (userId, projectId), so a user can only ever read
// or change their own preference for a project they can open.
type Caller = {
  userId: string;
  userEmail: string;
  emailVerified: boolean;
  projectId: string;
};

function toView(
  caller: Caller,
  row: Awaited<
    ReturnType<typeof RankingSubscriptionRepository.findForUserProject>
  >,
) {
  return {
    // The account sign-in e-mail, never a billing contact.
    email: caller.userEmail,
    emailVerified: caller.emailVerified,
    preferences: row
      ? {
          enabled: row.enabled,
          frequency: row.frequency,
          timezone: row.timezone,
          sendHour: row.sendHour,
          weeklyDay: row.weeklyDay,
          minPositionChange: row.minPositionChange,
        }
      : { ...DEFAULT_RANKING_ALERT_PREFERENCES },
    cancelledAt: row?.cancelledAt ?? null,
    updatedAt: row?.updatedAt ?? null,
  };
}

async function getSubscription(caller: Caller) {
  const row = await RankingSubscriptionRepository.findForUserProject(
    caller.userId,
    caller.projectId,
  );
  return toView(caller, row);
}

async function saveSubscription(
  caller: Caller,
  preferences: RankingSubscriptionPreferences,
  now = new Date(),
) {
  if (preferences.enabled && !caller.emailVerified) {
    throw new AppError(
      "FORBIDDEN",
      "Verifique o e-mail da sua conta antes de ativar os alertas.",
    );
  }
  const row = await RankingSubscriptionRepository.upsert({
    userId: caller.userId,
    projectId: caller.projectId,
    preferences,
    now: now.toISOString(),
  });
  return toView(caller, row);
}

async function cancelSubscription(caller: Caller, now = new Date()) {
  await RankingSubscriptionRepository.cancel(
    caller.userId,
    caller.projectId,
    now.toISOString(),
  );
  return getSubscription(caller);
}

export const RankingSubscriptionService = {
  getSubscription,
  saveSubscription,
  cancelSubscription,
  /** For the scheduler: re-checks opt-in, verified e-mail and project access. */
  listDeliverable: RankingSubscriptionRepository.listDeliverable,
  claimDelivery: RankingSubscriptionRepository.claimDelivery,
  startDeliveryAttempt: RankingSubscriptionRepository.startDeliveryAttempt,
  finishDelivery: RankingSubscriptionRepository.finishDelivery,
};
