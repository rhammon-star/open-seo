import { createServerFn } from "@tanstack/react-start";
import { RankingSubscriptionService } from "@/server/features/rankingSubscriptions/RankingSubscriptionService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  rankingSubscriptionProjectInputSchema,
  saveRankingSubscriptionInputSchema,
} from "@/types/schemas/rankingSubscriptions";

/** The signed-in user's ranking alert preference for the project (off by default). */
export const getRankingSubscription = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(rankingSubscriptionProjectInputSchema)
  .handler(async ({ context }) =>
    RankingSubscriptionService.getSubscription({
      userId: context.userId,
      userEmail: context.userEmail,
      emailVerified: context.emailVerified,
      projectId: context.projectId,
    }),
  );

/** Creates or edits the signed-in user's own preference. Enabling needs a verified e-mail. */
export const saveRankingSubscription = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(saveRankingSubscriptionInputSchema)
  .handler(async ({ data, context }) => {
    const { projectId: _projectId, ...preferences } = data;
    return RankingSubscriptionService.saveSubscription(
      {
        userId: context.userId,
        userEmail: context.userEmail,
        emailVerified: context.emailVerified,
        projectId: context.projectId,
      },
      preferences,
    );
  });

/** Turns the signed-in user's alerts off for the project. */
export const cancelRankingSubscription = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(rankingSubscriptionProjectInputSchema)
  .handler(async ({ context }) =>
    RankingSubscriptionService.cancelSubscription({
      userId: context.userId,
      userEmail: context.userEmail,
      emailVerified: context.emailVerified,
      projectId: context.projectId,
    }),
  );
