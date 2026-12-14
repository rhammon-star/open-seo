import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AiVisibilityRepository as aiRepo } from "@/server/features/ai-visibility/repositories/AiVisibilityRepository";
import { projectAiConfiguration } from "@/server/features/ai-visibility/services/aiVisibilityConfiguration";
import { setNonCommercialPaths } from "@/server/features/projects/services/nonCommercialPaths";
import { GscService } from "@/server/features/gsc/services/GscService";
import type { GscSearchAnalyticsRow } from "@/server/lib/gscClient";
import { GscNotConnectedError } from "@/server/lib/gscErrors";
import { Top10ActionsService } from "./top10ActionsService";

const { testDb } = await vi.hoisted(async () => {
  const { createAiVisibilityTestDb } =
    await import("@/server/features/ai-visibility/aiVisibilityTestDb");
  return { testDb: await createAiVisibilityTestDb() };
});
vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
vi.mock("@/db", () => ({ db: testDb.db }));
vi.mock("@/db/runBatch", () => ({ runBatch: testDb.runBatch }));
vi.mock("@/server/features/gsc/services/GscService", () => ({
  GscService: { getPerformance: vi.fn() },
}));

const gscRow = (
  query: string,
  page: string,
  position: number,
  impressions: number,
): GscSearchAnalyticsRow => ({
  keys: [query, page],
  clicks: 2,
  impressions,
  ctr: 0.01,
  position,
});

/** Rank Tracker config in a project with checks a week apart. */
async function seedRanks(
  projectId: string,
  checks: { keyword: string; date: string; position: number | null }[],
) {
  const config = `${projectId}-config`;
  await testDb.client.execute(
    `INSERT INTO rank_tracking_configs (id, project_id, domain, location_code, language_code, serp_depth)
      VALUES ('${config}', '${projectId}', 'jaleca.com.br', 2076, 'pt', 20)`,
  );
  for (const check of checks) {
    // One check run per date, as the tracker records it.
    const runId = `${config}-${check.date}`;
    await testDb.client.execute(
      `INSERT OR IGNORE INTO rank_check_runs (id, config_id, project_id, status)
        VALUES ('${runId}', '${config}', '${projectId}', 'completed')`,
    );
    await testDb.client.execute({
      sql: `INSERT INTO rank_snapshots (run_id, tracking_keyword_id, keyword, device, position, url, checked_at)
        VALUES (?, ?, ?, 'mobile', ?, ?, ?)`,
      args: [
        runId,
        check.keyword,
        check.keyword,
        check.position,
        "https://jaleca.com.br/jalecos",
        `${check.date} 09:00:00`,
      ],
    });
  }
}

/** An AI tracker in Brazil whose one answer cites only a competitor. */
async function seedAiGap() {
  const createdAt = "2026-12-10T10:00:00.000Z";
  const { rows: config } = projectAiConfiguration({
    previous: null,
    projectId: "project",
    projectMarket: { locationCode: 2076, languageCode: "pt" },
    patch: { engines: ["chatgpt"], prompts: [] },
    now: createdAt,
  });
  const prompt = {
    id: "prompt",
    trackerId: config.tracker.id,
    topic: "Jalecos",
    text: "Onde comprar jaleco branco?",
    paused: false,
    archived: false,
    createdAt,
  };
  await aiRepo.saveConfiguration({ ...config, prompts: [prompt] });
  await aiRepo.createRun(
    {
      id: "run",
      trackerId: config.tracker.id,
      projectId: "project",
      trigger: "scheduled",
      status: "completed",
      locationCode: 2076,
      languageCode: "pt",
      createdAt,
    },
    [
      {
        id: "obs",
        runId: "run",
        promptId: "prompt",
        engine: "chatgpt",
        branded: false,
      },
    ],
  );
  await aiRepo.persistAnswer({
    observationId: "obs",
    values: { status: "completed", answerMarkdown: "x" },
    sources: [
      {
        id: "s",
        observationId: "obs",
        url: "https://rival.com.br/jaleco",
        domain: "rival.com.br",
        title: null,
        position: 0,
      },
    ],
    matches: [
      { name: "Jaleca", domain: "jaleca.com.br", own: true, cited: false },
      { name: "Rival", domain: "rival.com.br", own: false, cited: true },
    ].map((brand) => ({
      id: crypto.randomUUID(),
      observationId: "obs",
      ...brand,
      mentioned: brand.cited,
      firstMention: null,
    })),
  });
}

const load = () =>
  Top10ActionsService.getWeeklyActions({ projectId: "project" });

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-13T12:00:00Z") });
  await testDb.seedProject();
  await testDb.client.execute(
    "INSERT INTO projects (id, organization_id, name, domain) VALUES ('other', 'organization', 'Other', 'other.com')",
  );
  vi.mocked(GscService.getPerformance).mockRejectedValue(
    new GscNotConnectedError("project"),
  );
});

afterEach(() => {
  vi.useRealTimers();
});

