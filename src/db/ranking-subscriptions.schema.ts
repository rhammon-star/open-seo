import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { projects, rankCheckRuns } from "./app.schema";
import { user } from "./better-auth-schema";
import {
  RANKING_ALERT_DELIVERY_STATUSES,
  RANKING_ALERT_FREQUENCIES,
} from "@/types/schemas/rankingSubscriptions";

// Opt-in ranking alert preference: one row per user per project. Alerts stay
// off until the user explicitly enables them; cancelling keeps the row with
// `enabled = false` so the chosen settings survive a later re-activation.
export const rankingAlertSubscriptions = sqliteTable(
  "ranking_alert_subscriptions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(false),
    frequency: text("frequency", { enum: RANKING_ALERT_FREQUENCIES })
      .notNull()
      .default("daily"),
    timezone: text("timezone").notNull().default("America/Sao_Paulo"),
    sendHour: integer("send_hour").notNull().default(8),
    weeklyDay: integer("weekly_day").notNull().default(1),
    minPositionChange: integer("min_position_change").notNull().default(3),
    cancelledAt: text("cancelled_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("ranking_alert_subscriptions_user_project_idx").on(
      table.userId,
      table.projectId,
    ),
    index("ranking_alert_subscriptions_project_idx").on(
      table.projectId,
      table.enabled,
    ),
  ],
);

// One delivery record per user, project, period and frequency. The unique
// index is the idempotency guard: concurrent schedulers claim the same period
// with an insert that only one of them wins.
export const rankingAlertDeliveries = sqliteTable(
  "ranking_alert_deliveries",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    frequency: text("frequency", { enum: RANKING_ALERT_FREQUENCIES }).notNull(),
    // Local period the summary covers: `YYYY-MM-DD` (daily) or `YYYY-Www` (weekly).
    periodKey: text("period_key").notNull(),
    status: text("status", { enum: RANKING_ALERT_DELIVERY_STATUSES })
      .notNull()
      .default("pending"),
    attempt: integer("attempt").notNull().default(0),
    // The rank-check run whose data the summary reports on.
    rankCheckRunId: text("rank_check_run_id").references(
      () => rankCheckRuns.id,
      { onDelete: "set null" },
    ),
    providerMessageId: text("provider_message_id"),
    errorMessage: text("error_message"),
    sentAt: text("sent_at"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("ranking_alert_deliveries_period_idx").on(
      table.userId,
      table.projectId,
      table.periodKey,
      table.frequency,
    ),
    index("ranking_alert_deliveries_project_idx").on(
      table.projectId,
      table.createdAt,
    ),
    index("ranking_alert_deliveries_run_idx").on(table.rankCheckRunId),
  ],
);
