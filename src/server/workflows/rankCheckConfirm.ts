import type { WorkflowStep } from "cloudflare:workers";
import { RankTrackingRepository } from "@/server/features/rank-tracking/repositories/RankTrackingRepository";
import type { RankCheckTaskInput } from "@/server/lib/dataforseo";
import {
  CONFIRM_TOP_POSITION,
  KEYWORDS_PER_BATCH,
} from "@/shared/rank-tracking";
import { pgStep } from "@/server/workflows/pgStep";
import {
  COLLECT_STEP_CONFIG,
  fetchLiveResults,
  isShoppingResultUrl,
  mapResultsToSnapshotRows,
  runQueuedTasks,
  SINGLE_ATTEMPT_STEP_CONFIG,
  type CheckContext,
  type RankCheckResultWithDevice,
} from "@/server/workflows/rankCheckPaths";

// ---------------------------------------------------------------------------
// Confirmation. One reading can catch a lucky position: the same search can
// show the site 2nd, 5th and not at all within a day, mostly when the result
// is a Shopping link. Every top 10 result is read a second time and the worse
// reading is kept, so the tracker never reports a position the site only held
// for a moment. Readings that disagree mark the snapshot unstable.
// ---------------------------------------------------------------------------

/** Readings more than this many positions apart mark the snapshot unstable. */
const UNSTABLE_SPREAD = 3;

/** Live confirmations per metered step, like a live batch of both devices. */
const LIVE_CONFIRMATIONS_PER_STEP = KEYWORDS_PER_BATCH * 2;

type SnapshotRow = Awaited<
  ReturnType<typeof RankTrackingRepository.getSnapshotsForRun>
>[number];

function key(keywordId: string, device: string) {
  return `${keywordId}:${device}`;
}

/** The run's top 10 results, one confirmation task each. */
async function findConfirmations(
  ctx: CheckContext,
): Promise<RankCheckTaskInput[]> {
  const tracked = new Set(ctx.keywords.map((kw) => kw.id));
  const snapshots = await RankTrackingRepository.getSnapshotsForRun(ctx.runId);
  return snapshots.flatMap((s) =>
    s.position !== null &&
    s.position <= CONFIRM_TOP_POSITION &&
    tracked.has(s.trackingKeywordId)
      ? [
          {
            keyword: s.keyword,
            keywordId: s.trackingKeywordId,
            device: s.device,
          },
        ]
      : [],
  );
}

/**
 * Keep the worse of the saved reading and the second one, with not found as
 * the worst. Saving it again is harmless, so a retried step can repeat it.
 */
function confirmedRow(first: SnapshotRow, second: RankCheckResultWithDevice) {
  const keepFirst =
    first.position === null ||
    (second.position !== null && first.position >= second.position);
  const unstable =
    first.unstable ||
    first.position === null ||
    second.position === null ||
    Math.abs(first.position - second.position) > UNSTABLE_SPREAD ||
    isShoppingResultUrl(second.url);
  if (keepFirst) {
    const { id: _id, checkedAt: _checkedAt, ...row } = first;
    return { ...row, unstable };
  }
  const [row] = mapResultsToSnapshotRows(first.runId, [second]);
  return { ...row, unstable };
}

async function saveConfirmations(
  runId: string,
  results: RankCheckResultWithDevice[],
) {
  if (results.length === 0) return;
  const saved = new Map(
    (await RankTrackingRepository.getSnapshotsForRun(runId)).map((s) => [
      key(s.trackingKeywordId, s.device),
      s,
    ]),
  );
  const rows = results.flatMap((second) => {
    const first = saved.get(key(second.keywordId, second.device));
    return first ? [confirmedRow(first, second)] : [];
  });
  if (rows.length > 0) await RankTrackingRepository.upsertSnapshots(rows);
}

/**
 * Read every top 10 result of the run a second time, through the same path as
 * the check (live for manual checks, the queue for scheduled ones), and save
 * the worse reading. A confirmation that fails leaves the first reading.
 */
export async function confirmTopRanks(
  step: WorkflowStep,
  ctx: CheckContext,
  trigger: "manual" | "scheduled",
): Promise<void> {
  const tasks = await pgStep(
    step,
    "find-confirmations",
    COLLECT_STEP_CONFIG,
    () => findConfirmations(ctx),
  );
  if (tasks.length === 0) return;
  console.log(
    `[rank-check] ${ctx.runId} confirming ${tasks.length} top ${CONFIRM_TOP_POSITION} result(s)`,
  );
  if (trigger === "scheduled") {
    await runQueuedTasks(step, ctx, tasks, "confirm-", (results) =>
      saveConfirmations(ctx.runId, results),
    );
    return;
  }
  for (let i = 0; i < tasks.length; i += LIVE_CONFIRMATIONS_PER_STEP) {
    const chunk = tasks.slice(i, i + LIVE_CONFIRMATIONS_PER_STEP);
    const label = `confirm-live-${i / LIVE_CONFIRMATIONS_PER_STEP}`;
    try {
      await pgStep(step, label, SINGLE_ATTEMPT_STEP_CONFIG, async () => {
        const results = await fetchLiveResults(ctx, chunk);
        await saveConfirmations(ctx.runId, results);
        return results.length;
      });
    } catch (error) {
      console.warn(`[rank-check] ${ctx.runId} ${label} failed:`, error);
    }
  }
}
