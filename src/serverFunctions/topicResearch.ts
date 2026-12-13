import { createServerFn } from "@tanstack/react-start";
import { TopicResearchService } from "@/server/features/topicResearch/TopicResearchService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { resolveMarket } from "@/shared/keyword-locations";
import {
  getTopicIdeasInputSchema,
  saveTopicInputSchema,
} from "@/types/schemas/topicResearch";

function toTopicContext(
  data: { locationCode?: number; languageCode?: string },
  context: {
    organizationId: string;
    userEmail: string;
    userId: string;
    projectId: string;
    project: { locationCode: number; languageCode: string };
  },
) {
  return {
    organizationId: context.organizationId,
    userEmail: context.userEmail,
    userId: context.userId,
    projectId: context.projectId,
    ...resolveMarket(data, context.project),
  };
}

export const getTopicIdeas = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getTopicIdeasInputSchema)
  .handler(async ({ data, context }) =>
    TopicResearchService.getIdeas(toTopicContext(data, context), {
      groupId: data.groupId,
      includeGsc: data.includeGsc,
      includePaidSources: data.includePaidSources,
    }),
  );

export const saveTopic = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(saveTopicInputSchema)
  .handler(async ({ data, context }) =>
    TopicResearchService.saveTopic(toTopicContext(data, context), {
      keyword: data.keyword,
      source: data.source,
    }),
  );
