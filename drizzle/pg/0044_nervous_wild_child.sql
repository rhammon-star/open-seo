CREATE TABLE "competitor_series_points" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"domain" text NOT NULL,
	"keyword" text NOT NULL,
	"normalized_keyword" text NOT NULL,
	"location_code" integer NOT NULL,
	"language_code" text NOT NULL,
	"device" text NOT NULL,
	"captured_date" text NOT NULL,
	"status" text NOT NULL,
	"position" integer,
	"url" text,
	"source" text NOT NULL,
	"created_at" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "competitor_series_points" ADD CONSTRAINT "competitor_series_points_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "competitor_series_points_unique_idx" ON "competitor_series_points" USING btree ("project_id","domain","normalized_keyword","location_code","language_code","device","captured_date");--> statement-breakpoint
CREATE INDEX "competitor_series_points_lookup_idx" ON "competitor_series_points" USING btree ("project_id","location_code","language_code","device","captured_date");