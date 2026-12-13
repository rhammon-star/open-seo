import type {
  CannibalizationClassification,
  CannibalizationConfidence,
  CannibalizationEvidence,
  CannibalizationUrlDetail,
} from "@/types/schemas/cannibalization";

export const MIN_IMPRESSIONS_FOR_STRONG_SIGNAL = 20;
export const MIN_IMPRESSION_SPLIT_SHARE = 0.15;
export const STRONG_IMPRESSION_SPLIT_SHARE = 0.3;

function formatPct(ratio: number): string {
  return `${Math.round(ratio * 100)}%`;
}

export type ClassificationSignals = {
  distinctRawUrls: number;
  hasGscData: boolean;
  gscTotalImpressionsValue: number;
  primaryUrlShare: number | null;
  secondaryUrlShare: number | null;
  secondaryNonVariantShare: number;
  snapshotsWithUrlCount: number;
  switchCount: number;
  switchRate: number;
  gscVsRankLeaderDivergence: boolean;
  hasRelevantDuplication: boolean;
  canonicalKeyCount: number;
  canonicalRepCount: number;
  hasCompetingSubstitutes: boolean;
  variantRepsCount: number;
  commercialOrCoreRepsCount: number;
  informationalRepsCount: number;
};

export function classifyQuerySignals(
  signals: ClassificationSignals,
): CannibalizationClassification {
  if (signals.distinctRawUrls < 2) {
    return "inconclusive";
  }

  if (
    signals.hasRelevantDuplication &&
    ((signals.canonicalRepCount <= 2 && !signals.hasCompetingSubstitutes) ||
      signals.canonicalKeyCount === 1)
  ) {
    return "duplication";
  }

  if (!signals.hasGscData) {
    return classifyHypothesis(signals);
  }

  const lowVolumeNoAlternation =
    signals.gscTotalImpressionsValue < MIN_IMPRESSIONS_FOR_STRONG_SIGNAL &&
    signals.switchCount === 0 &&
    !signals.gscVsRankLeaderDivergence;
  if (lowVolumeNoAlternation) {
    return "inconclusive";
  }

  if (signals.hasRelevantDuplication && !signals.hasCompetingSubstitutes) {
    return "duplication";
  }

  if (signals.hasCompetingSubstitutes) {
    return classifySubstituteRivalry(signals);
  }

  if (signals.variantRepsCount >= 1) {
    const severeAlternation =
      signals.switchCount >= 3 &&
      signals.switchRate >= 0.4 &&
      signals.snapshotsWithUrlCount >= 4;
    return severeAlternation ? "probable_conflict" : "legitimate_variant";
  }

  if (
    signals.informationalRepsCount >= 1 &&
    signals.commercialOrCoreRepsCount === 1 &&
    (signals.primaryUrlShare ?? 0) >= 0.75 &&
    signals.switchCount === 0 &&
    !signals.gscVsRankLeaderDivergence
  ) {
    return "legitimate_variant";
  }

  return "inconclusive";
}

function classifyHypothesis(
  signals: ClassificationSignals,
): CannibalizationClassification {
  if (signals.hasRelevantDuplication && signals.canonicalRepCount < 2) {
    return "duplication";
  }
  if (signals.hasCompetingSubstitutes && signals.switchCount >= 1) {
    return "probable_conflict";
  }
  if (
    signals.variantRepsCount >= 1 &&
    signals.commercialOrCoreRepsCount <= 1 &&
    signals.switchCount <= 1
  ) {
    return "legitimate_variant";
  }
  if (signals.hasRelevantDuplication && signals.switchCount >= 1) {
    return "duplication";
  }
  return "inconclusive";
}

function classifySubstituteRivalry(
  signals: ClassificationSignals,
): CannibalizationClassification {
  const hasSplitConflict =
    signals.secondaryNonVariantShare >= MIN_IMPRESSION_SPLIT_SHARE ||
    (signals.secondaryUrlShare ?? 0) >= STRONG_IMPRESSION_SPLIT_SHARE;

  if (
    hasSplitConflict ||
    signals.switchCount >= 1 ||
    signals.gscVsRankLeaderDivergence
  ) {
    return "probable_conflict";
  }
  if (signals.variantRepsCount >= 1 && signals.commercialOrCoreRepsCount <= 1) {
    return "legitimate_variant";
  }
  if (
    signals.informationalRepsCount >= 1 &&
    (signals.primaryUrlShare ?? 0) >= 0.8 &&
    signals.switchCount === 0
  ) {
    return "legitimate_variant";
  }
  return "inconclusive";
}

