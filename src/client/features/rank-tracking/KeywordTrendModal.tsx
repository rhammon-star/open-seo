import { useMemo, useState, type ReactNode } from "react";
import { Copy, Download, ExternalLink } from "lucide-react";
import { reverse, sortBy } from "remeda";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import { QueryState } from "@/client/components/QueryState";
import { Skeleton } from "@/client/components/ui/skeleton";
import { Button } from "@/client/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import { buildCsv, type CsvValue } from "@/client/lib/csv";
import { exportRows } from "@/client/lib/exportRows";
import { captureClientEvent } from "@/client/lib/posthog";
import { getRankKeywordHistory } from "@/serverFunctions/rank-tracking";
import type { RankKeywordHistoryPoint } from "@/serverFunctions/rank-tracking";
import { LOCATIONS } from "@/client/features/keywords/locations";
import { formatLocationLabel } from "@/shared/keyword-locations";
import { googleSerpUrl } from "@/shared/google-serp-url";
import { csvChange } from "./RankTrackingTableParts";
import { KeywordHistoryTable, type HistoryRow } from "./KeywordHistoryTable";
import {
  RankTrendChart,
  TrendEmptyState,
  TrendRangeToggle,
  type TrendSeries,
} from "./RankTrackingTrendChart";
import {
  formatExportTimestamp,
  parseDbTimestamp,
} from "@/client/lib/db-timestamp";

const DEVICE_STYLE: Record<
  "desktop" | "mobile",
  { label: string; color: string }
> = {
  desktop: { label: "Desktop", color: "#2563eb" },
  mobile: { label: "Mobile", color: "#e69f00" },
};

export interface KeywordTrendTarget {
  trackingKeywordId: string;
  keyword: string;
}

