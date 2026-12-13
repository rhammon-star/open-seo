import { sort } from "remeda";
import { normalizeGapKeyword } from "@/shared/keywordGap";
import type {
  KeywordGapCategory,
  KeywordGapCell,
  KeywordGapCellStatus,
  KeywordGapDevice,
  KeywordGapDomainProfile,
  KeywordGapFilter,
  KeywordGapReport,
  KeywordGapRow,
  KeywordGapSampleStatus,
  KeywordGapSource,
  KeywordGapSummary,
} from "@/types/schemas/keywordGap";

export type DomainKeywordEntry = {
  keyword: string;
  position: number | null;
  url: string | null;
  searchVolume: number | null;
  cpc: number | null;
  keywordDifficulty: number | null;
  source: KeywordGapSource;
};

export type DomainKeywordDataset = {
  domain: string;
  isTarget: boolean;
  sampleStatus: KeywordGapSampleStatus;
  totalAvailableCount: number | null;
  keywords: DomainKeywordEntry[];
};

export type AnalyzeKeywordGapParams = {
  projectId: string;
  targetDomain: string | null;
  competitorDomains: string[];
  savedCompetitors: Array<{ domain: string; name: string | null }>;
  locationCode: number;
  languageCode: string;
  device: KeywordGapDevice;
  minWeakDelta: number;
  gapFilter: KeywordGapFilter;
  queryFilter?: string;
  limit: number;
  datasets: DomainKeywordDataset[];
};

type MergedKeywordDomainRecord = {
  position: number | null;
  url: string | null;
  source: KeywordGapSource | null;
};

type KeywordAccumulator = {
  displayKeyword: string;
  searchVolume: number | null;
  cpc: number | null;
  keywordDifficulty: number | null;
  byDomain: Map<string, MergedKeywordDomainRecord>;
};

const CATEGORY_PRIORITY: Record<KeywordGapCategory, number> = {
  missing: 0,
  weak: 1,
  shared: 2,
  exclusive: 3,
};

function mergeDomainEntries(
  datasets: DomainKeywordDataset[],
): Map<string, KeywordAccumulator> {
  const byKeyword = new Map<string, KeywordAccumulator>();

  for (const dataset of datasets) {
    for (const entry of dataset.keywords) {
      const norm = normalizeGapKeyword(entry.keyword);
      if (!norm) continue;

      const acc = byKeyword.get(norm) ?? {
        displayKeyword: entry.keyword.trim(),
        searchVolume: null,
        cpc: null,
        keywordDifficulty: null,
        byDomain: new Map<string, MergedKeywordDomainRecord>(),
      };

      if (acc.searchVolume === null && entry.searchVolume !== null) {
        acc.searchVolume = entry.searchVolume;
      }
      if (acc.cpc === null && entry.cpc !== null) {
        acc.cpc = entry.cpc;
      }
      if (acc.keywordDifficulty === null && entry.keywordDifficulty !== null) {
        acc.keywordDifficulty = entry.keywordDifficulty;
      }

      const prev = acc.byDomain.get(dataset.domain);
      const shouldReplace =
        !prev ||
        (entry.position !== null &&
          (prev.position === null || entry.position < prev.position));
      if (shouldReplace) {
        acc.byDomain.set(dataset.domain, {
          position: entry.position,
          url: entry.url,
          source: entry.source,
        });
      }

      byKeyword.set(norm, acc);
    }
  }

  return byKeyword;
}

function buildAbsenceStatus(
  sampleStatus: KeywordGapSampleStatus,
): KeywordGapCellStatus {
  return sampleStatus === "complete" ? "proven_absent" : "incomplete_sample";
}

function buildProfiles(
  datasets: DomainKeywordDataset[],
): KeywordGapDomainProfile[] {
  return datasets.map((d) => {
    const uniqueKeywords = new Set(
      d.keywords
        .map((k) => normalizeGapKeyword(k.keyword))
        .filter((k) => k.length > 0),
    );
    const sourcesUsed = [...new Set(d.keywords.map((k) => k.source))];
    return {
      domain: d.domain,
      isTarget: d.isTarget,
      sampleStatus: d.sampleStatus,
      loadedKeywordsCount: uniqueKeywords.size,
      totalAvailableCount: d.totalAvailableCount,
      sourcesUsed,
    };
  });
}

