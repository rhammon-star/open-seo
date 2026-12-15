ALTER TABLE `rank_snapshots` ADD `visual_position` integer;--> statement-breakpoint
ALTER TABLE `rank_snapshots` ADD `unstable` integer DEFAULT false NOT NULL;