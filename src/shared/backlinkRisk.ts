/**
 * Classificação de risco de backlinks por domínio de origem. Funções puras:
 * o score de spam (DataForSEO) ausente é "desconhecido", nunca zero, e nada
 * aqui rejeita ou desavalia links automaticamente; o resultado é só uma lista
 * para revisão humana.
 */

export const BACKLINK_RISK_HIGH_THRESHOLD = 60;
export const BACKLINK_RISK_MODERATE_THRESHOLD = 40;

export type BacklinkRiskLevel = "high" | "moderate" | "low" | "unknown";

export type BacklinkRiskReason =
  | "high_spam_score"
  | "moderate_spam_score"
  | "suspicious_term"
  | "repeated_anchor";

type BacklinkRiskDomainInput = {
  domain: string | null;
  spamScore: number | null;
  backlinks: number | null;
};

type BacklinkRiskLinkInput = {
  domainFrom: string | null;
  anchor: string | null;
  spamScore: number | null;
};

type BacklinkRiskReviewItem = {
  domain: string;
  level: BacklinkRiskLevel;
  spamScore: number | null;
  backlinks: number | null;
  reasons: BacklinkRiskReason[];
  /** Âncoras que dispararam um motivo, para o revisor conferir. */
  anchors: string[];
};

type BacklinkRiskReport = {
  /** Domínios com score conhecido por faixa; "unknown" não tem score. */
  levelCounts: Record<BacklinkRiskLevel, number>;
  coverage: {
    domainsTotal: number;
    domainsWithScore: number;
    linksTotal: number;
    linksWithScore: number;
  };
  /** % de domínios com score conhecido na faixa baixa; null sem nenhum score. */
  healthPercent: number | null;
  reviewList: BacklinkRiskReviewItem[];
};

const SUSPICIOUS_TERMS = [
  "casino",
  "cassino",
  "viagra",
  "porn",
  "xxx",
  "bet",
  "poker",
  "loan",
  "payday",
  "escort",
  "replica",
  "pharma",
];

const MIN_LINKS_FOR_REPEATED_ANCHOR = 3;

export function classifySpamScore(score: number | null): BacklinkRiskLevel {
  if (score == null) return "unknown";
  if (score >= BACKLINK_RISK_HIGH_THRESHOLD) return "high";
  if (score >= BACKLINK_RISK_MODERATE_THRESHOLD) return "moderate";
  return "low";
}

function hasSuspiciousTerm(text: string): boolean {
  const tokens = text.toLowerCase().split(/[^a-z0-9]+/);
  return tokens.some((token) => SUSPICIOUS_TERMS.includes(token));
}

function normalizeDomain(domain: string | null): string | null {
  const value = domain?.trim().toLowerCase();
  return value ? value : null;
}

export function buildBacklinkRiskReport(input: {
  domains: BacklinkRiskDomainInput[];
  links: BacklinkRiskLinkInput[];
}): BacklinkRiskReport {
  const levelCounts: Record<BacklinkRiskLevel, number> = {
    high: 0,
    moderate: 0,
    low: 0,
    unknown: 0,
  };

  // Âncoras por domínio de origem (normalizadas), para detectar repetição e termos.
  const anchorsByDomain = new Map<string, Map<string, number>>();
  for (const link of input.links) {
    const domain = normalizeDomain(link.domainFrom);
    const anchor = link.anchor?.trim().toLowerCase();
    if (!domain || !anchor) continue;
    const counts = anchorsByDomain.get(domain) ?? new Map<string, number>();
    counts.set(anchor, (counts.get(anchor) ?? 0) + 1);
    anchorsByDomain.set(domain, counts);
  }

  const reviewList: BacklinkRiskReviewItem[] = [];
  let domainsWithScore = 0;
  for (const row of input.domains) {
    const domain = normalizeDomain(row.domain);
    if (!domain) continue;
    const level = classifySpamScore(row.spamScore);
    levelCounts[level] += 1;
    if (level !== "unknown") domainsWithScore += 1;

    const reasons: BacklinkRiskReason[] = [];
    const anchors = new Set<string>();
    if (level === "high") reasons.push("high_spam_score");
    if (level === "moderate") reasons.push("moderate_spam_score");

    const anchorCounts = anchorsByDomain.get(domain);
    const suspiciousAnchors = [...(anchorCounts?.keys() ?? [])].filter(
      hasSuspiciousTerm,
    );
    if (hasSuspiciousTerm(domain) || suspiciousAnchors.length > 0) {
      reasons.push("suspicious_term");
      for (const anchor of suspiciousAnchors) anchors.add(anchor);
    }
    for (const [anchor, count] of anchorCounts ?? []) {
      if (count >= MIN_LINKS_FOR_REPEATED_ANCHOR) {
        if (!reasons.includes("repeated_anchor"))
          reasons.push("repeated_anchor");
        anchors.add(anchor);
      }
    }

    if (reasons.length > 0) {
      reviewList.push({
        domain,
        level,
        spamScore: row.spamScore,
        backlinks: row.backlinks,
        reasons,
        anchors: [...anchors].slice(0, 5),
      });
    }
  }

  reviewList.sort(
    (a, b) =>
      b.reasons.length - a.reasons.length ||
      (b.spamScore ?? -1) - (a.spamScore ?? -1),
  );

  return {
    levelCounts,
    coverage: {
      domainsTotal: input.domains.length,
      domainsWithScore,
      linksTotal: input.links.length,
      linksWithScore: input.links.filter((link) => link.spamScore != null)
        .length,
    },
    healthPercent:
      domainsWithScore === 0
        ? null
        : Math.round((levelCounts.low / domainsWithScore) * 100),
    reviewList,
  };
}
