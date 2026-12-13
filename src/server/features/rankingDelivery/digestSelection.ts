import { sortBy } from "remeda";
import {
  type RankingMovementKind,
  type RankingMovementsResult,
  type RankingUrlGroup,
} from "@/server/features/rankingDigest/services/rankingMovementsModel";
import {
  formatLocationLabel,
  getIsoCountryCode,
  LOCATION_OPTIONS,
} from "@/shared/keyword-locations";
import type { RankingAlertFrequency } from "@/types/schemas/rankingSubscriptions";
import { parseUtcTimestampMs } from "./scheduleWindow";

const DAY_MS = 24 * 60 * 60 * 1000;

type CompletedRankRun = {
  id: string;
  startedAt: string;
  keywordsTotal: number;
  keywordsChecked: number;
};

export type ProjectDigestCandidate = {
  configId: string;
  device: "desktop" | "mobile";
  country: string;
  currentRunId: string;
  currentRunAt: string;
  currentRunAtMs: number;
  previousRunAt: string;
  movements: RankingMovementsResult;
};

type SubscriberDigestSelection =
  | { kind: "no_new_run" }
  | { kind: "no_movements"; rankCheckRunId: string }
  | {
      kind: "ready";
      candidate: ProjectDigestCandidate;
      filteredMovements: RankingMovementsResult;
      significantCount: number;
    };

function utcDay(timestamp: string): string {
  return new Date(parseUtcTimestampMs(timestamp)).toISOString().slice(0, 10);
}

/**
 * Mirrors 053's run selection: only complete (non-partial) runs qualify; daily
 * compares distinct UTC days, weekly requires at least 7 days between runs.
 */
export function pickRunPairForPeriod(
  runs: CompletedRankRun[],
  frequency: RankingAlertFrequency,
): { current: CompletedRankRun; previous: CompletedRankRun } | null {
  const full = runs.filter(
    (run) => run.keywordsTotal > 0 && run.keywordsChecked >= run.keywordsTotal,
  );
  const current = full[0];
  if (!current) return null;
  const currentMs = parseUtcTimestampMs(current.startedAt);
  if (Number.isNaN(currentMs)) return null;
  const previous = full.slice(1).find((run) => {
    const runMs = parseUtcTimestampMs(run.startedAt);
    if (Number.isNaN(runMs)) return false;
    if (utcDay(run.startedAt) === utcDay(current.startedAt)) return false;
    return frequency === "daily" || runMs <= currentMs - 7 * DAY_MS;
  });
  return previous ? { current, previous } : null;
}

/**
 * Applies the subscriber's `minPositionChange` threshold from 055:
 * - `improved` and `declined` require `|delta| >= minPositionChange`;
 * - `entered`, `left`, and `urlChanged` always pass as structural changes.
 */
export function filterMovementsByThreshold(
  movements: RankingMovementsResult,
  minPositionChange: number,
): RankingMovementsResult {
  const counts: Record<RankingMovementKind, number> = {
    improved: 0,
    declined: 0,
    unchanged: movements.counts.unchanged,
    entered: 0,
    left: 0,
    urlChanged: 0,
    firstObservation: movements.counts.firstObservation,
  };
  const groups: RankingUrlGroup[] = [];

  for (const group of movements.groups) {
    const kept = group.movements.filter((movement) => {
      if (movement.kind === "improved" || movement.kind === "declined") {
        return (
          movement.delta !== null &&
          Math.abs(movement.delta) >= minPositionChange
        );
      }
      return (
        movement.kind === "entered" ||
        movement.kind === "left" ||
        movement.kind === "urlChanged"
      );
    });
    if (kept.length === 0) continue;

    let positionsGained = 0;
    let positionsLost = 0;
    for (const movement of kept) {
      counts[movement.kind] += 1;
      if (movement.kind === "improved" && movement.delta !== null) {
        positionsGained += movement.delta;
      }
      if (movement.kind === "declined" && movement.delta !== null) {
        positionsLost += -movement.delta;
      }
    }
    groups.push({
      url: group.url,
      movements: kept,
      positionsGained,
      positionsLost,
    });
  }

  return {
    groups,
    counts,
    notChecked: movements.notChecked,
  };
}

function countSignificantMovements(movements: RankingMovementsResult): number {
  return (
    movements.counts.improved +
    movements.counts.declined +
    movements.counts.entered +
    movements.counts.left +
    movements.counts.urlChanged
  );
}

const ptBrRegionNames =
  typeof Intl !== "undefined" && "DisplayNames" in Intl
    ? new Intl.DisplayNames(["pt-BR"], { type: "region" })
    : null;

export function resolveMarketCountryLabel(config: {
  locationCode: number;
  locationName: string | null;
}): string {
  const localName = config.locationName?.trim();
  if (localName) {
    return formatLocationLabel(localName, 2);
  }
  const option = LOCATION_OPTIONS.find(
    (entry) => entry.code === config.locationCode,
  );
  if (!option) return String(config.locationCode);
  const isoUpper = getIsoCountryCode(config.locationCode).toUpperCase();
  return ptBrRegionNames?.of(isoUpper) ?? option.label;
}

/**
 * Picks one consolidated digest candidate for a project and subscriber:
 * - excludes runs already delivered (or older/equal to the last delivered run),
 * - applies `minPositionChange`,
 * - selects the candidate with the most qualifying movements so the email
 *   carries accurate device/country labels and sends at most once per project.
 */
export function selectProjectCandidateForSubscriber(
  candidates: ProjectDigestCandidate[],
  subscriber: {
    minPositionChange: number;
    sentRunIds: ReadonlySet<string>;
    latestSentRunAtMs: number | null;
  },
): SubscriberDigestSelection {
  const freshUnsent = candidates.filter((candidate) => {
    if (subscriber.sentRunIds.has(candidate.currentRunId)) return false;
    if (
      subscriber.latestSentRunAtMs !== null &&
      candidate.currentRunAtMs <= subscriber.latestSentRunAtMs
    ) {
      return false;
    }
    return true;
  });

  if (freshUnsent.length === 0) {
    return { kind: "no_new_run" };
  }

  const evaluated = freshUnsent.map((candidate) => {
    const filteredMovements = filterMovementsByThreshold(
      candidate.movements,
      subscriber.minPositionChange,
    );
    return {
      candidate,
      filteredMovements,
      significantCount: countSignificantMovements(filteredMovements),
    };
  });

  const withMovements = evaluated.filter((item) => item.significantCount > 0);
  if (withMovements.length === 0) {
    const newest = sortBy(
      freshUnsent,
      (item) => -item.currentRunAtMs,
      (item) => item.configId,
    )[0];
    return {
      kind: "no_movements",
      rankCheckRunId: newest.currentRunId,
    };
  }

  const winner = sortBy(
    withMovements,
    (item) => -item.significantCount,
    (item) => -item.candidate.currentRunAtMs,
    (item) => (item.candidate.device === "desktop" ? 0 : 1),
    (item) => item.candidate.configId,
  )[0];

  return {
    kind: "ready",
    candidate: winner.candidate,
    filteredMovements: winner.filteredMovements,
    significantCount: winner.significantCount,
  };
}
