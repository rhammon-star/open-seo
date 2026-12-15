CREATE TABLE "action_plan_item_urls" (
	"item_id" text NOT NULL,
	"url" text NOT NULL,
	"role" text NOT NULL,
	"label" text
);
--> statement-breakpoint
CREATE TABLE "action_plan_items" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"key" text NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"action" text NOT NULL,
	"target_url" text,
	"term" text,
	"evidence" text NOT NULL,
	"position" double precision,
	"impressions" integer,
	"clicks" integer,
	"ctr" double precision,
	"score" integer NOT NULL,
	"status" text DEFAULT 'todo' NOT NULL,
	"queued_ref" text,
	"last_seen_at" text NOT NULL,
	"status_changed_at" text,
	"done_at" text,
	"baseline_position" double precision,
	"baseline_ctr" double precision,
	"baseline_clicks" integer,
	"created_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
ALTER TABLE "action_plan_item_urls" ADD CONSTRAINT "action_plan_item_urls_item_id_action_plan_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."action_plan_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "action_plan_items" ADD CONSTRAINT "action_plan_items_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "action_plan_item_urls_item_url_idx" ON "action_plan_item_urls" USING btree ("item_id","url");--> statement-breakpoint
CREATE UNIQUE INDEX "action_plan_items_project_key_idx" ON "action_plan_items" USING btree ("project_id","key");--> statement-breakpoint
CREATE INDEX "action_plan_items_project_status_idx" ON "action_plan_items" USING btree ("project_id","status");