import { Download, Info } from "lucide-react";
import { SegmentedToggle } from "@/client/components/SegmentedToggle";
import { Button } from "@/client/components/ui/button";
import type {
  SearchOverviewGranularity,
  SearchOverviewPeriod,
  SearchOverviewSourceMode,
} from "@/types/schemas/dashboard";
import { MAX_BACKEND_PERIOD_DAYS, PERIOD_OPTIONS } from "./SearchOverviewModel";

const SOURCE_ITEMS: Array<{
  value: SearchOverviewSourceMode;
  icon: null;
  label: string;
}> = [
  { value: "ai", icon: null, label: "Pesquisa com IA" },
  { value: "google", icon: null, label: "Pesquisa Google" },
];

const GRANULARITY_ITEMS: Array<{
  value: SearchOverviewGranularity;
  icon: null;
  label: string;
}> = [
  { value: "day", icon: null, label: "Dias" },
  { value: "month", icon: null, label: "Meses" },
];

interface SearchOverviewToolbarProps {
  source: SearchOverviewSourceMode;
  period: SearchOverviewPeriod;
  granularity: SearchOverviewGranularity;
  periodClamped: boolean;
  canExport: boolean;
  onSourceChange: (source: SearchOverviewSourceMode) => void;
  onPeriodChange: (period: SearchOverviewPeriod) => void;
  onGranularityChange: (granularity: SearchOverviewGranularity) => void;
  onExportCsv: () => void;
}

/**
 * Shared filter bar for Search Overview tabs: source toggle (AI / Google),
 * period selector (1M..Tempo total), granularity (Dias / Meses), and safe
 * CSV export.
 */
export function SearchOverviewToolbar({
  source,
  period,
  granularity,
  periodClamped,
  canExport,
  onSourceChange,
  onPeriodChange,
  onGranularityChange,
  onExportCsv,
}: SearchOverviewToolbarProps) {
  return (
    <div className="space-y-2.5 border-b border-border pb-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedToggle
            showLabels
            items={SOURCE_ITEMS}
            value={source}
            onChange={onSourceChange}
          />
        </div>

        <div
          role="group"
          aria-label="Período de análise"
          className="flex flex-wrap items-center gap-1"
        >
          {PERIOD_OPTIONS.map((option) => {
            const active = period === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => onPeriodChange(option.value)}
                className={
                  active
                    ? "border-b-2 border-indigo-600 px-2.5 py-1 text-xs font-semibold text-foreground transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none dark:border-indigo-400"
                    : "border-b-2 border-transparent px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                }
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SegmentedToggle
            showLabels
            items={GRANULARITY_ITEMS}
            value={granularity}
            onChange={onGranularityChange}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!canExport}
            onClick={onExportCsv}
          >
            <Download data-icon="inline-start" />
            Exportar CSV
          </Button>
        </div>
      </div>

      {periodClamped ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Info className="size-3.5 shrink-0" aria-hidden="true" />
          <span>
            O histórico consultado no painel suporta até{" "}
            {MAX_BACKEND_PERIOD_DAYS} dias por janela; exibindo os últimos{" "}
            {MAX_BACKEND_PERIOD_DAYS} dias coletados.
          </span>
        </p>
      ) : null}
    </div>
  );
}
