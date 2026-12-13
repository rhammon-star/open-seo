import { Download, Globe, Info, X } from "lucide-react";
import { SegmentedToggle } from "@/client/components/SegmentedToggle";
import { Button } from "@/client/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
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
  countryOptions: Array<{ value: string; label: string }>;
  selectedCountries: ReadonlySet<string>;
  canExport: boolean;
  showCountrySelect?: boolean;
  onSourceChange: (source: SearchOverviewSourceMode) => void;
  onPeriodChange: (period: SearchOverviewPeriod) => void;
  onGranularityChange: (granularity: SearchOverviewGranularity) => void;
  onSelectSingleCountry: (value: string) => void;
  onClearCountries: () => void;
  onExportCsv: () => void;
}

/**
 * Shared filter bar for Search Overview tabs: source toggle (AI / Google),
 * period selector (1M..Tempo total), granularity (Dias / Meses), country
 * scope, and safe CSV export.
 */
export function SearchOverviewToolbar({
  source,
  period,
  granularity,
  periodClamped,
  countryOptions,
  selectedCountries,
  canExport,
  showCountrySelect = true,
  onSourceChange,
  onPeriodChange,
  onGranularityChange,
  onSelectSingleCountry,
  onClearCountries,
  onExportCsv,
}: SearchOverviewToolbarProps) {
  const singleCountryValue =
    selectedCountries.size === 1 ? ([...selectedCountries][0] ?? "all") : "all";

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
          {showCountrySelect && countryOptions.length > 1 ? (
            selectedCountries.size > 1 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onClearCountries}
                className="h-7 gap-1.5 text-xs"
              >
                <Globe className="size-3.5 text-indigo-600 dark:text-indigo-400" />
                {selectedCountries.size} países selecionados
                <X className="size-3.5" aria-hidden="true" />
              </Button>
            ) : (
              <Select
                items={countryOptions}
                value={singleCountryValue}
                onValueChange={(value) => {
                  if (typeof value === "string") onSelectSingleCountry(value);
                }}
              >
                <SelectTrigger
                  size="sm"
                  aria-label="Filtrar por país ou mercado"
                  className="max-w-48 text-xs"
                >
                  <Globe className="size-3.5 text-muted-foreground" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {countryOptions.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )
          ) : null}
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
