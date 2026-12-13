CREATE TABLE `editorial_calendar_items` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`saved_keyword_id` text NOT NULL,
	`scheduled_date` text NOT NULL,
	`status` text NOT NULL,
	`assignee_user_id` text,
	`target_url` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`saved_keyword_id`) REFERENCES `saved_keywords`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `editorial_calendar_items_saved_keyword_idx` ON `editorial_calendar_items` (`saved_keyword_id`);--> statement-breakpoint
CREATE INDEX `editorial_calendar_items_project_date_idx` ON `editorial_calendar_items` (`project_id`,`scheduled_date`);