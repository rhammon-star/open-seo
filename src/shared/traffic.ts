import { AUDIENCE_METRICS } from "@/types/schemas/traffic";
import type {
  AudienceCell,
  AudienceCellStatus,
  AudienceMetric,
  AudienceSourceRow,
  TrafficChannel,
  TrafficChannelMetric,
  TrafficChannelStatus,
  TrafficEstimateKind,
} from "@/types/schemas/traffic";

/**
 * Minimum ranked keyword counts before displaying an ETV traffic estimate.
 * Below this threshold the sample is too small and we display "Sem estimativa".
 */
const SMALL_SAMPLE_MIN_ORGANIC_KEYWORDS = 10;
const SMALL_SAMPLE_MIN_PAID_KEYWORDS = 3;

const DATAFORSEO_TRAFFIC_SOURCE = "DataForSEO Labs";
const UNCONTRACTED_MULTICHANNEL_SOURCE = "Fonte multicanal não contratada";

const DATAFORSEO_ORGANIC_UNCERTAINTY_NOTE =
  "Estimativa mensal de busca orgânica (DataForSEO Labs: CTR × volume de busca das palavras-chave ranqueadas). Não inclui tráfego direto, social, referência ou pago, nem equivale a visitas totais.";

const DATAFORSEO_PAID_UNCERTAINTY_NOTE =
  "Estimativa mensal de busca paga no Google (DataForSEO Labs: CTR × volume de anúncios de pesquisa). Não inclui outras redes nem equivale a visitas totais.";

const DATAFORSEO_SMALL_SAMPLE_NOTE =
  "Amostra insuficiente de palavras-chave ranqueadas para estimar tráfego com segurança.";

const DATAFORSEO_NO_CACHE_NOTE =
  "Sem coleta em cache local (domain:overview) para este domínio, país e mês. Nenhuma consulta paga automática foi executada.";

const MULTICHANNEL_UNAVAILABLE_NOTE =
  "Indisponível — aguarda contratação de fonte multicanal (Similarweb ou Semrush). Nunca extrapolado a partir da estimativa orgânica.";

export const TRAFFIC_CHANNEL_LABELS: Record<TrafficChannel, string> = {
  total_visits: "Visitas totais",
  organic: "Orgânico estimado",
  paid: "Pago estimado",
  direct: "Direto",
  social: "Social",
  referral: "Referência",
};

export const TRAFFIC_CHANNEL_STATUS_LABELS: Record<
  TrafficChannelStatus,
  string
> = {
  estimated: "Estimado",
  small_sample: "Sem estimativa (amostra pequena)",
  no_estimate: "Sem estimativa",
  unavailable: "Indisponível",
};

const TRAFFIC_UNAVAILABLE_CHANNELS = [
  "total_visits",
  "direct",
  "social",
  "referral",
] as const;

type UnavailableTrafficChannel = (typeof TRAFFIC_UNAVAILABLE_CHANNELS)[number];

/** Builds all six channels from a cached DataForSEO Labs overview. Paid ETV is
 * not cached by the domain overview, so it is reported as "no estimate". */
export function buildTrafficChannels(overview: {
  organicTraffic: number | null;
  organicKeywords: number | null;
  fetchedAt: string | null;
  hasData: boolean;
}): TrafficChannelMetric[] {
  const organic = buildDataforseoChannelMetric({
    channel: "organic",
    etv: overview.organicTraffic,
    keywordsCount: overview.organicKeywords,
    updatedAt: overview.fetchedAt,
    hasCacheEntry: overview.hasData,
  });
  const paid = buildDataforseoChannelMetric({
    channel: "paid",
    etv: null,
    keywordsCount: null,
    updatedAt: overview.fetchedAt,
    hasCacheEntry: true,
  });
  const [total, ...others] = TRAFFIC_UNAVAILABLE_CHANNELS.map(
    buildUnavailableChannelMetric,
  );
  return [total, organic, paid, ...others];
}

const ESTIMATE_KIND_BY_CHANNEL: Record<TrafficChannel, TrafficEstimateKind> = {
  total_visits: "total_visits",
  organic: "organic_search_etv",
  paid: "paid_search_etv",
  direct: "channel_visits",
  social: "channel_visits",
  referral: "channel_visits",
};

function buildUnavailableChannelMetric(
  channel: UnavailableTrafficChannel,
): TrafficChannelMetric {
  return {
    channel,
    status: "unavailable",
    value: null,
    estimateKind: ESTIMATE_KIND_BY_CHANNEL[channel],
    source: UNCONTRACTED_MULTICHANNEL_SOURCE,
    updatedAt: null,
    keywordsCount: null,
    uncertaintyNote: MULTICHANNEL_UNAVAILABLE_NOTE,
  };
}

