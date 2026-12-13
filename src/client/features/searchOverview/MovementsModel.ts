import { sort } from "remeda";
import { z } from "zod";
import type {
  RankingMovementKind,
  RankingMovementsResult,
  RankingUrlGroup,
} from "@/server/features/rankingDigest/services/rankingMovementsModel";
import type { getRankingMovements } from "@/serverFunctions/rankingDigest";
import type { getRankingSubscription } from "@/serverFunctions/rankingSubscriptions";
import type { RankTrackingConfig } from "@/types/schemas/rank-tracking";

export const movementsPeriodSchema = z.enum(["daily", "weekly"]);
export type MovementsPeriod = z.infer<typeof movementsPeriodSchema>;

export const movementsDeviceSchema = z.enum(["desktop", "mobile"]);
export type MovementsDevice = z.infer<typeof movementsDeviceSchema>;

export const movementsTabSchema = z.enum([
  "improved",
  "declined",
  "entered",
  "left",
  "urlChanged",
]);
export type MovementsTab = z.infer<typeof movementsTabSchema>;

export const movementsSortSchema = z.enum([
  "magnitude_desc",
  "magnitude_asc",
  "queries_desc",
  "best_position",
  "url_asc",
]);
export type MovementsSort = z.infer<typeof movementsSortSchema>;

export const transitionFilterSchema = z.enum([
  "all",
  "any_top",
  "entered_top3",
  "left_top3",
  "entered_top10",
  "left_top10",
]);
export type TransitionFilter = z.infer<typeof transitionFilterSchema>;

export const minChangeFilterSchema = z.enum(["0", "2", "3", "5", "10"]);
export type MinChangeFilter = z.infer<typeof minChangeFilterSchema>;

export type RankingMovementsResponse = Awaited<
  ReturnType<typeof getRankingMovements>
>;
export type RankingSubscriptionView = Awaited<
  ReturnType<typeof getRankingSubscription>
>;
export type RankingMovementItem = RankingUrlGroup["movements"][number];

export interface TopTransitions {
  enteredTop3: boolean;
  leftTop3: boolean;
  enteredTop10: boolean;
  leftTop10: boolean;
}

export interface MovementRowView extends RankingMovementItem {
  transitions: TopTransitions;
}

export interface MovementUrlGroupView {
  key: string;
  url: string | null;
  movements: MovementRowView[];
  tabPositionsGained: number;
  tabPositionsLost: number;
  allPositionsGained: number;
  allPositionsLost: number;
  oppositeDeclinedCount: number;
  oppositeImprovedCount: number;
  maxMagnitude: number;
  bestCurrentPosition: number | null;
  bestPreviousPosition: number | null;
  top3Entered: number;
  top3Left: number;
  top10Entered: number;
  top10Left: number;
}

export interface MovementsSummary {
  counts: Record<RankingMovementKind, number>;
  notChecked: number;
  positionsGained: number;
  positionsLost: number;
  top3: { entered: number; left: number };
  top10: { entered: number; left: number };
  totalChanges: number;
  hasAnyChange: boolean;
}

export interface MovementsFilterState {
  tab: MovementsTab;
  search: string;
  minChange: MinChangeFilter;
  transition: TransitionFilter;
  sortBy: MovementsSort;
}

export function resolveEffectiveDevice(
  requested: MovementsDevice,
  configDevices: RankTrackingConfig["devices"],
): MovementsDevice {
  if (configDevices === "desktop" || configDevices === "mobile") {
    return configDevices;
  }
  return requested;
}

export function classifyTopTransitions(
  movement: Pick<
    RankingMovementItem,
    "kind" | "previousPosition" | "currentPosition"
  >,
): TopTransitions {
  if (movement.kind === "firstObservation") {
    return {
      enteredTop3: false,
      leftTop3: false,
      enteredTop10: false,
      leftTop10: false,
    };
  }
  const prev = movement.previousPosition;
  const curr = movement.currentPosition;
  return {
    enteredTop3: curr !== null && curr <= 3 && (prev === null || prev > 3),
    leftTop3: prev !== null && prev <= 3 && (curr === null || curr > 3),
    enteredTop10: curr !== null && curr <= 10 && (prev === null || prev > 10),
    leftTop10: prev !== null && prev <= 10 && (curr === null || curr > 10),
  };
}

export function computeMovementsSummary(
  data: RankingMovementsResult,
): MovementsSummary {
  let positionsGained = 0;
  let positionsLost = 0;
  const top3 = { entered: 0, left: 0 };
  const top10 = { entered: 0, left: 0 };

  for (const group of data.groups) {
    positionsGained += group.positionsGained;
    positionsLost += group.positionsLost;
    for (const movement of group.movements) {
      const t = classifyTopTransitions(movement);
      if (t.enteredTop3) top3.entered += 1;
      if (t.leftTop3) top3.left += 1;
      if (t.enteredTop10) top10.entered += 1;
      if (t.leftTop10) top10.left += 1;
    }
  }

  const totalChanges =
    data.counts.improved +
    data.counts.declined +
    data.counts.entered +
    data.counts.left +
    data.counts.urlChanged;

  return {
    counts: data.counts,
    notChecked: data.notChecked,
    positionsGained,
    positionsLost,
    top3,
    top10,
    totalChanges,
    hasAnyChange: totalChanges > 0,
  };
}

