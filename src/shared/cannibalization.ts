import {
  formatLocationLabel,
  getIsoCountryCode,
  LOCATION_OPTIONS,
} from "@/shared/keyword-locations";
import {
  CANNIBALIZATION_LOOKBACK_DAYS,
  type CannibalizationCaseStatus,
  type CannibalizationCaseTrend,
  type CannibalizationClassification,
  type CannibalizationConfidenceLevel,
  type CannibalizationDateRange,
  type CannibalizationDevice,
  type CannibalizationEvidenceAxis,
  type CannibalizationHumanDecision,
  type CannibalizationInterventionType,
  type CannibalizationMarket,
  type CannibalizationPageRole,
  type CannibalizationSeverity,
} from "@/types/schemas/cannibalization";

export const CLASSIFICATION_LABELS: Record<
  CannibalizationClassification,
  string
> = {
  probable_conflict: "Conflito provável",
  legitimate_variant: "Variante legítima",
  duplication: "Duplicação",
  inconclusive: "Inconclusivo",
};

export const CLASSIFICATION_DESCRIPTIONS: Record<
  CannibalizationClassification,
  string
> = {
  probable_conflict:
    "URLs substitutas competem pela mesma intenção com divisão de impressões e/ou alternância na SERP.",
  legitimate_variant:
    "Variações úteis (como cores, tamanhos ou sub-intenções complementares) sem indício suficiente de conflito.",
  duplication:
    "Mesma página ou conteúdo espelhado aparecendo com URLs distintas (barra final, parâmetros, protocolo ou clone).",
  inconclusive:
    "Evidência ainda insuficiente para confirmar conflito, duplicação ou variante legítima.",
};

export const CONFIDENCE_LABELS: Record<CannibalizationConfidenceLevel, string> =
  {
    high: "Alta",
    medium: "Média",
    low: "Baixa",
  };

export const PAGE_ROLE_LABELS: Record<CannibalizationPageRole, string> = {
  category: "Categoria / listagem",
  product: "Produto",
  variant: "Variante (cor/tamanho)",
  informational: "Conteúdo informacional",
  homepage: "Página inicial",
  other: "Página comercial / outra",
};

export const AXIS_LABELS: Record<CannibalizationEvidenceAxis, string> = {
  intent: "Intenção",
  alternation: "Alternância",
  impressions: "Divisão de impressões",
  data_coverage: "Cobertura de dados",
};

export const DEVICE_LABELS: Record<CannibalizationDevice, string> = {
  desktop: "Desktop",
  mobile: "Mobile",
  all: "Todos os dispositivos",
};

export const SEVERITY_LABELS: Record<CannibalizationSeverity, string> = {
  high: "Alta",
  medium: "Média",
  low: "Baixa",
};

export const CANNIBALIZATION_DATE_RANGE_LABELS: Record<
  CannibalizationDateRange,
  string
> = {
  last_7_days: "Últimos 7 dias",
  last_28_days: "Últimos 28 dias",
  last_3_months: "Últimos 3 meses (90d)",
};

const DATE_RANGE_LOOKBACK_DAYS: Record<CannibalizationDateRange, number> = {
  last_7_days: 7,
  last_28_days: 28,
  last_3_months: CANNIBALIZATION_LOOKBACK_DAYS,
};

export function getCannibalizationLookbackDays(
  dateRange: CannibalizationDateRange,
): number {
  return DATE_RANGE_LOOKBACK_DAYS[dateRange];
}

export function deriveCannibalizationSeverity(input: {
  classification: CannibalizationClassification;
  isHypothesis: boolean;
  confidenceLevel: CannibalizationConfidenceLevel;
  secondaryUrlShare: number | null;
  switchCount: number;
}): CannibalizationSeverity {
  if (input.classification === "probable_conflict") {
    if (
      (!input.isHypothesis &&
        (input.confidenceLevel === "high" ||
          (input.secondaryUrlShare ?? 0) >= 0.3 ||
          input.switchCount >= 2)) ||
      (input.isHypothesis && input.switchCount >= 2)
    ) {
      return "high";
    }
    return "medium";
  }

  if (input.classification === "duplication") {
    return !input.isHypothesis && input.confidenceLevel === "high"
      ? "high"
      : "medium";
  }

  return "low";
}

