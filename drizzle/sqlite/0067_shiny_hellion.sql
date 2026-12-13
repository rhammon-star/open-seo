CREATE TABLE `strategy_group_keywords` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`group_id` text NOT NULL,
	`saved_keyword_id` text NOT NULL,
	`is_primary` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`group_id`) REFERENCES `strategy_groups`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`saved_keyword_id`) REFERENCES `saved_keywords`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `strategy_group_keywords_project_keyword_idx` ON `strategy_group_keywords` (`project_id`,`saved_keyword_id`);--> statement-breakpoint
CREATE INDEX `strategy_group_keywords_group_idx` ON `strategy_group_keywords` (`group_id`);--> statement-breakpoint
CREATE TABLE `strategy_groups` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`name` text NOT NULL,
	`intent` text NOT NULL,
	`page_type` text NOT NULL,
	`target_type` text DEFAULT 'unassigned' NOT NULL,
	`target_url` text,
	`normalized_target_url` text,
	`status` text DEFAULT 'planned' NOT NULL,
	`notes` text,
	`grouping_basis` text DEFAULT 'manual' NOT NULL,
	`serp_overlap_score` real,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `strategy_groups_project_updated_idx` ON `strategy_groups` (`project_id`,`updated_at`);--> statement-breakpoint
CREATE INDEX `strategy_groups_project_target_idx` ON `strategy_groups` (`project_id`,`normalized_target_url`);