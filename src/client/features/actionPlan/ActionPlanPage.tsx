import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Info, RefreshCw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { CardShell } from "@/client/components/CardShell";
import { QueryState } from "@/client/components/QueryState";
import { SkeletonTableRows } from "@/client/components/SkeletonPresets";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import { ActionPlanItemDialog } from "@/client/features/actionPlan/ActionPlanItemDialog";
import {
  ACTION_KIND_LABELS,
  ACTION_STATUS_LABELS,
  ActionKindBadge,
  ActionNumber,
  ActionTargetLink,
} from "@/client/features/actionPlan/actionPlanShared";
import {
  listActionPlan,
  refreshActionPlan,
  setActionPlanItemStatus,
} from "@/serverFunctions/actionPlan";
import {
  ACTION_PLAN_KINDS,
  ACTION_PLAN_STATUSES,
  type ActionPlanItem,
  type ActionPlanKind,
  type ActionPlanStatus,
} from "@/types/schemas/actionPlan";

const ACTIVE_STATUSES: ActionPlanStatus[] = ["todo", "queued", "in_progress"];
const SUMMARY_STATUSES: ActionPlanStatus[] = [
  "todo",
  "queued",
  "in_progress",
  "done",
];

type StatusFilter = "active" | "all" | ActionPlanStatus;
type KindFilter = "all" | ActionPlanKind;

const STATUS_FILTER_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "active", label: "Pendentes (padrão)" },
  { value: "all", label: "Todos os status" },
  ...ACTION_PLAN_STATUSES.map((s) => ({
    value: s,
    label: ACTION_STATUS_LABELS[s],
  })),
];
const KIND_FILTER_OPTIONS: { value: KindFilter; label: string }[] = [
  { value: "all", label: "Todos os tipos" },
  ...ACTION_PLAN_KINDS.map((k) => ({ value: k, label: ACTION_KIND_LABELS[k] })),
];

function statusesFor(filter: StatusFilter): ActionPlanStatus[] | undefined {
  if (filter === "all") return undefined;
  if (filter === "active") return ACTIVE_STATUSES;
  return [filter];
}

/** Unified list of everything that needs doing, with status tracking. */
export function ActionPlanPage({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<KindFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);

  const queryKey = ["actionPlan", projectId, kind, statusFilter];
  const query = useQuery({
    queryKey,
    queryFn: () =>
      listActionPlan({
        data: {
          projectId,
          limit: 100,
          kind: kind === "all" ? undefined : kind,
          status: statusesFor(statusFilter),
        },
      }),
    placeholderData: keepPreviousData,
    retry: false,
  });

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["actionPlan", projectId] });

  const refresh = useMutation({
    mutationFn: () => refreshActionPlan({ data: { projectId } }),
    onSuccess: (result) => {
      setNotes(result.notes);
      toast.success(
        `Plano atualizado: ${result.added} novos, ${result.updated} atualizados.`,
      );
      void invalidate();
    },
    onError: () => toast.error("Não foi possível atualizar o plano."),
  });

  const setStatus = useMutation({
    mutationFn: (input: { itemId: string; status: ActionPlanStatus }) =>
      setActionPlanItemStatus({
        data: { projectId, itemIds: [input.itemId], status: input.status },
      }),
    onSuccess: () => void invalidate(),
    onError: () => toast.error("Não foi possível alterar o status."),
  });

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Plano de ação</h1>
          <p className="text-sm text-muted-foreground">
            Peça ao Claude pelo número, ex.: coloque o #12 na fila.
          </p>
        </div>
        <Button
          onClick={() => refresh.mutate()}
          disabled={refresh.isPending}
          variant="outline"
        >
          <RefreshCw className={refresh.isPending ? "animate-spin" : ""} />
          Atualizar plano
        </Button>
      </div>

      {notes.length > 0 && (
        <Alert variant="info">
          <Info />
          <AlertDescription className="text-foreground">
            <p className="mb-1 text-xs font-medium">
              Dados parciais: algumas fontes não puderam ser usadas.
            </p>
            <ul className="list-disc space-y-0.5 pl-4 text-xs">
              {notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      <QueryState
        query={query}
        loading={<SkeletonTableRows rows={6} columns={8} />}
        errorFallback="Não foi possível carregar o plano de ação"
      >
        {(plan) => (
          <>
            <SummaryCards counts={plan.counts} />
            <CardShell title="Itens">
              <div className="mb-3 flex flex-wrap gap-3">
                <FilterSelect
                  label="Tipo"
                  items={KIND_FILTER_OPTIONS}
                  value={kind}
                  onChange={setKind}
                />
                <FilterSelect
                  label="Status"
                  items={STATUS_FILTER_OPTIONS}
                  value={statusFilter}
                  onChange={setStatusFilter}
                />
              </div>
              {plan.items.length ? (
                <ItemsTable
                  items={plan.items}
                  onOpen={setSelectedId}
                  onStatus={(itemId, status) =>
                    setStatus.mutate({ itemId, status })
                  }
                />
              ) : (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Nenhum item com esses filtros. Use &quot;Atualizar plano&quot;
                  para montar a lista a partir dos dados já coletados.
                </p>
              )}
              {plan.totalCount > plan.items.length && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Mostrando {plan.items.length} de {plan.totalCount} itens.
                </p>
              )}
            </CardShell>
            <ActionPlanItemDialog
              item={plan.items.find((i) => i.id === selectedId) ?? null}
              onClose={() => setSelectedId(null)}
            />
          </>
        )}
      </QueryState>
    </div>
  );
}

