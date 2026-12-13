import { sql } from "drizzle-orm";
import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { projects, rankTrackingConfigs } from "./app.schema";
import { user } from "./better-auth-schema";
import {
  CANNIBALIZATION_CASE_STATUSES,
  CANNIBALIZATION_CLASSIFICATIONS,
  CANNIBALIZATION_CONFIDENCE_LEVELS,
  CANNIBALIZATION_DATA_SOURCES,
  CANNIBALIZATION_DATE_RANGES,
  CANNIBALIZATION_HUMAN_DECISIONS,
  CANNIBALIZATION_INTERVENTION_TYPES,
  CANNIBALIZATION_PAGE_ROLES,
  CANNIBALIZATION_SEVERITIES,
} from "@/types/schemas/cannibalization";

export const cannibalizationCases = sqliteTable(
  "cannibalization_cases",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    caseKey: text("case_key").notNull(),
    configId: text("config_id").references(() => rankTrackingConfigs.id, {
      onDelete: "set null",
    }),
    query: text("query").notNull(),
    normalizedQuery: text("normalized_query").notNull(),
    domain: text("domain").notNull(),
    locationCode: integer("location_code").notNull(),
    locationName: text("location_name"),
    languageCode: text("language_code").notNull(),
    countryCodeAlpha3: text("country_code_alpha3"),
    device: text("device", { enum: ["desktop", "mobile", "all"] }).notNull(),
    status: text("status", { enum: CANNIBALIZATION_CASE_STATUSES })
      .notNull()
      .default("open"),
    latestClassification: text("latest_classification", {
      enum: CANNIBALIZATION_CLASSIFICATIONS,
    }).notNull(),
    latestSeverity: text("latest_severity", {
      enum: CANNIBALIZATION_SEVERITIES,
    }).notNull(),
    latestConfidenceScore: integer("latest_confidence_score").notNull(),
    latestIsHypothesis: integer("latest_is_hypothesis", {
      mode: "boolean",
    }).notNull(),
    primaryUrl: text("primary_url"),
    responsible: text("responsible"),
    suggestedAction: text("suggested_action"),
    latestHumanDecision: text("latest_human_decision", {
      enum: CANNIBALIZATION_HUMAN_DECISIONS,
    }),
    lastReviewedAt: text("last_reviewed_at"),
    resolvedAt: text("resolved_at"),
    lastResolvedWindowEnd: text("last_resolved_window_end"),
    lastReopenedAt: text("last_reopened_at"),
    reopenedCount: integer("reopened_count").notNull().default(0),
    firstDetectedAt: text("first_detected_at").notNull(),
    lastEvaluatedAt: text("last_evaluated_at").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("cannibalization_cases_project_key_idx").on(
      t.projectId,
      t.caseKey,
    ),
    index("cannibalization_cases_project_status_idx").on(t.projectId, t.status),
    index("cannibalization_cases_config_idx").on(t.configId),
  ],
);

