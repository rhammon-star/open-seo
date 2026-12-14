import { beforeEach, describe, expect, it, vi } from "vitest";
import { AiVisibilityRepository as repo } from "../repositories/AiVisibilityRepository";
import { KeywordResearchRepository } from "@/server/features/keywords/repositories/KeywordResearchRepository";
import { sourceFromTagName } from "@/shared/topicResearch";
import { configuration } from "./aiVisibilityTestFixtures";
import {
  loadAiOpportunities,
  planAiOpportunity,
} from "./aiVisibilityOpportunities";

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
type Answer = { prompt: number; failed?: boolean; cited?: string[] };

/** One run of prompts 0 and 1 (topic "Tools") and 2 (topic "Pricing"). */
async function seedRun(answers: Answer[]) {
  const createdAt = new Date().toISOString();
  const config = configuration({ engines: ["chatgpt"], prompts: [] });
  const prompts = ["Best SEO tools?", "Top rank trackers?", "SEO pricing?"].map(
    (text, index) => ({
      id: `prompt-${index}`,
      trackerId: config.tracker.id,
      topic: index < 2 ? "Tools" : "Pricing",
      text,
      paused: false,
      archived: false,
      createdAt,
    }),
  );
  await repo.saveConfiguration({ ...config, prompts });
  const observations = answers.map((answer, index) => ({
    id: `obs-${index}`,
    runId: "run",
    promptId: `prompt-${answer.prompt}`,
    // A failed answer goes to another engine: one answer per prompt and engine.
    engine: answer.failed ? ("gemini" as const) : ("chatgpt" as const),
    branded: false,
  }));
  await repo.createRun(
    {
      id: "run",
      trackerId: config.tracker.id,
      projectId,
      trigger: "baseline",
      status: "completed",
      locationCode: 2840,
      languageCode: "en",
      createdAt,
    },
    observations,
  );
  for (const [index, answer] of answers.entries()) {
    const id = `obs-${index}`;
    const cited = answer.cited ?? [];
    await repo.persistAnswer({
      observationId: id,
      values: answer.failed
        ? { status: "failed", error: "timeout" }
        : { status: "completed", answerMarkdown: "x" },
      sources: answer.failed
        ? []
        : cited.map((url, position) => ({
            id: crypto.randomUUID(),
            observationId: id,
            url,
            domain: new URL(url).hostname,
            title: null,
            position,
          })),
      matches: answer.failed
        ? []
        : brands.map((brand) => ({
            id: crypto.randomUUID(),
            observationId: id,
            ...brand,
            mentioned: false,
            cited: cited.some((url) => url.includes(brand.domain)),
            firstMention: null,
          })),
    });
  }
}

beforeEach(() => testDb.seedProject());

describe("AI citation opportunities", () => {
  it("lists prompts citing competitors without your pages, with the topic's own page as target", async () => {
    await seedRun([
      // Gap: competitor cited twice in one answer counts once.
      {
        prompt: 0,
        cited: ["https://ahrefs.com/tools", "https://ahrefs.com/tools"],
      },
      // Same topic cites your page: target to update, not a gap.
      {
        prompt: 1,
        cited: ["https://openseo.so/rank", "https://ahrefs.com/rank"],
      },
      // Gap in a topic with no page of yours: create.
      { prompt: 2, cited: ["https://www.ahrefs.com/pricing"] },
      { prompt: 2, failed: true },
    ]);
    const result = await loadAiOpportunities({ projectId, days: 28 });
    expect(result.answered).toBe(3);
    // Topics tie on prompts and answers, so they sort by name.
    expect(result.rows).toMatchObject([
      {
        promptText: "SEO pricing?",
        answered: 1,
        targetUrl: null,
        action: "create",
      },
      {
        promptText: "Best SEO tools?",
        answers: 1,
        answered: 1,
        engines: ["chatgpt"],
        sources: [
          { url: "https://ahrefs.com/tools", brand: "Ahrefs", answers: 1 },
        ],
        targetUrl: "https://openseo.so/rank",
        action: "update",
        evidence: [{ observationId: "obs-0", engine: "chatgpt" }],
        plannedTopic: null,
      },
    ]);
  });

  it("takes a prompt to planning once", async () => {
    await seedRun([{ prompt: 2, cited: ["https://ahrefs.com/pricing"] }]);
    const first = await planAiOpportunity({ projectId, promptId: "prompt-2" });
    const again = await planAiOpportunity({ projectId, promptId: "prompt-2" });
    expect(first).toMatchObject({
      keyword: "seo pricing?",
      alreadySaved: false,
    });
    expect(again).toEqual({ ...first, alreadySaved: true });
    const result = await loadAiOpportunities({ projectId, days: 28 });
    expect(result.rows[0]?.plannedTopic).toEqual({
      savedKeywordId: first.savedKeywordId,
      keyword: "seo pricing?",
    });
    const saved = await KeywordResearchRepository.listSavedKeywordsByProject({
      projectId,
      page: 1,
      pageSize: 10,
      sort: "createdAt",
      order: "desc",
    });
    expect(
      saved.rows[0]?.tags.map((tag) => sourceFromTagName(tag.name)),
    ).toContain("ai_citation");
  });
});
