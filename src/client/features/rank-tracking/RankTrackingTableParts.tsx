import { Sparkles } from "lucide-react";
import { Badge } from "@/client/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/client/components/ui/tooltip";
import { exportRows } from "@/client/lib/exportRows";
import { captureClientEvent } from "@/client/lib/posthog";
import { isGoogleRedirect } from "@/shared/google-serp-url";
import { LOCATIONS } from "@/client/features/keywords/locations";
import { formatLocationLabel } from "@/shared/keyword-locations";
import type {
  RankTrackingDeviceResult,
  RankTrackingRow,
} from "@/types/schemas/rank-tracking";
import { formatExportTimestamp } from "@/client/lib/db-timestamp";

const FEATURE_SHORT_LABELS: Record<string, string> = {
  featured_snippet: "FS",
  people_also_ask: "PAA",
  ai_overview: "AI",
  local_pack: "Local",
  knowledge_panel: "KP",
  video: "Vídeo",
  images: "Img",
  shopping: "Shopping",
  top_stories: "Notícias",
};

const FEATURE_TOOLTIPS: Record<string, string> = {
  featured_snippet:
    "Snippet em destaque — caixa de resposta destacada no topo dos resultados",
  people_also_ask:
    "As pessoas também perguntam — perguntas relacionadas expansíveis",
  ai_overview: "Visão geral de IA — resumo gerado por IA no topo da busca",
  local_pack: "Local Pack — mapa com listagens de empresas locais",
  knowledge_panel:
    "Painel de conhecimento — caixa de informações sobre uma entidade",
  video: "Vídeo — resultados de vídeo exibidos na SERP",
  images: "Imagens — resultados de imagens exibidos na SERP",
  shopping: "Shopping — listagens de produtos com preços",
  top_stories: "Principais notícias — carrossel de artigos de notícias",
};

export function SerpFeatureTags({ features }: { features: string[] }) {
  const notable = features.filter((f) => f in FEATURE_SHORT_LABELS);
  if (notable.length === 0) return null;
  return (
    <div className="flex gap-1 flex-wrap">
      {notable.map((f) => (
        <Badge
          key={f}
          variant="secondary"
          size="sm"
          className="cursor-help"
          title={FEATURE_TOOLTIPS[f] ?? f}
        >
          {f === "ai_overview" && <Sparkles />}
          {FEATURE_SHORT_LABELS[f]}
        </Badge>
      ))}
    </div>
  );
}

export function DeviceRankCell({
  result,
}: {
  result: RankTrackingDeviceResult;
}) {
  const { position, visualPosition, unstable } = result;
  // The visual position only matters when it differs from the organic one.
  const showVisual =
    position !== null && visualPosition != null && visualPosition !== position;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <PositionChange result={result} />
      {showVisual && (
        <span
          className="text-xs text-muted-foreground"
          title="Posição visual: onde o resultado aparece na tela, contando blocos como anúncios e Shopping"
        >
          (≈{visualPosition} na tela)
        </span>
      )}
      {unstable && (
        <Tooltip>
          <TooltipTrigger
            delay={150}
            render={
              <Badge
                variant="outline"
                className="cursor-help border-warning/40 text-warning"
              />
            }
          >
            Instável
          </TooltipTrigger>
          <TooltipContent>
            A posição variou entre leituras ou veio de um link do Google
            Shopping.
          </TooltipContent>
        </Tooltip>
      )}
    </span>
  );
}

export function MeasuredDeviceNote({
  showDesktop,
  showMobile,
  locationCode,
  locationName,
}: {
  showDesktop: boolean;
  showMobile: boolean;
  locationCode: number;
  locationName?: string;
}) {
  const device =
    showDesktop && showMobile
      ? "no desktop e no celular"
      : showMobile
        ? "no celular"
        : "no desktop";
  const location = locationName
    ? formatLocationLabel(locationName, 2)
    : (LOCATIONS[locationCode] ?? "US");
  return (
    <span className="max-w-64 text-xs text-muted-foreground">
      Medido {device}, {location}, sem personalização. Sua busca pode mostrar
      outro resultado.
    </span>
  );
}

function PositionChange({ result }: { result: RankTrackingDeviceResult }) {
  const { position, previousPosition } = result;

  // Nothing at all
  if (position === null && previousPosition === null) {
    return <span className="text-muted-foreground">-</span>;
  }

  // Was ranking, now lost
  if (position === null && previousPosition !== null) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <span className="w-6 text-right font-mono text-xs text-muted-foreground">
          {previousPosition}
        </span>
        <span className="text-muted-foreground/60">→</span>
        <span className="font-mono rounded px-1.5 py-0.5 text-xs font-semibold bg-destructive/15 text-destructive">
          perdida
        </span>
      </span>
    );
  }

  // First check — no previous data
  if (previousPosition === null) {
    return <span className="font-mono">{position}</span>;
  }

  // Both exist — show old → new with colored badge
  const change = previousPosition - position!;
  let badgeClass = "bg-muted text-foreground";
  if (change > 0) badgeClass = "bg-success/20 text-success";
  if (change < 0) badgeClass = "bg-warning/20 text-warning";

  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="w-6 text-right font-mono text-xs text-muted-foreground">
        {previousPosition}
      </span>
      <span className="text-muted-foreground/60">→</span>
      <span
        className={`font-mono rounded px-1.5 py-0.5 text-xs font-semibold ${badgeClass}`}
      >
        {position}
      </span>
    </span>
  );
}