function buildDataforseoChannelMetric(input: {
  channel: "organic" | "paid";
  etv: number | null;
  keywordsCount: number | null;
  updatedAt: string | null;
  hasCacheEntry: boolean;
}): TrafficChannelMetric {
  const minKeywords =
    input.channel === "organic"
      ? SMALL_SAMPLE_MIN_ORGANIC_KEYWORDS
      : SMALL_SAMPLE_MIN_PAID_KEYWORDS;
  const baseUncertainty =
    input.channel === "organic"
      ? DATAFORSEO_ORGANIC_UNCERTAINTY_NOTE
      : DATAFORSEO_PAID_UNCERTAINTY_NOTE;
  const estimateKind = ESTIMATE_KIND_BY_CHANNEL[input.channel];

  if (
    !input.hasCacheEntry ||
    input.etv === null ||
    !Number.isFinite(input.etv)
  ) {
    return {
      channel: input.channel,
      status: "no_estimate",
      value: null,
      estimateKind,
      source: DATAFORSEO_TRAFFIC_SOURCE,
      updatedAt: input.updatedAt,
      keywordsCount: input.keywordsCount,
      uncertaintyNote: input.hasCacheEntry
        ? `${baseUncertainty} Métrica ausente no cache atual.`
        : DATAFORSEO_NO_CACHE_NOTE,
    };
  }

  if (input.keywordsCount === null || input.keywordsCount < minKeywords) {
    return {
      channel: input.channel,
      status: "small_sample",
      value: null,
      estimateKind,
      source: DATAFORSEO_TRAFFIC_SOURCE,
      updatedAt: input.updatedAt,
      keywordsCount: input.keywordsCount,
      uncertaintyNote: `${DATAFORSEO_SMALL_SAMPLE_NOTE} Mínimo: ${minKeywords} palavras-chave.`,
    };
  }

  return {
    channel: input.channel,
    status: "estimated",
    value: Math.max(0, Math.round(input.etv)),
    estimateKind,
    source: DATAFORSEO_TRAFFIC_SOURCE,
    updatedAt: input.updatedAt,
    keywordsCount: input.keywordsCount,
    uncertaintyNote: baseUncertainty,
  };
}

export function formatTrafficChannelDisplay(
  metric: TrafficChannelMetric,
): string {
  if (metric.status === "unavailable") return "Indisponível";
  if (metric.status !== "estimated" || metric.value === null) {
    return "Sem estimativa";
  }
  return new Intl.NumberFormat("pt-BR").format(Math.round(metric.value));
}

export function formatTrafficUpdatedAt(iso: string | null): string {
  if (!iso) return "Sem coleta";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(parsed);
}

/** Visits below this threshold make behavior metrics too noisy to compare. */
export const AUDIENCE_MIN_SAMPLE_VISITS = 1000;

export const AUDIENCE_METRIC_LABELS: Record<AudienceMetric, string> = {
  unique_visitors: "Visitantes únicos",
  avg_visit_duration: "Duração média da visita",
  pages_per_visit: "Páginas por visita",
  bounce_rate: "Taxa de rejeição",
  audience_overlap: "Sobreposição de audiência",
  journey: "Jornada agregada",
};

export const AUDIENCE_METRIC_DEFINITIONS: Record<AudienceMetric, string> = {
  unique_visitors:
    "Visitantes distintos no mês (desduplicados por dispositivo).",
  avg_visit_duration:
    "Média em segundos entre a primeira e a última interação da visita.",
  pages_per_visit: "Média de páginas vistas por visita.",
  bounce_rate: "Percentual de visitas com uma única página vista.",
  audience_overlap:
    "Percentual de visitantes do domínio que também visitaram o concorrente no mês.",
  journey:
    "Sites de origem e destino agregados das visitas (sem dados individuais).",
};

export const AUDIENCE_CELL_STATUS_LABELS: Record<AudienceCellStatus, string> = {
  measured: "Medido",
  zero: "Zero medido",
  missing: "Sem dado na fonte",
  small_sample: "Amostra pequena",
  unavailable: "Indisponível (fonte não contratada)",
  not_comparable: "Não comparável (fonte ou período diferente)",
};

export const AUDIENCE_UNAVAILABLE_NOTE =
  "Métricas de comportamento e sobreposição exigem fonte multicanal licenciada (Similarweb ou Semrush), ainda não contratada. DataForSEO Labs não fornece essas métricas; nada é estimado a partir do orgânico.";

/** Builds one row of cells per domain. Rows from a different source/period
 * than the first (reference) row are marked not comparable. Domains without a
 * source row are "unavailable". */
export function buildAudienceComparison(
  domains: string[],
  rows: AudienceSourceRow[],
): { domain: string; source: string | null; cells: AudienceCell[] }[] {
  const byDomain = new Map(rows.map((row) => [row.domain, row]));
  const reference = domains
    .map((domain) => byDomain.get(domain))
    .find((row) => row !== undefined);

  return domains.map((domain) => {
    const row = byDomain.get(domain);
    const cells = AUDIENCE_METRICS.map((metric): AudienceCell => {
      if (!row) return { metric, status: "unavailable", value: null };
      if (
        reference &&
        (row.source !== reference.source || row.period !== reference.period)
      ) {
        return { metric, status: "not_comparable", value: null };
      }
      const value = row.values[metric];
      if (value === undefined || value === null || !Number.isFinite(value)) {
        return { metric, status: "missing", value: null };
      }
      if (
        row.sampleVisits === null ||
        row.sampleVisits < AUDIENCE_MIN_SAMPLE_VISITS
      ) {
        return { metric, status: "small_sample", value: null };
      }
      return { metric, status: value === 0 ? "zero" : "measured", value };
    });
    return { domain, source: row?.source ?? null, cells };
  });
}

export function formatAudienceCell(cell: AudienceCell): string {
  if (cell.status !== "measured" && cell.status !== "zero") {
    return AUDIENCE_CELL_STATUS_LABELS[cell.status];
  }
  const value = cell.value ?? 0;
  const nf = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
  if (cell.metric === "bounce_rate" || cell.metric === "audience_overlap") {
    return `${nf.format(value)}%`;
  }
  if (cell.metric === "avg_visit_duration") {
    const s = Math.round(value);
    return `${Math.floor(s / 60)}min ${s % 60}s`;
  }
  return nf.format(value);
}
