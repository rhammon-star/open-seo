import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readFileSync } from "node:fs";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import { beforeEach, expect, it, vi } from "vitest";
import { openRouterBudgetFetch } from "./openrouterBudgetFetch";

const state = vi.hoisted(() => ({
  database: null as DatabaseSync | null,
  env: {} as Record<string, string>,
}));
vi.mock("cloudflare:workers", () => ({ env: {} }));
vi.mock("@/server/lib/runtime-env", () => ({
  getOptionalEnvValue: async (name: string) => state.env[name],
  isHostedServerAuthMode: async () => false,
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

const URL = "https://openrouter.ai/api/v1/chat/completions";

function usedToday(): number {
  const period = `day:${new Date().toISOString().slice(0, 10)}`;
  const row = state.database
    ?.prepare(
      "SELECT used_micros FROM provider_budget_usage WHERE provider = 'openrouter' AND period = ?",
    )
    .get(period);
  return Number(row?.used_micros ?? 0) / 1_000_000;
}

/** Calls the fetch, reads the body like the SDK does, and lets the settle land. */
async function call() {
  const response = await openRouterBudgetFetch(URL, { method: "POST" });
  await response.text();
  await vi.waitFor(() => expect(usedToday()).not.toBe(0.25));
  return response;
}

beforeEach(() => {
  state.database?.close();
  state.database = new DatabaseSync(":memory:");
  state.database.exec(
    readFileSync("drizzle/sqlite/0071_naive_impossible_man.sql", "utf8"),
  );
  state.env = { OPENROUTER_BUDGET_DAILY_USD: "1" };
});

it("settles the hold to the cost the response reports", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
    Response.json({ usage: { cost: 0.0123 } }),
  );
  const response = await call();
  expect(response.status).toBe(200);
  expect(usedToday()).toBe(0.0123);
});

it("settles a streamed response from its final usage chunk", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
    new Response(
      'data: {"choices":[]}\n\ndata: {"usage":{"cost":0.02}}\n\ndata: [DONE]\n\n',
      { headers: { "content-type": "text/event-stream" } },
    ),
  );
  await call();
  expect(usedToday()).toBe(0.02);
});

it("charges nothing for a request OpenRouter refused", async () => {
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
    Response.json({ error: { message: "bad" } }, { status: 400 }),
  );
  const response = await call();
  expect(response.status).toBe(400);
  expect(usedToday()).toBe(0);
});

it("refuses with RATE_LIMITED before sending once the cap is spent", async () => {
  state.env = { OPENROUTER_BUDGET_DAILY_USD: "0.1" };
  const fetchMock = vi.spyOn(globalThis, "fetch");
  await expect(openRouterBudgetFetch(URL)).rejects.toMatchObject({
    code: "RATE_LIMITED",
  });
  expect(fetchMock).not.toHaveBeenCalled();
});

it("runs uncapped without budget variables", async () => {
  state.env = {};
  vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
    Response.json({ usage: { cost: 5 } }),
  );
  const response = await openRouterBudgetFetch(URL);
  expect(response.status).toBe(200);
  expect(usedToday()).toBe(0);
});
