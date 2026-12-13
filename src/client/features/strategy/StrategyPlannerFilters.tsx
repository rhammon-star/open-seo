import { AlertTriangle, Plus, Search } from "lucide-react";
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
  STRATEGY_INTENT_LABELS,
  STRATEGY_PAGE_TYPE_LABELS,
  STRATEGY_TARGET_TYPE_LABELS,
  type StrategyGroupFilters,
} from "@/shared/strategy";
import {
  STRATEGY_INTENTS,
  STRATEGY_PAGE_TYPES,
  STRATEGY_TARGET_TYPES,
  type StrategyIntent,
  type StrategyKeywordTag,
  type StrategyPageType,
  type StrategyTargetType,
} from "@/types/schemas/strategy";

const INTENT_FILTER_ITEMS = [
  { value: "all", label: "Todas intenções" },
  ...STRATEGY_INTENTS.map((value) => ({
    value,
    label: STRATEGY_INTENT_LABELS[value],
  })),
];
const PAGE_TYPE_FILTER_ITEMS = [
  { value: "all", label: "Todos tipos de página" },
  ...STRATEGY_PAGE_TYPES.map((value) => ({
    value,
    label: STRATEGY_PAGE_TYPE_LABELS[value],
  })),
];
const TARGET_FILTER_ITEMS = [
  { value: "all", label: "Todos destinos" },
  ...STRATEGY_TARGET_TYPES.map((value) => ({
    value,
    label: STRATEGY_TARGET_TYPE_LABELS[value],
  })),
];

function isIntentFilter(v: string): v is StrategyIntent | "all" {
  return v === "all" || (STRATEGY_INTENTS as readonly string[]).includes(v);
}
function isPageTypeFilter(v: string): v is StrategyPageType | "all" {
  return v === "all" || (STRATEGY_PAGE_TYPES as readonly string[]).includes(v);
}
function isTargetTypeFilter(v: string): v is StrategyTargetType | "all" {
  return v === "all" || (STRATEGY_TARGET_TYPES as readonly string[]).includes(v);
}

export function StrategyPlannerFilters({
  filters,
  availableTags,
  onChange,
  onCreateGroup,
}: {
  filters: StrategyGroupFilters;
  availableTags: Array<StrategyKeywordTag & { keywordCount: number }>;
  onChange: (next: StrategyGroupFilters) => void;
  onCreateGroup: () => void;
}) {
  const tagItems = [
    { value: "all", label: "Todas as tags" },
    ...availableTags.map((tag) => ({
      value: tag.id,
      label: `${tag.name} (${tag.keywordCount})`,
    })),
  ];

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-52 flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={filters.search}
          placeholder="Buscar grupo, termo ou URL..."
          className="h-8 pl-8 text-xs"
          onChange={(e) => onChange({ ...filters, search: e.target.value })}
        />
      </div>

      <Select
        items={INTENT_FILTER_ITEMS}
        value={filters.intent}
        onValueChange={(value) => {
          if (value && isIntentFilter(value)) {
            onChange({ ...filters, intent: value });
          }
        }}
      >
        <SelectTrigger size="sm" className="w-36" aria-label="Filtrar intenção">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {INTENT_FILTER_ITEMS.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        items={PAGE_TYPE_FILTER_ITEMS}
        value={filters.pageType}
        onValueChange={(value) => {
          if (value && isPageTypeFilter(value)) {
            onChange({ ...filters, pageType: value });
          }
        }}
      >
        <SelectTrigger
          size="sm"
          className="w-40"
          aria-label="Filtrar tipo de página"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PAGE_TYPE_FILTER_ITEMS.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        items={TARGET_FILTER_ITEMS}
        value={filters.targetType}
        onValueChange={(value) => {
          if (value && isTargetTypeFilter(value)) {
            onChange({ ...filters, targetType: value });
          }
        }}
      >
        <SelectTrigger size="sm" className="w-36" aria-label="Filtrar destino">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {TARGET_FILTER_ITEMS.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {availableTags.length > 0 ? (
        <Select
          items={tagItems}
          value={filters.tagId}
          onValueChange={(value) => {
            if (value) onChange({ ...filters, tagId: value });
          }}
        >
          <SelectTrigger size="sm" className="w-36" aria-label="Filtrar tag">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {tagItems.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}

      <Button
        variant={filters.onlyConflicts ? "destructive" : "outline"}
        size="sm"
        onClick={() =>
          onChange({ ...filters, onlyConflicts: !filters.onlyConflicts })
        }
      >
        <AlertTriangle data-icon="inline-start" />
        Conflitos
      </Button>

      <Button size="sm" onClick={onCreateGroup}>
        <Plus data-icon="inline-start" />
        Novo grupo
      </Button>
    </div>
  );
}