export function DeviceUrlCell({
  result,
  domain,
}: {
  result: RankTrackingDeviceResult;
  domain: string;
}) {
  if (!result.rankingUrl) {
    return <span className="text-xs text-muted-foreground">-</span>;
  }
  const href = toFullUrl(result.rankingUrl, domain);
  // Until a run resolves them, Google's goto links have no useful path to show.
  if (isGoogleRedirect(result.rankingUrl)) {
    return (
      <Tooltip>
        <TooltipTrigger
          render={
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="block w-fit text-xs underline"
            />
          }
        >
          Ver página
        </TooltipTrigger>
        <TooltipContent>
          O Google ocultou o endereço desta página.
        </TooltipContent>
      </Tooltip>
    );
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="block truncate text-xs hover:underline"
      title={result.rankingUrl}
    >
      {toPath(result.rankingUrl)}
    </a>
  );
}

const compactFormatter = new Intl.NumberFormat("pt-BR", {
  notation: "compact",
  maximumFractionDigits: 1,
});

export function VolumeCell({ value }: { value: number | null }) {
  if (value == null) return <span className="text-muted-foreground">-</span>;
  return (
    <span className="font-mono text-sm">{compactFormatter.format(value)}</span>
  );
}

export function CpcCell({ value }: { value: number | null }) {
  if (value == null) return <span className="text-muted-foreground">-</span>;
  return <span className="font-mono text-sm">${value.toFixed(2)}</span>;
}

/** Numeric change for CSV export — numbers bypass the CSV formula-injection sanitizer */
export function csvChange(
  current: number | null,
  previous: number | null,
): number | string {
  if (previous === null) return current !== null ? "nova" : "";
  if (current === null) return "perdida";
  return previous - current;
}

function buildRankTrackingExport(
  sorted: RankTrackingRow[],
  showDesktop: boolean,
  showMobile: boolean,
  locationName?: string | null,
): { headers: string[]; rows: (string | number)[][] } {
  const headers = [
    "Palavra-chave",
    // Exports lack the table's tooltip, so name the city inline.
    locationName
      ? `Volume local (${formatLocationLabel(locationName, 2)})`
      : "Volume",
    "KD",
    "CPC",
    ...(showDesktop
      ? [
          "Posição Desktop",
          "Variação Desktop",
          "URL Desktop",
          "Recursos SERP Desktop",
          "Verificado em Desktop (UTC)",
        ]
      : []),
    ...(showMobile
      ? [
          "Posição Mobile",
          "Variação Mobile",
          "URL Mobile",
          "Recursos SERP Mobile",
          "Verificado em Mobile (UTC)",
        ]
      : []),
  ];
  // Emit empty cells (not "Not ranking" strings) so Sheets infers a numeric
  // column type and the user can sort by position.
  const rows = sorted.map((row) => [
    row.keyword,
    row.searchVolume ?? "",
    row.keywordDifficulty ?? "",
    row.cpc ?? "",
    ...(showDesktop
      ? [
          row.desktop.position ?? "",
          csvChange(row.desktop.position, row.desktop.previousPosition),
          row.desktop.rankingUrl ?? "",
          row.desktop.serpFeatures.join(", "),
          row.desktop.checkedAt
            ? formatExportTimestamp(row.desktop.checkedAt)
            : "",
        ]
      : []),
    ...(showMobile
      ? [
          row.mobile.position ?? "",
          csvChange(row.mobile.position, row.mobile.previousPosition),
          row.mobile.rankingUrl ?? "",
          row.mobile.serpFeatures.join(", "),
          row.mobile.checkedAt
            ? formatExportTimestamp(row.mobile.checkedAt)
            : "",
        ]
      : []),
  ]);
  return { headers, rows };
}

export function exportRankTracking(args: {
  format: "csv" | "sheets";
  rows: RankTrackingRow[];
  showDesktop: boolean;
  showMobile: boolean;
  domain: string;
  locationName?: string | null;
  scope?: "selection";
}) {
  const { format, scope } = args;
  const { headers, rows } = buildRankTrackingExport(
    args.rows,
    args.showDesktop,
    args.showMobile,
    args.locationName,
  );
  // CSV file download keeps cents-formatted CPC for human readability;
  // clipboard/Sheets export uses raw numbers (see buildRankTrackingExport).
  const exportedRows =
    format === "csv"
      ? rows.map((row) =>
          row.map((cell, idx) =>
            idx === 3 && typeof cell === "number" ? cell.toFixed(2) : cell,
          ),
        )
      : rows;
  void exportRows({
    format,
    feature: "rank_tracking",
    headers,
    rows: exportedRows,
    filename: `rank-tracking-${args.domain}${scope ? "-selected" : ""}`,
    scope,
  });
  if (format === "csv" && rows.length > 0) {
    captureClientEvent("rank_tracking:export_csv", scope ? { scope } : {});
  }
}

function toPath(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

function toFullUrl(url: string, domain: string): string {
  if (url.startsWith("http")) return url;
  return `https://${domain}${url}`;
}
