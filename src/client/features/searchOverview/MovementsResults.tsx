import { ChevronsDownUp, ChevronsUpDown, History, Minus } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/client/components/ui/empty";
import { Skeleton } from "@/client/components/ui/skeleton";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/client/components/ui/tabs";
import type { RankTrackingConfig } from "@/types/schemas/rank-tracking";
import { MovementsFilterBar } from "./MovementsControls";
import { formatRunDate, formatRunDateTime } from "./MovementsFormat";
import {
  movementsTabSchema,
  type MinChangeFilter,
  type MovementsPeriod,
  type MovementsSort,
  type MovementsSummary,
  type MovementsTab,
  type MovementUrlGroupView,
  type TransitionFilter,
} from "./MovementsModel";
import { MovementsRows } from "./MovementsRows";
import { MovementsSummaryStrip } from "./MovementsSummaryStrip";

export function MovementsLoadingSkeleton() {
  return (
    <div className="space-y-3">
      <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-48 rounded-xl" />
    </div>
  );
}

export function MovementsEmptyState({
  kind,
  period,
}: {
  kind: "no_config" | "insufficient_data";
  period: MovementsPeriod;
}) {
  const title =
    kind === "no_config"
      ? "Nenhum monitoramento de posições configurado"
      : period === "daily"
        ? "Histórico insuficiente para comparar"
        : "Histórico insuficiente para a janela semanal";
  const body =
    kind === "no_config"
      ? "Configure o monitoramento de palavras-chave no projeto para acompanhar altas, quedas, entradas, saídas e trocas de URL."
      : period === "daily"
        ? "São necessárias pelo menos duas coletas completas em dias diferentes para este mercado e dispositivo."
        : "São necessárias duas coletas completas com pelo menos 7 dias de intervalo para este mercado e dispositivo.";
  return (
    <Empty variant="dashed" size="sm">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <History />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{body}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

export function MovementsResults({
  previousRunAt,
  currentRunAt,
  serpDepth,
  activeMarketLabel,
  summary,
  tab,
  search,
  transition,
  minChange,
  sortBy,
  filteredGroups,
  expandedKeys,
  allExpanded,
  hasActiveFilters,
  onSelectTab,
  onSearchChange,
  onTransitionChange,
  onMinChangeChange,
  onSortChange,
  onToggleKey,
  onToggleExpandAll,
  onResetFilters,
}: {
  previousRunAt: string;
  currentRunAt: string;
  serpDepth: RankTrackingConfig["serpDepth"];
  activeMarketLabel: string;
  summary: MovementsSummary;
  tab: MovementsTab;
  search: string;
  transition: TransitionFilter;
  minChange: MinChangeFilter;
  sortBy: MovementsSort;
  filteredGroups: MovementUrlGroupView[];
  expandedKeys: Set<string>;
  allExpanded: boolean;
  hasActiveFilters: boolean;
  onSelectTab: (tab: MovementsTab) => void;
  onSearchChange: (value: string) => void;
  onTransitionChange: (value: TransitionFilter) => void;
  onMinChangeChange: (value: MinChangeFilter) => void;
  onSortChange: (value: MovementsSort) => void;
  onToggleKey: (key: string) => void;
  onToggleExpandAll: () => void;
  onResetFilters: () => void;
}) {
  const showMinChange =
    tab === "improved" || tab === "declined" || tab === "urlChanged";

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
        <span
          title={`${formatRunDateTime(previousRunAt)} → ${formatRunDateTime(currentRunAt)}`}
        >
          Janela comparada:{" "}
          <strong className="font-medium text-foreground tabular-nums">
            {formatRunDate(previousRunAt)} → {formatRunDate(currentRunAt)}
          </strong>
        </span>
        <span>
          Alcance: Top {serpDepth} · {activeMarketLabel}
        </span>
        {summary.notChecked > 0 ? (
          <span>
            {summary.notChecked} sem leitura na coleta atual (não contadas como
            queda)
          </span>
        ) : null}
        {summary.counts.firstObservation > 0 ? (
          <span>{summary.counts.firstObservation} em primeira observação</span>
        ) : null}
      </div>

      <MovementsSummaryStrip
        summary={summary}
        activeTab={tab}
        onSelectTab={onSelectTab}
      />

      {!summary.hasAnyChange ? (
        <Empty variant="dashed" size="sm">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Minus />
            </EmptyMedia>
            <EmptyTitle>Nenhuma mudança nas posições monitoradas</EmptyTitle>
            <EmptyDescription>
              As posições permaneceram estáveis entre{" "}
              {formatRunDate(previousRunAt)} e {formatRunDate(currentRunAt)} (
              {summary.counts.unchanged}{" "}
              {summary.counts.unchanged === 1
                ? "consulta inalterada"
                : "consultas inalteradas"}
              ).
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <Tabs
          value={tab}
          onValueChange={(value) => {
            const parsed = movementsTabSchema.safeParse(value);
            if (parsed.success) onSelectTab(parsed.data);
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <TabsList className="h-auto flex-wrap">
              <TabsTrigger value="improved">
                Subiram ({summary.counts.improved})
              </TabsTrigger>
              <TabsTrigger value="declined">
                Caíram ({summary.counts.declined})
              </TabsTrigger>
              <TabsTrigger value="entered">
                Entraram ({summary.counts.entered})
              </TabsTrigger>
              <TabsTrigger value="left">
                Saíram ({summary.counts.left})
              </TabsTrigger>
              <TabsTrigger value="urlChanged">
                Trocas de URL ({summary.counts.urlChanged})
              </TabsTrigger>
            </TabsList>

            {filteredGroups.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onToggleExpandAll}
              >
                {allExpanded ? (
                  <ChevronsDownUp data-icon="inline-start" />
                ) : (
                  <ChevronsUpDown data-icon="inline-start" />
                )}
                {allExpanded ? "Recolher todas" : "Expandir todas"}
              </Button>
            ) : null}
          </div>

          <MovementsFilterBar
            search={search}
            transition={transition}
            minChange={minChange}
            sortBy={sortBy}
            showMinChange={showMinChange}
            onSearchChange={onSearchChange}
            onTransitionChange={onTransitionChange}
            onMinChangeChange={onMinChangeChange}
            onSortChange={onSortChange}
          />

          <TabsContent value={tab} className="mt-2">
            <div className="overflow-hidden rounded-xl border border-border">
              <MovementsRows
                groups={filteredGroups}
                tab={tab}
                expandedKeys={expandedKeys}
                onToggleKey={onToggleKey}
                hasActiveFilters={hasActiveFilters}
                onResetFilters={onResetFilters}
              />
            </div>
          </TabsContent>
        </Tabs>
      )}
    </>
  );
}
