CREATE TABLE "strategy_group_keywords" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"group_id" text NOT NULL,
	"saved_keyword_id" text NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "strategy_groups" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"name" text NOT NULL,
	"intent" text NOT NULL,
	"page_type" text NOT NULL,
	"target_type" text DEFAULT 'unassigned' NOT NULL,
	"target_url" text,
	"normalized_target_url" text,
	"status" text DEFAULT 'planned' NOT NULL,
	"notes" text,
	"grouping_basis" text DEFAULT 'manual' NOT NULL,
	"serp_overlap_score" double precision,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "strategy_group_keywords" ADD CONSTRAINT "strategy_group_keywords_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "strategy_group_keywords" ADD CONSTRAINT "strategy_group_keywords_group_id_strategy_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."strategy_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "strategy_group_keywords" ADD CONSTRAINT "strategy_group_keywords_saved_keyword_id_saved_keywords_id_fk" FOREIGN KEY ("saved_keyword_id") REFERENCES "public"."saved_keywords"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "strategy_groups" ADD CONSTRAINT "strategy_groups_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "strategy_group_keywords_project_keyword_idx" ON "strategy_group_keywords" USING btree ("project_id","saved_keyword_id");--> statement-breakpoint
CREATE INDEX "strategy_group_keywords_group_idx" ON "strategy_group_keywords" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "strategy_groups_project_updated_idx" ON "strategy_groups" USING btree ("project_id","updated_at");--> statement-breakpoint
CREATE INDEX "strategy_groups_project_target_idx" ON "strategy_groups" USING btree ("project_id","normalized_target_url");