function summarizeRows(rows: KeywordGapRow[]): KeywordGapSummary {
  return rows.reduce<KeywordGapSummary>(
    (acc, row) => {
      acc.totalKeywords += 1;
      if (row.category === "missing") {
        acc.missingCount += 1;
        if (row.absenceCertainty === "proven_absent") {
          acc.provenMissingCount += 1;
        } else {
          acc.incompleteSampleMissingCount += 1;
        }
      } else if (row.category === "weak") {
        acc.weakCount += 1;
      } else if (row.category === "shared") {
        acc.sharedCount += 1;
      } else {
        acc.exclusiveCount += 1;
      }
      return acc;
    },
    {
      totalKeywords: 0,
      missingCount: 0,
      provenMissingCount: 0,
      incompleteSampleMissingCount: 0,
      weakCount: 0,
      sharedCount: 0,
      exclusiveCount: 0,
    },
  );
}

function classifyRow(input: {
  keyword: string;
  acc: KeywordAccumulator;
  targetDataset: DomainKeywordDataset;
  rivalDatasets: DomainKeywordDataset[];
  minWeakDelta: number;
}): KeywordGapRow | null {
  const targetRecord = input.acc.byDomain.get(input.targetDataset.domain);
  const targetPosition = targetRecord?.position ?? null;
  const targetUrl = targetRecord?.url ?? null;
  const targetSource = targetRecord?.source ?? null;
  const targetStatus: KeywordGapCellStatus =
    targetPosition !== null
      ? "ranked"
      : buildAbsenceStatus(input.targetDataset.sampleStatus);

  const rivals: KeywordGapCell[] = input.rivalDatasets.map((rival) => {
    const rec = input.acc.byDomain.get(rival.domain);
    const position = rec?.position ?? null;
    return {
      domain: rival.domain,
      status:
        position !== null ? "ranked" : buildAbsenceStatus(rival.sampleStatus),
      position,
      url: rec?.url ?? null,
      source: rec?.source ?? null,
    };
  });

  const rankedRivals = sort(
    rivals.filter((r) => r.position !== null),
    (a, b) => (a.position ?? 999) - (b.position ?? 999),
  );
  const bestRival = rankedRivals[0] ?? null;

  if (targetPosition === null && rankedRivals.length === 0) {
    return null;
  }

  let category: KeywordGapCategory;
  let absenceCertainty: KeywordGapRow["absenceCertainty"] = null;
  const positionDelta =
    targetPosition !== null && bestRival?.position != null
      ? targetPosition - bestRival.position
      : null;

  if (targetPosition === null) {
    category = "missing";
    absenceCertainty =
      targetStatus === "proven_absent" ? "proven_absent" : "incomplete_sample";
  } else if (rankedRivals.length === 0) {
    category = "exclusive";
    const provenCount = rivals.filter(
      (r) => r.status === "proven_absent",
    ).length;
    absenceCertainty =
      provenCount === rivals.length
        ? "proven_absent"
        : provenCount > 0
          ? "mixed"
          : "incomplete_sample";
  } else if (positionDelta !== null && positionDelta >= input.minWeakDelta) {
    category = "weak";
  } else {
    category = "shared";
  }

  return {
    keyword: input.acc.displayKeyword,
    category,
    absenceCertainty,
    searchVolume: input.acc.searchVolume,
    cpc: input.acc.cpc,
    keywordDifficulty: input.acc.keywordDifficulty,
    targetPosition,
    targetUrl,
    targetSource,
    targetStatus,
    bestRivalDomain: bestRival?.domain ?? null,
    bestRivalPosition: bestRival?.position ?? null,
    bestRivalUrl: bestRival?.url ?? null,
    bestRivalSource: bestRival?.source ?? null,
    positionDelta,
    rivalsRankingCount: rankedRivals.length,
    rivals,
  };
}

