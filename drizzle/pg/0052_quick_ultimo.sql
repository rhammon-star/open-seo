ALTER TABLE "rank_snapshots" ADD COLUMN "visual_position" integer;--> statement-breakpoint
ALTER TABLE "rank_snapshots" ADD COLUMN "unstable" boolean DEFAULT false NOT NULL;