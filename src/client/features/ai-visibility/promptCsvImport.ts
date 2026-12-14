import Papa from "papaparse";

/** Matches the server: a tracker keeps at most this many unarchived prompts. */
export const TRACKER_PROMPT_LIMIT = 100;
const MAX_TOPIC_LENGTH = 100;
const MAX_PROMPT_LENGTH = 2000;

export type ImportedPrompt = { text: string; topic: string };
export type PromptCsvImport = {
  prompts: ImportedPrompt[];
  skipped: { empty: number; tooLong: number; duplicate: number; overLimit: number };
};

const normalize = (text: string) =>
  text.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");

/**
 * Reads a "Tema;Pergunta" CSV (`;` or `,`, header row first) into prompts.
 * Prompts already tracked or repeated in the file are skipped, and only
 * `room` prompts are kept so the tracker stays within its limit.
 */
export function parsePromptCsv(
  csv: string,
  { existing, room }: { existing: readonly string[]; room: number },
): PromptCsvImport {
  const firstLine = csv.split(/\r\n|\n|\r/, 1)[0] ?? "";
  const delimiter = firstLine.includes(";") ? ";" : ",";
  const rows = Papa.parse<string[]>(csv.replace(/^﻿/, ""), {
    delimiter,
    skipEmptyLines: "greedy",
  }).data.slice(1);
  const seen = new Set(existing.map(normalize));
  const skipped = { empty: 0, tooLong: 0, duplicate: 0, overLimit: 0 };
  const prompts: ImportedPrompt[] = [];
  for (const [rawTopic = "", rawText = ""] of rows) {
    const topic = rawTopic.trim();
    const text = rawText.trim();
    if (!topic || !text) skipped.empty++;
    else if (topic.length > MAX_TOPIC_LENGTH || text.length > MAX_PROMPT_LENGTH)
      skipped.tooLong++;
    else if (seen.has(normalize(text))) skipped.duplicate++;
    else if (prompts.length >= room) skipped.overLimit++;
    else {
      seen.add(normalize(text));
      prompts.push({ text, topic });
    }
  }
  return { prompts, skipped };
}
