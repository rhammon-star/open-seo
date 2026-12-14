import { beforeEach, describe, expect, it, vi } from "vitest";
import { AiVisibilityRepository as repo } from "../repositories/AiVisibilityRepository";
import { configuration } from "./aiVisibilityTestFixtures";
import { loadAiShare } from "./aiVisibilityShare";

const { testDb } = await vi.hoisted(async () => {
  const { createAiVisibilityTestDb } = await import("../aiVisibilityTestDb");
  return { testDb: await createAiVisibilityTestDb() };
});
vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
vi.mock("@/db", () => ({ db: testDb.db }));
vi.mock("@/db/runBatch", () => ({ runBatch: testDb.runBatch }));

const projectId = "project";
const brands = [
  { name: "OpenSEO", domain: "openseo.so", own: true },
  { name: "Ahrefs", domain: "ahrefs.com", own: false },
];
type Answer = { failed?: boolean; mentioned?: string[]; cited?: string[] };

async function seedRun(answers: Answer[]) {
  const createdAt = new Date().toISOString();
  const config = configuration({ engines: ["chatgpt"], prompts: [] });
  const prompts = answers.map((_, index) => ({
    id: `prompt-${index}`,
    trackerId: config.tracker.id,
    topic: "General",
    text: `Question ${index}?`,
    paused: false,
    archived: false,
    createdAt,
  }));
  await repo.saveConfiguration({ ...config, prompts });
  const runId = "run";
  await repo.createRun(
    {
      id: runId,
      trackerId: config.tracker.id,
      projectId,
      trigger: "baseline",
      status: "completed",
      locationCode: 2076,
      languageCode: "pt",
      createdAt,
    },
    prompts.map((prompt) => ({
      id: `${runId}:${prompt.id}`,
      runId,
      promptId: prompt.id,
      engine: "chatgpt",
      branded: false,
    })),
  );
  for (const [index, answer] of answers.entries()) {
    const id = `${runId}:prompt-${index}`;
    await repo.persistAnswer({
      observationId: id,
      values: answer.failed
        ? { status: "failed", error: "timeout" }
        : { status: "completed", answerMarkdown: "x" },
      sources: [],
      matches: answer.failed
        ? []
        : brands.map((brand) => ({
            id: crypto.randomUUID(),
            observationId: id,
            ...brand,
            mentioned: !!answer.mentioned?.includes(brand.name),
            cited: !!answer.cited?.includes(brand.name),
            firstMention: null,
          })),
    });
  }
}

beforeEach(() => testDb.seedProject());

describe("AI visibility share", () => {
  it("rates brands over answered collections, keeps citations apart and excludes failures", async () => {
    await seedRun([
      { mentioned: ["OpenSEO", "Ahrefs"], cited: ["Ahrefs"] },
      { mentioned: ["Ahrefs"] },
      { mentioned: [] },
      { failed: true },
    ]);
    const share = await loadAiShare({ projectId, days: 28, groupBy: "engine" });
    expect(share.total).toMatchObject({
      answers: 3,
      failed: 1,
      totalMentions: 3,
      totalCitations: 1,
    });
    expect(share.total.brands).toMatchObject([
      {
        domain: "ahrefs.com",
        mentions: 2,
        presenceRate: 66.7,
        mentionShare: 66.7,
        citationShare: 100,
      },
      {
        domain: "openseo.so",
        mentions: 1,
        presenceRate: 33.3,
        mentionShare: 33.3,
        citations: 0,
      },
    ]);
    expect(share.runs).toMatchObject([
      { answers: 3, failed: 1, presenceRate: 33.3, mentionShare: 33.3 },
    ]);
  });

  it("labels market groups with country and language names", async () => {
    await seedRun([{ mentioned: ["OpenSEO"] }]);
    const share = await loadAiShare({ projectId, days: 28, groupBy: "market" });
    expect(share.groups[0]?.label).toBe("Brazil · Portuguese");
  });
});
