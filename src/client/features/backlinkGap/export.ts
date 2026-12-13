import type { CsvValue } from "@/client/lib/csv";
import type { BacklinkGapItem } from "@/shared/backlinkGap";
import type {
  BacklinkRiskLevel,
  BacklinkRiskReason,
} from "@/shared/backlinkRisk";

export const BACKLINK_GAP_RISK_LABELS: Record<BacklinkRiskLevel, string> = {
  high: "Alto",
  moderate: "Moderado",
  low: "Baixo",
  unknown: "Desconhecido",
};

export const BACKLINK_GAP_RISK_REASON_LABELS: Record<
  BacklinkRiskReason,
  string
> = {
  high_spam_score: "Spam score alto",
  moderate_spam_score: "Spam score moderado",
  suspicious_term: "Termo suspeito no domínio",
  repeated_anchor: "Âncora repetida",
};

const HEADERS = [
  "Domínio",
  "Rivais que linkam",
  "Cobertura",
  "Links",
  "Spam score",
  "Risco",
  "Sinais de risco",
];

export function buildBacklinkGapExport(items: BacklinkGapItem[]): {
  headers: string[];
  rows: CsvValue[][];
} {
  return {
    headers: HEADERS,
    rows: items.map((item) => [
      item.domain,
      item.rivals
        .map((rival) =>
          rival.backlinks != null
            ? `${rival.target} (${rival.backlinks})`
            : rival.target,
        )
        .join(", "),
      item.coverage,
      item.totalBacklinks,
      item.spamScore,
      BACKLINK_GAP_RISK_LABELS[item.risk],
      item.riskReasons
        .map((reason) => BACKLINK_GAP_RISK_REASON_LABELS[reason])
        .join(", "),
    ]),
  };
}
