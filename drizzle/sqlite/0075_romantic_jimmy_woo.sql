CREATE TABLE `action_plan_item_urls` (
	`item_id` text NOT NULL,
	`url` text NOT NULL,
	`role` text NOT NULL,
	`label` text,
	FOREIGN KEY (`item_id`) REFERENCES `action_plan_items`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `action_plan_item_urls_item_url_idx` ON `action_plan_item_urls` (`item_id`,`url`);--> statement-breakpoint
CREATE TABLE `action_plan_items` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`key` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`action` text NOT NULL,
	`target_url` text,
	`term` text,
	`evidence` text NOT NULL,
	`position` real,
	`impressions` integer,
	`clicks` integer,
	`ctr` real,
	`score` integer NOT NULL,
	`status` text DEFAULT 'todo' NOT NULL,
	`queued_ref` text,
	`last_seen_at` text NOT NULL,
	`status_changed_at` text,
	`done_at` text,
	`baseline_position` real,
	`baseline_ctr` real,
	`baseline_clicks` integer,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `action_plan_items_project_key_idx` ON `action_plan_items` (`project_id`,`key`);--> statement-breakpoint
CREATE INDEX `action_plan_items_project_status_idx` ON `action_plan_items` (`project_id`,`status`);