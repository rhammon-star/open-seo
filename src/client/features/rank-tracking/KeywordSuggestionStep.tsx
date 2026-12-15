import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  type ColumnDef,
  type RowSelectionState,
  type SortingState,
} from "@tanstack/react-table";
import { toast } from "sonner";
import { getDomainKeywordSuggestions } from "@/serverFunctions/domain";
import { addTrackingKeywords } from "@/serverFunctions/rank-tracking";
import { isLabsLocationCode } from "@/client/features/keywords/locations";
import { captureClientEvent } from "@/client/lib/posthog";
import { getErrorCode } from "@/client/lib/error-messages";
import { QueryError } from "@/client/components/QueryState";
import { Spinner } from "@/client/components/Spinner";
import {
  DataTable,
  makeSelectionColumn,
  useDataTable,
} from "@/client/components/table/DataTable";
import { Button } from "@/client/components/ui/button";
import {
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import { SortableHeader } from "@/client/components/table/SortableHeader";
import { RANK_TRACKING_HEADER_CLASS } from "./RankTrackingColumns";
import {
  applyShiftRangeSelection,
  type SelectionAnchor,
} from "@/client/components/table/tableSelection";

type SuggestedKeyword = {
  keyword: string;
  position: number | null;
  searchVolume: number | null;
  traffic: number | null;
};

const PRE_SELECT_COUNT = 20;

const baseColumns: ColumnDef<SuggestedKeyword>[] = [
  {
    id: "keyword",
    accessorKey: "keyword",
    meta: { label: "Palavra-chave" },
    header: ({ column }) => (
      <SortableHeader
        column={column}
        label="Palavra-chave"
        title="O termo de busca para o qual este domínio se posiciona"
        className={RANK_TRACKING_HEADER_CLASS}
      />
    ),
    cell: ({ getValue }) => (
      <span className="font-medium">{getValue<string>()}</span>
    ),
    sortingFn: "alphanumeric",
  },
  {
    id: "position",
    accessorKey: "position",
    meta: { label: "Posição", filter: { kind: "number" } },
    header: ({ column }) => (
      <SortableHeader
        column={column}
        label="Posição"
        title="Posição atual de ranking no Google"
        className={RANK_TRACKING_HEADER_CLASS}
      />
    ),
    cell: ({ getValue }) => {
      const pos = getValue<number | null>();
      return pos != null ? (
        pos
      ) : (
        <span className="text-muted-foreground">—</span>
      );
    },
    sortingFn: (rowA, rowB) => {
      const a = rowA.original.position ?? 999;
      const b = rowB.original.position ?? 999;
      return a - b;
    },
  },
  {
    id: "searchVolume",
    accessorKey: "searchVolume",
    meta: { label: "Volume", filter: { kind: "number" } },
    header: ({ column }) => (
      <SortableHeader
        column={column}
        label="Volume"
        title="Volume de busca mensal"
        className={RANK_TRACKING_HEADER_CLASS}
      />
    ),
    cell: ({ getValue }) => {
      const vol = getValue<number | null>();
      return vol != null ? (
        vol.toLocaleString("pt-BR")
      ) : (
        <span className="text-muted-foreground">—</span>
      );
    },
    sortingFn: (rowA, rowB) => {
      const a = rowA.original.searchVolume ?? 0;
      const b = rowB.original.searchVolume ?? 0;
      return a - b;
    },
  },
  {
    id: "traffic",
    accessorKey: "traffic",
    meta: { label: "Tráfego", filter: { kind: "number" } },
    header: ({ column }) => (
      <SortableHeader
        column={column}
        label="Tráfego"
        title="Tráfego orgânico mensal estimado"
        className={RANK_TRACKING_HEADER_CLASS}
      />
    ),
    cell: ({ getValue }) => {
      const traffic = getValue<number | null>();
      return traffic != null ? (
        Math.round(traffic).toLocaleString("pt-BR")
      ) : (
        <span className="text-muted-foreground">—</span>
      );
    },
    sortingFn: (rowA, rowB) => {
      const a = rowA.original.traffic ?? 0;
      const b = rowB.original.traffic ?? 0;
      return a - b;
    },
  },
];

type Props = {
  configId: string;
  projectId: string;
  domain: string;
  locationCode: number;
  onDone: (configId: string) => void;
  onClose: () => void;
};

export function KeywordSuggestionStep({
  configId,
  projectId,
  domain,
  locationCode,
  onDone,
  onClose,
}: Props) {
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [hasInitialized, setHasInitialized] = useState(false);
  const [sorting, setSorting] = useState<SortingState>([
    { id: "traffic", desc: true },
  ]);
  const selectAnchorRef = useRef<SelectionAnchor | null>(null);

  const columns = useMemo<ColumnDef<SuggestedKeyword>[]>(
    () => [
      makeSelectionColumn<SuggestedKeyword>(selectAnchorRef),
      ...baseColumns,
    ],
    [],
  );

  // Ranked-keyword suggestions are Labs-backed; countries served from Google
  // Ads keyword data (e.g. Iceland) have no ranking data to suggest from.
  // The tracker's language is deliberately not sent — rank tracking can pair
  // any SERP language with any country, and the server resolves a Labs-served
  // language for this country (resolveLabsMarket in serverFunctions/domain.ts).
  const labsSupported = isLabsLocationCode(locationCode);
  const suggestionsQuery = useQuery({
    queryKey: ["domainKeywordSuggestions", projectId, domain, locationCode],
    queryFn: () =>
      getDomainKeywordSuggestions({
        data: { projectId, domain, locationCode },
      }),
    enabled: labsSupported,
  });

  const data = suggestionsQuery.data ?? [];

  // Pre-select top 20 by traffic once data loads.
  useEffect(() => {
    const items = suggestionsQuery.data;
    if (items && items.length > 0 && !hasInitialized) {
      const indexed = items.map((item, i) => ({
        index: i,
        traffic: item.traffic ?? 0,
      }));
      indexed.sort((a, b) => b.traffic - a.traffic);
      const initial: RowSelectionState = {};
      for (let i = 0; i < Math.min(PRE_SELECT_COUNT, indexed.length); i++) {
        initial[indexed[i].index] = true;
      }
      setRowSelection(initial);
      setHasInitialized(true);
    }
  }, [suggestionsQuery.data, hasInitialized]);

  const table = useDataTable({
    data,
    columns,
    state: { rowSelection, sorting },
    onRowSelectionChange: setRowSelection,
    onSortingChange: setSorting,
    withSorting: true,
    withFilters: true,
    enableRowSelection: true,
  });

  const selectedCount = Object.keys(rowSelection).filter(
    (k) => rowSelection[k],
  ).length;

  const addMutation = useMutation({
    mutationFn: (keywords: string[]) =>
      addTrackingKeywords({ data: { projectId, configId, keywords } }),
    onError: (error) => {
      captureClientEvent("rank_tracking:keyword_suggestions_save", {
        outcome: "error",
        error_code: getErrorCode(error) ?? "UNKNOWN",
      });
    },
    onSuccess: (result) => {
      captureClientEvent("rank_tracking:keyword_suggestions_save", {
        outcome: "success",
      });
      toast.success(
        `${result.added} palavra${result.added !== 1 ? "s" : ""}-chave adicionada${result.added !== 1 ? "s" : ""} para monitoramento`,
      );
      onDone(configId);
    },
  });

  const handleAdd = () => {
    const selectedKeywords = table
      .getSelectedRowModel()
      .rows.map((row) => row.original.keyword);
    if (selectedKeywords.length > 0) {
      addMutation.mutate(selectedKeywords);
    }
  };

  if (!labsSupported) {
    return (
      <>
        <StepHeader
          title="Adicionar palavras-chave manualmente"
          description="Sugestões de palavras-chave ranqueadas não estão disponíveis para este país. Continue e adicione manualmente as palavras-chave que deseja monitorar."
        />
        <DialogFooter>
          <Button onClick={onClose}>Continuar</Button>
        </DialogFooter>
      </>
    );
  }

  if (suggestionsQuery.isLoading) {
    return (
      <>
        <StepHeader title="Buscando suas principais palavras-chave..." />
        <div className="flex flex-col items-center justify-center py-16">
          <Spinner label="Isso geralmente leva alguns segundos" />
        </div>
      </>
    );
  }

  if (suggestionsQuery.isError) {
    return (
      <>
        <StepHeader
          title="Não foi possível buscar as palavras-chave"
          description="Você pode pular esta etapa e adicionar palavras-chave manualmente depois."
        />
        <DialogFooter>
          <Button onClick={onClose}>Pular</Button>
        </DialogFooter>
      </>
    );
  }

  if (data.length === 0) {
    return (
      <>
        <StepHeader
          title="Nenhum ranking encontrado"
          description={`Não encontramos nenhuma palavra-chave para a qual ${domain} se posiciona no momento. Você pode adicionar palavras-chave manualmente.`}
        />
        <DialogFooter>
          <Button onClick={onClose}>Pular</Button>
        </DialogFooter>
      </>
    );
  }

  return (
    <>
      <StepHeader
        title="Escolha as palavras-chave para monitorar"
        description={`Encontramos ${data.length} palavra${data.length !== 1 ? "s" : ""}-chave para as quais ${domain} se posiciona.`}
      />

      <DataTable
        table={table}
        searchPlaceholder="Buscar palavra-chave"
        empty={{ title: "Nenhuma palavra-chave" }}
        scrollClassName="max-h-[400px]"
        onRowClick={(row, event) => {
          if (applyShiftRangeSelection(event, row, table, selectAnchorRef)) {
            return;
          }
          row.toggleSelected();
        }}
      />

      {addMutation.isError ? (
        <QueryError
          variant="inline"
          error={addMutation.error}
          fallback="Não foi possível salvar estas palavras-chave."
          onRetry={handleAdd}
        />
      ) : null}

      <DialogFooter className="items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">
          {selectedCount} de {data.length} selecionada
          {selectedCount !== 1 ? "s" : ""}
        </p>
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={onClose}>
            Pular
          </Button>
          <Button
            onClick={handleAdd}
            pending={addMutation.isPending}
            disabled={selectedCount === 0}
          >
            Salvar palavra{selectedCount !== 1 ? "s" : ""}-chave
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}

function StepHeader({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <DialogHeader>
      <DialogTitle>{title}</DialogTitle>
      {description ? (
        <DialogDescription>{description}</DialogDescription>
      ) : null}
    </DialogHeader>
  );
}
