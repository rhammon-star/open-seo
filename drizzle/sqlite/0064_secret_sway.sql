CREATE TABLE `cannibalization_case_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`case_id` text NOT NULL,
	`snapshot_id` text,
	`reviewer_user_id` text,
	`responsible` text NOT NULL,
	`primary_url` text,
	`suggested_action` text NOT NULL,
	`intervention_type` text DEFAULT 'none' NOT NULL,
	`human_decision` text NOT NULL,
	`previous_status` text,
	`next_status` text NOT NULL,
	`event_source` text DEFAULT 'human' NOT NULL,
	`notes` text,
	`reviewed_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`case_id`) REFERENCES `cannibalization_cases`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`snapshot_id`) REFERENCES `cannibalization_case_snapshots`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`reviewer_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `cannibalization_case_reviews_case_idx` ON `cannibalization_case_reviews` (`case_id`,`reviewed_at`);--> statement-breakpoint
CREATE INDEX `cannibalization_case_reviews_project_idx` ON `cannibalization_case_reviews` (`project_id`,`reviewed_at`);--> statement-breakpoint
CREATE INDEX `cannibalization_case_reviews_snapshot_idx` ON `cannibalization_case_reviews` (`snapshot_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `cannibalization_case_reviews_one_system_reopen_idx` ON `cannibalization_case_reviews` (`case_id`,`snapshot_id`) WHERE "cannibalization_case_reviews"."event_source" = 'system_reopen' AND "cannibalization_case_reviews"."snapshot_id" IS NOT NULL;--> statement-breakpoint
CREATE TABLE `cannibalization_case_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`case_id` text NOT NULL,
	`date_range` text NOT NULL,
	`window_start` text NOT NULL,
	`window_end` text NOT NULL,
	`classification` text NOT NULL,
	`severity` text NOT NULL,
	`confidence_level` text NOT NULL,
	`confidence_score` integer NOT NULL,
	`is_hypothesis` integer NOT NULL,
	`data_source` text NOT NULL,
	`gsc_total_clicks` integer,
	`gsc_total_impressions` integer,
	`url_count` integer NOT NULL,
	`primary_url_share` real,
	`secondary_url_share` real,
	`rank_tracking_switch_count` integer NOT NULL,
	`rank_tracking_snapshot_count` integer NOT NULL,
	`rank_tracking_latest_url` text,
	`rank_tracking_latest_position` integer,
	`latest_rank_signal_at` text,
	`recommendation` text NOT NULL,
	`evaluated_at` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`case_id`) REFERENCES `cannibalization_cases`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cannibalization_case_snapshots_window_idx` ON `cannibalization_case_snapshots` (`case_id`,`date_range`,`window_start`,`window_end`);--> statement-breakpoint
CREATE INDEX `cannibalization_case_snapshots_project_window_idx` ON `cannibalization_case_snapshots` (`project_id`,`window_end`,`date_range`);--> statement-breakpoint
CREATE INDEX `cannibalization_case_snapshots_case_window_idx` ON `cannibalization_case_snapshots` (`case_id`,`window_end`);--> statement-breakpoint
CREATE TABLE `cannibalization_case_urls` (
	`id` text PRIMARY KEY NOT NULL,
	`case_id` text NOT NULL,
	`url` text NOT NULL,
	`normalized_url` text NOT NULL,
	`page_role` text NOT NULL,
	`is_primary` integer DEFAULT false NOT NULL,
	`is_active_in_latest` integer DEFAULT true NOT NULL,
	`latest_gsc_clicks` integer,
	`latest_gsc_impressions` integer,
	`latest_gsc_position` real,
	`latest_impression_share` real,
	`latest_rank_position` integer,
	`latest_rank_appearances` integer,
	`first_seen_at` text NOT NULL,
	`last_seen_at` text NOT NULL,
	FOREIGN KEY (`case_id`) REFERENCES `cannibalization_cases`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cannibalization_case_urls_case_url_idx` ON `cannibalization_case_urls` (`case_id`,`url`);--> statement-breakpoint
CREATE INDEX `cannibalization_case_urls_case_idx` ON `cannibalization_case_urls` (`case_id`);--> statement-breakpoint
CREATE TABLE `cannibalization_cases` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`case_key` text NOT NULL,
	`config_id` text,
	`query` text NOT NULL,
	`normalized_query` text NOT NULL,
	`domain` text NOT NULL,
	`location_code` integer NOT NULL,
	`location_name` text,
	`language_code` text NOT NULL,
	`country_code_alpha3` text,
	`device` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`latest_classification` text NOT NULL,
	`latest_severity` text NOT NULL,
	`latest_confidence_score` integer NOT NULL,
	`latest_is_hypothesis` integer NOT NULL,
	`primary_url` text,
	`responsible` text,
	`suggested_action` text,
	`latest_human_decision` text,
	`last_reviewed_at` text,
	`resolved_at` text,
	`last_resolved_window_end` text,
	`last_reopened_at` text,
	`reopened_count` integer DEFAULT 0 NOT NULL,
	`first_detected_at` text NOT NULL,
	`last_evaluated_at` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`config_id`) REFERENCES `rank_tracking_configs`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cannibalization_cases_project_key_idx` ON `cannibalization_cases` (`project_id`,`case_key`);--> statement-breakpoint
CREATE INDEX `cannibalization_cases_project_status_idx` ON `cannibalization_cases` (`project_id`,`status`);--> statement-breakpoint
CREATE INDEX `cannibalization_cases_config_idx` ON `cannibalization_cases` (`config_id`);--> statement-breakpoint
CREATE TABLE `cannibalization_snapshot_urls` (
	`id` text PRIMARY KEY NOT NULL,
	`snapshot_id` text NOT NULL,
	`url` text NOT NULL,
	`normalized_url` text NOT NULL,
	`page_role` text NOT NULL,
	`gsc_clicks` integer,
	`gsc_impressions` integer,
	`gsc_position` real,
	`impression_share` real,
	`rank_position` integer,
	`rank_appearances` integer,
	`is_latest_winner` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`snapshot_id`) REFERENCES `cannibalization_case_snapshots`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cannibalization_snapshot_urls_snapshot_url_idx` ON `cannibalization_snapshot_urls` (`snapshot_id`,`url`);--> statement-breakpoint
CREATE INDEX `cannibalization_snapshot_urls_snapshot_idx` ON `cannibalization_snapshot_urls` (`snapshot_id`);