CREATE TABLE "cannibalization_case_reviews" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"case_id" text NOT NULL,
	"snapshot_id" text,
	"reviewer_user_id" text,
	"responsible" text NOT NULL,
	"primary_url" text,
	"suggested_action" text NOT NULL,
	"intervention_type" text DEFAULT 'none' NOT NULL,
	"human_decision" text NOT NULL,
	"previous_status" text,
	"next_status" text NOT NULL,
	"event_source" text DEFAULT 'human' NOT NULL,
	"notes" text,
	"reviewed_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cannibalization_case_snapshots" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"case_id" text NOT NULL,
	"date_range" text NOT NULL,
	"window_start" text NOT NULL,
	"window_end" text NOT NULL,
	"classification" text NOT NULL,
	"severity" text NOT NULL,
	"confidence_level" text NOT NULL,
	"confidence_score" integer NOT NULL,
	"is_hypothesis" boolean NOT NULL,
	"data_source" text NOT NULL,
	"gsc_total_clicks" integer,
	"gsc_total_impressions" integer,
	"url_count" integer NOT NULL,
	"primary_url_share" double precision,
	"secondary_url_share" double precision,
	"rank_tracking_switch_count" integer NOT NULL,
	"rank_tracking_snapshot_count" integer NOT NULL,
	"rank_tracking_latest_url" text,
	"rank_tracking_latest_position" integer,
	"latest_rank_signal_at" text,
	"recommendation" text NOT NULL,
	"evaluated_at" text NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cannibalization_case_urls" (
	"id" text PRIMARY KEY NOT NULL,
	"case_id" text NOT NULL,
	"url" text NOT NULL,
	"normalized_url" text NOT NULL,
	"page_role" text NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"is_active_in_latest" boolean DEFAULT true NOT NULL,
	"latest_gsc_clicks" integer,
	"latest_gsc_impressions" integer,
	"latest_gsc_position" double precision,
	"latest_impression_share" double precision,
	"latest_rank_position" integer,
	"latest_rank_appearances" integer,
	"first_seen_at" text NOT NULL,
	"last_seen_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cannibalization_cases" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"case_key" text NOT NULL,
	"config_id" text,
	"query" text NOT NULL,
	"normalized_query" text NOT NULL,
	"domain" text NOT NULL,
	"location_code" integer NOT NULL,
	"location_name" text,
	"language_code" text NOT NULL,
	"country_code_alpha3" text,
	"device" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"latest_classification" text NOT NULL,
	"latest_severity" text NOT NULL,
	"latest_confidence_score" integer NOT NULL,
	"latest_is_hypothesis" boolean NOT NULL,
	"primary_url" text,
	"responsible" text,
	"suggested_action" text,
	"latest_human_decision" text,
	"last_reviewed_at" text,
	"resolved_at" text,
	"last_resolved_window_end" text,
	"last_reopened_at" text,
	"reopened_count" integer DEFAULT 0 NOT NULL,
	"first_detected_at" text NOT NULL,
	"last_evaluated_at" text NOT NULL,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cannibalization_snapshot_urls" (
	"id" text PRIMARY KEY NOT NULL,
	"snapshot_id" text NOT NULL,
	"url" text NOT NULL,
	"normalized_url" text NOT NULL,
	"page_role" text NOT NULL,
	"gsc_clicks" integer,
	"gsc_impressions" integer,
	"gsc_position" double precision,
	"impression_share" double precision,
	"rank_position" integer,
	"rank_appearances" integer,
	"is_latest_winner" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cannibalization_case_reviews" ADD CONSTRAINT "cannibalization_case_reviews_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cannibalization_case_reviews" ADD CONSTRAINT "cannibalization_case_reviews_case_id_cannibalization_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cannibalization_cases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cannibalization_case_reviews" ADD CONSTRAINT "cannibalization_case_reviews_snapshot_id_cannibalization_case_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."cannibalization_case_snapshots"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cannibalization_case_reviews" ADD CONSTRAINT "cannibalization_case_reviews_reviewer_user_id_user_id_fk" FOREIGN KEY ("reviewer_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cannibalization_case_snapshots" ADD CONSTRAINT "cannibalization_case_snapshots_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cannibalization_case_snapshots" ADD CONSTRAINT "cannibalization_case_snapshots_case_id_cannibalization_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cannibalization_cases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cannibalization_case_urls" ADD CONSTRAINT "cannibalization_case_urls_case_id_cannibalization_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cannibalization_cases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cannibalization_cases" ADD CONSTRAINT "cannibalization_cases_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cannibalization_cases" ADD CONSTRAINT "cannibalization_cases_config_id_rank_tracking_configs_id_fk" FOREIGN KEY ("config_id") REFERENCES "public"."rank_tracking_configs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cannibalization_snapshot_urls" ADD CONSTRAINT "cannibalization_snapshot_urls_snapshot_id_cannibalization_case_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."cannibalization_case_snapshots"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cannibalization_case_reviews_case_idx" ON "cannibalization_case_reviews" USING btree ("case_id","reviewed_at");--> statement-breakpoint
CREATE INDEX "cannibalization_case_reviews_project_idx" ON "cannibalization_case_reviews" USING btree ("project_id","reviewed_at");--> statement-breakpoint
CREATE INDEX "cannibalization_case_reviews_snapshot_idx" ON "cannibalization_case_reviews" USING btree ("snapshot_id");--> statement-breakpoint
CREATE UNIQUE INDEX "cannibalization_case_reviews_one_system_reopen_idx" ON "cannibalization_case_reviews" USING btree ("case_id","snapshot_id") WHERE "cannibalization_case_reviews"."event_source" = 'system_reopen' AND "cannibalization_case_reviews"."snapshot_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "cannibalization_case_snapshots_window_idx" ON "cannibalization_case_snapshots" USING btree ("case_id","date_range","window_start","window_end");--> statement-breakpoint
CREATE INDEX "cannibalization_case_snapshots_project_window_idx" ON "cannibalization_case_snapshots" USING btree ("project_id","window_end","date_range");--> statement-breakpoint
CREATE INDEX "cannibalization_case_snapshots_case_window_idx" ON "cannibalization_case_snapshots" USING btree ("case_id","window_end");--> statement-breakpoint
CREATE UNIQUE INDEX "cannibalization_case_urls_case_url_idx" ON "cannibalization_case_urls" USING btree ("case_id","url");--> statement-breakpoint
CREATE INDEX "cannibalization_case_urls_case_idx" ON "cannibalization_case_urls" USING btree ("case_id");--> statement-breakpoint
CREATE UNIQUE INDEX "cannibalization_cases_project_key_idx" ON "cannibalization_cases" USING btree ("project_id","case_key");--> statement-breakpoint
CREATE INDEX "cannibalization_cases_project_status_idx" ON "cannibalization_cases" USING btree ("project_id","status");--> statement-breakpoint
CREATE INDEX "cannibalization_cases_config_idx" ON "cannibalization_cases" USING btree ("config_id");--> statement-breakpoint
CREATE UNIQUE INDEX "cannibalization_snapshot_urls_snapshot_url_idx" ON "cannibalization_snapshot_urls" USING btree ("snapshot_id","url");--> statement-breakpoint
CREATE INDEX "cannibalization_snapshot_urls_snapshot_idx" ON "cannibalization_snapshot_urls" USING btree ("snapshot_id");