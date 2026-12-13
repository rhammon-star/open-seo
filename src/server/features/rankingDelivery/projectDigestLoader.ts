import { RankingDigestRepository } from "@/server/features/rankingDigest/repositories/RankingDigestRepository";
import { computeRankingMovements } from "@/server/features/rankingDigest/services/rankingMovementsModel";
import type { RankingAlertFrequency } from "@/types/schemas/rankingSubscriptions";
import {
  pickRunPairForPeriod,
  resolveMarketCountryLabel,
  type ProjectDigestCandidate,
} from "./digestSelection";
import { RankingDeliveryRepository } from "./RankingDeliveryRepository";
import { isRunFreshForFrequency, parseUtcTimestampMs } from "./scheduleWindow";

export function buildDigestLinks(input: {
  baseOrigin: string;
  projectId: string;
  configId: string;
  frequency: RankingAlertFrequency;
  device: "desktop" | "mobile";
}): { reportUrl: string; preferencesUrl: string } {
  const params = new URLSearchParams({
    periodo: input.frequency === "weekly" ? "semanal" : "diario",
    dispositivo: input.device === "mobile" ? "celular" : "desktop",
    configId: input.configId,
  });
  const projectSegment = encodeURIComponent(input.projectId);
  return {
    reportUrl: `${input.baseOrigin}/p/${projectSegment}?${params.toString()}#movimentos`,
    preferencesUrl: `${input.baseOrigin}/p/${projectSegment}#movimentos-preferencias`,
  };
}

/**
 * Loads all fresh, complete rank-check run pairs across a project's active
 * configurations once per (project, frequency) tick so every subscriber on
 * that project shares the same DB reads.
 */
export async function loadProjectCandidates(input: {
  projectId: string;
  frequency: RankingAlertFrequency;
  now: Date;
}): Promise<ProjectDigestCandidate[]> {
  const configs = await RankingDeliveryRepository.listActiveConfigsForProject(
    input.projectId,
  );
  const candidates: ProjectDigestCandidate[] = [];

  for (const config of configs) {
    const runs = await RankingDigestRepository.getCompletedRuns({
      projectId: input.projectId,
      configId: config.id,
    });
    const pair = pickRunPairForPeriod(runs, input.frequency);
    if (!pair) continue;
    if (
      !isRunFreshForFrequency(
        pair.current.startedAt,
        input.frequency,
        input.now,
      )
    ) {
      continue;
    }

    const devices: Array<"desktop" | "mobile"> =
      config.devices === "both" ? ["desktop", "mobile"] : [config.devices];
    const country = resolveMarketCountryLabel(config);
    const currentRunAtMs = parseUtcTimestampMs(pair.current.startedAt);

    for (const device of devices) {
      const snapshots = await RankingDigestRepository.getSnapshots({
        runIds: [pair.current.id, pair.previous.id],
        device,
      });
      const rowsFor = (runId: string) =>
        snapshots
          .filter((snapshot) => snapshot.runId === runId)
          .map(({ keyword, position, url }) => ({ keyword, position, url }));

      candidates.push({
        configId: config.id,
        device,
        country,
        currentRunId: pair.current.id,
        currentRunAt: pair.current.startedAt,
        currentRunAtMs,
        previousRunAt: pair.previous.startedAt,
        movements: computeRankingMovements(
          rowsFor(pair.previous.id),
          rowsFor(pair.current.id),
        ),
      });
    }
  }

  return candidates;
}