export function KeywordTrendModal({
  target,
  projectId,
  configId,
  domain,
  locationCode,
  languageCode,
  locationName,
  serpDepth,
  deviceNote,
  onClose,
}: {
  target: KeywordTrendTarget;
  projectId: string;
  configId: string;
  domain: string;
  locationCode: number;
  languageCode: string;
  locationName?: string;
  serpDepth: number;
  deviceNote: ReactNode;
  onClose: () => void;
}) {
  const [sinceDays, setSinceDays] = useState(730);

  const historyQuery = useQuery({
    queryKey: [
      "rankKeywordHistory",
      projectId,
      configId,
      target.trackingKeywordId,
      sinceDays,
    ],
    queryFn: () =>
      getRankKeywordHistory({
        data: {
          projectId,
          configId,
          trackingKeywordId: target.trackingKeywordId,
          sinceDays,
        },
      }),
  });
  const history = historyQuery.data;

  const points = useMemo(() => history ?? [], [history]);
  const devices = useMemo(() => deriveDevices(points), [points]);

  // A single run yields one point per device, so for a both-devices config
  // `points.length` is 2 after one check. The trend only fills in once any one
  // device has 2+ checks, so gate the empty state on the per-device count.
  const maxPerDevice = useMemo(
    () =>
      devices.length === 0
        ? 0
        : Math.max(
            ...devices.map((d) => points.filter((p) => p.device === d).length),
          ),
    [points, devices],
  );

  const series: TrendSeries[] = devices.map((device) => ({
    dataKey: device,
    name: DEVICE_STYLE[device].label,
    color: DEVICE_STYLE[device].color,
    strokeDasharray: "4 3",
  }));

  const chartData = useMemo(
    () => buildChartData(points, serpDepth),
    [points, serpDepth],
  );

  // Keys ("<ts>:<device>") whose plotted point sits in the bottom band because
  // the real position was null — so the tooltip can say "Not found"
  // unambiguously even when a genuine position equals serpDepth.
  const bottomBandKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const p of points) {
      if (p.position === null) {
        keys.add(`${parseDbTimestamp(p.checkedAt).getTime()}:${p.device}`);
      }
    }
    return keys;
  }, [points]);

  const historyRows = useMemo(() => buildHistoryRows(points), [points]);

  const handleCopy = () => {
    void navigator.clipboard.writeText(
      buildCsv(HISTORY_HEADERS, historyRows.map(historyExportRow)),
    );
    toast.success("Copiado para a área de transferência");
    captureClientEvent("rank_tracking:keyword_trend_copy");
  };

  const handleExport = () => {
    void exportRows({
      format: "csv",
      feature: "rank_tracking_keyword_trend",
      headers: HISTORY_HEADERS,
      rows: historyRows.map(historyExportRow),
      filename: `rank-history-${slugify(target.keyword)}`,
    });
    captureClientEvent("rank_tracking:keyword_trend_export");
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent showCloseButton={false} className="sm:max-w-3xl">
        <DialogHeader className="flex-row items-start justify-between gap-3">
          <div className="space-y-1">
            <DialogTitle>{target.keyword}</DialogTitle>
            <DialogDescription className="text-xs">
              {domain} &middot;{" "}
              {locationName
                ? formatLocationLabel(locationName, 2)
                : (LOCATIONS[locationCode] ?? "US")}{" "}
              &middot; Posição ao longo do tempo
            </DialogDescription>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              title="Buscar esta palavra-chave no Google com o idioma, país e cidade monitorados"
              render={
                <a
                  href={googleSerpUrl(target.keyword, {
                    locationCode,
                    languageCode,
                    locationName,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                />
              }
            >
              <ExternalLink data-icon="inline-start" />
              Abrir no Google
            </Button>
            {deviceNote}
            <TrendRangeToggle value={sinceDays} onChange={setSinceDays} />
          </div>
        </DialogHeader>

        <QueryState
          query={historyQuery}
          errorFallback="Falha ao carregar o histórico da palavra-chave"
          loading={<Skeleton className="h-56 w-full" />}
        >
          {() =>
            maxPerDevice <= 1 ? (
              <TrendEmptyState checks={maxPerDevice} />
            ) : (
              <>
                <RankTrendChart
                  data={chartData}
                  series={series}
                  serpDepth={serpDepth}
                  showBottomBand
                  valueFormatter={(value, item) => {
                    // The payload is the chart row, typed `any` upstream.
                    const row: unknown = item.payload;
                    const checkedAt =
                      typeof row === "object" &&
                      row !== null &&
                      "checkedAt" in row
                        ? row.checkedAt
                        : undefined;
                    return typeof checkedAt === "number" &&
                      typeof item.dataKey === "string" &&
                      bottomBandKeys.has(`${checkedAt}:${item.dataKey}`) ? (
                      <span className="font-normal text-muted-foreground">
                        Não encontrado
                      </span>
                    ) : (
                      String(value)
                    );
                  }}
                />

                <div className="flex items-center justify-end gap-2">
                  <Button variant="ghost" size="xs" onClick={handleCopy}>
                    <Copy data-icon="inline-start" />
                    Copiar
                  </Button>
                  <Button variant="ghost" size="xs" onClick={handleExport}>
                    <Download data-icon="inline-start" />
                    Exportar CSV
                  </Button>
                </div>

                <KeywordHistoryTable
                  rows={historyRows}
                  devices={devices}
                  deviceLabel={(device) => DEVICE_STYLE[device].label}
                />
              </>
            )
          }
        </QueryState>

        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Data shaping
// ---------------------------------------------------------------------------

function deriveDevices(
  points: RankKeywordHistoryPoint[],
): Array<"desktop" | "mobile"> {
  const present = new Set(points.map((p) => p.device));
  return (["desktop", "mobile"] as const).filter((d) => present.has(d));
}

interface ChartRow extends Record<string, unknown> {
  checkedAt: number;
  desktop?: number;
  mobile?: number;
}

/**
 * Pivot flat rows into chart rows keyed by checkedAt (ms). A null position is
 * plotted at `serpDepth` so it renders inside the muted bottom band and the
 * line connects down to it (a drop), rather than leaving a silent gap.
 */
function buildChartData(
  points: RankKeywordHistoryPoint[],
  serpDepth: number,
): ChartRow[] {
  const byTime = new Map<number, ChartRow>();
  for (const p of points) {
    const ts = parseDbTimestamp(p.checkedAt).getTime();
    const row = byTime.get(ts) ?? { checkedAt: ts };
    row[p.device] = p.position === null ? serpDepth : p.position;
    byTime.set(ts, row);
  }
  return sortBy([...byTime.values()], (row) => row.checkedAt);
}

/**
 * One row per snapshot (newest first) with the previous-check position for the
 * same device, so the Δ column can reuse DeviceRankCell's 4-case logic.
 */
function buildHistoryRows(points: RankKeywordHistoryPoint[]): HistoryRow[] {
  const prevByDevice = new Map<"desktop" | "mobile", number | null>();
  const rows: HistoryRow[] = [];
  // points are oldest-first; walk forward to capture the prior position.
  for (const p of points) {
    const hadPrevious = prevByDevice.has(p.device);
    rows.push({
      device: p.device,
      checkedAt: p.checkedAt,
      position: p.position,
      previousPosition: hadPrevious
        ? (prevByDevice.get(p.device) ?? null)
        : null,
    });
    prevByDevice.set(p.device, p.position);
  }
  return reverse(rows);
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const HISTORY_HEADERS = [
  "Data (UTC)",
  "Dispositivo",
  "Posição",
  "Variação vs anterior",
];

function historyExportRow(row: HistoryRow): CsvValue[] {
  return [
    formatExportTimestamp(row.checkedAt),
    DEVICE_STYLE[row.device].label,
    row.position ?? "",
    csvChange(row.position, row.previousPosition),
  ];
}
