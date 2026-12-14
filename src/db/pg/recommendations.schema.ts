import { sql } from "drizzle-orm";
import {
  doublePrecision,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { projects } from "./app.schema";

// Timestamps are stored as *text* (same column shape as the SQLite schema).
const isoNow = sql`to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

// Postgres mirror of ../recommendations.schema.ts; column notes live there.
export const opportunityRecommendationMonths = pgTable(
  "opportunity_recommendation_months",
  {
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    month: text("month").notNull(),
    days: integer("days").notNull(),
    periodStart: text("period_start").notNull(),
    periodEnd: text("period_end").notNull(),
    duplicates: integer("duplicates").notNull(),
    withoutEvidence: integer("without_evidence").notNull(),
    generatedAt: text("generated_at").notNull().default(isoNow),
  },
  (table) => [primaryKey({ columns: [table.projectId, table.month] })],
);

export const opportunityRecommendations = pgTable(
  "opportunity_recommendations",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    month: text("month").notNull(),
    key: text("key").notNull(),
    kind: text("kind").notNull(),
    term: text("term").notNull(),
    url: text("url"),
    gap: text("gap").notNull(),
    clicks: integer("clicks"),
    position: doublePrecision("position"),
    aiAnswers: integer("ai_answers").notNull(),
    aiCitations: integer("ai_citations").notNull(),
    status: text("status").notNull().default("open"),
    seenAt: text("seen_at"),
    statusChangedAt: text("status_changed_at"),
    createdAt: text("created_at").notNull().default(isoNow),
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
