CREATE TABLE "project_non_commercial_paths" (
	"project_id" text NOT NULL,
	"path_prefix" text NOT NULL,
	"created_at" text DEFAULT to_char(now() AT TIME ZONE 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') NOT NULL
);
--> statement-breakpoint
ALTER TABLE "project_non_commercial_paths" ADD CONSTRAINT "project_non_commercial_paths_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "project_non_commercial_paths_project_prefix_idx" ON "project_non_commercial_paths" USING btree ("project_id","path_prefix");