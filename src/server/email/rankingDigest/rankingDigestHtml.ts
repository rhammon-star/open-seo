import type { RankingMovementKind } from "@/server/features/rankingDigest/services/rankingMovementsModel";

export type DigestRow = {
  kind: RankingMovementKind;
  url: string | null;
  previousUrl: string | null;
  currentUrl: string | null;
  keyword: string;
  previous: number | null;
  current: number | null;
  delta: number | null;
};

export type DigestBucketKey = "up" | "down" | "entered" | "left" | "swapped";

export type DigestSection = {
  title: string;
  rows: DigestRow[];
};

export const MAX_HIGHLIGHTS = 10;

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

/** Só aceita http(s) sem credenciais embutidas nem caracteres de controle. */
export function safeUrl(value: string | null | undefined): string | null {
  if (!value || hasControlChars(value)) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function formatPosition(value: number | null): string {
  return value === null ? "fora" : `${value}º`;
}

export function formatSignedDelta(delta: number | null): string {
  if (delta === null) return "—";
  if (delta > 0) return `+${delta}`;
  return String(delta);
}

export function formatSectionHeading(section: DigestSection): string {
  const total = section.rows.length;
  const shownCount = Math.min(total, MAX_HIGHLIGHTS);
  const count =
    total > shownCount ? `mostrando ${shownCount} de ${total}` : String(total);
  return `${section.title} (${count})`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatUrlHtml(rawUrl: string | null): string {
  if (!rawUrl) {
    return '<span class="muted" style="color:#6b7280;">(sem URL)</span>';
  }
  const href = safeUrl(rawUrl);
  const label = escapeHtml(rawUrl);
  return href
    ? `<a class="accent url-link" href="${escapeHtml(href)}" rel="noopener noreferrer" style="color:#4f46e5;text-decoration:underline;word-break:break-all;">${label}</a>`
    : `<span style="word-break:break-all;">${label}</span>`;
}

function deltaStyle(delta: number | null): { cls: string; color: string } {
  if (delta !== null && delta > 0) {
    return { cls: "delta-up", color: "#15803d" };
  }
  if (delta !== null && delta < 0) {
    return { cls: "delta-down", color: "#dc2626" };
  }
  return { cls: "accent", color: "#4f46e5" };
}

function rowHtml(row: DigestRow, device: string, country: string): string {
  const page =
    row.kind === "urlChanged"
      ? `${formatUrlHtml(row.previousUrl)} <span class="muted" style="color:#6b7280;">→</span> ${formatUrlHtml(row.currentUrl)}`
      : formatUrlHtml(row.url);
  const delta = deltaStyle(row.delta);
  return `<tr><td class="row" style="padding:12px 0;border-top:1px solid #e5e7eb;font-size:14px;line-height:1.5;">${page}<br><strong>${escapeHtml(row.keyword)}</strong> <span class="muted" style="color:#6b7280;">· ${escapeHtml(device)} · ${escapeHtml(country)}</span><br><span class="muted" style="color:#6b7280;">${formatPosition(row.previous)} → ${formatPosition(row.current)}</span> <strong class="${delta.cls}" style="color:${delta.color};">${formatSignedDelta(row.delta)}</strong></td></tr>`;
}

function renderSectionHtml(
  section: DigestSection,
  device: string,
  country: string,
): string {
  const shown = section.rows.slice(0, MAX_HIGHLIGHTS);
  const heading = formatSectionHeading(section);
  return `<div class="card" style="background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;padding:20px;margin:0 0 16px;"><h2 class="accent" style="margin:0 0 8px;font-size:16px;font-weight:600;color:#4f46e5;">${escapeHtml(heading)}</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${shown.map((r) => rowHtml(r, device, country)).join("")}</table></div>`;
}

function renderSummaryChips(
  buckets: Record<DigestBucketKey, DigestRow[]>,
): string {
  const items: Array<{
    key: DigestBucketKey;
    label: string;
    bg: string;
    color: string;
    always?: boolean;
  }> = [
    {
      key: "up",
      label: "Subiram",
      bg: "#eef2ff",
      color: "#4f46e5",
      always: true,
    },
    {
      key: "down",
      label: "Caíram",
      bg: "#f5f3ff",
      color: "#7c3aed",
      always: true,
    },
    { key: "entered", label: "Entraram", bg: "#f3f4f6", color: "#374151" },
    { key: "left", label: "Saíram", bg: "#f3f4f6", color: "#374151" },
    {
      key: "swapped",
      label: "Trocaram de URL",
      bg: "#f3f4f6",
      color: "#374151",
    },
  ];
  return items
    .filter((item) => item.always || buckets[item.key].length > 0)
    .map(
      (item) =>
        `<span class="chip" style="display:inline-block;background:${item.bg};color:${item.color};border-radius:999px;padding:4px 10px;font-size:12px;font-weight:600;margin:0 6px 6px 0;">${item.label}: ${buckets[item.key].length}</span>`,
    )
    .join("");
}

export function renderRankingDigestHtml(params: {
  projectName: string;
  date: string;
  device: string;
  country: string;
  periodLabel: string;
  comparisonLine: string | null;
  note: string;
  notCheckedNote: string | null;
  buckets: Record<DigestBucketKey, DigestRow[]>;
  sections: DigestSection[];
  reportUrl: string;
  preferencesUrl: string;
}): string {
  const sectionsHtml = params.sections
    .map((s) => renderSectionHtml(s, params.device, params.country))
    .join("");

  return [
    '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<meta name="color-scheme" content="light dark">',
    '<meta name="supported-color-schemes" content="light dark">',
    "<style>",
    "@media (max-width:600px){.container{padding:16px 12px!important}.card{padding:16px!important;border-radius:12px!important}}",
    "@media (prefers-color-scheme:dark){body,.bg{background:#111827!important}.card{background:#1f2937!important;border-color:#374151!important}.text-primary,h1,.row{color:#f3f4f6!important}.row{border-color:#374151!important}.muted{color:#9ca3af!important}.accent,a.url-link,h2{color:#a5b4fc!important}.lilac{color:#c4b5fd!important}.badge{background:#312e81!important;color:#e0e7ff!important}.chip{background:#312e81!important;color:#e0e7ff!important}.delta-up{color:#4ade80!important}.delta-down{color:#f87171!important}}",
    "[data-ogsc] .bg{background:#111827!important}[data-ogsc] .card{background:#1f2937!important;border-color:#374151!important}[data-ogsc] h1,[data-ogsc] .row{color:#f3f4f6!important}[data-ogsc] .muted{color:#9ca3af!important}[data-ogsc] .accent,[data-ogsc] h2{color:#a5b4fc!important}",
    "</style></head>",
    '<body class="bg" style="margin:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Arial,sans-serif;color:#111827;">',
    '<table role="presentation" class="bg" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;"><tr><td align="center">',
    '<div class="container" style="max-width:640px;margin:0 auto;padding:24px 16px;text-align:left;">',
    '<div class="card" style="background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;padding:20px;margin:0 0 16px;">',
    `<span class="badge" style="display:inline-block;background:#ede9fe;color:#6d28d9;border-radius:999px;padding:4px 10px;font-size:12px;font-weight:600;margin:0 0 10px;">OpenSEO · Resumo ${escapeHtml(params.periodLabel)}</span>`,
    `<h1 class="text-primary" style="margin:0 0 6px;font-size:20px;line-height:1.3;color:#111827;">${escapeHtml(params.projectName)}</h1>`,
    `<p class="muted" style="margin:0 0 6px;color:#6b7280;font-size:14px;">${escapeHtml(params.date)} · ${escapeHtml(params.device)} · ${escapeHtml(params.country)}</p>`,
    params.comparisonLine
      ? `<p class="muted" style="margin:0 0 6px;color:#6b7280;font-size:13px;">${escapeHtml(params.comparisonLine)}</p>`
      : "",
    `<p class="muted" style="margin:0 0 12px;color:#6b7280;font-size:13px;">${escapeHtml(params.note)}</p>`,
    `<div>${renderSummaryChips(params.buckets)}</div>`,
    "</div>",
    sectionsHtml,
    params.notCheckedNote
      ? `<p class="muted" style="margin:0 0 16px;color:#6b7280;font-size:12px;">${escapeHtml(params.notCheckedNote)}</p>`
      : "",
    `<p style="margin:16px 0;"><a href="${escapeHtml(params.reportUrl)}" rel="noopener noreferrer" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;padding:11px 18px;border-radius:10px;font-size:14px;font-weight:600;">Ver relatório completo</a></p>`,
    `<p class="muted" style="margin:0;font-size:12px;color:#6b7280;"><a class="lilac" href="${escapeHtml(params.preferencesUrl)}" rel="noopener noreferrer" style="color:#7c3aed;">Gerenciar preferências</a></p>`,
    "</div></td></tr></table></body></html>",
  ].join("");
}
