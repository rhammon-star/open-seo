ALTER TABLE `action_plan_items` ADD `number` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE `action_plan_items` SET `number` = (
  SELECT COUNT(*) FROM `action_plan_items` AS `other`
  WHERE `other`.`project_id` = `action_plan_items`.`project_id`
    AND (`other`.`created_at` < `action_plan_items`.`created_at`
      OR (`other`.`created_at` = `action_plan_items`.`created_at` AND `other`.`id` <= `action_plan_items`.`id`))
);--> statement-breakpoint
CREATE UNIQUE INDEX `action_plan_items_project_number_idx` ON `action_plan_items` (`project_id`,`number`);
