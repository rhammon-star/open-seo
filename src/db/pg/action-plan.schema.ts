import { sql } from "drizzle-orm";
import {
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { projects } from "./app.schema";
import type {
  ActionPlanKind,
  ActionPlanStatus,
  ActionPlanUrlRole,
} from "@/types/schemas/actionPlan";

// Timestamps are stored as *text* (same column shape as the SQLite schema).
const isoNow = sql`to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

// Postgres mirror of ../action-plan.schema.ts; column notes live there.
export const actionPlanItems = pgTable(
  "action_plan_items",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    number: integer("number").notNull().default(0),
    kind: text("kind").$type<ActionPlanKind>().notNull(),
    title: text("title").notNull(),
    action: text("action").notNull(),
    targetUrl: text("target_url"),
    term: text("term"),
    evidence: text("evidence").notNull(),
    position: doublePrecision("position"),
    impressions: integer("impressions"),
    clicks: integer("clicks"),
    ctr: doublePrecision("ctr"),
    score: integer("score").notNull(),
    status: text("status").$type<ActionPlanStatus>().notNull().default("todo"),
    queuedRef: text("queued_ref"),
    lastSeenAt: text("last_seen_at").notNull(),
    statusChangedAt: text("status_changed_at"),
    doneAt: text("done_at"),
    baselinePosition: doublePrecision("baseline_position"),
    baselineCtr: doublePrecision("baseline_ctr"),
    baselineClicks: integer("baseline_clicks"),
    createdAt: text("created_at").notNull().default(isoNow),
  },
  (table) => [
    uniqueIndex("action_plan_items_project_key_idx").on(
      table.projectId,
      table.key,
    ),
    uniqueIndex("action_plan_items_project_number_idx").on(
      table.projectId,
      table.number,
    ),
    index("action_plan_items_project_status_idx").on(
      table.projectId,
      table.status,
    ),
  ],
);

export const actionPlanItemUrls = pgTable(
  "action_plan_item_urls",
  {
    itemId: text("item_id")
      .notNull()
      .references(() => actionPlanItems.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    role: text("role").$type<ActionPlanUrlRole>().notNull(),
    label: text("label"),
  },
  (table) => [
    uniqueIndex("action_plan_item_urls_item_url_idx").on(
      table.itemId,
      table.url,
    ),
  ],
);