export const CANNIBALIZATION_HEALTH_FORMULA =
  "100 × (1 − consultas em provável conflito / consultas avaliáveis)";

export function formatHealthScore(score: number | null): string {
  if (score === null) return "Indisponível";
  return score.toLocaleString("pt-BR", {
    minimumFractionDigits: Number.isInteger(score) ? 0 : 1,
    maximumFractionDigits: 1,
  });
}

/**
 * ISO 3166-1 alpha-2 (lowercase) -> alpha-3 (lowercase) mapping covering all
 * countries in `LOCATION_OPTIONS`. GSC expects alpha-3 in `country` filters.
 */
// prettier-ignore
const ISO_ALPHA2_TO_ALPHA3: Record<string, string> = {
  ad: "and", ae: "are", al: "alb", am: "arm", ao: "ago", ar: "arg", at: "aut", au: "aus", az: "aze",
  ba: "bih", bb: "brb", bd: "bgd", be: "bel", bf: "bfa", bg: "bgr", bh: "bhr", bn: "brn", bo: "bol",
  br: "bra", bs: "bhs", bw: "bwa", bz: "blz", ca: "can", ch: "che", ci: "civ", cl: "chl", cm: "cmr",
  co: "col", cr: "cri", cy: "cyp", cz: "cze", de: "deu", dk: "dnk", do: "dom", dz: "dza", ec: "ecu",
  ee: "est", eg: "egy", es: "esp", et: "eth", fi: "fin", fj: "fji", fr: "fra", gb: "gbr", ge: "geo",
  gg: "ggy", gh: "gha", gr: "grc", gt: "gtm", gy: "guy", hk: "hkg", hn: "hnd", hr: "hrv", ht: "hti",
  hu: "hun", id: "idn", ie: "irl", il: "isr", im: "imn", in: "ind", iq: "irq", is: "isl", it: "ita",
  je: "jey", jm: "jam", jo: "jor", jp: "jpn", ke: "ken", kg: "kgz", kh: "khm", kr: "kor", kw: "kwt",
  kz: "kaz", la: "lao", lb: "lbn", li: "lie", lk: "lka", lt: "ltu", lu: "lux", lv: "lva", ma: "mar",
  mc: "mco", md: "mda", me: "mne", mg: "mdg", mk: "mkd", mm: "mmr", mn: "mng", mt: "mlt", mu: "mus",
  mv: "mdv", mw: "mwi", mx: "mex", my: "mys", mz: "moz", na: "nam", ng: "nga", ni: "nic", nl: "nld",
  no: "nor", np: "npl", nz: "nzl", om: "omn", pa: "pan", pe: "per", pg: "png", ph: "phl", pk: "pak",
  pl: "pol", ps: "pse", pt: "prt", py: "pry", qa: "qat", ro: "rou", rs: "srb", rw: "rwa", sa: "sau",
  se: "swe", sg: "sgp", si: "svn", sk: "svk", sm: "smr", sn: "sen", sr: "sur", sv: "slv", th: "tha",
  tj: "tjk", tm: "tkm", tn: "tun", tr: "tur", tt: "tto", tw: "twn", tz: "tza", ua: "ukr", ug: "uga",
  us: "usa", uy: "ury", uz: "uzb", ve: "ven", vn: "vnm", za: "zaf", zm: "zmb", zw: "zwe",
};

export function getGscCountryCode(locationCode: number): string | null {
  const alpha2 = getIsoCountryCode(locationCode);
  return ISO_ALPHA2_TO_ALPHA3[alpha2] ?? null;
}

export function formatMarketLabel(market: CannibalizationMarket): string {
  const country =
    LOCATION_OPTIONS.find((option) => option.code === market.locationCode)
      ?.label ?? `Mercado ${market.locationCode}`;
  const location = market.locationName
    ? `${formatLocationLabel(market.locationName, 2)} · `
    : "";
  return `${location}${country} (${market.languageCode})`;
}