export function analyzeKeywordGap(
  params: AnalyzeKeywordGapParams,
): KeywordGapReport {
  const {
    projectId,
    targetDomain,
    competitorDomains,
    savedCompetitors,
    locationCode,
    languageCode,
    device,
    minWeakDelta,
    gapFilter,
    queryFilter,
    limit,
    datasets,
  } = params;

  const hasMinimumCompetitors = competitorDomains.length >= 2;
  const domainProfiles = buildProfiles(datasets);
  const limitations: string[] = [];

  if (!targetDomain) {
    limitations.push(
      "Nenhum domínio alvo configurado no projeto ou informado para comparação.",
    );
  }
  if (!hasMinimumCompetitors) {
    limitations.push(
      "Selecione ou adicione pelo menos 2 domínios concorrentes para comparar lacunas de palavras-chave.",
    );
  }
  if (device !== "all") {
    limitations.push(
      "Palavras ranqueadas do DataForSEO Labs não separam desktop e mobile na origem; apenas GSC e rank-tracking aplicam filtro estrito por dispositivo.",
    );
  }

  const targetDataset = datasets.find((d) => d.isTarget);
  const rivalDatasets = datasets.filter((d) => !d.isTarget);

  if (!targetDomain || !hasMinimumCompetitors || !targetDataset) {
    return {
      projectId,
      targetDomain,
      competitorDomains,
      savedCompetitors,
      hasMinimumCompetitors,
      locationCode,
      languageCode,
      device,
      minWeakDelta,
      domainProfiles,
      summary: summarizeRows([]),
      totalMatchingCount: 0,
      items: [],
      limitations,
    };
  }

  if (datasets.some((d) => d.sampleStatus === "partial")) {
    limitations.push(
      "Alguns domínios têm amostra incompleta (recorte parcial ou apenas GSC/rank-tracking); ausências marcadas como 'Amostra incompleta' não comprovam ausência total no Google.",
    );
  }
  if (datasets.some((d) => d.sampleStatus === "none")) {
    limitations.push(
      "Um ou mais domínios ainda não possuem coleta em cache/histórico para este mercado; use 'Atualizar com DataForSEO' para coletar palavras ranqueadas.",
    );
  }

  const merged = mergeDomainEntries(datasets);
  const allRows: KeywordGapRow[] = [];
  for (const acc of merged.values()) {
    const row = classifyRow({
      keyword: acc.displayKeyword,
      acc,
      targetDataset,
      rivalDatasets,
      minWeakDelta,
    });
    if (row) allRows.push(row);
  }

  const normalizedFilter = queryFilter
    ? normalizeGapKeyword(queryFilter)
    : null;
  const filtered = allRows.filter((row) => {
    if (gapFilter !== "all" && row.category !== gapFilter) return false;
    if (
      normalizedFilter &&
      !normalizeGapKeyword(row.keyword).includes(normalizedFilter)
    ) {
      return false;
    }
    return true;
  });

  const sorted = sort(
    filtered,
    (a, b) =>
      CATEGORY_PRIORITY[a.category] - CATEGORY_PRIORITY[b.category] ||
      (b.searchVolume ?? -1) - (a.searchVolume ?? -1) ||
      b.rivalsRankingCount - a.rivalsRankingCount ||
      (a.bestRivalPosition ?? 999) - (b.bestRivalPosition ?? 999) ||
      a.keyword.localeCompare(b.keyword),
  );

  if (sorted.length > limit) {
    limitations.push(
      `Exibindo os primeiros ${limit} termos de ${sorted.length} lacunas correspondentes.`,
    );
  }

  return {
    projectId,
    targetDomain,
    competitorDomains,
    savedCompetitors,
    hasMinimumCompetitors,
    locationCode,
    languageCode,
    device,
    minWeakDelta,
    domainProfiles,
    summary: summarizeRows(allRows),
    totalMatchingCount: sorted.length,
    items: sorted.slice(0, limit),
    limitations,
  };
}
