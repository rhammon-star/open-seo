import { parse } from "tldts";
import type {
  KeywordGapCategory,
  KeywordGapCellStatus,
  KeywordGapDevice,
  KeywordGapFilter,
  KeywordGapSampleStatus,
  KeywordGapSource,
} from "@/types/schemas/keywordGap";

export const GAP_CATEGORY_LABELS: Record<KeywordGapCategory, string> = {
  missing: "Ausentes",
  weak: "Fracos (≥5 pos.)",
  shared: "Compartilhados",
  exclusive: "Exclusivos",
};

export const GAP_FILTER_LABELS: Record<KeywordGapFilter, string> = {
  all: "Todas as lacunas",
  missing: "Ausentes",
  weak: "Fracos (≥5 pos.)",
  shared: "Compartilhados",
  exclusive: "Exclusivos",
};

export const GAP_DEVICE_LABELS: Record<KeywordGapDevice, string> = {
  all: "Todos os dispositivos",
  desktop: "Desktop",
  mobile: "Mobile",
};

export const GAP_SOURCE_LABELS: Record<KeywordGapSource, string> = {
  dataforseo_ranked_keywords: "DataForSEO",
  gsc: "GSC",
  rank_tracking: "Rank-tracking",
};

export const GAP_SAMPLE_STATUS_LABELS: Record<KeywordGapSampleStatus, string> =
  {
    complete: "Amostra completa",
    partial: "Amostra incompleta",
    none: "Sem coleta",
  };

export const GAP_CELL_STATUS_LABELS: Record<KeywordGapCellStatus, string> = {
  ranked: "Ranqueando",
  proven_absent: "Ausência comprovada",
  incomplete_sample: "Amostra incompleta",
};

export function normalizeGapDomain(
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

export function normalizeGapKeyword(keyword: string): string {
  return keyword
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}
