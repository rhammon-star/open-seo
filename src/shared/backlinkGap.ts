/**
 * Backlink gap: domínios de origem que linkam para rivais e não aparecem na
 * amostra própria. Funções puras; o risco reaproveita a classificação e os
 * sinais de backlinkRisk (score ausente é "desconhecido", nunca zero).
 */
import { sort } from "remeda";
import {
  buildBacklinkRiskReport,
  classifySpamScore,
  type BacklinkRiskLevel,
  type BacklinkRiskReason,
} from "@/shared/backlinkRisk";

export type GapDomainRow = {
  domain: string | null;
  backlinks: number | null;
  spamScore: number | null;
};

export type GapSite = { target: string; rows: GapDomainRow[] };

export type BacklinkGapItem = {
  domain: string;
  /** Rivais que linkam, com o número de links de cada um. */
  rivals: { target: string; backlinks: number | null }[];
  coverage: number;
  totalBacklinks: number;
  spamScore: number | null;
  risk: BacklinkRiskLevel;
  riskReasons: BacklinkRiskReason[];
};

/** Minúsculas, sem esquema, caminho, porta nem "www.", para deduplicar por origem. */
export function normalizeGapDomain(value: string | null): string | null {
  const host = value
    ?.trim()
    .toLowerCase()
    .replace(/^[a-z][a-z\d+.-]*:\/\//, "")
    .split(/[/?#]/)[0]
    ?.replace(/:\d+$/, "")
    .replace(/\.+$/, "")
    .replace(/^www\./, "");
  return host ? host : null;
}

/**
 * Extrai alvos de rivais informados pelo usuário, deduplicando por domínio
 * normalizado e removendo o próprio alvo do projeto quando coincidir.
 */
export function parseRivalTargets(raw: string, ownTarget?: string): string[] {
  const ownDomain = normalizeGapDomain(ownTarget ?? null);
  const seen = new Set<string>();
  const targets: string[] = [];

  for (const part of raw.split(/[\s,;]+/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = normalizeGapDomain(trimmed) ?? trimmed.toLowerCase();
    if ((ownDomain && key === ownDomain) || seen.has(key)) continue;
    seen.add(key);
    targets.push(trimmed);
  }

  return targets;
}

function mergeSpamScore(
  current: number | null,
  incoming: number | null,
): number | null {
  if (incoming == null) return current;
  return current == null ? incoming : Math.max(current, incoming);
}

export function buildBacklinkGap(input: {
  own: GapSite;
  rivals: GapSite[];
}): BacklinkGapItem[] {
  const ownDomains = new Set<string>();
  for (const row of input.own.rows) {
    const domain = normalizeGapDomain(row.domain);
    if (domain) ownDomains.add(domain);
  }

  const byDomain = new Map<string, BacklinkGapItem>();
  for (const rival of input.rivals) {
    const seen = new Set<string>();
    for (const row of rival.rows) {
      const domain = normalizeGapDomain(row.domain);
      if (!domain || ownDomains.has(domain)) continue;

      const existing = byDomain.get(domain);
      if (seen.has(domain)) {
        // Origem já contada neste rival: mantém o pior score sem duplicar cobertura/links.
        if (existing && row.spamScore != null) {
          existing.spamScore = mergeSpamScore(
            existing.spamScore,
            row.spamScore,
          );
          existing.risk = classifySpamScore(existing.spamScore);
        }
        continue;
      }

      seen.add(domain);
      const item: BacklinkGapItem = existing ?? {
        domain,
        rivals: [],
        coverage: 0,
        totalBacklinks: 0,
        spamScore: null,
        risk: "unknown",
        riskReasons: [],
      };
      item.rivals.push({ target: rival.target, backlinks: row.backlinks });
      item.coverage += 1;
      item.totalBacklinks += row.backlinks ?? 0;
      item.spamScore = mergeSpamScore(item.spamScore, row.spamScore);
      item.risk = classifySpamScore(item.spamScore);
      byDomain.set(domain, item);
    }
  }

  const items = [...byDomain.values()];
  // Incorpora sinais de risco de 029 (score moderado/alto e termos suspeitos no domínio).
  const riskReport = buildBacklinkRiskReport({
    domains: items.map((item) => ({
      domain: item.domain,
      spamScore: item.spamScore,
      backlinks: item.totalBacklinks,
    })),
    links: [],
  });
  const reasonsByDomain = new Map(
    riskReport.reviewList.map((entry) => [entry.domain, entry.reasons]),
  );
  for (const item of items) {
    item.riskReasons = reasonsByDomain.get(item.domain) ?? [];
  }

  return sort(
    items,
    (a, b) =>
      b.coverage - a.coverage ||
      b.totalBacklinks - a.totalBacklinks ||
      a.domain.localeCompare(b.domain),
  );
}
