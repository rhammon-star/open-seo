import { describe, expect, it, vi } from "vitest";
import type { AiShare, AiShareGroup } from "@/shared/ai-visibility";
import type { AiCitationOpportunities } from "@/types/schemas/ai-visibility";
import { buildAiOpportunitiesCsv, buildAiShareCsv } from "./aiVisibilityCsv";

// shared.tsx pulls in server functions that need the Workers runtime.
vi.mock("./shared", () => ({ aiEngineLabelPt: (engine: string) => engine }));

const group: AiShareGroup = {
  key: "all",
  label: "Todos",
  engine: null,
  topic: null,
  locationCode: null,
  languageCode: null,
  answers: 10,
  noAnswer: 1,
  failed: 2,
  totalMentions: 6,
  totalCitations: 3,
  brands: [
    {
      name: "=Rival",
      domain: "rival.com",
      own: false,
      mentions: 4,
      citations: 1,
      presenceRate: 40,
      citationRate: 10,
      mentionShare: 66.67,
      citationShare: 33.33,
    },
  ],
};

describe("buildAiShareCsv", () => {
  it("separates mentions from citations with explicit units and neutralizes formulas", () => {
    const share: AiShare = {
      days: 28,
      groupBy: "engine",
      start: "2026-11-15",
      end: "2026-12-13",
      total: group,
      groups: [group],
      runs: [],
    };
    const [header, row] = buildAiShareCsv(share).split("\n");
    expect(header).toContain('"Menções (respostas)"');
    expect(header).toContain('"Citações (respostas)"');
    expect(header).toContain('"Participação em menções (%)"');
    expect(header).toContain('"Participação em citações (%)"');
    expect(row).toBe(
      '"Todos","Todos","\'=Rival","Não","10","4","40","66.67","1","10","33.33","1","2","2026-11-15","2026-12-13"',
    );
  });
});

describe("buildAiOpportunitiesCsv", () => {
  it("writes one row per cited page and neutralizes formulas", () => {
    const data: AiCitationOpportunities = {
      days: 28,
      start: "2026-11-15",
      end: "2026-12-13",
      answered: 8,
      topics: [],
      rows: [
        {
          promptId: "p1",
          promptText: "+melhor jaleco",
          topic: "jalecos",
          answers: 3,
          answered: 8,
          engines: ["chatgpt"],
          sources: [
            {
              url: "https://rival.com/a",
              domain: "rival.com",
              title: null,
              brand: "Rival",
              answers: 2,
            },
          ],
          targetUrl: null,
          action: "create",
          evidence: [],
          plannedTopic: null,
        },
      ],
    };
    const lines = buildAiOpportunitiesCsv(data).split("\n");
    expect(lines[0]).toContain('"Respostas que citam concorrente (respostas)"');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toMatch(/^"'\+melhor jaleco","jalecos",/);
  });
});
