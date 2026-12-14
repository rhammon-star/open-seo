import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReportService } from "@/server/features/reports/services/ReportService";
import { AiVisibilityRepository as repo } from "../repositories/AiVisibilityRepository";
import {
  generateAiRunReport,
  generateAiVisibilityReport,
} from "./aiVisibilityReport";
import { configuration } from "./aiVisibilityTestFixtures";

const { testDb } = await vi.hoisted(async () => {
  const { createAiVisibilityTestDb } = await import("../aiVisibilityTestDb");
  return { testDb: await createAiVisibilityTestDb() };
});
vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
vi.mock("@/db", () => ({ db: testDb.db }));
vi.mock("@/db/runBatch", () => ({ runBatch: testDb.runBatch }));

const PROJECTS = 100;
const PERIODS = [7, 28, 90] as const;
const projectIds = Array.from({ length: PROJECTS }, (_, i) => `p-${i}`);

/** A project with one finished run: one answer naming the brand, one failed. */
async function seedProject(projectId: string) {
  const createdAt = new Date(Date.now() - 86_400_000).toISOString();
  const config = configuration(
    { engines: ["chatgpt"], prompts: [] },
    projectId,
  );
  const prompts = ["Best SEO tools?", "Top rank trackers?"].map((text, i) => ({
    id: `${projectId}:prompt-${i}`,
    trackerId: config.tracker.id,
    topic: "Tools",
    text,
    paused: false,
    archived: false,
    createdAt,
  }));
  await repo.saveConfiguration({ ...config, prompts });
  const runId = `${projectId}:run`;
  await repo.createRun(
    {
      id: runId,
      trackerId: config.tracker.id,
      projectId,
      trigger: "scheduled",
      status: "completed",
      locationCode: 2076,
      languageCode: "pt",
      createdAt,
    },
    prompts.map((prompt) => ({
      id: `${prompt.id}:obs`,
      runId,
      promptId: prompt.id,
      engine: "chatgpt",
      branded: false,
    })),
  );
  await repo.persistAnswer({
    observationId: `${prompts[0]?.id}:obs`,
    values: { status: "completed", answerMarkdown: "Open<SEO> wins" },
    sources: [],
    matches: [
      {
        id: crypto.randomUUID(),
        observationId: `${prompts[0]?.id}:obs`,
        // Brand names come from user settings; the report must escape them.
        name: "Open<SEO>",
        domain: "openseo.so",
        own: true,
        mentioned: true,
        cited: false,
        firstMention: 0,
      },
    ],
  });
  await repo.persistAnswer({
    observationId: `${prompts[1]?.id}:obs`,
    values: { status: "failed", error: "timeout" },
    sources: [],
    matches: [],
  });
}

const generate = (projectId: string, days: (typeof PERIODS)[number]) =>
  generateAiVisibilityReport({
    projectId,
    days,
    organizationId: "organization",
    userId: "user",
  });

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-13T10:00:00Z") });
  await testDb.seedProject();
  await testDb.client.executeMultiple(
    projectIds
      .map(
        (id) =>
          `INSERT INTO projects (id, organization_id, name, domain) VALUES ('${id}', 'organization', '${id}', 'openseo.so');`,
      )
      .join("\n"),
  );
  for (const projectId of projectIds) await seedProject(projectId);
  // Any provider call (DataForSEO, OpenRouter) goes through fetch.
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("AI visibility reports from saved answers", () => {
  it("generates 300 reports in a day, resumes failures without duplicates and calls no provider", async () => {
    const save = ReportService.saveReport;
    const failOnce = new Set(projectIds.slice(0, 10));
    vi.spyOn(ReportService, "saveReport").mockImplementation((params) => {
      if (
        params.title.includes(" 28 dias ") &&
        failOnce.delete(params.projectId)
      )
        return Promise.reject(new Error("D1 overloaded"));
      return save(params);
    });
    const jobs = projectIds.flatMap((projectId) =>
      PERIODS.map((days) => ({ projectId, days })),
    );
    const runAll = async () => {
      const outcomes = [];
      // Batches of 10 at a time, like a daily queue draining per project.
      for (let i = 0; i < jobs.length; i += 10)
        outcomes.push(
          ...(await Promise.allSettled(
            jobs
              .slice(i, i + 10)
              .map((job) => generate(job.projectId, job.days)),
          )),
        );
      return outcomes;
    };

    const first = await runAll();
    expect(first.filter((o) => o.status === "rejected")).toHaveLength(10);

    // Resuming reruns every job: failed ones are created, the rest updated.
    const second = await runAll();
    const created = second.flatMap((o) =>
      o.status === "fulfilled" && o.value.created ? [o.value] : [],
    );
    expect(second.every((o) => o.status === "fulfilled")).toBe(true);
    expect(created).toHaveLength(10);
    const count = await testDb.client.execute(
      "SELECT count(*) AS total FROM reports",
    );
    expect(count.rows[0]?.total).toBe(300);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("escapes brand names and excludes failures from rates", async () => {
    const saved = await generate("p-0", 28);
    const html = (await ReportService.getReportWithHtml("p-0", saved.reportId))
      ?.html;
    expect(html).toContain("1 respostas concluídas, 0 sem resposta e 1 falhas");
    expect(html).toContain("Open&lt;SEO&gt; (você)</td><td>1/1");
    expect(html).not.toContain("Open<SEO>");
  });

  it("refuses a project with no saved answers", async () => {
    await expect(generate("project", 28)).rejects.toThrow(
      "Não há respostas salvas",
    );
  });

  it("refreshes one automatic 28-day report per day when a run ends", async () => {
    const first = await generateAiRunReport("p-0:run", "organization");
    const again = await generateAiRunReport("p-0:run", "organization");
    expect(first?.created).toBe(true);
    expect(again).toMatchObject({ created: false, reportId: first?.reportId });
    const rows = await testDb.client.execute(
      "SELECT title, created_by, created_by_user_id FROM reports",
    );
    expect(rows.rows).toEqual([
      expect.objectContaining({
        title: "Visibilidade em IA · 28 dias · 2026-12-13",
        created_by: "OpenSEO (automático)",
        created_by_user_id: "system",
      }),
    ]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("skips the automatic report when the run has no completed answer", async () => {
    await testDb.client.execute(
      "UPDATE ai_observations SET status = 'failed' WHERE run_id = 'p-0:run'",
    );
    expect(await generateAiRunReport("p-0:run", "organization")).toBeNull();
  });
});
