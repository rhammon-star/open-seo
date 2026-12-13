import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bell, Download } from "lucide-react";
import { QueryError } from "@/client/components/QueryState";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import { RankingSubscriptionControl } from "@/client/features/rankingSubscriptions/RankingSubscriptionControl";
import { downloadFile } from "@/client/lib/download";
import { getRankTrackingConfigs } from "@/serverFunctions/rank-tracking";
import { getRankingMovements } from "@/serverFunctions/rankingDigest";
import type { RankTrackingConfig } from "@/types/schemas/rank-tracking";
import {
  MovementsScopeBar,
  MovementsSubscriptionBadge,
} from "./MovementsControls";
import {
  buildMovementsCsv,
  formatConfigMarketLabel,
  parseMovementsLink,
} from "./MovementsFormat";
import {
  buildUrlGroupViews,
  computeMovementsSummary,
  resolveEffectiveDevice,
  type MinChangeFilter,
  type MovementsDevice,
  type MovementsPeriod,
  type MovementsSort,
  type MovementsTab,
  type TransitionFilter,
} from "./MovementsModel";
import {
  MovementsEmptyState,
  MovementsLoadingSkeleton,
  MovementsResults,
} from "./MovementsResults";

const EMPTY_CONFIGS: RankTrackingConfig[] = [];

export interface MovementsTableProps {
  projectId: string;
  initialPeriod?: MovementsPeriod;
  initialDevice?: MovementsDevice;
  initialConfigId?: string;
  initialTab?: MovementsTab;
  defaultLocationCode?: number;
}

