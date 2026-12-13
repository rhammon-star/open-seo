import { bigint, pgTable, primaryKey, text } from "drizzle-orm/pg-core";

export const providerBudgetUsage = pgTable(
  "provider_budget_usage",
  {
    provider: text("provider").notNull(),
    period: text("period").notNull(),
    usedMicros: bigint("used_micros", { mode: "number" }).notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.provider, table.period] })],
);