export function buildEvidences(input: {
  classification: CannibalizationClassification;
  lookbackDays?: number;
  gscConnected: boolean;
  hasGscData: boolean;
  hasRankData: boolean;
  gscTotalClicksValue: number;
  gscTotalImpressionsValue: number;
  primaryUrlShare: number | null;
  secondaryUrlShare: number | null;
  urlDetails: CannibalizationUrlDetail[];
  snapshotsWithUrlCount: number;
  distinctRankUrls: number;
  switchCount: number;
  switchRate: number;
  gscVsRankLeaderDivergence: boolean;
  topGscUrl: CannibalizationUrlDetail | null;
  latestRankUrl: string | null;
  duplicationReasons: string[];
  variantReps: CannibalizationUrlDetail[];
  commercialOrCoreReps: CannibalizationUrlDetail[];
  informationalReps: CannibalizationUrlDetail[];
}): CannibalizationEvidence[] {
  const evidences: CannibalizationEvidence[] = [];

  const lookbackDays = input.lookbackDays ?? 90;

  if (!input.gscConnected || !input.hasGscData) {
    evidences.push({
      axis: "data_coverage",
      label: input.gscConnected
        ? "Sem dados do GSC para esta consulta/mercado"
        : "GSC não conectado (hipótese)",
      detail: input.gscConnected
        ? `Não há impressões no GSC nos últimos ${lookbackDays} dias para esta combinação de consulta, mercado e dispositivo. Classificação emitida como hipótese sem estimar cliques.`
        : "Google Search Console desconectado neste projeto. A análise usa apenas URLs e posições do rank-tracking e não inventa cliques ou impressões.",
      severity: "info",
    });
  }

  if (input.hasGscData && input.primaryUrlShare !== null) {
    const secondaryPct = formatPct(input.secondaryUrlShare ?? 0);
    const primaryPct = formatPct(input.primaryUrlShare);
    const splitSeverity =
      (input.secondaryUrlShare ?? 0) >= STRONG_IMPRESSION_SPLIT_SHARE
        ? "high"
        : (input.secondaryUrlShare ?? 0) >= MIN_IMPRESSION_SPLIT_SHARE
          ? "medium"
          : "low";
    evidences.push({
      axis: "impressions",
      label: `Divisão de impressões no GSC (${lookbackDays} dias)`,
      detail:
        input.urlDetails.length > 1
          ? `Total de ${input.gscTotalImpressionsValue.toLocaleString("pt-BR")} impressões e ${input.gscTotalClicksValue.toLocaleString("pt-BR")} cliques. A URL líder concentra ${primaryPct}, enquanto URLs secundárias recebem ${secondaryPct}.`
          : `Total de ${input.gscTotalImpressionsValue.toLocaleString("pt-BR")} impressões e ${input.gscTotalClicksValue.toLocaleString("pt-BR")} cliques concentrados em 1 URL (${primaryPct}).`,
      severity: input.urlDetails.length > 1 ? splitSeverity : "info",
    });
  }

  evidences.push(buildAlternationEvidence({ ...input, lookbackDays }));

  if (
    input.gscVsRankLeaderDivergence &&
    input.topGscUrl &&
    input.latestRankUrl
  ) {
    evidences.push({
      axis: "alternation",
      label: "Divergência entre líder do GSC e rank-tracking",
      detail: `O GSC aponta ${input.topGscUrl.url} como líder de impressões, mas a última coleta do rank-tracking exibiu ${input.latestRankUrl}.`,
      severity: "high",
    });
  }

  appendIntentEvidences(evidences, input);
  return evidences;
}

