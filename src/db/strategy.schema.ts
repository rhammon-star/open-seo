import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { projects, savedKeywords } from "./app.schema";
import {
  STRATEGY_GROUPING_BASES,
  STRATEGY_GROUP_STATUSES,
  STRATEGY_INTENTS,
  STRATEGY_PAGE_TYPES,
  STRATEGY_TARGET_TYPES,
} from "@/types/schemas/strategy";

// Planned category/page group mapping saved keywords to an existing or proposed
// destination URL within a project.
export const strategyGroups = sqliteTable(
  "strategy_groups",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    intent: text("intent", { enum: STRATEGY_INTENTS }).notNull(),
    pageType: text("page_type", { enum: STRATEGY_PAGE_TYPES }).notNull(),
    targetType: text("target_type", { enum: STRATEGY_TARGET_TYPES })
      .notNull()
      .default("unassigned"),
    targetUrl: text("target_url"),
    normalizedTargetUrl: text("normalized_target_url"),
    status: text("status", { enum: STRATEGY_GROUP_STATUSES })
      .notNull()
      .default("planned"),
    notes: text("notes"),
    groupingBasis: text("grouping_basis", { enum: STRATEGY_GROUPING_BASES })
      .notNull()
      .default("manual"),
    serpOverlapScore: real("serp_overlap_score"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("strategy_groups_project_updated_idx").on(
      table.projectId,
      table.updatedAt,
    ),
    index("strategy_groups_project_target_idx").on(
      table.projectId,
      table.normalizedTargetUrl,
    ),
  ],
);

// Explicit normalized join linking each saved keyword to at most one strategy
// group inside its project.
export const strategyGroupKeywords = sqliteTable(
  "strategy_group_keywords",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    groupId: text("group_id")
      .notNull()
      .references(() => strategyGroups.id, { onDelete: "cascade" }),
    savedKeywordId: text("saved_keyword_id")
      .notNull()
      .references(() => savedKeywords.id, { onDelete: "cascade" }),
    isPrimary: integer("is_primary", { mode: "boolean" })
      .notNull()
      .default(false),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("strategy_group_keywords_project_keyword_idx").on(
      table.projectId,
      table.savedKeywordId,
    ),
    index("strategy_group_keywords_group_idx").on(table.groupId),
  ],
);
