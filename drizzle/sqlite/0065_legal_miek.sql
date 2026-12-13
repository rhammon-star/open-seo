CREATE TABLE `ranking_alert_deliveries` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`project_id` text NOT NULL,
	`frequency` text NOT NULL,
	`period_key` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`attempt` integer DEFAULT 0 NOT NULL,
	`rank_check_run_id` text,
	`provider_message_id` text,
	`error_message` text,
	`sent_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`rank_check_run_id`) REFERENCES `rank_check_runs`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ranking_alert_deliveries_period_idx` ON `ranking_alert_deliveries` (`user_id`,`project_id`,`period_key`,`frequency`);--> statement-breakpoint
CREATE INDEX `ranking_alert_deliveries_project_idx` ON `ranking_alert_deliveries` (`project_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `ranking_alert_deliveries_run_idx` ON `ranking_alert_deliveries` (`rank_check_run_id`);--> statement-breakpoint
CREATE TABLE `ranking_alert_subscriptions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`project_id` text NOT NULL,
	`enabled` integer DEFAULT false NOT NULL,
	`frequency` text DEFAULT 'daily' NOT NULL,
	`timezone` text DEFAULT 'America/Sao_Paulo' NOT NULL,
	`send_hour` integer DEFAULT 8 NOT NULL,
	`weekly_day` integer DEFAULT 1 NOT NULL,
	`min_position_change` integer DEFAULT 3 NOT NULL,
	`cancelled_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ranking_alert_subscriptions_user_project_idx` ON `ranking_alert_subscriptions` (`user_id`,`project_id`);--> statement-breakpoint
CREATE INDEX `ranking_alert_subscriptions_project_idx` ON `ranking_alert_subscriptions` (`project_id`,`enabled`);