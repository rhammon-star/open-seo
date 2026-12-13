import { z } from "zod";
import {
  formatPosition,
  formatSectionHeading,
  formatSignedDelta,
  MAX_HIGHLIGHTS,
  renderRankingDigestHtml,
  safeUrl,
  type DigestBucketKey,
  type DigestRow,
  type DigestSection,
} from "@/server/email/rankingDigest/rankingDigestHtml";
import type { RankingMovementsResult } from "@/server/features/rankingDigest/services/rankingMovementsModel";

/**
 * Ponto de entrada para a tarefa 057 (envio): monta assunto, texto e HTML
 * responsivos (com suporte a tema escuro) do resumo de ranking a partir do
 * contrato de 053. Não envia e-mail. Retorna null quando não há mudanças ou
 * quando há dados insuficientes, para nunca enviar relatório vazio.
 */

const DEVICE_LABEL = { desktop: "Desktop", mobile: "Celular" } as const;
const PERIOD_LABEL = { daily: "diário", weekly: "semanal" } as const;

const KIND_TO_BUCKET = {
  improved: "up",
  declined: "down",
  entered: "entered",
  left: "left",
  urlChanged: "swapped",
} as const;

function normalizeReportUrl(rawUrl: string): string {
  const safe = safeUrl(rawUrl);
  if (!safe) {
    throw new Error("Ranking digest reportUrl must be a safe http(s) URL");
  }
  const url = new URL(safe);
  if (!url.hash) {
    url.hash = "movimentos";
  }
  return url.href;
}

function isValidCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

const safeHttpUrlSchema = z
  .string()
  .trim()
  .refine((value) => safeUrl(value) !== null, {
    message: "Link must be a safe http(s) URL",
  });

const movementSchema = z.object({
  keyword: z.string().min(1),
  kind: z.enum([
    "improved",
    "declined",
    "unchanged",
    "entered",
    "left",
    "urlChanged",
    "firstObservation",
  ]),
  previousPosition: z.number().int().positive().nullable(),
  currentPosition: z.number().int().positive().nullable(),
  delta: z.number().int().nullable(),
  previousUrl: z.string().nullable(),
  currentUrl: z.string().nullable(),
});

const urlGroupSchema = z.object({
  url: z.string().nullable(),
  movements: z.array(movementSchema),
  positionsGained: z.number().int().nonnegative(),
  positionsLost: z.number().int().nonnegative(),
});

const movementsOkSchema = z.object({
  status: z.literal("ok").optional(),
  positionSource: z.literal("rank_tracking").optional(),
  currentRunAt: z.string().optional(),
  previousRunAt: z.string().optional(),
  groups: z.array(urlGroupSchema),
  counts: z.record(z.string(), z.number().int().nonnegative()),
  notChecked: z.number().int().nonnegative(),
});

const rankingDigestEmailInputSchema = z.object({
  projectName: z.string().trim().min(1).max(200),
  date: z
    .string()
    .trim()
    .refine(isValidCalendarDate, { message: "date must be YYYY-MM-DD" }),
  device: z.enum(["desktop", "mobile"]),
  country: z.string().trim().min(1).max(100),
  period: z.enum(["daily", "weekly"]),
  movements: z.union([
    z.object({ status: z.literal("insufficient_data") }),
    movementsOkSchema,
  ]),
  reportUrl: safeHttpUrlSchema,
  preferencesUrl: safeHttpUrlSchema,
});

type DigestMovements =
  | { status: "insufficient_data" }
  | (RankingMovementsResult & {
      status?: "ok";
      positionSource?: "rank_tracking";
      currentRunAt?: string;
      previousRunAt?: string;
    });

export type RankingDigestEmailInput = {
  projectName: string;
  /** Data do resumo, YYYY-MM-DD. */
  date: string;
  device: "desktop" | "mobile";
  country: string;
  period: "daily" | "weekly";
  movements: DigestMovements;
  /** Links autenticados (já assinados/validados pelo chamador). */
  reportUrl: string;
  preferencesUrl: string;
};

export type RankingDigestEmail = {
  subject: string;
  text: string;
  html: string;
};

function sanitizeHeaderText(value: string): string {
  let out = "";
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    out += code <= 0x1f || code === 0x7f ? " " : value[i];
  }
  return out.replace(/\s+/g, " ").trim();
}

function formatDate(date: string): string {
  const [y, m, d] = date.split("-");
  return `${d}/${m}/${y}`;
}

