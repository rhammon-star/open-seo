import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import {
  COMPETITOR_CATEGORY_PLURAL_LABELS,
  COMPETITOR_DISPLAY_CATEGORIES,
  formatCompetitorDate,
  type CompetitorChangeSummary,
} from "@/shared/competitorHistory";
import { GAP_DEVICE_LABELS } from "@/shared/keywordGap";
import type {
  CompetitorChangeDisplayCategory,
  CompetitorDomainOption,
  CompetitorTermGroupOption,
} from "@/types/schemas/competitorHistory";
import {
  KEYWORD_GAP_DEVICES,
  type KeywordGapDevice,
} from "@/types/schemas/keywordGap";

export const DOMAIN_FILTER_ALL = "__all__";
export const DOMAIN_FILTER_RIVALS_ONLY = "__rivals_only__";
export const TERM_GROUP_ALL = "__all_groups__";

type SelectOption = { value: string; label: string };

type Props = {
  dates: readonly string[];
  fromDate: string;
  toDate: string;
  onFromDateChange: (nextDate: string) => void;
  onToDateChange: (nextDate: string) => void;
  domains: readonly CompetitorDomainOption[];
  domainFilter: string;
  onDomainFilterChange: (value: string) => void;
  termGroups: readonly CompetitorTermGroupOption[];
  termGroupId: string;
  onTermGroupChange: (value: string) => void;
  device: KeywordGapDevice;
  onDeviceChange: (device: KeywordGapDevice) => void;
  categoryFilter: CompetitorChangeDisplayCategory | "all";
  onCategoryFilterChange: (
    category: CompetitorChangeDisplayCategory | "all",
  ) => void;
  search: string;
  onSearchChange: (value: string) => void;
  summary: CompetitorChangeSummary;
  hasMultipleDates: boolean;
};

function FilterSelect({
  label,
  items,
  value,
  onChange,
  widthClass = "w-full sm:w-44",
}: {
  label: string;
  items: readonly SelectOption[];
  value: string;
  onChange: (value: string) => void;
  widthClass?: string;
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
        <SelectTrigger size="sm" aria-label={label} className={widthClass}>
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

export function CompetitorEvolutionFilters({
  dates,
  fromDate,
  toDate,
  onFromDateChange,
  onToDateChange,
  domains,
  domainFilter,
  onDomainFilterChange,
  termGroups,
  termGroupId,
  onTermGroupChange,
  device,
  onDeviceChange,
  categoryFilter,
  onCategoryFilterChange,
  search,
  onSearchChange,
  summary,
  hasMultipleDates,
}: Props) {
  const fromDateItems: SelectOption[] = dates
    .filter((date) => !toDate || date <= toDate)
    .map((date) => ({ value: date, label: formatCompetitorDate(date) }));

  const toDateItems: SelectOption[] = dates
    .filter((date) => !fromDate || date >= fromDate)
    .map((date) => ({ value: date, label: formatCompetitorDate(date) }));

  const domainItems: SelectOption[] = [
    { value: DOMAIN_FILTER_ALL, label: "Todos os domínios" },
    { value: DOMAIN_FILTER_RIVALS_ONLY, label: "Somente concorrentes" },
    ...domains.map((item) => ({
      value: item.domain,
      label: item.isTarget
        ? `${item.domain} (Seu domínio)`
        : item.label
          ? `${item.domain} (${item.label})`
          : item.domain,
    })),
  ];

  const groupItems: SelectOption[] = [
    { value: TERM_GROUP_ALL, label: "Todos os grupos de termos" },
    ...termGroups.map((group) => ({
      value: group.id,
      label: `${group.name} (${group.keywordCount})`,
    })),
  ];

  const deviceItems: SelectOption[] = KEYWORD_GAP_DEVICES.map((item) => ({
    value: item,
    label: GAP_DEVICE_LABELS[item],
  }));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        {hasMultipleDates ? (
          <>
            <FilterSelect
              label="Data inicial"
              items={fromDateItems}
              value={fromDate}
              onChange={onFromDateChange}
              widthClass="w-full sm:w-36"
            />
            <FilterSelect
              label="Data final"
              items={toDateItems}
              value={toDate}
              onChange={onToDateChange}
              widthClass="w-full sm:w-36"
            />
          </>
        ) : null}

        <FilterSelect
          label="Rival / domínio"
          items={domainItems}
          value={domainFilter}
          onChange={onDomainFilterChange}
          widthClass="w-full sm:w-52"
        />

        <FilterSelect
          label="Grupo de termos"
          items={groupItems}
          value={termGroupId}
          onChange={onTermGroupChange}
          widthClass="w-full sm:w-52"
        />

        <FilterSelect
          label="Dispositivo"
          items={deviceItems}
          value={device}
          onChange={(next) => {
            const matched = KEYWORD_GAP_DEVICES.find((d) => d === next);
            if (matched) onDeviceChange(matched);
          }}
          widthClass="w-full sm:w-44"
        />

        {hasMultipleDates ? (
          <div className="flex flex-col gap-1">
            <label
              htmlFor="competitor-evolution-search"
              className="text-xs font-medium text-muted-foreground"
            >
              Buscar termo
            </label>
            <Input
              id="competitor-evolution-search"
              className="h-7 w-full sm:w-48"
              placeholder="Filtrar termo ou domínio…"
              value={search}
              onChange={(event) => onSearchChange(event.target.value)}
            />
          </div>
        ) : null}
      </div>

      {hasMultipleDates ? (
        <div
          role="group"
          aria-label="Filtrar por tipo de movimentação"
          className="flex flex-wrap items-center gap-1.5"
        >
          <Button
            type="button"
            size="xs"
            variant={categoryFilter === "all" ? "default" : "outline"}
            onClick={() => onCategoryFilterChange("all")}
          >
            Todos ({summary.total})
          </Button>
          {COMPETITOR_DISPLAY_CATEGORIES.filter(
            (cat) => cat !== "unknown" || summary.counts.unknown > 0,
          ).map((category) => (
            <Button
              key={category}
              type="button"
              size="xs"
              variant={categoryFilter === category ? "default" : "outline"}
              onClick={() => onCategoryFilterChange(category)}
            >
              {COMPETITOR_CATEGORY_PLURAL_LABELS[category]} (
              {summary.counts[category]})
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
