CREATE TABLE `project_non_commercial_paths` (
	`project_id` text NOT NULL,
	`path_prefix` text NOT NULL,
	`created_at` text DEFAULT (current_timestamp) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `project_non_commercial_paths_project_prefix_idx` ON `project_non_commercial_paths` (`project_id`,`path_prefix`);