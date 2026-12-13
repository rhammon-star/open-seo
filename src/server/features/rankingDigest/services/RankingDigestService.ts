import { RankTrackingRepository } from "@/server/features/rank-tracking/repositories/RankTrackingRepository";
import { RankingDigestRepository } from "@/server/features/rankingDigest/repositories/RankingDigestRepository";
import {
  computeRankingMovements,
  type RankingMovementsResult,
} from "@/server/features/rankingDigest/services/rankingMovementsModel";
import { AppError } from "@/server/lib/errors";
import type { RankingMovementsInput } from "@/types/schemas/rankingDigest";

const DAY_MS = 24 * 60 * 60 * 1000;

type Run = {
  id: string;
  startedAt: string;
  keywordsTotal: number;
  keywordsChecked: number;
};

function toMs(timestamp: string): number {
  // SQLite stores "YYYY-MM-DD HH:MM:SS" in UTC; Postgres stores ISO strings.
  const iso = timestamp.includes("T")
    ? timestamp
    : `${timestamp.replace(" ", "T")}Z`;
  return new Date(iso).getTime();
}

function utcDay(timestamp: string): string {
  return new Date(toMs(timestamp)).toISOString().slice(0, 10);
}

/** Runs ordered newest first; picks the comparison pair for the period. */
function pickRunPair(
  runs: Run[],
  period: "daily" | "weekly",
): { current: Run; previous: Run } | null {
  // A run that checked fewer keywords than planned is a partial sample.
  const full = runs.filter(
    (r) => r.keywordsTotal > 0 && r.keywordsChecked >= r.keywordsTotal,
  );
  const current = full[0];
  if (!current) return null;
  const currentMs = toMs(current.startedAt);
  const previous = full.slice(1).find((r) => {
    if (utcDay(r.startedAt) === utcDay(current.startedAt)) return false;
    return period === "daily" || toMs(r.startedAt) <= currentMs - 7 * DAY_MS;
  });
  return previous ? { current, previous } : null;
}

type RankingMovementsResponse =
  | { status: "insufficient_data" }
  | ({
      status: "ok";
      /** Tracked SERP position, not the Search Console average position. */
      positionSource: "rank_tracking";
      currentRunAt: string;
      previousRunAt: string;
    } & RankingMovementsResult);

/**
 * Shared by the dashboard and the e-mail digest. Reads only data already
 * collected by rank tracking; makes no paid calls.
 */
async function getMovements(
  projectId: string,
  input: RankingMovementsInput,
): Promise<RankingMovementsResponse> {
  const config = await RankTrackingRepository.getConfigById({
    configId: input.configId,
    projectId,
  });
  if (!config)
    throw new AppError("NOT_FOUND", "Rank tracking config not found");
  if (config.devices !== "both" && config.devices !== input.device) {
    return { status: "insufficient_data" };
  }

  const runs = await RankingDigestRepository.getCompletedRuns({
    projectId,
    configId: config.id,
  });
  const pair = pickRunPair(runs, input.period);
  if (!pair) return { status: "insufficient_data" };

  const snapshots = await RankingDigestRepository.getSnapshots({
    runIds: [pair.current.id, pair.previous.id],
    device: input.device,
  });
  const wanted = input.keyword?.toLowerCase();
  const rowsFor = (runId: string) =>
    snapshots
      .filter(
        (s) =>
          s.runId === runId && (!wanted || s.keyword.toLowerCase() === wanted),
      )
      .map(({ keyword, position, url }) => ({ keyword, position, url }));

  return {
    status: "ok",
    positionSource: "rank_tracking",
    currentRunAt: pair.current.startedAt,
    previousRunAt: pair.previous.startedAt,
    ...computeRankingMovements(
      rowsFor(pair.previous.id),
      rowsFor(pair.current.id),
    ),
  };
}

export const RankingDigestService = { getMovements };
