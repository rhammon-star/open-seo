import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { projects } from "./app.schema";

// ============================================================================
// Monthly SEO × AI recommendations. A month is generated once from the
// opportunity comparison and its batches are served from here; regenerating
// upserts by key and keeps each recommendation's status.
// ============================================================================

export const opportunityRecommendationMonths = sqliteTable(
  "opportunity_recommendation_months",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    // YYYY-MM.
    month: text("month").notNull(),
    days: integer("days").notNull(),
    periodStart: text("period_start").notNull(),
    periodEnd: text("period_end").notNull(),
    duplicates: integer("duplicates").notNull(),
    withoutEvidence: integer("without_evidence").notNull(),
    generatedAt: text("generated_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
  },
  (table) => [primaryKey({ columns: [table.projectId, table.month] })],
);

export const opportunityRecommendations = sqliteTable(
  "opportunity_recommendations",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    month: text("month").notNull(),
    // month|URL key|normalized term|kind, unique per project.
    key: text("key").notNull(),
    // One of RecommendationKind (src/types/schemas/opportunities.ts).
    kind: text("kind").notNull(),
    term: text("term").notNull(),
    url: text("url"),
    gap: text("gap").notNull(),
    clicks: integer("clicks"),
    position: real("position"),
    aiAnswers: integer("ai_answers").notNull(),
    aiCitations: integer("ai_citations").notNull(),
    // open | done | dismissed.
    status: text("status").notNull().default("open"),
    // First time the recommendation was served in a batch.
    seenAt: text("seen_at"),
    statusChangedAt: text("status_changed_at"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
  },
  (table) => [
    uniqueIndex("opportunity_recommendations_project_key_idx").on(
      table.projectId,
      table.key,
    ),
    index("opportunity_recommendations_project_month_idx").on(
      table.projectId,
      table.month,
    ),
  ],
);