export function normalizeQueryText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

export const CASE_STATUS_LABELS: Record<CannibalizationCaseStatus, string> = {
  open: "Em aberto",
  in_progress: "Em tratamento",
  monitoring: "Em monitoramento",
  resolved: "Resolvido",
  reopened: "Reaberto",
  ignored: "Variante aceita",
};

export const HUMAN_DECISION_LABELS: Record<
  CannibalizationHumanDecision,
  string
> = {
  confirm_conflict: "Confirmar conflito",
  apply_intervention: "Registrar intervenção",
  mark_legitimate_variant: "Confirmar variante legítima",
  mark_resolved: "Marcar como resolvido",
  monitor: "Manter em monitoramento",
  reopen: "Reabrir caso",
  dismiss: "Ignorar caso",
};

export const INTERVENTION_TYPE_LABELS: Record<
  CannibalizationInterventionType,
  string
> = {
  none: "Sem intervenção técnica",
  redirect_301: "Redirecionamento 301",
  canonical: "Tag canonical",
  differentiate_intent: "Diferenciar intenção/conteúdo",
  internal_linking: "Ajustar linkagem interna",
  noindex: "Aplicar noindex",
  keep_variants: "Manter variantes úteis",
  monitor: "Apenas monitorar",
  other: "Outra ação",
};

export const CASE_TREND_LABELS: Record<CannibalizationCaseTrend, string> = {
  new: "Novo",
  worsened: "Piorou",
  improved: "Melhorou",
  stable: "Estável",
  reopened: "Reaberto",
};

const DECISION_TO_STATUS: Record<
  CannibalizationHumanDecision,
  CannibalizationCaseStatus
> = {
  confirm_conflict: "in_progress",
  apply_intervention: "in_progress",
  mark_legitimate_variant: "ignored",
  mark_resolved: "resolved",
  monitor: "monitoring",
  reopen: "reopened",
  dismiss: "ignored",
};

export function defaultNextStatusForDecision(
  decision: CannibalizationHumanDecision,
): CannibalizationCaseStatus {
  return DECISION_TO_STATUS[decision];
}

export function buildCannibalizationCaseKey(input: {
  configId: string | null;
  locationCode: number;
  languageCode: string;
  device: CannibalizationDevice;
  query: string;
}): string {
  const marketPart =
    input.configId ?? `market:${input.locationCode}:${input.languageCode}`;
  return `${marketPart}::${input.device}::${normalizeQueryText(input.query)}`;
}

const CLASSIFICATION_RISK_RANK: Record<CannibalizationClassification, number> =
  {
    inconclusive: 0,
    legitimate_variant: 1,
    duplication: 2,
    probable_conflict: 3,
  };

export function deriveCaseTrend(input: {
  status: CannibalizationCaseStatus;
  latest: {
    classification: CannibalizationClassification;
    secondaryUrlShare: number | null;
    switchCount: number;
  };
  previous: {
    classification: CannibalizationClassification;
    secondaryUrlShare: number | null;
    switchCount: number;
  } | null;
}): CannibalizationCaseTrend {
  if (input.status === "reopened") {
    return "reopened";
  }
  if (!input.previous) {
    return "new";
  }

  const currentRisk = CLASSIFICATION_RISK_RANK[input.latest.classification];
  const previousRisk = CLASSIFICATION_RISK_RANK[input.previous.classification];
  if (currentRisk > previousRisk) return "worsened";
  if (currentRisk < previousRisk) return "improved";

  if (
    input.latest.secondaryUrlShare !== null &&
    input.previous.secondaryUrlShare !== null
  ) {
    const shareDelta =
      input.latest.secondaryUrlShare - input.previous.secondaryUrlShare;
    if (shareDelta >= 0.05) return "worsened";
    if (shareDelta <= -0.05) return "improved";
  }

  const switchDelta = input.latest.switchCount - input.previous.switchCount;
  if (switchDelta >= 1) return "worsened";
  if (switchDelta <= -1) return "improved";

  return "stable";
}

