ALTER TABLE "action_plan_items" ADD COLUMN "number" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE "action_plan_items" SET "number" = "ranked"."rn" FROM (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "project_id" ORDER BY "created_at", "id") AS "rn"
  FROM "action_plan_items"
) AS "ranked" WHERE "action_plan_items"."id" = "ranked"."id";--> statement-breakpoint
CREATE UNIQUE INDEX "action_plan_items_project_number_idx" ON "action_plan_items" USING btree ("project_id","number");