function formatRunDate(timestamp: string | undefined): string | null {
  if (!timestamp) return null;
  const trimmed = timestamp.trim();
  if (!trimmed) return null;
  const iso = trimmed.includes("T") ? trimmed : `${trimmed.replace(" ", "T")}Z`;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  const day = String(parsed.getUTCDate()).padStart(2, "0");
  const month = String(parsed.getUTCMonth() + 1).padStart(2, "0");
  const year = parsed.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

function tieBreak(a: DigestRow, b: DigestRow): number {
  return (
    a.keyword.localeCompare(b.keyword, "pt-BR") ||
    (a.url ?? "").localeCompare(b.url ?? "", "pt-BR")
  );
}

function byMagnitude(a: DigestRow, b: DigestRow): number {
  return Math.abs(b.delta ?? 0) - Math.abs(a.delta ?? 0) || tieBreak(a, b);
}

function collectRows(
  movements: RankingMovementsResult,
): Record<DigestBucketKey, DigestRow[]> {
  const buckets: Record<DigestBucketKey, DigestRow[]> = {
    up: [],
    down: [],
    entered: [],
    left: [],
    swapped: [],
  };

  for (const group of movements.groups) {
    for (const m of group.movements) {
      if (m.kind === "unchanged" || m.kind === "firstObservation") continue;
      buckets[KIND_TO_BUCKET[m.kind]].push({
        kind: m.kind,
        url: group.url,
        previousUrl: m.previousUrl,
        currentUrl: m.currentUrl ?? group.url,
        keyword: m.keyword,
        previous: m.previousPosition,
        current: m.currentPosition,
        delta: m.delta,
      });
    }
  }

  buckets.up.sort(byMagnitude);
  buckets.down.sort(byMagnitude);
  buckets.entered.sort(
    (a, b) =>
      (a.current ?? Number.MAX_SAFE_INTEGER) -
        (b.current ?? Number.MAX_SAFE_INTEGER) || tieBreak(a, b),
  );
  buckets.left.sort(
    (a, b) =>
      (a.previous ?? Number.MAX_SAFE_INTEGER) -
        (b.previous ?? Number.MAX_SAFE_INTEGER) || tieBreak(a, b),
  );
  buckets.swapped.sort(byMagnitude);

  return buckets;
}

function rowText(row: DigestRow, device: string, country: string): string {
  const location =
    row.kind === "urlChanged"
      ? `${row.previousUrl ?? "(sem URL)"} -> ${row.currentUrl ?? "(sem URL)"}`
      : (row.url ?? "(sem URL)");
  return `- ${location}\n  "${row.keyword}" · ${device} · ${country} · ${formatPosition(row.previous)} -> ${formatPosition(row.current)} (${formatSignedDelta(row.delta)})`;
}

function renderSectionText(
  section: DigestSection,
  device: string,
  country: string,
): string {
  const shown = section.rows.slice(0, MAX_HIGHLIGHTS);
  return `${formatSectionHeading(section)}\n${shown.map((r) => rowText(r, device, country)).join("\n")}`;
}

function buildSubject(
  projectName: string,
  date: string,
  buckets: Record<DigestBucketKey, DigestRow[]>,
): string {
  const extras: Array<[DigestBucketKey, string]> = [
    ["entered", "entraram"],
    ["left", "saíram"],
    ["swapped", "trocaram"],
  ];
  const parts = [
    `${buckets.up.length} subiram`,
    `${buckets.down.length} caíram`,
    ...extras
      .filter(([key]) => buckets[key].length > 0)
      .map(([key, label]) => `${buckets[key].length} ${label}`),
  ];
  return `${sanitizeHeaderText(projectName)}: ${date} · ${parts.join(", ")}`;
}

export function buildRankingDigestEmail(
  rawInput: RankingDigestEmailInput,
): RankingDigestEmail | null {
  const input = rankingDigestEmailInputSchema.parse(rawInput);
  const reportUrl = normalizeReportUrl(input.reportUrl);
  const preferencesUrl = safeUrl(input.preferencesUrl);
  if (!preferencesUrl) {
    throw new Error("Ranking digest preferencesUrl must be a safe http(s) URL");
  }

  if (
    "status" in input.movements &&
    input.movements.status === "insufficient_data"
  ) {
    return null;
  }

  const movements = input.movements as RankingMovementsResult & {
    currentRunAt?: string;
    previousRunAt?: string;
  };
  const buckets = collectRows(movements);
  const sections: DigestSection[] = [
    { title: "Páginas que subiram", rows: buckets.up },
    { title: "Páginas que caíram", rows: buckets.down },
    { title: "Entraram no ranking", rows: buckets.entered },
    { title: "Saíram do ranking", rows: buckets.left },
    { title: "Trocaram de URL", rows: buckets.swapped },
  ].filter((s) => s.rows.length > 0);
  if (sections.length === 0) return null;

  const device = DEVICE_LABEL[input.device];
  const date = formatDate(input.date);
  const periodLabel = PERIOD_LABEL[input.period];
  const subject = buildSubject(input.projectName, date, buckets);

  const prevRunDate = formatRunDate(movements.previousRunAt);
  const currRunDate = formatRunDate(movements.currentRunAt);
  const comparisonLine =
    prevRunDate && currRunDate
      ? `Coletas comparadas: ${prevRunDate} → ${currRunDate}`
      : null;

  const note = `Posição monitorada no ranking do Google (não é a posição média do Search Console). Resumo ${periodLabel}.`;
  const notCheckedNote =
    movements.notChecked > 0
      ? `${movements.notChecked} termo(s) sem verificação nesta coleta não entram como queda.`
      : null;

  const text = [
    `${input.projectName} — ${date} · ${device} · ${input.country}`,
    ...(comparisonLine ? [comparisonLine] : []),
    note,
    ...sections.map((s) => renderSectionText(s, device, input.country)),
    ...(notCheckedNote ? [notCheckedNote] : []),
    `Relatório completo: ${reportUrl}`,
    `Preferências: ${preferencesUrl}`,
  ].join("\n\n");

  const html = renderRankingDigestHtml({
    projectName: input.projectName,
    date,
    device,
    country: input.country,
    periodLabel,
    comparisonLine,
    note,
    notCheckedNote,
    buckets,
    sections,
    reportUrl,
    preferencesUrl,
  });

  return { subject, text, html };
}