export type CannibalizationGscStatus = {
  connected: boolean;
  reason: "connected" | "not_connected" | "grant_error";
  siteUrl: string | null;
  range: { startDate: string; endDate: string } | null;
};

export type CannibalizationSummary = {
  totalAnalyzed: number;
  probableConflictCount: number;
  duplicationCount: number;
  legitimateVariantCount: number;
  inconclusiveCount: number;
  hypothesisCount: number;
};

export type CannibalizationHealthStatus =
  | "healthy"
  | "warning"
  | "critical"
  | "unavailable";

export type CannibalizationHealth = {
  available: boolean;
  status: CannibalizationHealthStatus;
  score: number | null;
  formula: string;
  substitutedFormula: string | null;
  evaluableQueriesCount: number;
  probableConflictQueriesCount: number;
  duplicationQueriesCount: number;
  legitimateVariantQueriesCount: number;
  inconclusiveQueriesCount: number;
  affectedQueriesCount: number;
  affectedUrlsCount: number;
  probableConflictUrlsCount: number;
};

export type CannibalizationCoverage = {
  totalAnalyzedQueriesCount: number;
  totalObservedUrlsCount: number;
  evaluableQueriesCount: number;
  gscQueriesCount: number;
  gscMultiUrlQueriesCount: number;
  trackedKeywordsCount: number;
  bothSourcesQueriesCount: number;
  gscOnlyQueriesCount: number;
  rankOnlyQueriesCount: number;
  coverageRatio: number | null;
};

export type CannibalizationImpactOutcome =
  | "resolved"
  | "persistent"
  | "insufficient_data";

export const IMPACT_OUTCOME_LABELS: Record<
  CannibalizationImpactOutcome,
  string
> = {
  resolved: "Resolvido",
  persistent: "Persistente",
  insufficient_data: "Dados insuficientes",
};

export type CannibalizationImpactPeriodMetrics = {
  windowStart: string;
  windowEnd: string;
  hasGscData: boolean;
  hasRankData: boolean;
  gscClicks: number | null;
  gscImpressions: number | null;
  gscPosition: number | null;
  gscWinningUrl: string | null;
  secondaryUrlShare: number | null;
  urlCount: number;
  rankSnapshotsCount: number;
  rankSwitchCount: number;
  rankLatestPosition: number | null;
  rankWinningUrl: string | null;
  winningUrl: string | null;
  classification: CannibalizationClassification | null;
};

export type CannibalizationImpactDeltas = {
  clicks: number | null;
  clicksPct: number | null;
  impressions: number | null;
  impressionsPct: number | null;
  gscPosition: number | null;
  rankPosition: number | null;
  secondaryUrlShare: number | null;
  winningUrlChanged: boolean | null;
  matchesPrimaryUrl: boolean | null;
};

export type CannibalizationImpactWindowComparison = {
  horizonDays: 28 | 56;
  outcome: CannibalizationImpactOutcome;
  outcomeReason: string;
  before: CannibalizationImpactPeriodMetrics;
  after: CannibalizationImpactPeriodMetrics;
  deltas: CannibalizationImpactDeltas;
};

export type CannibalizationImpactInterventionOption = {
  reviewId: string;
  reviewedAt: string;
  responsible: string;
  humanDecision: CannibalizationHumanDecision;
  interventionType: CannibalizationInterventionType;
  primaryUrl: string | null;
  suggestedAction: string;
};

export type CannibalizationCaseImpactReport = {
  projectId: string;
  caseId: string;
  query: string;
  primaryUrl: string | null;
  gscStatus: CannibalizationGscStatus;
  hasIntervention: boolean;
  selectedIntervention: CannibalizationImpactInterventionOption | null;
  availableInterventions: CannibalizationImpactInterventionOption[];
  windows: CannibalizationImpactWindowComparison[];
  disclaimer: string;
  limitations: string[];
};
