import { topicKey } from "@/shared/topicResearch";

export const EDITORIAL_STATUSES = [
  "planned",
  "writing",
  "review",
  "published",
] as const;
export type EditorialStatus = (typeof EDITORIAL_STATUSES)[number];

export const EDITORIAL_STATUS_LABELS: Record<EditorialStatus, string> = {
  planned: "Planejada",
  writing: "Em produção",
  review: "Em revisão",
  published: "Publicada",
};

export type MonthlyVolume = {
  year: number;
  month: number;
  searchVolume: number;
};

type PublishWindow = {
  /** Suggested publication day, YYYY-MM-DD. */
  date: string;
  /** Month (1-12) the topic historically peaks in. */
  peakMonth: number;
};

// A topic needs a year of history and a real peak (25% above its monthly
// average) before a window is worth suggesting; otherwise it schedules freely.
const MIN_MONTHS = 12;
const PEAK_RATIO = 1.25;

/**
 * Suggests publishing on the 1st of the month before the topic's next
 * seasonal peak, so the page has time to get indexed. Null when the trend is
 * missing or flat.
 */
export function suggestPublishWindow(
  monthly: MonthlyVolume[],
  today: string,
): PublishWindow | null {
  if (monthly.length < MIN_MONTHS) return null;
  const byMonth = new Map<number, number[]>();
  for (const row of monthly) {
    byMonth.set(row.month, [
      ...(byMonth.get(row.month) ?? []),
      row.searchVolume,
    ]);
  }
  const averages = [...byMonth].map(([month, volumes]) => ({
    month,
    volume: volumes.reduce((sum, v) => sum + v, 0) / volumes.length,
  }));
  const overall =
    averages.reduce((sum, row) => sum + row.volume, 0) / averages.length;
  const peak = averages.reduce((best, row) =>
    row.volume > best.volume ? row : best,
  );
  if (overall <= 0 || peak.volume < overall * PEAK_RATIO) return null;

  const [year, month] = today.split("-").map(Number);
  const publishMonth = peak.month === 1 ? 12 : peak.month - 1;
  // Next occurrence of publishMonth from this month on (this month counts:
  // publishing late in the lead month still beats missing the peak).
  const publishYear = publishMonth >= month ? year : year + 1;
  const date =
    publishYear === year && publishMonth === month
      ? today
      : `${publishYear}-${String(publishMonth).padStart(2, "0")}-01`;
  return { date, peakMonth: peak.month };
}

export type DuplicateCandidate = {
  savedKeywordId: string;
  keyword: string;
  targetUrl: string | null;
};

function urlKey(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.host.replace(/^www\./, "")}${parsed.pathname.replace(/\/+$/, "")}`.toLowerCase();
  } catch {
    return url.trim().toLowerCase();
  }
}

/**
 * Other scheduled topics that would compete with `topic`: same keyword once
 * accents, case and punctuation are ignored, or the same target URL.
 */
export function findDuplicates(
  topic: DuplicateCandidate,
  scheduled: DuplicateCandidate[],
): DuplicateCandidate[] {
  const key = topicKey(topic.keyword);
  const url = topic.targetUrl ? urlKey(topic.targetUrl) : null;
  return scheduled.filter(
    (other) =>
      other.savedKeywordId !== topic.savedKeywordId &&
      (topicKey(other.keyword) === key ||
        (url !== null &&
          other.targetUrl !== null &&
          urlKey(other.targetUrl) === url)),
  );
}
