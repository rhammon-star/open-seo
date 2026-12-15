import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/client/components/ui/tooltip";
import { parseDbTimestamp } from "@/client/lib/db-timestamp";
import { DeviceRankCell } from "./RankTrackingTableParts";

export interface HistoryRow {
  device: "desktop" | "mobile";
  checkedAt: string;
  position: number | null;
  previousPosition: number | null;
}

export function KeywordHistoryTable({
  rows,
  devices,
  deviceLabel,
}: {
  rows: HistoryRow[];
  devices: Array<"desktop" | "mobile">;
  deviceLabel: (device: "desktop" | "mobile") => string;
}) {
  const columns = useMemo<ColumnDef<HistoryRow>[]>(
    () => [
      {
        id: "checkedAt",
        header: "Data",
        accessorFn: (r) => parseDbTimestamp(r.checkedAt).getTime(),
        enableColumnFilter: false,
        meta: { cellClassName: "text-xs whitespace-nowrap" },
        cell: ({ row }) =>
          parseDbTimestamp(row.original.checkedAt).toLocaleDateString("pt-BR"),
      },
      {
        id: "device",
        header: "Dispositivo",
        accessorFn: (r) => r.device,
        meta: {
          cellClassName: "text-xs",
          filter: {
            kind: "select",
            options: devices.map((d) => ({
              value: d,
              label: deviceLabel(d),
            })),
          },
        },
        cell: ({ row }) => deviceLabel(row.original.device),
      },
      {
        id: "position",
        header: "Posição",
        accessorFn: (r) => r.position,
        meta: { filter: { kind: "number" } },
        cell: ({ row: { original: r } }) =>
          r.position === null ? (
            <Tooltip>
              <TooltipTrigger
                delay={150}
                render={
                  <span className="cursor-help text-xs text-muted-foreground underline decoration-dotted underline-offset-2" />
                }
              >
                Não encontrado
              </TooltipTrigger>
              <TooltipContent>
                Sem posicionamento ou resultados incompletos
              </TooltipContent>
            </Tooltip>
          ) : (
            <span className="font-mono text-sm">{r.position}</span>
          ),
      },
      {
        id: "change",
        header: "Δ vs verificação anterior",
        accessorFn: (r) =>
          r.position !== null && r.previousPosition !== null
            ? r.previousPosition - r.position
            : null,
        meta: { filter: { kind: "number" } },
        cell: ({ row: { original: r } }) =>
          // No prior ranking to compare against (first check, or the
          // previous check was unranked): show the lone position as a
          // centered neutral pill so it doesn't look like a stray number
          // next to the "before → after" rows.
          r.position !== null && r.previousPosition === null ? (
            // Invisible placeholders matching the "before → after"
            // layout so the lone pill lines up under the position
            // badge column instead of floating.
            <span className="inline-flex items-center gap-1.5">
              <span className="w-6" aria-hidden />
              <span aria-hidden className="opacity-0">
                →
              </span>
              <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs font-semibold text-muted-foreground">
                {r.position}
              </span>
            </span>
          ) : (
            <DeviceRankCell
              result={{
                position: r.position,
                previousPosition: r.previousPosition,
                rankingUrl: null,
                serpFeatures: [],
                checkedAt: r.checkedAt,
              }}
            />
          ),
      },
    ],
    [devices, deviceLabel],
  );
  const table = useDataTable({
    data: rows,
    columns: useMemo(
      () =>
        devices.length > 1 ? columns : columns.filter((c) => c.id !== "device"),
      [columns, devices],
    ),
    withSorting: true,
    withFilters: true,
  });
  return (
    <DataTable
      table={table}
      scrollClassName="max-h-64"
      empty={{ title: "Sem histórico" }}
    />
  );
}
