import { useMemo } from "react";
import type { ColumnDef, ExpandedState } from "@tanstack/react-table";
import { ChevronDown, ChevronRight } from "lucide-react";
import { DataTable, useDataTable } from "@/client/components/table/DataTable";
import { Button } from "@/client/components/ui/button";
import { Table, TableBody } from "@/client/components/ui/table";
import {
  GroupDeltaDisplay,
  GroupTransitionBadges,
  QuerySubRow,
  UrlDisplay,
} from "./MovementsCells";
import { formatPosition } from "./MovementsFormat";
import type { MovementUrlGroupView, MovementsTab } from "./MovementsModel";

export function MovementsGroupsTable({
  groups,
  tab,
  emptyTitle,
  expandedKeys,
  onToggleKey,
}: {
  groups: MovementUrlGroupView[];
  tab: MovementsTab;
  emptyTitle: string;
  expandedKeys: Set<string>;
  onToggleKey: (key: string) => void;
}) {
  const columns = useMemo<ColumnDef<MovementUrlGroupView>[]>(
    () => [
      {
        id: "url",
        header: "Página (URL) / Consulta",
        accessorFn: (group) =>
          `${group.url ?? ""} ${group.movements.map((m) => m.keyword).join(" ")}`,
        meta: {
          label: "Página (URL) / Consulta",
          filter: { kind: "text" },
          headerClassName: "min-w-[260px]",
        },
        cell: ({ row: { original: group } }) => {
          const isExpanded = expandedKeys.has(group.key);
          const single =
            group.movements.length === 1 ? group.movements[0] : null;
          return (
            <div className="flex items-start gap-2">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-expanded={isExpanded}
                aria-label={
                  isExpanded
                    ? `Recolher consultas de ${group.url ?? "sem URL"}`
                    : `Expandir consultas de ${group.url ?? "sem URL"}`
                }
                onClick={() => onToggleKey(group.key)}
                className="mt-0.5 shrink-0"
              >
                {isExpanded ? (
                  <ChevronDown className="size-3.5" />
                ) : (
                  <ChevronRight className="size-3.5" />
                )}
              </Button>
              <div className="min-w-0 flex-1">
                <UrlDisplay url={group.url} />
                {single && !isExpanded ? (
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    Consulta: {single.keyword}
                  </p>
                ) : null}
              </div>
            </div>
          );
        },
      },
      {
        id: "queries",
        header: "Consultas",
        accessorFn: (group) => group.movements.length,
        meta: {
          filter: { kind: "number" },
          headerClassName: "text-right",
          cellClassName: "text-right font-medium tabular-nums",
        },
      },
      {
        id: "position",
        header: "Anterior → Atual",
        accessorFn: (group) =>
          group.movements.length === 1
            ? group.movements[0].currentPosition
            : group.bestCurrentPosition,
        meta: {
          label: "Posição atual",
          filter: { kind: "number" },
          headerClassName: "text-right",
          cellClassName:
            "text-right whitespace-nowrap text-muted-foreground tabular-nums",
        },
        cell: ({ row: { original: group } }) => {
          const single =
            group.movements.length === 1 ? group.movements[0] : null;
          return single ? (
            <>
              {formatPosition(single.previousPosition)}{" "}
              <span aria-hidden="true">→</span>{" "}
              <span className="font-medium text-foreground">
                {formatPosition(single.currentPosition)}
              </span>
            </>
          ) : (
            <span>
              Melhor:{" "}
              <span className="font-medium text-foreground">
                {formatPosition(group.bestCurrentPosition)}
              </span>
            </span>
          );
        },
      },
      {
        id: "balance",
        header: "Saldo",
        accessorFn: (group) =>
          group.tabPositionsGained - group.tabPositionsLost,
        meta: {
          label: "Saldo de posições",
          filter: { kind: "number" },
          headerClassName: "text-right",
          cellClassName: "text-right",
        },
        cell: ({ row: { original: group } }) => (
          <GroupDeltaDisplay group={group} tab={tab} />
        ),
      },
      {
        id: "transitions",
        header: "Top 3 / Top 10",
        accessorFn: (group) =>
          group.top3Entered +
          group.top10Entered -
          group.top3Left -
          group.top10Left,
        meta: {
          label: "Saldo Top 3 / Top 10",
          filter: { kind: "number" },
          headerClassName: "min-w-[150px]",
        },
        cell: ({ row: { original: group } }) => (
          <GroupTransitionBadges group={group} />
        ),
      },
    ],
    [expandedKeys, onToggleKey, tab],
  );

  const expanded: ExpandedState = useMemo(
    () => Object.fromEntries([...expandedKeys].map((key) => [key, true])),
    [expandedKeys],
  );

  const table = useDataTable({
    data: groups,
    columns,
    getRowId: (group) => group.key,
    state: { expanded },
    withSorting: true,
    withFilters: true,
    withExpanded: true,
  });

  return (
    <DataTable
      table={table}
      searchPlaceholder="Buscar página ou consulta"
      empty={{ title: emptyTitle }}
      renderExpandedRow={(row) => (
        <Table>
          <TableBody>
            {row.original.movements.map((movement) => (
              <QuerySubRow
                key={`${row.original.key}:${movement.keyword}:${movement.kind}`}
                movement={movement}
              />
            ))}
          </TableBody>
        </Table>
      )}
    />
  );
}