function buildAlternationEvidence(input: {
  hasRankData: boolean;
  lookbackDays: number;
  switchCount: number;
  snapshotsWithUrlCount: number;
  distinctRankUrls: number;
  switchRate: number;
}): CannibalizationEvidence {
  if (!input.hasRankData) {
    return {
      axis: "data_coverage",
      label: "Sem histórico no rank-tracking",
      detail:
        "Esta consulta não possui histórico de snapshots no rank-tracking para o mercado e dispositivo selecionados.",
      severity: "info",
    };
  }
  if (input.switchCount > 0) {
    return {
      axis: "alternation",
      label: "Alternância de URLs no rank-tracking",
      detail: `${input.switchCount} troca(s) de URL observada(s) em ${input.snapshotsWithUrlCount} coleta(s) válida(s) (${input.distinctRankUrls} URL(s) distinta(s), taxa de alternância de ${formatPct(input.switchRate)}).`,
      severity: input.switchCount >= 2 ? "high" : "medium",
    };
  }
  if (input.snapshotsWithUrlCount > 0) {
    return {
      axis: "alternation",
      label: "URL estável no rank-tracking",
      detail: `Nenhuma troca de URL em ${input.snapshotsWithUrlCount} coleta(s) dos últimos ${input.lookbackDays} dias.`,
      severity: "low",
    };
  }
  return {
    axis: "alternation",
    label: "Sem URL ranqueada no rank-tracking",
    detail: `As coletas dos últimos ${input.lookbackDays} dias não encontraram o domínio dentro da profundidade monitorada.`,
    severity: "info",
  };
}

function appendIntentEvidences(
  evidences: CannibalizationEvidence[],
  input: {
    classification: CannibalizationClassification;
    duplicationReasons: string[];
    variantReps: CannibalizationUrlDetail[];
    commercialOrCoreReps: CannibalizationUrlDetail[];
    informationalReps: CannibalizationUrlDetail[];
  },
) {
  if (input.duplicationReasons.length > 0) {
    evidences.push({
      axis: "intent",
      label: "Sinais de duplicação técnica",
      detail: `Variações técnicas detectadas para a mesma página: ${input.duplicationReasons.join(", ")}.`,
      severity: "high",
    });
  }

  if (input.variantReps.length > 0) {
    const attrs = input.variantReps
      .flatMap((v) => [
        ...v.variantAttributes.colors.map((c) => `cor "${c}"`),
        ...v.variantAttributes.sizes.map((s) => `tamanho "${s}"`),
        ...v.variantAttributes.queryParams,
      ])
      .slice(0, 6);
    evidences.push({
      axis: "intent",
      label: "Variantes úteis identificadas",
      detail:
        attrs.length > 0
          ? `${input.variantReps.length} URL(s) com atributos úteis (${[...new Set(attrs)].join(", ")}), que isoladamente não caracterizam conflito.`
          : `${input.variantReps.length} URL(s) identificada(s) como variação útil de produto/atributo.`,
      severity: input.classification === "legitimate_variant" ? "info" : "low",
    });
  }

  if (input.commercialOrCoreReps.length >= 2) {
    evidences.push({
      axis: "intent",
      label: "Múltiplas páginas comerciais/categorias substitutas",
      detail: `${input.commercialOrCoreReps.length} URLs comerciais distintas (${input.commercialOrCoreReps
        .map((u) => u.normalizedUrl)
        .slice(0, 3)
        .join(", ")}) atendem à mesma intenção de busca.`,
      severity: "high",
    });
  } else if (
    input.commercialOrCoreReps.length >= 1 &&
    input.informationalReps.length >= 1
  ) {
    evidences.push({
      axis: "intent",
      label: "Coexistência comercial e informacional",
      detail: `Há ${input.commercialOrCoreReps.length} página(s) comercial(is) e ${input.informationalReps.length} conteúdo(s) informacional(is) ranqueando para a consulta.`,
      severity:
        input.classification === "probable_conflict" ? "medium" : "info",
    });
  }
}

