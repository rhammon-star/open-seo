import type { ColumnDef } from "@tanstack/react-table";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import {
  ACTION_KIND_LABELS,
  ACTION_STATUS_LABELS,
  ActionKindBadge,
  ActionNumber,
  ActionTargetLink,
} from "@/client/features/actionPlan/actionPlanShared";
import {
  ACTION_PLAN_STATUSES,
  type ActionPlanItem,
  type ActionPlanStatus,
} from "@/types/schemas/actionPlan";

const STATUS_ITEMS = ACTION_PLAN_STATUSES.map((s) => ({
  value: s,
  label: ACTION_STATUS_LABELS[s],
}));

export function ActionPlanTable({
  items,
  onOpen,
  onStatus,
}: {
  items: ActionPlanItem[];
  onOpen: (id: string) => void;
  onStatus: (id: string, status: ActionPlanStatus) => void;
}) {
  const columns: ColumnDef<ActionPlanItem>[] = [
    {
      accessorKey: "number",
      header: "#",
      meta: { cellClassName: "tabular-nums", filter: { kind: "number" } },
      cell: ({ row }) => <ActionNumber number={row.original.number} />,
    },
    {
      id: "kind",
      header: "Tipo",
      accessorFn: (item) => ACTION_KIND_LABELS[item.kind],
      meta: { filter: { kind: "select" } },
      cell: ({ row }) => <ActionKindBadge kind={row.original.kind} />,
    },
    {
      accessorKey: "targetUrl",
      header: "Página alvo",
      meta: {
        cellClassName: "max-w-56 break-all text-xs",
        filter: { kind: "text" },
      },
      cell: ({ row }) => <ActionTargetLink url={row.original.targetUrl} />,
    },
    {
      accessorKey: "action",
      header: "O que fazer",
      meta: {
        cellClassName: "max-w-72 whitespace-normal text-sm",
        filter: { kind: "text" },
      },
      cell: ({ row }) => (
        <button
          type="button"
          className="text-left hover:underline"
          onClick={() => onOpen(row.original.id)}
        >
          {row.original.action}
        </button>
      ),
    },
    {
      accessorKey: "evidence",
      header: "Evidência",
      meta: {
        cellClassName:
          "max-w-64 whitespace-normal text-xs text-muted-foreground",
        filter: { kind: "text" },
      },
    },
    {
      accessorKey: "score",
      header: "Prioridade",
      meta: {
        headerClassName: "text-right",
        cellClassName: "text-right tabular-nums",
        filter: { kind: "number" },
      },
      cell: ({ row }) => Math.round(row.original.score),
    },
    {
      id: "status",
      header: "Status",
      accessorFn: (item) => ACTION_STATUS_LABELS[item.status],
      meta: { filter: { kind: "select" } },
      cell: ({ row }) => {
        const item = row.original;
        return (
          <Select
            items={STATUS_ITEMS}
            value={item.status}
            onValueChange={(next) => {
              if (next && next !== item.status) {
                onStatus(item.id, next);
              }
            }}
          >
            <SelectTrigger
              size="sm"
              aria-label="Status do item"
              className="w-36"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_ITEMS.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        );
      },
    },
    {
      accessorKey: "queuedRef",
      header: "ID na fila",
      meta: {
        cellClassName: "text-xs text-muted-foreground",
        filter: { kind: "text" },
      },
      cell: ({ row }) => row.original.queuedRef ?? "-",
    },
  ];
  const table = useDataTable({
    data: items,
    columns,
    getRowId: (item) => item.id,
    withSorting: true,
    withFilters: true,
  });
  return (
    <DataTable
      table={table}
      searchPlaceholder="Buscar no plano"
      empty={{ title: "Nenhum item" }}
    />
  );
}