function SummaryCards({
  counts,
}: {
  counts: {
    byKind: Record<ActionPlanKind, number>;
    byStatus: Record<ActionPlanStatus, number>;
  };
}) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <SummaryGroup
        title="Por tipo"
        entries={ACTION_PLAN_KINDS.map((k) => [
          ACTION_KIND_LABELS[k],
          counts.byKind[k],
        ])}
      />
      <SummaryGroup
        title="Por status"
        entries={SUMMARY_STATUSES.map((s) => [
          ACTION_STATUS_LABELS[s],
          counts.byStatus[s],
        ])}
      />
    </div>
  );
}

function SummaryGroup({
  title,
  entries,
}: {
  title: string;
  entries: (string | number)[][];
}) {
  return (
    <CardShell title={title}>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {entries.map(([label, value]) => (
          <div key={label}>
            <div className="text-xl font-semibold tabular-nums">{value}</div>
            <div className="text-xs text-muted-foreground">{label}</div>
          </div>
        ))}
      </div>
    </CardShell>
  );
}

function FilterSelect<T extends string>({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <Select
        items={items}
        value={value}
        onValueChange={(next) => {
          if (next) onChange(next);
        }}
      >
        <SelectTrigger size="sm" aria-label={label} className="w-48">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

const STATUS_ITEMS = ACTION_PLAN_STATUSES.map((s) => ({
  value: s,
  label: ACTION_STATUS_LABELS[s],
}));

function ItemsTable({
  items,
  onOpen,
  onStatus,
}: {
  items: ActionPlanItem[];
  onOpen: (id: string) => void;
  onStatus: (id: string, status: ActionPlanStatus) => void;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>#</TableHead>
          <TableHead>Tipo</TableHead>
          <TableHead>Página alvo</TableHead>
          <TableHead>O que fazer</TableHead>
          <TableHead>Evidência</TableHead>
          <TableHead className="text-right">Prioridade</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>ID na fila</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => (
          <TableRow key={item.id}>
            <TableCell className="tabular-nums">
              <ActionNumber number={item.number} />
            </TableCell>
            <TableCell>
              <ActionKindBadge kind={item.kind} />
            </TableCell>
            <TableCell className="max-w-56 break-all text-xs">
              <ActionTargetLink url={item.targetUrl} />
            </TableCell>
            <TableCell className="max-w-72 whitespace-normal text-sm">
              <button
                type="button"
                className="text-left hover:underline"
                onClick={() => onOpen(item.id)}
              >
                {item.action}
              </button>
            </TableCell>
            <TableCell className="max-w-64 whitespace-normal text-xs text-muted-foreground">
              {item.evidence}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {Math.round(item.score)}
            </TableCell>
            <TableCell>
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
            </TableCell>
            <TableCell className="text-xs text-muted-foreground">
              {item.queuedRef ?? "-"}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
