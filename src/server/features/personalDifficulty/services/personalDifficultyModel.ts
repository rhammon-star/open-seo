import {
  clampScore,
  evaluateBacklinkFactor,
  evaluatePositionFactor,
  evaluateTopicalFactor,
  type PersonalDifficultySignals,
} from "@/server/features/personalDifficulty/services/personalDifficultyFactors";
import type {
  PersonalDifficultyConfidenceLevel,
  PersonalDifficultyEstimate,
} from "@/types/schemas/personalDifficulty";

export function calculatePersonalDifficulty(
  signals: PersonalDifficultySignals,
): PersonalDifficultyEstimate {
  const rawFactors = [
    evaluatePositionFactor(signals),
    evaluateBacklinkFactor(signals),
    evaluateTopicalFactor(signals),
  ];

  const availableFactors = rawFactors.filter(
    (factor) => factor.available && factor.score !== null,
  );
  const availableWeightSum = availableFactors.reduce(
    (sum, factor) => sum + factor.weight,
    0,
  );

  const factors = rawFactors.map((factor) => ({
    ...factor,
    effectiveWeight:
      availableWeightSum > 0 && factor.available
        ? Math.round((factor.weight / availableWeightSum) * 1000) / 1000
        : 0,
  }));

  const sufficientEvidence =
    Boolean(signals.targetDomain) && availableFactors.length >= 2;
  const personalizedDifficulty = sufficientEvidence
    ? clampScore(
        Math.round(
          factors.reduce(
            (sum, f) =>
              sum + (f.score !== null ? f.score * f.effectiveWeight : 0),
            0,
          ),
        ),
        0,
        100,
      )
    : null;

  const top10SampleSize = signals.serpItems.filter(
    (item) => item.rank <= 10,
  ).length;

  let confidenceLevel: PersonalDifficultyConfidenceLevel = "low";
  let confidenceScore = 25;
  let confidenceReason =
    "Evidência insuficiente: são necessários pelo menos 2 fatores com dados reais para exibir a estimativa.";

  if (sufficientEvidence && availableFactors.length === 3) {
    confidenceLevel = top10SampleSize >= 5 ? "high" : "medium";
    confidenceScore = top10SampleSize >= 5 ? 88 : 72;
    confidenceReason =
      "Todos os 3 fatores (posição, força relativa de backlinks e relevância temática) contam com dados disponíveis.";
  } else if (sufficientEvidence) {
    confidenceLevel = "medium";
    confidenceScore = Math.round(45 + availableWeightSum * 30);
    confidenceReason = `${availableFactors.length} de 3 fatores disponíveis (${Math.round(availableWeightSum * 100)}% dos pesos nominais).`;
  }

  const limitations: string[] = [];
  if (!signals.targetDomain) {
    limitations.push(
      "Nenhum domínio configurado no projeto ou informado para comparação.",
    );
  }
  if (top10SampleSize === 0) {
    limitations.push(
      "Análise da SERP top 10 ainda não carregada para este termo; carregue a SERP para comparar backlinks e temas dos concorrentes.",
    );
  }
  if (!signals.domainBacklinks) {
    limitations.push(
      "Sem perfil de backlinks em cache/histórico para o domínio alvo (nenhuma chamada paga foi disparada automaticamente).",
    );
  }
  if (signals.auditPages.length === 0 && signals.gscTopicalPages.length === 0) {
    limitations.push(
      "Sem auditoria concluída nem dados do GSC para aprofundar a relevância temática do domínio.",
    );
  }

  const sourcesUsed = [
    ...new Set(
      availableFactors.map((f) => f.source).filter((s) => s !== "Indisponível"),
    ),
  ];

  return {
    projectId: signals.projectId,
    keyword: signals.keyword,
    targetDomain: signals.targetDomain,
    generalKd: signals.generalKd,
    available: sufficientEvidence,
    personalizedDifficulty,
    hiddenReason: sufficientEvidence
      ? null
      : !signals.targetDomain
        ? "Domínio não configurado: informe um domínio ou configure o domínio do projeto."
        : "Estimativa oculta por evidência insuficiente (menos de 2 fatores disponíveis).",
    confidence: {
      level: confidenceLevel,
      score: confidenceScore,
      reason: confidenceReason,
    },
    coverage: {
      availableFactorsCount: availableFactors.length,
      totalFactorsCount: rawFactors.length,
      weightCoverageRatio: Math.round(availableWeightSum * 100) / 100,
      sourcesUsed,
      top10SampleSize,
    },
    factors,
    limitations,
  };
}
