CREATE TABLE "editorial_calendar_items" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"saved_keyword_id" text NOT NULL,
	"scheduled_date" text NOT NULL,
	"status" text NOT NULL,
	"assignee_user_id" text,
	"target_url" text,
	"created_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL,
	"updated_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
ALTER TABLE "editorial_calendar_items" ADD CONSTRAINT "editorial_calendar_items_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "editorial_calendar_items" ADD CONSTRAINT "editorial_calendar_items_saved_keyword_id_saved_keywords_id_fk" FOREIGN KEY ("saved_keyword_id") REFERENCES "public"."saved_keywords"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "editorial_calendar_items_saved_keyword_idx" ON "editorial_calendar_items" USING btree ("saved_keyword_id");--> statement-breakpoint
CREATE INDEX "editorial_calendar_items_project_date_idx" ON "editorial_calendar_items" USING btree ("project_id","scheduled_date");