export function MovementsTable({
  projectId,
  initialPeriod = "daily",
  initialDevice = "desktop",
  initialConfigId,
  initialTab = "improved",
  defaultLocationCode,
}: MovementsTableProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const [highlighted, setHighlighted] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);

  const [period, setPeriod] = useState<MovementsPeriod>(initialPeriod);
  const [device, setDevice] = useState<MovementsDevice>(initialDevice);
  const [selectedConfigId, setSelectedConfigId] = useState<string | undefined>(
    initialConfigId,
  );
  const [tab, setTab] = useState<MovementsTab>(initialTab);
  const [search, setSearch] = useState("");
  const [transition, setTransition] = useState<TransitionFilter>("all");
  const [minChange, setMinChange] = useState<MinChangeFilter>("0");
  const [sortBy, setSortBy] = useState<MovementsSort>("magnitude_desc");
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(
    () => new Set(),
  );

  // Open section and optional filters/preferences from e-mail anchor (#movimentos).
  useEffect(() => {
    const applyFromLocation = () => {
      const target = parseMovementsLink(
        window.location.hash,
        window.location.search,
      );
      if (!target) return;
      if (target.period) setPeriod(target.period);
      if (target.device) setDevice(target.device);
      if (target.tab) setTab(target.tab);
      if (target.configId) setSelectedConfigId(target.configId);
      if (target.search !== undefined) setSearch(target.search);
      if (target.openPreferences) setPrefsOpen(true);
      setHighlighted(true);
      sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    applyFromLocation();
    window.addEventListener("hashchange", applyFromLocation);
    return () => window.removeEventListener("hashchange", applyFromLocation);
  }, []);

  useEffect(() => {
    if (!highlighted) return;
    const timer = window.setTimeout(() => setHighlighted(false), 2500);
    return () => window.clearTimeout(timer);
  }, [highlighted]);

  const configsQuery = useQuery({
    queryKey: ["rank-tracking-configs", projectId],
    queryFn: () => getRankTrackingConfigs({ data: { projectId } }),
  });

  const configs = configsQuery.data ?? EMPTY_CONFIGS;
  const multipleDomains = useMemo(
    () => new Set(configs.map((c) => c.domain)).size > 1,
    [configs],
  );

  const activeConfig = useMemo(() => {
    if (configs.length === 0) return null;
    if (selectedConfigId) {
      const exact = configs.find((c) => c.id === selectedConfigId);
      if (exact) return exact;
    }
    if (defaultLocationCode !== undefined) {
      const byLocation = configs.find(
        (c) => c.locationCode === defaultLocationCode,
      );
      if (byLocation) return byLocation;
    }
    return configs[0] ?? null;
  }, [configs, selectedConfigId, defaultLocationCode]);

  const effectiveDevice: MovementsDevice = activeConfig
    ? resolveEffectiveDevice(device, activeConfig.devices)
    : device;

  const movementsQuery = useQuery({
    queryKey: [
      "ranking-movements",
      projectId,
      activeConfig?.id ?? null,
      effectiveDevice,
      period,
    ],
    enabled: Boolean(activeConfig),
    queryFn: () =>
      getRankingMovements({
        data: {
          projectId,
          configId: activeConfig!.id,
          device: effectiveDevice,
          period,
        },
      }),
  });

  const okData =
    movementsQuery.data?.status === "ok" ? movementsQuery.data : null;

  const summary = useMemo(
    () => (okData ? computeMovementsSummary(okData) : null),
    [okData],
  );

  const filteredGroups = useMemo(
    () =>
      okData
        ? buildUrlGroupViews(okData, {
            tab,
            search,
            minChange,
            transition,
            sortBy,
          })
        : [],
    [okData, tab, search, minChange, transition, sortBy],
  );

  const configItems = useMemo(
    () =>
      configs.map((config) => ({
        value: config.id,
        label: formatConfigMarketLabel(config, multipleDomains),
      })),
    [configs, multipleDomains],
  );

  const activeMarketLabel = activeConfig
    ? formatConfigMarketLabel(activeConfig, multipleDomains)
    : "";

  const hasActiveFilters =
    search.trim().length > 0 || transition !== "all" || minChange !== "0";

  const allExpanded =
    filteredGroups.length > 0 &&
    filteredGroups.every((group) => expandedKeys.has(group.key));

  const toggleKey = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleExpandAll = () => {
    setExpandedKeys(
      allExpanded ? new Set() : new Set(filteredGroups.map((g) => g.key)),
    );
  };

  const handleResetFilters = () => {
    setSearch("");
    setTransition("all");
    setMinChange("0");
  };

  const handleExportCsv = () => {
    if (!okData || filteredGroups.length === 0) return;
    const csv = buildMovementsCsv(filteredGroups, {
      period,
      device: effectiveDevice,
      marketLabel: activeMarketLabel,
      previousRunAt: okData.previousRunAt,
      currentRunAt: okData.currentRunAt,
    });
    downloadFile(
      csv,
      `movimentos-ranking-${period}-${effectiveDevice}-${okData.currentRunAt.slice(0, 10)}.csv`,
      "text/csv",
    );
  };

  const renderBody = () => {
    if (configsQuery.isPending) return <MovementsLoadingSkeleton />;
    if (configsQuery.isError) {
      return (
        <QueryError
          error={configsQuery.error}
          fallback="Não foi possível carregar os mercados monitorados."
          onRetry={() => void configsQuery.refetch()}
          isRetrying={configsQuery.isFetching}
        />
      );
    }
    if (!activeConfig) {
      return <MovementsEmptyState kind="no_config" period={period} />;
    }
    if (movementsQuery.isPending) return <MovementsLoadingSkeleton />;
    if (movementsQuery.isError) {
      return (
        <QueryError
          error={movementsQuery.error}
          fallback="Não foi possível carregar as movimentações de ranking."
          onRetry={() => void movementsQuery.refetch()}
          isRetrying={movementsQuery.isFetching}
        />
      );
    }
    if (movementsQuery.data?.status === "insufficient_data") {
      return <MovementsEmptyState kind="insufficient_data" period={period} />;
    }
    if (!okData || !summary) return null;

    return (
      <MovementsResults
        previousRunAt={okData.previousRunAt}
        currentRunAt={okData.currentRunAt}
        serpDepth={activeConfig.serpDepth}
        activeMarketLabel={activeMarketLabel}
        summary={summary}
        tab={tab}
        search={search}
        transition={transition}
        minChange={minChange}
        sortBy={sortBy}
        filteredGroups={filteredGroups}
        expandedKeys={expandedKeys}
        allExpanded={allExpanded}
        hasActiveFilters={hasActiveFilters}
        onSelectTab={(nextTab) => {
          setTab(nextTab);
          setExpandedKeys(new Set());
        }}
        onSearchChange={setSearch}
        onTransitionChange={setTransition}
        onMinChangeChange={setMinChange}
        onSortChange={setSortBy}
        onToggleKey={toggleKey}
        onToggleExpandAll={toggleExpandAll}
        onResetFilters={handleResetFilters}
      />
    );
  };

  return (
    <section
      id="movimentos"
      ref={sectionRef}
      tabIndex={-1}
      aria-labelledby="movimentos-titulo"
      className="scroll-mt-6 outline-none"
    >
      <Card
        size="lg"
        className={
          highlighted
            ? "ring-2 ring-indigo-500/70 transition-shadow"
            : "transition-shadow"
        }
      >
        <CardHeader className="border-b">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle id="movimentos-titulo">
                  Páginas em alta e queda
                </CardTitle>
                <Badge
                  variant="soft"
                  className="bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300"
                >
                  Posição monitorada
                </Badge>
              </div>
              <CardDescription>
                Comparação entre coletas completas do monitoramento de posições
                (não é a posição média do Search Console).
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <MovementsSubscriptionBadge projectId={projectId} />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPrefsOpen(true)}
              >
                <Bell data-icon="inline-start" />
                Preferências de e-mail
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!okData || filteredGroups.length === 0}
                onClick={handleExportCsv}
              >
                <Download data-icon="inline-start" />
                Exportar CSV
              </Button>
            </div>
          </div>

          {activeConfig ? (
            <MovementsScopeBar
              activeConfig={activeConfig}
              configItems={configItems}
              activeMarketLabel={activeMarketLabel}
              period={period}
              effectiveDevice={effectiveDevice}
              onPeriodChange={setPeriod}
              onDeviceChange={setDevice}
              onConfigChange={setSelectedConfigId}
            />
          ) : null}
        </CardHeader>

        <CardContent className="space-y-4">{renderBody()}</CardContent>
      </Card>

      <Dialog open={prefsOpen} onOpenChange={setPrefsOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Preferências de alertas por e-mail</DialogTitle>
            <DialogDescription>
              Configure seu resumo individual para este projeto usando as mesmas
              regras exibidas no painel.
            </DialogDescription>
          </DialogHeader>
          <RankingSubscriptionControl projectId={projectId} />
        </DialogContent>
      </Dialog>
    </section>
  );
}