export const cannibalizationCaseUrls = sqliteTable(
  "cannibalization_case_urls",
  {
    id: text("id").primaryKey(),
    caseId: text("case_id")
      .notNull()
      .references(() => cannibalizationCases.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    normalizedUrl: text("normalized_url").notNull(),
    pageRole: text("page_role", {
      enum: CANNIBALIZATION_PAGE_ROLES,
    }).notNull(),
    isPrimary: integer("is_primary", { mode: "boolean" })
      .notNull()
      .default(false),
    isActiveInLatest: integer("is_active_in_latest", { mode: "boolean" })
      .notNull()
      .default(true),
    latestGscClicks: integer("latest_gsc_clicks"),
    latestGscImpressions: integer("latest_gsc_impressions"),
    latestGscPosition: real("latest_gsc_position"),
    latestImpressionShare: real("latest_impression_share"),
    latestRankPosition: integer("latest_rank_position"),
    latestRankAppearances: integer("latest_rank_appearances"),
    firstSeenAt: text("first_seen_at").notNull(),
    lastSeenAt: text("last_seen_at").notNull(),
  },
  (t) => [
    uniqueIndex("cannibalization_case_urls_case_url_idx").on(t.caseId, t.url),
    index("cannibalization_case_urls_case_idx").on(t.caseId),
  ],
);

export const cannibalizationCaseSnapshots = sqliteTable(
  "cannibalization_case_snapshots",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    caseId: text("case_id")
      .notNull()
      .references(() => cannibalizationCases.id, { onDelete: "cascade" }),
    dateRange: text("date_range", {
      enum: CANNIBALIZATION_DATE_RANGES,
    }).notNull(),
    windowStart: text("window_start").notNull(),
    windowEnd: text("window_end").notNull(),
    classification: text("classification", {
      enum: CANNIBALIZATION_CLASSIFICATIONS,
    }).notNull(),
    severity: text("severity", {
      enum: CANNIBALIZATION_SEVERITIES,
    }).notNull(),
    confidenceLevel: text("confidence_level", {
      enum: CANNIBALIZATION_CONFIDENCE_LEVELS,
    }).notNull(),
    confidenceScore: integer("confidence_score").notNull(),
    isHypothesis: integer("is_hypothesis", { mode: "boolean" }).notNull(),
    dataSource: text("data_source", {
      enum: CANNIBALIZATION_DATA_SOURCES,
    }).notNull(),
    gscTotalClicks: integer("gsc_total_clicks"),
    gscTotalImpressions: integer("gsc_total_impressions"),
    urlCount: integer("url_count").notNull(),
    primaryUrlShare: real("primary_url_share"),
    secondaryUrlShare: real("secondary_url_share"),
    rankTrackingSwitchCount: integer("rank_tracking_switch_count").notNull(),
    rankTrackingSnapshotCount: integer(
      "rank_tracking_snapshot_count",
    ).notNull(),
    rankTrackingLatestUrl: text("rank_tracking_latest_url"),
    rankTrackingLatestPosition: integer("rank_tracking_latest_position"),
    latestRankSignalAt: text("latest_rank_signal_at"),
    recommendation: text("recommendation").notNull(),
    evaluatedAt: text("evaluated_at").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [
    uniqueIndex("cannibalization_case_snapshots_window_idx").on(
      t.caseId,
      t.dateRange,
      t.windowStart,
      t.windowEnd,
    ),
    index("cannibalization_case_snapshots_project_window_idx").on(
      t.projectId,
      t.windowEnd,
      t.dateRange,
    ),
    index("cannibalization_case_snapshots_case_window_idx").on(
      t.caseId,
      t.windowEnd,
    ),
  ],
);

export const cannibalizationSnapshotUrls = sqliteTable(
  "cannibalization_snapshot_urls",
  {
    id: text("id").primaryKey(),
    snapshotId: text("snapshot_id")
      .notNull()
      .references(() => cannibalizationCaseSnapshots.id, {
        onDelete: "cascade",
      }),
    url: text("url").notNull(),
    normalizedUrl: text("normalized_url").notNull(),
    pageRole: text("page_role", {
      enum: CANNIBALIZATION_PAGE_ROLES,
    }).notNull(),
    gscClicks: integer("gsc_clicks"),
    gscImpressions: integer("gsc_impressions"),
    gscPosition: real("gsc_position"),
    impressionShare: real("impression_share"),
    rankPosition: integer("rank_position"),
    rankAppearances: integer("rank_appearances"),
    isLatestWinner: integer("is_latest_winner", { mode: "boolean" })
      .notNull()
      .default(false),
  },
  (t) => [
    uniqueIndex("cannibalization_snapshot_urls_snapshot_url_idx").on(
      t.snapshotId,
      t.url,
    ),
    index("cannibalization_snapshot_urls_snapshot_idx").on(t.snapshotId),
  ],
);

export const cannibalizationCaseReviews = sqliteTable(
  "cannibalization_case_reviews",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    caseId: text("case_id")
      .notNull()
      .references(() => cannibalizationCases.id, { onDelete: "cascade" }),
    snapshotId: text("snapshot_id").references(
      () => cannibalizationCaseSnapshots.id,
      { onDelete: "set null" },
    ),
    reviewerUserId: text("reviewer_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    responsible: text("responsible").notNull(),
    primaryUrl: text("primary_url"),
    suggestedAction: text("suggested_action").notNull(),
    interventionType: text("intervention_type", {
      enum: CANNIBALIZATION_INTERVENTION_TYPES,
    })
      .notNull()
      .default("none"),
    humanDecision: text("human_decision", {
      enum: CANNIBALIZATION_HUMAN_DECISIONS,
    }).notNull(),
    previousStatus: text("previous_status", {
      enum: CANNIBALIZATION_CASE_STATUSES,
    }),
    nextStatus: text("next_status", {
      enum: CANNIBALIZATION_CASE_STATUSES,
    }).notNull(),
    eventSource: text("event_source", {
      enum: ["human", "system_reopen"],
    })
      .notNull()
      .default("human"),
    notes: text("notes"),
    reviewedAt: text("reviewed_at").notNull(),
  },
  (t) => [
    index("cannibalization_case_reviews_case_idx").on(t.caseId, t.reviewedAt),
    index("cannibalization_case_reviews_project_idx").on(
      t.projectId,
      t.reviewedAt,
    ),
    index("cannibalization_case_reviews_snapshot_idx").on(t.snapshotId),
    uniqueIndex("cannibalization_case_reviews_one_system_reopen_idx")
      .on(t.caseId, t.snapshotId)
      .where(
        sql`${t.eventSource} = 'system_reopen' AND ${t.snapshotId} IS NOT NULL`,
      ),
  ],
);