describe("weekly Top 10 actions", () => {
  it("merges one intent across sources, reports Top 10 moves and AI gaps, and ignores other projects", async () => {
    await seedRanks("project", [
      { keyword: "jaleco feminino branco", date: "2026-12-12", position: 14 },
      { keyword: "jaleco feminino branco", date: "2026-12-04", position: 9 },
      { keyword: "jaleco preto", date: "2026-12-12", position: 8 },
      { keyword: "jaleco preto", date: "2026-12-04", position: 15 },
    ]);
    await seedRanks("other", [
      { keyword: "scrub azul", date: "2026-12-12", position: 12 },
    ]);
    await seedAiGap();
    vi.mocked(GscService.getPerformance).mockImplementation((input) =>
      Promise.resolve({
        siteUrl: "sc-domain:jaleca.com.br",
        connectedBy: null,
        request: { startDate: "", endDate: "" },
        // Only the current period has rows.
        rows:
          input.endDate === "2026-12-10"
            ? [
                gscRow(
                  "Jalecos Femininos Brancos",
                  "https://jaleca.com.br/jalecos",
                  13.5,
                  200,
                ),
              ]
            : [],
      }),
    );

    const weekly = await load();
    const actions = weekly.groups.flatMap((group) => group.actions);
    expect(actions).toHaveLength(2);
    expect(actions.find((a) => a.kind === "reach_top10")).toMatchObject({
      sources: ["gsc", "rank_tracker"],
      query: "Jalecos Femininos Brancos",
      url: "https://jaleca.com.br/jalecos",
      commercial: true,
      measure: { at28: "2027-01-10", at56: "2027-02-07" },
    });
    expect(actions.find((a) => a.kind === "earn_ai_citation")).toMatchObject({
      prompt: { text: "Onde comprar jaleco branco?" },
      url: null,
    });
    expect(weekly.gains).toMatchObject([{ query: "jaleco preto", after: 8 }]);
    expect(weekly.losses).toMatchObject([
      { query: "jaleco feminino branco", before: 9, after: 14 },
    ]);
    expect(weekly.citedSources).toMatchObject([
      { url: "https://rival.com.br/jaleco", brand: "Rival", answers: 1 },
    ]);
    expect(JSON.stringify(weekly)).not.toContain("scrub azul");
  });

  it("flags missing Search Console and AI data and still uses the Rank Tracker", async () => {
    await seedRanks("project", [
      { keyword: "jaleco preto", date: "2026-12-12", position: 12 },
    ]);
    const weekly = await load();
    expect(weekly.data).toEqual({
      gsc: "not_connected",
      rankTracker: "ready",
      ai: "none",
    });
    expect(weekly.notes.join(" ")).toContain("Search Console não conectado");
    expect(weekly.groups[0]?.actions).toMatchObject([
      { sources: ["rank_tracker"], query: "jaleco preto" },
    ]);
  });

  it("keeps at most five actions per page", async () => {
    vi.mocked(GscService.getPerformance).mockResolvedValue({
      siteUrl: "sc-domain:jaleca.com.br",
      connectedBy: null,
      request: { startDate: "", endDate: "" },
      rows: ["a", "b", "c", "d", "e", "f", "g"].map((term, i) =>
        gscRow(`jaleco ${term}`, "https://jaleca.com.br/x", 11 + i, 100),
      ),
    });
    const weekly = await load();
    expect(weekly.groups[0]?.actions).toHaveLength(5);
    expect(weekly.groups[0]?.actions[0]?.query).toBe("jaleco a");
  });

  it("never treats pages under the project's non-commercial paths as commercial", async () => {
    const saved = await setNonCommercialPaths("project", [
      "https://jaleca.com.br/CID",
      "/cid-*/",
    ]);
    expect(saved).toEqual(["/cid-*/", "/cid/"]);
    vi.mocked(GscService.getPerformance).mockResolvedValue({
      siteUrl: "sc-domain:jaleca.com.br",
      connectedBy: null,
      request: { startDate: "", endDate: "" },
      rows: [
        gscRow("cid 10 m76", "https://jaleca.com.br/cid-10/m76", 12, 100),
        gscRow("cid 09 x", "https://jaleca.com.br/cid-09/x", 12, 100),
        gscRow(
          "jaleco feminino branco",
          "https://jaleca.com.br/cidade/jaleco-fortaleza",
          12,
          100,
        ),
      ],
    });
    const actions = (await load()).groups.flatMap((group) => group.actions);
    const commercial = (query: string) =>
      actions.find((a) => a.query === query)?.commercial;
    expect(commercial("cid 10 m76")).toBe(false);
    expect(commercial("cid 09 x")).toBe(false);
    expect(commercial("jaleco feminino branco")).toBe(true);
    const noCid = actions.find((a) => a.query === "cid 10 m76");
    const cidade = actions.find((a) => a.query === "jaleco feminino branco");
    // Same position, demand and page: the only difference is the 15 points.
    expect((cidade?.priority ?? 0) - (noCid?.priority ?? 0)).toBe(15);
  });
});
