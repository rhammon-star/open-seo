import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { projects } from "./app.schema";
import {
  COMPETITOR_SERIES_SOURCES,
  COMPETITOR_SERIES_STATUSES,
} from "@/types/schemas/competitorHistory";
import { KEYWORD_GAP_DEVICES } from "@/types/schemas/keywordGap";

// One observation per domain, keyword, market, device and day. The unique
// index makes a repeated collection overwrite instead of duplicating rows.
export const competitorSeriesPoints = sqliteTable(
  "competitor_series_points",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    domain: text("domain").notNull(),
    keyword: text("keyword").notNull(),
    normalizedKeyword: text("normalized_keyword").notNull(),
    locationCode: integer("location_code").notNull(),
    languageCode: text("language_code").notNull(),
    device: text("device", { enum: KEYWORD_GAP_DEVICES }).notNull(),
    // Collection day, `YYYY-MM-DD`.
    capturedDate: text("captured_date").notNull(),
    status: text("status", { enum: COMPETITOR_SERIES_STATUSES }).notNull(),
    position: integer("position"),
    url: text("url"),
    source: text("source", { enum: COMPETITOR_SERIES_SOURCES }).notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("competitor_series_points_unique_idx").on(
      table.projectId,
      table.domain,
      table.normalizedKeyword,
      table.locationCode,
      table.languageCode,
      table.device,
      table.capturedDate,
    ),
    index("competitor_series_points_lookup_idx").on(
      table.projectId,
      table.locationCode,
      table.languageCode,
      table.device,
      table.capturedDate,
    ),
  ],
);
