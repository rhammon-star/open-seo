CREATE TABLE `audit_page_links` (
	`audit_id` text NOT NULL,
	`source_page_id` text NOT NULL,
	`target_url` text NOT NULL,
	`anchor` text,
	PRIMARY KEY(`source_page_id`, `target_url`),
	FOREIGN KEY (`audit_id`) REFERENCES `audits`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`source_page_id`) REFERENCES `audit_pages`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `audit_page_links_audit_target_idx` ON `audit_page_links` (`audit_id`,`target_url`);