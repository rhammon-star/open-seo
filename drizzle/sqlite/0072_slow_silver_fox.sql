CREATE TABLE `opportunity_recommendation_months` (
	`project_id` text NOT NULL,
	`month` text NOT NULL,
	`days` integer NOT NULL,
	`period_start` text NOT NULL,
	`period_end` text NOT NULL,
	`duplicates` integer NOT NULL,
	`without_evidence` integer NOT NULL,
	`generated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	PRIMARY KEY(`project_id`, `month`),
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `opportunity_recommendations` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`month` text NOT NULL,
	`key` text NOT NULL,
	`kind` text NOT NULL,
	`term` text NOT NULL,
	`url` text,
	`gap` text NOT NULL,
	`clicks` integer,
	`position` real,
	`ai_answers` integer NOT NULL,
	`ai_citations` integer NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`seen_at` text,
	`status_changed_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `opportunity_recommendations_project_key_idx` ON `opportunity_recommendations` (`project_id`,`key`);--> statement-breakpoint
CREATE INDEX `opportunity_recommendations_project_month_idx` ON `opportunity_recommendations` (`project_id`,`month`);