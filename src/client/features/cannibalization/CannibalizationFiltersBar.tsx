import { Link2, RefreshCw, RotateCcw, Search } from "lucide-react";
import { ExportMenu } from "@/client/components/ExportMenu";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import type { ExportFormat } from "@/client/lib/exportRows";
import {
  CANNIBALIZATION_DATE_RANGE_LABELS,
  CASE_STATUS_LABELS,
  CLASSIFICATION_LABELS,
  DEVICE_LABELS,
  SEVERITY_LABELS,
  formatMarketLabel,
} from "@/shared/cannibalization";
import {
  CANNIBALIZATION_CASE_STATUSES,
  CANNIBALIZATION_CLASSIFICATIONS,
  CANNIBALIZATION_DATE_RANGES,
  CANNIBALIZATION_DEVICES,
  CANNIBALIZATION_SEVERITIES,
  type CannibalizationCaseStatus,
  type CannibalizationClassification,
  type CannibalizationDateRange,
  type CannibalizationDeviceFilter,
  type CannibalizationMarket,
  type CannibalizationSeverity,
} from "@/types/schemas/cannibalization";

const ALL_VALUE = "ALL";

function isDateRange(value: string): value is CannibalizationDateRange {
  return CANNIBALIZATION_DATE_RANGES.some((item) => item === value);
}

function isSeverity(value: string): value is CannibalizationSeverity {
  return CANNIBALIZATION_SEVERITIES.some((item) => item === value);
}

function isClassification(
  value: string,
): value is CannibalizationClassification {
  return CANNIBALIZATION_CLASSIFICATIONS.some((item) => item === value);
}

function isCaseStatus(value: string): value is CannibalizationCaseStatus {
  return CANNIBALIZATION_CASE_STATUSES.some((item) => item === value);
}

