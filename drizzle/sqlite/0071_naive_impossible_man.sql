CREATE TABLE `provider_budget_usage` (
	`provider` text NOT NULL,
	`period` text NOT NULL,
	`used_micros` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`provider`, `period`)
);
