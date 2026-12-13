import { useQuery } from "@tanstack/react-query";
import {
  BellOff,
  BellRing,
  Calendar,
  MailWarning,
  Monitor,
  Search,
  Smartphone,
} from "lucide-react";
import { SegmentedToggle } from "@/client/components/SegmentedToggle";
import { Badge } from "@/client/components/ui/badge";
import { Input } from "@/client/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import { Skeleton } from "@/client/components/ui/skeleton";
import { getRankingSubscription } from "@/serverFunctions/rankingSubscriptions";
import type { RankTrackingConfig } from "@/types/schemas/rank-tracking";
import { describeSubscriptionStatus } from "./MovementsFormat";
import {
  minChangeFilterSchema,
  movementsSortSchema,
  transitionFilterSchema,
  type MinChangeFilter,
  type MovementsDevice,
  type MovementsPeriod,
  type MovementsSort,
  type TransitionFilter,
} from "./MovementsModel";

const PERIOD_ITEMS: { value: MovementsPeriod; label: string }[] = [
  { value: "daily", label: "Diário" },
  { value: "weekly", label: "Semanal" },
];

const SORT_ITEMS: { value: MovementsSort; label: string }[] = [
  { value: "magnitude_desc", label: "Maior variação" },
  { value: "magnitude_asc", label: "Menor variação" },
  { value: "queries_desc", label: "Mais consultas" },
  { value: "best_position", label: "Melhor posição atual" },
  { value: "url_asc", label: "URL (A–Z)" },
];

const TRANSITION_ITEMS: { value: TransitionFilter; label: string }[] = [
  { value: "all", label: "Todas as faixas" },
  { value: "any_top", label: "Qualquer Top 3 / Top 10" },
  { value: "entered_top3", label: "Entrou no Top 3" },
  { value: "left_top3", label: "Saiu do Top 3" },
  { value: "entered_top10", label: "Entrou no Top 10" },
  { value: "left_top10", label: "Saiu do Top 10" },
];

const MIN_CHANGE_ITEMS: { value: MinChangeFilter; label: string }[] = [
  { value: "0", label: "Qualquer variação" },
  { value: "2", label: "≥ 2 posições" },
  { value: "3", label: "≥ 3 posições" },
  { value: "5", label: "≥ 5 posições" },
  { value: "10", label: "≥ 10 posições" },
];

export function MovementsSubscriptionBadge({
  projectId,
}: {
  projectId: string;
}) {
  const query = useQuery({
    queryKey: ["ranking-subscription", projectId],
    queryFn: () => getRankingSubscription({ data: { projectId } }),
  });

  if (query.isPending) {
    return <Skeleton className="h-6 w-36 rounded-full" />;
  }
  if (query.isError || !query.data) {
    return (
      <Badge variant="outline" className="text-destructive">
        Erro ao ler alertas
      </Badge>
    );
  }

  const status = describeSubscriptionStatus(query.data);
  if (status.tone === "active") {
    return (
      <Badge
        variant="soft"
        title={status.detail}
        className="border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200"
      >
        <BellRing />
        {status.label}
      </Badge>
    );
  }
  if (status.tone === "unverified") {
    return (
      <Badge variant="warning" title={status.detail}>
        <MailWarning />
        {status.label}
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      title={status.detail}
      className="text-muted-foreground"
    >
      <BellOff />
      {status.label}
    </Badge>
  );
}

export function MovementsScopeBar({
  activeConfig,
  configItems,
  activeMarketLabel,
  period,
  effectiveDevice,
  onPeriodChange,
  onDeviceChange,
  onConfigChange,
}: {
  activeConfig: RankTrackingConfig;
  configItems: { value: string; label: string }[];
  activeMarketLabel: string;
  period: MovementsPeriod;
  effectiveDevice: MovementsDevice;
  onPeriodChange: (value: MovementsPeriod) => void;
  onDeviceChange: (value: MovementsDevice) => void;
  onConfigChange: (value: string) => void;
}) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <SegmentedToggle
        showLabels
        value={period}
        onChange={onPeriodChange}
        items={PERIOD_ITEMS.map((item) => ({
          value: item.value,
          label: item.label,
          icon: <Calendar className="size-3.5" />,
        }))}
      />

      {activeConfig.devices === "both" ? (
        <SegmentedToggle
          showLabels
          value={effectiveDevice}
          onChange={onDeviceChange}
          items={[
            {
              value: "desktop",
              label: "Desktop",
              icon: <Monitor className="size-3.5" />,
            },
            {
              value: "mobile",
              label: "Celular",
              icon: <Smartphone className="size-3.5" />,
            },
          ]}
        />
      ) : (
        <Badge variant="outline" className="h-7 px-2.5 text-xs">
          {effectiveDevice === "desktop" ? (
            <Monitor className="size-3.5" />
          ) : (
            <Smartphone className="size-3.5" />
          )}
          {effectiveDevice === "desktop"
            ? "Somente Desktop"
            : "Somente Celular"}
        </Badge>
      )}

      {configItems.length > 1 ? (
        <Select
          items={configItems}
          value={activeConfig.id}
          onValueChange={(value) => {
            if (typeof value === "string") onConfigChange(value);
          }}
        >
          <SelectTrigger
            size="sm"
            aria-label="Mercado monitorado"
            className="text-xs"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {configItems.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <Badge variant="outline" className="h-7 px-2.5 text-xs">
          {activeMarketLabel} · Top {activeConfig.serpDepth}
        </Badge>
      )}
    </div>
  );
}

export function MovementsFilterBar({
  search,
  transition,
  minChange,
  sortBy,
  showMinChange,
  onSearchChange,
  onTransitionChange,
  onMinChangeChange,
  onSortChange,
}: {
  search: string;
  transition: TransitionFilter;
  minChange: MinChangeFilter;
  sortBy: MovementsSort;
  showMinChange: boolean;
  onSearchChange: (value: string) => void;
  onTransitionChange: (value: TransitionFilter) => void;
  onMinChangeChange: (value: MinChangeFilter) => void;
  onSortChange: (value: MovementsSort) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 pt-1">
      <div className="relative min-w-[220px] flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Buscar por URL ou consulta..."
          aria-label="Buscar por URL ou consulta"
          className="h-8 pl-8 text-xs"
        />
      </div>

      <Select
        items={TRANSITION_ITEMS}
        value={transition}
        onValueChange={(value) => {
          const parsed = transitionFilterSchema.safeParse(value);
          if (parsed.success) onTransitionChange(parsed.data);
        }}
      >
        <SelectTrigger
          size="sm"
          aria-label="Filtrar transições de faixa"
          className="text-xs"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {TRANSITION_ITEMS.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {showMinChange ? (
        <Select
          items={MIN_CHANGE_ITEMS}
          value={minChange}
          onValueChange={(value) => {
            const parsed = minChangeFilterSchema.safeParse(value);
            if (parsed.success) onMinChangeChange(parsed.data);
          }}
        >
          <SelectTrigger
            size="sm"
            aria-label="Variação mínima"
            className="text-xs"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MIN_CHANGE_ITEMS.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}

      <Select
        items={SORT_ITEMS}
        value={sortBy}
        onValueChange={(value) => {
          const parsed = movementsSortSchema.safeParse(value);
          if (parsed.success) onSortChange(parsed.data);
        }}
      >
        <SelectTrigger size="sm" aria-label="Ordenar páginas" className="text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {SORT_ITEMS.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
