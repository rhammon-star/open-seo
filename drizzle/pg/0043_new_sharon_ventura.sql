CREATE TABLE "ranking_alert_deliveries" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"project_id" text NOT NULL,
	"frequency" text NOT NULL,
	"period_key" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempt" integer DEFAULT 0 NOT NULL,
	"rank_check_run_id" text,
	"provider_message_id" text,
	"error_message" text,
	"sent_at" text,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ranking_alert_subscriptions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"project_id" text NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"frequency" text DEFAULT 'daily' NOT NULL,
	"timezone" text DEFAULT 'America/Sao_Paulo' NOT NULL,
	"send_hour" integer DEFAULT 8 NOT NULL,
	"weekly_day" integer DEFAULT 1 NOT NULL,
	"min_position_change" integer DEFAULT 3 NOT NULL,
	"cancelled_at" text,
	"created_at" text NOT NULL,
	"updated_at" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ranking_alert_deliveries" ADD CONSTRAINT "ranking_alert_deliveries_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ranking_alert_deliveries" ADD CONSTRAINT "ranking_alert_deliveries_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ranking_alert_deliveries" ADD CONSTRAINT "ranking_alert_deliveries_rank_check_run_id_rank_check_runs_id_fk" FOREIGN KEY ("rank_check_run_id") REFERENCES "public"."rank_check_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ranking_alert_subscriptions" ADD CONSTRAINT "ranking_alert_subscriptions_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ranking_alert_subscriptions" ADD CONSTRAINT "ranking_alert_subscriptions_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ranking_alert_deliveries_period_idx" ON "ranking_alert_deliveries" USING btree ("user_id","project_id","period_key","frequency");--> statement-breakpoint
CREATE INDEX "ranking_alert_deliveries_project_idx" ON "ranking_alert_deliveries" USING btree ("project_id","created_at");--> statement-breakpoint
CREATE INDEX "ranking_alert_deliveries_run_idx" ON "ranking_alert_deliveries" USING btree ("rank_check_run_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ranking_alert_subscriptions_user_project_idx" ON "ranking_alert_subscriptions" USING btree ("user_id","project_id");--> statement-breakpoint
CREATE INDEX "ranking_alert_subscriptions_project_idx" ON "ranking_alert_subscriptions" USING btree ("project_id","enabled");