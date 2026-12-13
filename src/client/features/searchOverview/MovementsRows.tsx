import { Fragment } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  SearchX,
} from "lucide-react";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/client/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { safeHttpUrl } from "@/shared/safe-url";
import { formatPosition, formatSignedDelta } from "./MovementsFormat";
import type {
  MovementRowView,
  MovementUrlGroupView,
  MovementsTab,
  TopTransitions,
} from "./MovementsModel";

const EMPTY_TAB_COPY: Record<MovementsTab, { title: string; body: string }> = {
  improved: {
    title: "Nenhuma página subiu nesta janela",
    body: "Não houve ganhos de posição para os critérios selecionados.",
  },
  declined: {
    title: "Nenhuma página caiu nesta janela",
    body: "Não houve quedas de posição para os critérios selecionados.",
  },
  entered: {
    title: "Nenhuma entrada no alcance",
    body: "Nenhuma consulta saiu de fora do alcance para o ranking monitorado.",
  },
  left: {
    title: "Nenhuma saída do alcance",
    body: "Nenhuma consulta deixou o alcance monitorado nesta janela.",
  },
  urlChanged: {
    title: "Nenhuma troca de URL",
    body: "O Google manteve as mesmas páginas ranqueadas para as consultas monitoradas.",
  },
};

function UrlDisplay({
  url,
  compact = false,
}: {
  url: string | null;
  compact?: boolean;
}) {
  if (!url) {
    return (
      <span className="text-muted-foreground italic">(sem URL informada)</span>
    );
  }
  const safe = safeHttpUrl(url);
  if (!safe) {
    return <span className="break-all text-foreground">{url}</span>;
  }
  return (
    <a
      href={safe}
      target="_blank"
      rel="noopener noreferrer"
      className={
        compact
          ? "inline-flex items-center gap-1 break-all text-xs text-indigo-600 underline-offset-4 hover:underline dark:text-indigo-400"
          : "inline-flex items-center gap-1 font-medium break-all text-indigo-600 underline-offset-4 hover:underline dark:text-indigo-400"
      }
    >
      <span>{url}</span>
      <ExternalLink className="size-3 shrink-0 opacity-70" />
    </a>
  );
}

function DeltaBadge({ delta }: { delta: number | null }) {
  if (delta === null) return <span className="text-muted-foreground tabular-nums">—</span>;
  const variant = delta > 0 ? "success" : delta < 0 ? "destructive" : "secondary";
  return (
    <Badge variant={variant} className="tabular-nums">
      {delta === 0 ? "0" : formatSignedDelta(delta)}
    </Badge>
  );
}

function GroupDeltaDisplay({
  group,
  tab,
}: {
  group: MovementUrlGroupView;
  tab: MovementsTab;
}) {
  if (tab === "entered") {
    return (
      <Badge variant="info" className="tabular-nums">
        +{group.movements.length}{" "}
        {group.movements.length === 1 ? "entrada" : "entradas"}
      </Badge>
    );
  }
  if (tab === "left") {
    return (
      <Badge variant="warning" className="tabular-nums">
        −{group.movements.length}{" "}
        {group.movements.length === 1 ? "saída" : "saídas"}
      </Badge>
    );
  }
  if (tab === "improved") {
    return (
      <div className="flex flex-wrap items-center justify-end gap-1">
        <Badge variant="success" className="tabular-nums">
          +{group.tabPositionsGained} pos.
        </Badge>
        {group.oppositeDeclinedCount > 0 ? (
          <Badge
            variant="outline"
            size="sm"
            className="text-destructive tabular-nums"
            title="Esta página também teve quedas em outras consultas (não compensadas)"
          >
            −{group.allPositionsLost} em {group.oppositeDeclinedCount}{" "}
            {group.oppositeDeclinedCount === 1 ? "queda" : "quedas"}
          </Badge>
        ) : null}
      </div>
    );
  }
  if (tab === "declined") {
    return (
      <div className="flex flex-wrap items-center justify-end gap-1">
        <Badge variant="destructive" className="tabular-nums">
          −{group.tabPositionsLost} pos.
        </Badge>
        {group.oppositeImprovedCount > 0 ? (
          <Badge
            variant="outline"
            size="sm"
            className="text-success tabular-nums"
            title="Esta página também teve altas em outras consultas (não compensadas)"
          >
            +{group.allPositionsGained} em {group.oppositeImprovedCount}{" "}
            {group.oppositeImprovedCount === 1 ? "alta" : "altas"}
          </Badge>
        ) : null}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-end gap-1">
      {group.tabPositionsGained > 0 ? (
        <Badge variant="success" className="tabular-nums">
          +{group.tabPositionsGained}
        </Badge>
      ) : null}
      {group.tabPositionsLost > 0 ? (
        <Badge variant="destructive" className="tabular-nums">
          −{group.tabPositionsLost}
        </Badge>
      ) : null}
      {group.tabPositionsGained === 0 && group.tabPositionsLost === 0 ? (
        <Badge variant="secondary" className="tabular-nums">
          0
        </Badge>
      ) : null}
    </div>
  );
}

function BadgeChips({
  items,
}: {
  items: { label: string; variant: "soft" | "success" | "warning" }[];
}) {
  if (items.length === 0) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }
  return (
    <div className="flex flex-wrap gap-1">
      {items.map((item) => (
        <Badge key={item.label} variant={item.variant} size="sm">
          {item.label}
        </Badge>
      ))}
    </div>
  );
}

