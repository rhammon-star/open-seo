CREATE TABLE "opportunity_recommendation_months" (
	"project_id" text NOT NULL,
	"month" text NOT NULL,
	"days" integer NOT NULL,
	"period_start" text NOT NULL,
	"period_end" text NOT NULL,
	"duplicates" integer NOT NULL,
	"without_evidence" integer NOT NULL,
	"generated_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	CONSTRAINT "opportunity_recommendation_months_project_id_month_pk" PRIMARY KEY("project_id","month")
);
--> statement-breakpoint
CREATE TABLE "opportunity_recommendations" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"month" text NOT NULL,
	"key" text NOT NULL,
	"kind" text NOT NULL,
	"term" text NOT NULL,
	"url" text,
	"gap" text NOT NULL,
	"clicks" integer,
	"position" double precision,
	"ai_answers" integer NOT NULL,
	"ai_citations" integer NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"seen_at" text,
	"status_changed_at" text,
	"created_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
ALTER TABLE "opportunity_recommendation_months" ADD CONSTRAINT "opportunity_recommendation_months_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "opportunity_recommendations" ADD CONSTRAINT "opportunity_recommendations_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "opportunity_recommendations_project_key_idx" ON "opportunity_recommendations" USING btree ("project_id","key");--> statement-breakpoint
CREATE INDEX "opportunity_recommendations_project_month_idx" ON "opportunity_recommendations" USING btree ("project_id","month");