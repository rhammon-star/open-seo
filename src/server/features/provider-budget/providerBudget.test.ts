import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readFileSync } from "node:fs";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/server/lib/errors";
import { withProviderBudget } from "./providerBudget";

const state = vi.hoisted(() => ({
  database: null as DatabaseSync | null,
  env: {} as Record<string, string>,
}));
vi.mock("cloudflare:workers", () => ({ env: {} }));
vi.mock("@/server/lib/runtime-env", () => ({
  getOptionalEnvValue: async (name: string) => state.env[name],
}));
vi.mock("@/db", () => ({
  db: drizzle(async (query, params, method) => {
    if (!state.database) throw new Error("Database not initialized");
    const statement = state.database.prepare(query);
    const values = params.map((value: unknown): SQLInputValue => {
      if (typeof value === "string" || typeof value === "number") return value;
      throw new Error("Unexpected SQL parameter");
    });
    if (method === "run") {
      statement.run(...values);
      return { rows: [] };
    }
    return { rows: statement.all(...values).map((row) => Object.values(row)) };
  }),
}));

const DAY1 = new Date("2026-12-13T23:59:00Z");
const DAY2 = new Date("2026-12-14T00:01:00Z");
const spend = async () => ({ costUsd: 0.4 });

function used(period: string): number {
  const row = state.database
    ?.prepare(
      "SELECT used_micros FROM provider_budget_usage WHERE provider = 'dataforseo' AND period = ?",
    )
    .get(period);
  return Number(row?.used_micros ?? 0) / 1_000_000;
}

/** One DataForSEO-like call: estimate 0.4, real cost 0.1. */
function call(now: Date, execute = async () => ({ costUsd: 0.1 })) {
  return withProviderBudget(
    "dataforseo",
    0.4,
    execute,
    {
      ofResult: (result) => result.costUsd,
      ofFailure: (error) => (error instanceof AppError ? 0 : null),
    },
    now,
  );
}

beforeEach(() => {
  state.database?.close();
  state.database = new DatabaseSync(":memory:");
  state.database.exec(
    readFileSync("drizzle/sqlite/0071_naive_impossible_man.sql", "utf8"),
  );
  state.env = {
    DATAFORSEO_BUDGET_DAILY_USD: "1",
    DATAFORSEO_BUDGET_MONTHLY_USD: "15",
  };
});

describe("withProviderBudget", () => {
  it("runs uncapped when no limit is configured", async () => {
    state.env = {};
    await expect(call(DAY1)).resolves.toEqual({ costUsd: 0.1 });
    expect(used("day:2026-12-13")).toBe(0);
  });

  it("settles each period to the real cost", async () => {
    await call(DAY1);
    expect(used("day:2026-12-13")).toBeCloseTo(0.1);
    expect(used("month:2026-12")).toBeCloseTo(0.1);
  });

  it("refuses concurrent calls whose estimates no longer fit, before running them", async () => {
    const execute = vi.fn(async () => ({ costUsd: 0.4 }));
    const results = await Promise.allSettled([
      call(DAY1, execute),
      call(DAY1, execute),
      call(DAY1, execute),
    ]);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    expect(execute).toHaveBeenCalledTimes(2);
    expect(used("day:2026-12-13")).toBeCloseTo(0.8);
  });

  it("names the exhausted limit and leaves the other period untouched", async () => {
    state.env.DATAFORSEO_BUDGET_MONTHLY_USD = "0.3";
    await expect(call(DAY1)).rejects.toThrow("DATAFORSEO_BUDGET_MONTHLY_USD");
    expect(used("day:2026-12-13")).toBe(0);
  });

  it("keeps the estimate on an uncertain failure and releases it on a known unbilled one", async () => {
    await expect(
      call(DAY1, async () => {
        throw new Error("timeout");
      }),
    ).rejects.toThrow("timeout");
    expect(used("day:2026-12-13")).toBeCloseTo(0.4);

    await expect(
      call(DAY1, async () => {
        throw new AppError("DATAFORSEO_AUTH_FAILED");
      }),
    ).rejects.toThrow();
    expect(used("day:2026-12-13")).toBeCloseTo(0.4);
  });

  it("blocks retries once the daily cap is spent and opens again on the next UTC day", async () => {
    await call(DAY1, spend);
    await call(DAY1, spend);
    await expect(call(DAY1, spend)).rejects.toBeInstanceOf(AppError);
    await expect(call(DAY2, spend)).resolves.toEqual({ costUsd: 0.4 });
    expect(used("day:2026-12-14")).toBeCloseTo(0.4);
    expect(used("month:2026-12")).toBeCloseTo(1.2);
  });
});