export function computeConfidence(input: {
  classification: CannibalizationClassification;
  isHypothesis: boolean;
  gscTotalImpressionsValue: number;
  snapshotsCount: number;
  switchCount: number;
  secondaryUrlShare: number | null;
  hasCompetingSubstitutes: boolean;
  hasRelevantDuplication: boolean;
  gscVsRankLeaderDivergence: boolean;
}): CannibalizationConfidence {
  if (input.isHypothesis) {
    let score = 25;
    if (input.snapshotsCount >= 4) score += 20;
    else if (input.snapshotsCount >= 2) score += 10;

    if (input.switchCount >= 2) score += 15;
    else if (input.switchCount >= 1) score += 8;

    if (
      input.classification === "duplication" &&
      input.hasRelevantDuplication
    ) {
      score += 10;
    }

    const capped = Math.min(65, score);
    const level = capped >= 50 ? "medium" : "low";
    const reason =
      input.snapshotsCount >= 2
        ? `Hipótese sem GSC: baseada em ${input.snapshotsCount} coleta(s) do rank-tracking (${input.switchCount} troca(s) de URL). Conecte o GSC para confirmar divisão de impressões.`
        : "Hipótese com baixa confiança: sem GSC e com poucas coletas no rank-tracking.";

    return { level, score: capped, reason };
  }

  let score = 40;
  if (input.gscTotalImpressionsValue >= 500) score += 25;
  else if (input.gscTotalImpressionsValue >= 100) score += 18;
  else if (input.gscTotalImpressionsValue >= 30) score += 10;

  if (input.snapshotsCount >= 6) score += 15;
  else if (input.snapshotsCount >= 2) score += 8;

  if (
    input.classification === "probable_conflict" &&
    ((input.secondaryUrlShare ?? 0) >= 0.25 ||
      input.switchCount >= 2 ||
      input.gscVsRankLeaderDivergence)
  ) {
    score += 15;
  } else if (
    input.classification === "duplication" &&
    input.hasRelevantDuplication
  ) {
    score += 15;
  } else if (
    input.classification === "legitimate_variant" &&
    !input.hasCompetingSubstitutes
  ) {
    score += 10;
  } else if (input.classification === "inconclusive") {
    score = Math.min(score, 45);
  }

  const finalScore = Math.max(10, Math.min(98, score));
  const level = finalScore >= 75 ? "high" : finalScore >= 50 ? "medium" : "low";

  const reason =
    level === "high"
      ? `Alta confiança: ${input.gscTotalImpressionsValue.toLocaleString("pt-BR")} impressões no GSC e sinais consistentes de ${input.classification === "duplication" ? "duplicação" : input.classification === "probable_conflict" ? "conflito" : "variação"}.`
      : level === "medium"
        ? `Confiança média: ${input.gscTotalImpressionsValue.toLocaleString("pt-BR")} impressões no GSC${input.snapshotsCount > 0 ? ` cruzadas com ${input.snapshotsCount} coleta(s) no rank-tracking` : ""}.`
        : "Confiança baixa devido ao volume reduzido de impressões ou sinais ainda mistos.";

  return { level, score: finalScore, reason };
}

export function buildRecommendation(input: {
  classification: CannibalizationClassification;
  isHypothesis: boolean;
  gscConnected: boolean;
  query: string;
  urlDetails: CannibalizationUrlDetail[];
  duplicationReasons: string[];
}): string {
  if (input.classification === "duplication") {
    const primary = input.urlDetails[0]?.url ?? "a URL canônica";
    const reasonText =
      input.duplicationReasons.length > 0
        ? ` (${input.duplicationReasons.join(", ")})`
        : "";
    return `Padronize a URL canônica para ${primary} com redirect 301/canonical e remova variações técnicas${reasonText}.${input.isHypothesis ? " Valide o impacto conectando o GSC." : ""}`;
  }

  if (input.classification === "probable_conflict") {
    const prefix = input.isHypothesis ? "Hipótese: " : "";
    return `${prefix}Defina uma única página principal para "${input.query}", diferencie claramente a intenção da página secundária (ou consolide com 301/canonical) e alinhe âncoras internas.${!input.gscConnected ? " Conecte o GSC para confirmar divisão de impressões e cliques." : ""}`;
  }

  if (input.classification === "legitimate_variant") {
    return `Manter as variantes úteis (tamanhos/cores ou sub-intenções) com linkagem interna apontando para a categoria principal de "${input.query}". Não há necessidade de fusão imediata.${!input.gscConnected ? " Conecte o GSC para acompanhar o share de impressões." : ""}`;
  }

  if (!input.gscConnected) {
    return `Conecte o Google Search Console e acumule mais coletas de rank-tracking para verificar se há divisão de impressões para "${input.query}".`;
  }

  return `Monitorar "${input.query}" nas próximas rodadas antes de alterar URLs; os sinais atuais ainda não comprovam conflito.`;
}
