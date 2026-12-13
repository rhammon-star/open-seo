import {
  integer,
  primaryKey,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

// Self-hosted spend ledger: one row per provider and period ("day:2026-12-13",
// "month:2026-12"), holding reserved + settled spend in micro-USD.
export const providerBudgetUsage = sqliteTable(
  "provider_budget_usage",
  {
    provider: text("provider").notNull(),
    period: text("period").notNull(),
    usedMicros: integer("used_micros").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.provider, table.period] })],
);
