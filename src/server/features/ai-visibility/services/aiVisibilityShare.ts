import { groupByProp, sort } from "remeda";
import type {
  AiEngine,
  AiShare,
  AiShareBrand,
  AiShareGroup,
} from "@/shared/ai-visibility";
import { AI_ENGINE_LABELS } from "@/shared/ai-visibility";
import type { AiShareInput } from "@/types/schemas/ai-visibility";
import {
  getShareObservations,
  listTrendRuns,
} from "../repositories/aiVisibilityTrendRepository";

const DAY_MS = 86_400_000;

type ShareRow = Awaited<ReturnType<typeof getShareObservations>>[number];
interface Answer {
  status: "answered" | "no_answer" | "failed";
  engine: AiEngine;
  topic: string;
  locationCode: number;
  languageCode: string;
  /** Brand domain to its result; a domain counts once per answer. */
  brands: Map<
    string,
    { name: string; own: boolean; mentioned: boolean; cited: boolean }
  >;
}

const percent = (part: number, total: number) =>
  total ? Math.round((part / total) * 1000) / 10 : null;

/** Folds the per-brand rows of each observation into one answer. */
function toAnswers(
  rows: ShareRow[],
  run: { locationCode: number; languageCode: string },
) {
  const answers = new Map<string, Answer>();
  for (const row of rows) {
    // Prompts that name the brand would always mention it.
    if (row.branded) continue;
    let answer = answers.get(row.observationId);
    if (!answer) {
      answer = {
        status:
          row.status !== "completed"
            ? "failed"
            : row.hasAnswer
              ? "answered"
              : "no_answer",
        engine: row.engine,
        topic: row.topic,
        locationCode: run.locationCode,
        languageCode: run.languageCode,
        brands: new Map(),
      };
      answers.set(row.observationId, answer);
    }
    if (!row.brandDomain || row.brandName === null) continue;
    const domain = row.brandDomain.toLowerCase();
    const seen = answer.brands.get(domain);
    answer.brands.set(domain, {
      name: row.brandName,
      own: !!row.own,
      mentioned: !!seen?.mentioned || !!row.mentioned,
      cited: !!seen?.cited || !!row.cited,
    });
  }
  return [...answers.values()];
}

function tally(
  answers: Answer[],
  group: Omit<
    AiShareGroup,
    | "answers"
    | "noAnswer"
    | "failed"
    | "totalMentions"
    | "totalCitations"
    | "brands"
  >,
): AiShareGroup {
  const brands = new Map<
    string,
    Omit<AiShareBrand, `${string}Rate` | `${string}Share`>
  >();
  let answered = 0;
  let noAnswer = 0;
  let failed = 0;
  for (const answer of answers) {
    if (answer.status === "failed") failed++;
    else if (answer.status === "no_answer") noAnswer++;
    else answered++;
    for (const [domain, brand] of answer.brands) {
      const entry = brands.get(domain) ?? {
        name: brand.name,
        domain,
        own: brand.own,
        mentions: 0,
        citations: 0,
      };
      // Errors and empty answers never count as absence or presence.
      if (answer.status === "answered") {
        if (brand.mentioned) entry.mentions++;
        if (brand.cited) entry.citations++;
      }
      brands.set(domain, entry);
    }
  }
  const list = [...brands.values()];
  const totalMentions = list.reduce((sum, b) => sum + b.mentions, 0);
  const totalCitations = list.reduce((sum, b) => sum + b.citations, 0);
  return {
    ...group,
    answers: answered,
    noAnswer,
    failed,
    totalMentions,
    totalCitations,
    brands: sort(
      list.map((brand) => ({
        ...brand,
        presenceRate: percent(brand.mentions, answered),
        citationRate: percent(brand.citations, answered),
        mentionShare: percent(brand.mentions, totalMentions),
        citationShare: percent(brand.citations, totalCitations),
      })),
      (a, b) =>
        b.mentions - a.mentions ||
        b.citations - a.citations ||
        Number(b.own) - Number(a.own) ||
        a.domain.localeCompare(b.domain),
    ),
  };
}

const blank = {
  engine: null,
  topic: null,
  locationCode: null,
  languageCode: null,
};

function groupOf(answer: Answer, groupBy: AiShareInput["groupBy"]) {
  if (groupBy === "engine")
    return {
      ...blank,
      key: answer.engine,
      label: AI_ENGINE_LABELS[answer.engine],
      engine: answer.engine,
    };
  if (groupBy === "topic")
    return {
      ...blank,
      key: answer.topic,
      label: answer.topic,
      topic: answer.topic,
    };
  const key = `${answer.locationCode}|${answer.languageCode}`;
  return {
    ...blank,
    key,
    label: `${answer.locationCode} · ${answer.languageCode}`,
    locationCode: answer.locationCode,
    languageCode: answer.languageCode,
  };
}

/**
 * Presence and relative share of the own brand and tracked competitors in
 * neutral answers from finished runs of the latest `days`, split by engine,
 * topic or market.
 */
export async function loadAiShare(input: AiShareInput): Promise<AiShare> {
  const end = Date.now();
  const start = new Date(end - input.days * DAY_MS).toISOString();
  const runs = await listTrendRuns(input.projectId, start);
  const rowsByRun = groupByProp(
    await getShareObservations(runs.map((run) => run.id)),
    "runId",
  );
  const all: Answer[] = [];
  const points = runs.map((run) => {
    const answers = toAnswers(rowsByRun[run.id] ?? [], run);
    all.push(...answers);
    const counted = tally(answers, { ...blank, key: run.id, label: run.id });
    const own = counted.brands.find((brand) => brand.own);
    return {
      runId: run.id,
      createdAt: run.createdAt,
      answers: counted.answers,
      failed: counted.failed,
      presenceRate: own?.presenceRate ?? null,
      mentionShare: own?.mentionShare ?? null,
    };
  });
  const groups = new Map<
    string,
    { group: ReturnType<typeof groupOf>; answers: Answer[] }
  >();
  for (const answer of all) {
    const group = groupOf(answer, input.groupBy);
    const entry = groups.get(group.key) ?? { group, answers: [] };
    entry.answers.push(answer);
    groups.set(group.key, entry);
  }
  return {
    days: input.days,
    groupBy: input.groupBy,
    start,
    end: new Date(end).toISOString(),
    total: tally(all, { ...blank, key: "all", label: "Todos" }),
    groups: sort(
      [...groups.values()].map(({ group, answers }) => tally(answers, group)),
      (a, b) => b.answers - a.answers || a.label.localeCompare(b.label),
    ),
    runs: points,
  };
}
