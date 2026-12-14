import { z } from "zod";

export const TOPIC_SOURCES = [
  "group",
  "suggestion",
  "serp_question",
  "gsc_query",
  "ai_citation",
] as const;

export type TopicSource = (typeof TOPIC_SOURCES)[number];
export type TopicIntent =
  | "informational"
  | "commercial"
  | "transactional"
  | "navigational";
export type TopicTrend = "rising" | "stable" | "falling" | "unknown";

const marketFields = {
  locationCode: z.number().int().positive().optional(),
  languageCode: z.string().trim().min(2).max(8).optional(),
};

export const getTopicIdeasInputSchema = z.object({
  projectId: z.string().min(1),
  groupId: z.string().min(1),
  ...marketFields,
  includeGsc: z.boolean().default(true),
  // DataForSEO suggestions and the live SERP cost credits, so they stay off
  // until the user opts in.
  includePaidSources: z.boolean().default(false),
});

export const saveTopicInputSchema = z.object({
  projectId: z.string().min(1),
  keyword: z.string().trim().min(1, "Informe a palavra principal.").max(200),
  source: z.enum(TOPIC_SOURCES),
  ...marketFields,
});

export type GetTopicIdeasInput = z.infer<typeof getTopicIdeasInputSchema>;
export type SaveTopicInput = z.infer<typeof saveTopicInputSchema>;

export type TopicIdea = {
  key: string;
  keyword: string;
  sources: TopicSource[];
  searchVolume: number | null;
  intent: TopicIntent;
  trend: TopicTrend;
  isQuestion: boolean;
  existingPage: {
    url: string;
    position: number | null;
    clicks: number | null;
  } | null;
  /** new: no page or topic yet; existing_page: a page already ranks/targets it;
   *  saved_topic: already saved as a topic. */
  coverage: "new" | "existing_page" | "saved_topic";
  savedSource: TopicSource | null;
};

export type SavedTopic = {
  savedKeywordId: string;
  keyword: string;
  source: TopicSource | null;
  createdAt: string;
};

export type TopicIdeasResponse = {
  groupId: string;
  groupName: string;
  locationCode: number;
  languageCode: string;
  ideas: TopicIdea[];
  savedTopics: SavedTopic[];
  limitations: string[];
};

export type SaveTopicResult = {
  savedKeywordId: string;
  keyword: string;
  source: TopicSource;
  alreadySaved: boolean;
};
