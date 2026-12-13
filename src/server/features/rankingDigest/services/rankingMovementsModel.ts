type RankingObservation = {
  keyword: string;
  /** null = checked, not found within the tracked depth. */
  position: number | null;
  url: string | null;
};

export type RankingMovementKind =
  | "improved"
  | "declined"
  | "unchanged"
  | "entered"
  | "left"
  | "urlChanged"
  | "firstObservation";

type RankingMovement = {
  keyword: string;
  kind: RankingMovementKind;
  previousPosition: number | null;
  currentPosition: number | null;
  /** Positive = moved up (12 -> 7 = +5); null when either side is unranked. */
  delta: number | null;
  previousUrl: string | null;
  currentUrl: string | null;
};

export type RankingUrlGroup = {
  url: string | null;
  movements: RankingMovement[];
  /** Sums are kept apart so opposite movements never cancel each other. */
  positionsGained: number;
  positionsLost: number;
};

export type RankingMovementsResult = {
  groups: RankingUrlGroup[];
  counts: Record<RankingMovementKind, number>;
  /** Keywords with no row in the current run (failed check): never a drop. */
  notChecked: number;
};

function classify(
  previous: RankingObservation | undefined,
  current: RankingObservation,
): RankingMovement {
  const base = {
    keyword: current.keyword,
    previousPosition: previous?.position ?? null,
    currentPosition: current.position,
    previousUrl: previous?.url ?? null,
    currentUrl: current.url,
    delta: null,
  };
  if (!previous) return { ...base, kind: "firstObservation" };
  if (previous.position === null && current.position === null) {
    return { ...base, kind: "unchanged" };
  }
  if (previous.position === null) return { ...base, kind: "entered" };
  if (current.position === null) return { ...base, kind: "left" };
  const delta = previous.position - current.position;
  const urlChanged =
    previous.url !== null &&
    current.url !== null &&
    previous.url !== current.url;
  if (urlChanged) return { ...base, delta, kind: "urlChanged" };
  if (delta > 0) return { ...base, delta, kind: "improved" };
  if (delta < 0) return { ...base, delta, kind: "declined" };
  return { ...base, delta, kind: "unchanged" };
}

/**
 * Compares two complete runs. Only keywords present in the current run are
 * classified: a keyword missing from the previous run is a first observation,
 * and one missing from the current run (failed check) is counted apart.
 */
export function computeRankingMovements(
  previousRows: RankingObservation[],
  currentRows: RankingObservation[],
): RankingMovementsResult {
  const previousByKeyword = new Map(previousRows.map((r) => [r.keyword, r]));
  const currentKeywords = new Set(currentRows.map((r) => r.keyword));
  const counts: Record<RankingMovementKind, number> = {
    improved: 0,
    declined: 0,
    unchanged: 0,
    entered: 0,
    left: 0,
    urlChanged: 0,
    firstObservation: 0,
  };
  const groups = new Map<string | null, RankingUrlGroup>();

  for (const current of currentRows) {
    const movement = classify(previousByKeyword.get(current.keyword), current);
    counts[movement.kind] += 1;
    if (movement.kind === "unchanged") continue;
    // A keyword that left the range has no current URL; group by its old one.
    const url =
      movement.kind === "left" ? movement.previousUrl : movement.currentUrl;
    const group = groups.get(url) ?? {
      url,
      movements: [],
      positionsGained: 0,
      positionsLost: 0,
    };
    group.movements.push(movement);
    if (movement.kind === "improved") group.positionsGained += movement.delta!;
    if (movement.kind === "declined") group.positionsLost += -movement.delta!;
    groups.set(url, group);
  }

  const notChecked = previousRows.filter(
    (r) => !currentKeywords.has(r.keyword),
  ).length;
  return { groups: [...groups.values()], counts, notChecked };
}