export function CannibalizationFiltersBar({
  markets,
  configId,
  onConfigIdChange,
  device,
  onDeviceChange,
  dateRange,
  onDateRangeChange,
  classification,
  onClassificationChange,
  severity,
  onSeverityChange,
  caseStatus,
  onCaseStatusChange,
  queryInput,
  onQueryInputChange,
  urlInput,
  onUrlInputChange,
  hasActiveFilters,
  onClearFilters,
  embedded,
  isFetching,
  onRefresh,
  isExporting,
  canExport,
  onExport,
}: {
  markets: CannibalizationMarket[];
  configId: string;
  onConfigIdChange: (value: string) => void;
  device: CannibalizationDeviceFilter;
  onDeviceChange: (value: CannibalizationDeviceFilter) => void;
  dateRange: CannibalizationDateRange;
  onDateRangeChange: (value: CannibalizationDateRange) => void;
  classification: CannibalizationClassification | typeof ALL_VALUE;
  onClassificationChange: (
    value: CannibalizationClassification | typeof ALL_VALUE,
  ) => void;
  severity: CannibalizationSeverity | typeof ALL_VALUE;
  onSeverityChange: (value: CannibalizationSeverity | typeof ALL_VALUE) => void;
  caseStatus: CannibalizationCaseStatus | typeof ALL_VALUE;
  onCaseStatusChange: (
    value: CannibalizationCaseStatus | typeof ALL_VALUE,
  ) => void;
  queryInput: string;
  onQueryInputChange: (value: string) => void;
  urlInput: string;
  onUrlInputChange: (value: string) => void;
  hasActiveFilters: boolean;
  onClearFilters: () => void;
  embedded: boolean;
  isFetching: boolean;
  onRefresh: () => void;
  isExporting: boolean;
  canExport: boolean;
  onExport: (format: ExportFormat) => void;
}) {
  const deviceOptions = CANNIBALIZATION_DEVICES.map((value) => ({
    value,
    label: DEVICE_LABELS[value],
  }));

  const dateRangeOptions = CANNIBALIZATION_DATE_RANGES.map((value) => ({
    value,
    label: CANNIBALIZATION_DATE_RANGE_LABELS[value],
  }));

  const classificationOptions = [
    { value: ALL_VALUE, label: "Todas as classificações" },
    ...CANNIBALIZATION_CLASSIFICATIONS.map((value) => ({
      value,
      label: CLASSIFICATION_LABELS[value],
    })),
  ];

  const severityOptions = [
    { value: ALL_VALUE, label: "Todas as gravidades" },
    ...CANNIBALIZATION_SEVERITIES.map((value) => ({
      value,
      label: `Gravidade ${SEVERITY_LABELS[value].toLowerCase()}`,
    })),
  ];

  const caseStatusOptions = [
    { value: ALL_VALUE, label: "Todos os status" },
    ...CANNIBALIZATION_CASE_STATUSES.map((value) => ({
      value,
      label: CASE_STATUS_LABELS[value],
    })),
  ];

  const marketOptions = [
    { value: ALL_VALUE, label: "Todos os mercados" },
    ...markets
      .filter((m): m is typeof m & { configId: string } => Boolean(m.configId))
      .map((market) => ({
        value: market.configId,
        label: `${market.domain} · ${formatMarketLabel(market)}`,
      })),
  ];

  return (
    <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3">
      <div className="grid gap-2 md:grid-cols-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input
            value={queryInput}
            onChange={(event) => onQueryInputChange(event.target.value)}
            placeholder="Filtrar por termo (ex.: jaleco feminino)..."
            className="pl-8"
            aria-label="Filtrar por termo"
          />
        </div>
        <div className="relative">
          <Link2 className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input
            value={urlInput}
            onChange={(event) => onUrlInputChange(event.target.value)}
            placeholder="Filtrar por URL (ex.: /categorias)..."
            className="pl-8"
            aria-label="Filtrar por URL"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Select
          items={severityOptions}
          value={severity}
          onValueChange={(value) => {
            if (value === ALL_VALUE) onSeverityChange(ALL_VALUE);
            else if (value != null && isSeverity(value))
              onSeverityChange(value);
          }}
        >
          <SelectTrigger size="sm" className="w-48" aria-label="Gravidade">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {severityOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          items={classificationOptions}
          value={classification}
          onValueChange={(value) => {
            if (value === ALL_VALUE) onClassificationChange(ALL_VALUE);
            else if (value != null && isClassification(value)) {
              onClassificationChange(value);
            }
          }}
        >
          <SelectTrigger size="sm" className="w-52" aria-label="Classificação">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {classificationOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          items={caseStatusOptions}
          value={caseStatus}
          onValueChange={(value) => {
            if (value === ALL_VALUE) onCaseStatusChange(ALL_VALUE);
            else if (value != null && isCaseStatus(value)) {
              onCaseStatusChange(value);
            }
          }}
        >
          <SelectTrigger size="sm" className="w-48" aria-label="Status do caso">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {caseStatusOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          items={dateRangeOptions}
          value={dateRange}
          onValueChange={(value) => {
            if (value != null && isDateRange(value)) onDateRangeChange(value);
          }}
        >
          <SelectTrigger size="sm" className="w-48" aria-label="Período">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {dateRangeOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          items={deviceOptions}
          value={device}
          onValueChange={(value) => {
            if (value === "all" || value === "desktop" || value === "mobile") {
              onDeviceChange(value);
            }
          }}
        >
          <SelectTrigger size="sm" className="w-44" aria-label="Dispositivo">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {deviceOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {marketOptions.length > 1 ? (
          <Select
            items={marketOptions}
            value={configId}
            onValueChange={(value) => {
              if (value != null) onConfigIdChange(value);
            }}
          >
            <SelectTrigger
              size="sm"
              className="w-64"
              aria-label="Mercado do rank-tracking"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {marketOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {hasActiveFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClearFilters}
            >
              <RotateCcw data-icon="inline-start" />
              Limpar filtros
            </Button>
          ) : null}
          {embedded ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRefresh}
              disabled={isFetching}
            >
              <RefreshCw className={isFetching ? "animate-spin" : undefined} />
              Atualizar
            </Button>
          ) : null}
          <ExportMenu
            actions={["csv", "sheets"]}
            onExport={onExport}
            busy={isExporting}
            disabled={!canExport}
          />
        </div>
      </div>
    </div>
  );
}