function TransitionBadges({ transitions }: { transitions: TopTransitions }) {
  const items: { label: string; variant: "soft" | "success" | "warning" }[] = [];
  if (transitions.enteredTop3) items.push({ label: "Entrou Top 3", variant: "soft" });
  if (transitions.leftTop3) items.push({ label: "Saiu Top 3", variant: "warning" });
  if (transitions.enteredTop10) items.push({ label: "Entrou Top 10", variant: "success" });
  if (transitions.leftTop10) items.push({ label: "Saiu Top 10", variant: "warning" });
  return <BadgeChips items={items} />;
}

function GroupTransitionBadges({ group }: { group: MovementUrlGroupView }) {
  const items: { label: string; variant: "soft" | "success" | "warning" }[] = [];
  if (group.top3Entered > 0) items.push({ label: `+${group.top3Entered} Top 3`, variant: "soft" });
  if (group.top3Left > 0) items.push({ label: `−${group.top3Left} Top 3`, variant: "warning" });
  if (group.top10Entered > 0) items.push({ label: `+${group.top10Entered} Top 10`, variant: "success" });
  if (group.top10Left > 0) items.push({ label: `−${group.top10Left} Top 10`, variant: "warning" });
  return <BadgeChips items={items} />;
}

function QuerySubRow({ movement }: { movement: MovementRowView }) {
  return (
    <TableRow className="bg-muted/35 hover:bg-muted/50 dark:bg-muted/20 dark:hover:bg-muted/30">
      <TableCell className="pl-11">
        <div className="flex flex-col gap-1">
          <span className="font-medium text-foreground">
            {movement.keyword}
          </span>
          {movement.kind === "urlChanged" ? (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              <span>Anterior:</span>
              <UrlDisplay url={movement.previousUrl} compact />
              <ArrowRight className="size-3 shrink-0" />
              <span>Atual:</span>
              <UrlDisplay url={movement.currentUrl} compact />
            </div>
          ) : null}
        </div>
      </TableCell>
      <TableCell className="text-right text-xs text-muted-foreground">
        Consulta
      </TableCell>
      <TableCell className="text-right whitespace-nowrap text-muted-foreground tabular-nums">
        {formatPosition(movement.previousPosition)}{" "}
        <span aria-hidden="true">→</span>{" "}
        <span className="font-medium text-foreground">
          {formatPosition(movement.currentPosition)}
        </span>
      </TableCell>
      <TableCell className="text-right">
        <DeltaBadge delta={movement.delta} />
      </TableCell>
      <TableCell>
        <TransitionBadges transitions={movement.transitions} />
      </TableCell>
    </TableRow>
  );
}

export function MovementsRows({
  groups,
  tab,
  expandedKeys,
  onToggleKey,
  hasActiveFilters,
  onResetFilters,
}: {
  groups: MovementUrlGroupView[];
  tab: MovementsTab;
  expandedKeys: Set<string>;
  onToggleKey: (key: string) => void;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
}) {
  if (groups.length === 0) {
    const emptyCopy = hasActiveFilters
      ? {
          title: "Nenhum resultado para os filtros aplicados",
          body: "Ajuste a busca, a variação mínima ou o filtro de Top 3 / Top 10.",
        }
      : EMPTY_TAB_COPY[tab];

    return (
      <Empty variant="dashed" size="sm" className="my-2">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <SearchX />
          </EmptyMedia>
          <EmptyTitle>{emptyCopy.title}</EmptyTitle>
          <EmptyDescription>{emptyCopy.body}</EmptyDescription>
        </EmptyHeader>
        {hasActiveFilters ? (
          <EmptyContent>
            <Button variant="outline" size="sm" onClick={onResetFilters}>
              Limpar filtros
            </Button>
          </EmptyContent>
        ) : null}
      </Empty>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="min-w-[260px]">Página (URL) / Consulta</TableHead>
          <TableHead className="text-right">Consultas</TableHead>
          <TableHead className="text-right">Anterior → Atual</TableHead>
          <TableHead className="text-right">Saldo</TableHead>
          <TableHead className="min-w-[150px]">Top 3 / Top 10</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {groups.map((group) => {
          const isExpanded = expandedKeys.has(group.key);
          const single =
            group.movements.length === 1 ? group.movements[0] : null;
          return (
            <Fragment key={group.key}>
              <TableRow>
                <TableCell>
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
                </TableCell>
                <TableCell className="text-right font-medium tabular-nums">
                  {group.movements.length}
                </TableCell>
                <TableCell className="text-right whitespace-nowrap text-muted-foreground tabular-nums">
                  {single ? (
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
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <GroupDeltaDisplay group={group} tab={tab} />
                </TableCell>
                <TableCell>
                  <GroupTransitionBadges group={group} />
                </TableCell>
              </TableRow>
              {isExpanded
                ? group.movements.map((movement) => (
                    <QuerySubRow
                      key={`${group.key}:${movement.keyword}:${movement.kind}`}
                      movement={movement}
                    />
                  ))
                : null}
            </Fragment>
          );
        })}
      </TableBody>
    </Table>
  );
}
