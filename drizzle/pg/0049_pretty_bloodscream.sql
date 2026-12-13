CREATE TABLE "provider_budget_usage" (
	"provider" text NOT NULL,
	"period" text NOT NULL,
	"used_micros" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "provider_budget_usage_provider_period_pk" PRIMARY KEY("provider","period")
);