function matchesTransitionFilter(
  t: TopTransitions,
  filter: TransitionFilter,
): boolean {
  switch (filter) {
    case "all":
      return true;
    case "any_top":
      return t.enteredTop3 || t.leftTop3 || t.enteredTop10 || t.leftTop10;
    case "entered_top3":
      return t.enteredTop3;
    case "left_top3":
      return t.leftTop3;
    case "entered_top10":
      return t.enteredTop10;
    case "left_top10":
      return t.leftTop10;
  }
}

function comparePositionAsc(a: number | null, b: number | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a - b;
}

function compareUrlAsc(a: MovementUrlGroupView, b: MovementUrlGroupView) {
  return (a.url ?? "\uffff").localeCompare(b.url ?? "\uffff", "pt-BR");
}

function minPosition(values: (number | null)[]): number | null {
  let best: number | null = null;
  for (const value of values) {
    if (value !== null && (best === null || value < best)) best = value;
  }
  return best;
}

export function buildUrlGroupViews(
  data: RankingMovementsResult,
  filters: MovementsFilterState,
): MovementUrlGroupView[] {
  const query = filters.search.trim().toLowerCase();
  const minDelta = Number(filters.minChange);
  const appliesMinDelta =
    minDelta > 0 &&
    (filters.tab === "improved" ||
      filters.tab === "declined" ||
      filters.tab === "urlChanged");

  const views: MovementUrlGroupView[] = [];

  for (const group of data.groups) {
    let oppositeDeclinedCount = 0;
    let oppositeImprovedCount = 0;
    const matched: MovementRowView[] = [];

    for (const movement of group.movements) {
      if (movement.kind === "declined") oppositeDeclinedCount += 1;
      if (movement.kind === "improved") oppositeImprovedCount += 1;
      if (movement.kind !== filters.tab) continue;

      const transitions = classifyTopTransitions(movement);
      if (!matchesTransitionFilter(transitions, filters.transition)) continue;
      if (
        appliesMinDelta &&
        (movement.delta === null || Math.abs(movement.delta) < minDelta)
      ) {
        continue;
      }
      if (query.length > 0) {
        const haystack = [
          group.url ?? "",
          movement.keyword,
          movement.previousUrl ?? "",
          movement.currentUrl ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(query)) continue;
      }

      matched.push({ ...movement, transitions });
    }

    if (matched.length === 0) continue;

    const sortedMovements = sort(
      matched,
      (a, b) =>
        Math.abs(b.delta ?? 0) - Math.abs(a.delta ?? 0) ||
        comparePositionAsc(a.currentPosition, b.currentPosition) ||
        a.keyword.localeCompare(b.keyword, "pt-BR"),
    );

    let tabPositionsGained = 0;
    let tabPositionsLost = 0;
    let maxMagnitude = 0;
    let top3Entered = 0;
    let top3Left = 0;
    let top10Entered = 0;
    let top10Left = 0;

    for (const row of sortedMovements) {
      if (row.delta !== null) {
        if (row.delta > 0) tabPositionsGained += row.delta;
        if (row.delta < 0) tabPositionsLost += -row.delta;
        maxMagnitude = Math.max(maxMagnitude, Math.abs(row.delta));
      }
      if (row.transitions.enteredTop3) top3Entered += 1;
      if (row.transitions.leftTop3) top3Left += 1;
      if (row.transitions.enteredTop10) top10Entered += 1;
      if (row.transitions.leftTop10) top10Left += 1;
    }

    views.push({
      key: group.url ?? "__sem_url__",
      url: group.url,
      movements: sortedMovements,
      tabPositionsGained,
      tabPositionsLost,
      allPositionsGained: group.positionsGained,
      allPositionsLost: group.positionsLost,
      oppositeDeclinedCount,
      oppositeImprovedCount,
      maxMagnitude,
      bestCurrentPosition: minPosition(
        sortedMovements.map((m) => m.currentPosition),
      ),
      bestPreviousPosition: minPosition(
        sortedMovements.map((m) => m.previousPosition),
      ),
      top3Entered,
      top3Left,
      top10Entered,
      top10Left,
    });
  }

  return sort(views, (a, b) => {
    switch (filters.sortBy) {
      case "magnitude_desc":
        return (
          b.maxMagnitude - a.maxMagnitude ||
          b.movements.length - a.movements.length ||
          compareUrlAsc(a, b)
        );
      case "magnitude_asc":
        return (
          a.maxMagnitude - b.maxMagnitude ||
          a.movements.length - b.movements.length ||
          compareUrlAsc(a, b)
        );
      case "queries_desc":
        return (
          b.movements.length - a.movements.length ||
          b.maxMagnitude - a.maxMagnitude ||
          compareUrlAsc(a, b)
        );
      case "best_position":
        return (
          comparePositionAsc(a.bestCurrentPosition, b.bestCurrentPosition) ||
          b.maxMagnitude - a.maxMagnitude ||
          compareUrlAsc(a, b)
        );
      case "url_asc":
        return compareUrlAsc(a, b);
    }
  });
}
