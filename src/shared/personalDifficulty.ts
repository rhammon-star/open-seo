import { getDomain, parse } from "tldts";
import type {
  PersonalDifficultyConfidenceLevel,
  PersonalDifficultyFactorKey,
} from "@/types/schemas/personalDifficulty";

export const PERSONAL_DIFFICULTY_WEIGHTS: Record<
  PersonalDifficultyFactorKey,
  number
> = {
  current_position: 0.35,
  relative_backlink_strength: 0.35,
  topical_relevance: 0.3,
};

export const PERSONAL_DIFFICULTY_FACTOR_LABELS: Record<
  PersonalDifficultyFactorKey,
  string
> = {
  current_position: "Posição atual",
  relative_backlink_strength: "Força relativa de backlinks (vs. top 10)",
  topical_relevance: "Relevância temática (vs. top 10)",
};

export const PERSONAL_DIFFICULTY_CONFIDENCE_LABELS: Record<
  PersonalDifficultyConfidenceLevel,
  string
> = {
  high: "Alta",
  medium: "Média",
  low: "Baixa",
};

const STOPWORDS = new Set([
  "para",
  "com",
  "sem",
  "por",
  "que",
  "dos",
  "das",
  "uma",
  "uns",
  "umas",
  "the",
  "and",
  "for",
  "with",
]);

export function normalizeDomainInput(
  raw: string | null | undefined,
): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  const withoutProtocol =
    trimmed.replace(/^https?:\/\//, "").split("/")[0] ?? "";
  const parsed = parse(withoutProtocol);
  const host = (parsed.hostname ?? withoutProtocol).replace(/^www\./, "");
  return host.length > 0 && host.includes(".") ? host : null;
}

export function domainsMatch(
  left: string | null | undefined,
  right: string | null | undefined,
): boolean {
  const normLeft = normalizeDomainInput(left);
  const normRight = normalizeDomainInput(right);
  if (!normLeft || !normRight) return false;
  if (normLeft === normRight) return true;
  const rootLeft = getDomain(normLeft);
  const rootRight = getDomain(normRight);
  return Boolean(rootLeft && rootRight && rootLeft === rootRight);
}

export function tokenizeTopicText(text: string): string[] {
  const normalized = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s/-]+/g, " ");

  const tokens = normalized
    .split(/[\s/-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t));

  return [...new Set(tokens)];
}
