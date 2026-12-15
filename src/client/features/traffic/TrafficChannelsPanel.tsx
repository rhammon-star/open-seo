import { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import { Badge } from "@/client/components/ui/badge";
import { LOCATIONS } from "@/shared/keyword-locations";
import type { TrafficChannelMetric } from "@/types/schemas/traffic";
import {
  buildTrafficChannels,
  formatTrafficChannelDisplay,
  formatTrafficUpdatedAt,
  TRAFFIC_CHANNEL_LABELS,
  TRAFFIC_CHANNEL_STATUS_LABELS,
} from "@/shared/traffic";

type Props = {
  overview: {
    organicTraffic: number | null;
    organicKeywords: number | null;
    fetchedAt: string;
    hasData: boolean;
  };
  locationCode: number | undefined;
};

const columns: ColumnDef<TrafficChannelMetric>[] = [
  {
    id: "channel",
    header: "Canal",
    accessorFn: (metric) => TRAFFIC_CHANNEL_LABELS[metric.channel],
  },
  {
    id: "value",
    header: "Valor mensal",
    // Unavailable and no-estimate channels have no number to order by.
    accessorFn: (metric) => metric.value,
    meta: { cellClassName: "tabular-nums", filter: { kind: "number" } },
    cell: ({ row: { original: metric } }) => (
      <span title={TRAFFIC_CHANNEL_STATUS_LABELS[metric.status]}>
        {formatTrafficChannelDisplay(metric)}
      </span>
    ),
  },
  { accessorKey: "source", header: "Fonte" },
  {
    id: "updatedAt",
    header: "Atualização",
    accessorFn: (metric) => metric.updatedAt,
    enableColumnFilter: false,
    cell: ({ row }) => formatTrafficUpdatedAt(row.original.updatedAt),
  },
  {
    accessorKey: "uncertaintyNote",
    header: "Incerteza",
    meta: { cellClassName: "text-xs text-muted-foreground" },
  },
];

export function TrafficChannelsPanel({ overview, locationCode }: Props) {
  const channels = useMemo(() => buildTrafficChannels(overview), [overview]);
  const table = useDataTable({
    data: channels,
    columns,
    withSorting: true,
    withFilters: true,
    getRowId: (metric) => metric.channel,
  });
  const month = overview.fetchedAt.slice(0, 7);
  const country =
    locationCode != null
      ? (LOCATIONS[locationCode] ?? String(locationCode))
      : "—";

  return (
    <div className="w-full rounded-lg border border-border p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium">Tráfego por canal</span>
        <Badge variant="outline">País: {country}</Badge>
        <Badge variant="outline">Mês: {month}</Badge>
      </div>
      <DataTable
        table={table}
        searchPlaceholder="Buscar canal"
        empty={{ title: "Sem canais" }}
      />
    </div>
  );
}
