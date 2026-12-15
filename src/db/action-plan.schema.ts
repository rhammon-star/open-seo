import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { projects } from "./app.schema";
import type {
  ActionPlanKind,
  ActionPlanStatus,
  ActionPlanUrlRole,
} from "@/types/schemas/actionPlan";

// ============================================================================
// Action plan: one persisted to-do list per project built from the existing
// analyses (AI citation gaps, Search Console opportunities, cannibalization,
// technical issues). A refresh upserts by key and keeps each item's status.
// ============================================================================

export const actionPlanItems = sqliteTable(
  "action_plan_items",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    // kind|normalized URL|normalized query or prompt, unique per project.
    key: text("key").notNull(),
    // Short per-project sequence (#1, #2...), never reused or changed. The
    // default only lets the migration add the column before its backfill.
    number: integer("number").notNull().default(0),
    // One of ACTION_PLAN_KINDS (src/types/schemas/actionPlan.ts).
    kind: text("kind").$type<ActionPlanKind>().notNull(),
    title: text("title").notNull(),
    action: text("action").notNull(),
    targetUrl: text("target_url"),
    // The search query or AI prompt behind the item, when there is one.
    term: text("term"),
    evidence: text("evidence").notNull(),
    position: real("position"),
    impressions: integer("impressions"),
    clicks: integer("clicks"),
    ctr: real("ctr"),
    score: integer("score").notNull(),
    // todo | queued | in_progress | done | dismissed.
    status: text("status").$type<ActionPlanStatus>().notNull().default("todo"),
    // Free text pointing at the work, e.g. the queue task id "091".
    queuedRef: text("queued_ref"),
    // Last refresh that still produced this item.
    lastSeenAt: text("last_seen_at").notNull(),
    statusChangedAt: text("status_changed_at"),
    doneAt: text("done_at"),
    // Metrics captured when the item was marked done, to measure the result.
    baselinePosition: real("baseline_position"),
    baselineCtr: real("baseline_ctr"),
    baselineClicks: integer("baseline_clicks"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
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

// URLs behind an item, one row per URL: rivals of the target (cannibalization),
// competitors cited instead of it (AI) or pages with an audit issue.
export const actionPlanItemUrls = sqliteTable(
  "action_plan_item_urls",
  {
    itemId: text("item_id")
      .notNull()
      .references(() => actionPlanItems.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    // competing | cited | affected (ActionPlanUrlRole)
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
