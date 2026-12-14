import { sort } from "remeda";
import { topicKey } from "@/shared/topicResearch";

/** Accent- and case-free words with a simple plural removed. */
function intentWords(text: string): string[] {
  return topicKey(text)
    .split(" ")
    .filter(Boolean)
    .map((word) =>
      word.length > 3 ? word.replace(/(oes|aes|ns|es|s)$/, "") : word,
    );
}

/**
 * Key that ignores plural, accents, case and word order, so "jalecos brancos"
 * and "jaleco branco" share one search intent.
 */
export function intentKey(text: string): string {
  return sort(intentWords(text), (a, b) => a.localeCompare(b)).join(" ");
}

/** True when every word of the term's intent appears in the text. */
export function intentCovers(text: string, term: string): boolean {
  const words = new Set(intentWords(text));
  const termWords = intentWords(term);
  return termWords.length > 0 && termWords.every((word) => words.has(word));
}
