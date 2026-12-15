import { SearchX } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/client/components/ui/empty";
import { MovementsGroupsTable } from "./MovementsGroupsTable";
import type { MovementUrlGroupView, MovementsTab } from "./MovementsModel";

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
    <MovementsGroupsTable
      groups={groups}
      tab={tab}
      emptyTitle={EMPTY_TAB_COPY[tab].title}
      expandedKeys={expandedKeys}
      onToggleKey={onToggleKey}
    />
  );
}
