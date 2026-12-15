import type { ColumnDef } from "@tanstack/react-table";
import { AlertTriangle, ExternalLink, Package } from "lucide-react";
import { Badge } from "@/client/components/ui/badge";
import { OpportunityRevenueCell } from "@/client/features/opportunities/OpportunityRevenueCell";
import {
  OPPORTUNITY_ACTION_LABELS,
  OPPORTUNITY_FACTOR_LABELS,
  OPPORTUNITY_PRODUCT_SOURCE_LABELS,
  OPPORTUNITY_SOURCE_LABELS,
} from "@/shared/opportunities";
import type {
  OpportunityAction,
  OpportunityItem,
} from "@/types/schemas/opportunities";

const ACTION_BADGE_VARIANT: Record<
  OpportunityAction,
  "info" | "warning" | "destructive"
> = {
  create: "info",
  improve: "warning",
  consolidate: "destructive",
};

function isHttpUrl(value: string): boolean {
  return value.startsWith("https://") || value.startsWith("http://");
}

function formatCompactUrl(rawUrl: string): string {
  if (!isHttpUrl(rawUrl)) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    const pathAndQuery = `${parsed.pathname}${parsed.search}`;
    return pathAndQuery === "/" ? parsed.hostname : pathAndQuery;
  } catch {
    return rawUrl;
  }
}

function OpportunityUrlDisplay({ url }: { url: string }) {
  const label = formatCompactUrl(url);
  if (isHttpUrl(url)) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        title={url}
        className="inline-flex max-w-full items-center gap-1 break-all font-mono text-xs text-primary hover:underline"
      >
        <span>{label}</span>
        <ExternalLink className="size-3 shrink-0" />
      </a>
    );
  }
  return (
    <span title={url} className="break-all font-mono text-xs text-foreground">
      {label}
    </span>
  );
}

type OpportunityColumn = ColumnDef<OpportunityItem>;

const numberMeta = {
  cellClassName: "tabular-nums",
  filter: { kind: "number" },
} as const;

export const opportunityColumns: OpportunityColumn[] = [
  {
    accessorKey: "priority",
    header: "Prioridade",
    meta: numberMeta,
    cell: ({ row: { original: item } }) => (
      <div className="flex items-center gap-1.5">
        <span className="text-base font-semibold tabular-nums">
          {item.priority}
        </span>
        <span className="text-xs text-muted-foreground">/100</span>
      </div>
    ),
  },
  {
    id: "action",
    header: "Ação",
    accessorFn: (item) => OPPORTUNITY_ACTION_LABELS[item.action],
    meta: {
      cellClassName: "w-32 whitespace-normal",
      filter: { kind: "select" },
    },
    cell: ({ row: { original: item } }) => (
      <div className="flex flex-col gap-1.5">
        <Badge variant={ACTION_BADGE_VARIANT[item.action]}>
          {OPPORTUNITY_ACTION_LABELS[item.action]}
        </Badge>
        <div className="flex flex-wrap gap-1 pt-0.5">
          {item.sources.map((source) => (
            <Badge key={source} variant="outline" size="sm">
              {OPPORTUNITY_SOURCE_LABELS[source]}
            </Badge>
          ))}
        </div>
      </div>
    ),
  },
  {
    accessorKey: "keyword",
    header: "Termo e produto",
    meta: {
      cellClassName: "min-w-44 whitespace-normal",
      filter: { kind: "text" },
    },
    cell: ({ row: { original: item } }) => (
      <div className="flex flex-col gap-1">
        <span className="font-medium text-foreground">{item.keyword}</span>
        {item.relatedKeywords.length > 0 ? (
          <span
            className="text-xs text-muted-foreground"
            title={`Termos agrupados na mesma oportunidade: ${item.relatedKeywords.join(", ")}`}
          >
            +{item.relatedKeywords.length}{" "}
            {item.relatedKeywords.length === 1
              ? "termo agrupado"
              : "termos agrupados"}
            : {item.relatedKeywords.slice(0, 2).join(", ")}
            {item.relatedKeywords.length > 2 ? "…" : ""}
          </span>
        ) : null}
        {item.product ? (
          <div className="pt-0.5">
            <Badge
              variant="soft"
              size="sm"
              title={`Identificador de produto via ${OPPORTUNITY_PRODUCT_SOURCE_LABELS[item.product.source]}`}
            >
              <Package className="size-3" />
              Produto: {item.product.id}
            </Badge>
          </div>
        ) : null}
      </div>
    ),
  },
  {
    accessorKey: "targetPosition",
    header: "Posição atual",
    meta: numberMeta,
    cell: ({ row }) =>
      row.original.targetPosition === null
        ? "—"
        : `#${row.original.targetPosition}`,
  },
  {
    id: "factors",
    header: "Fatores da nota",
    enableSorting: false,
    enableColumnFilter: false,
    meta: { cellClassName: "min-w-52 whitespace-normal" },
    cell: ({ row: { original: item } }) => (
      <ul className="space-y-1 text-xs">
        {item.factors.map((factor) => (
          <li key={factor.key} className="leading-snug">
            <span className="font-medium text-foreground">
              {OPPORTUNITY_FACTOR_LABELS[factor.key]} (
              {Math.round(factor.weight * 100)}%):
            </span>{" "}
            <span className="tabular-nums font-medium">
              {factor.score !== null ? `${factor.score}/100` : "Neutro (50)"}
            </span>{" "}
            <span className="text-muted-foreground">— {factor.detail}</span>
          </li>
        ))}
      </ul>
    ),
  },
  {
    id: "revenue",
    header: "Receita incremental e observada",
    accessorFn: (item) => item.revenue?.estimate?.revenue.base ?? null,
    meta: {
      cellClassName: "min-w-60 whitespace-normal",
      filter: { kind: "number" },
    },
    cell: ({ row: { original: item } }) => (
      <OpportunityRevenueCell revenue={item.revenue} />
    ),
  },
  {
    id: "suggestedUrl",
    header: "Página sugerida e auditoria",
    accessorFn: (item) => item.suggestedUrl ?? "",
    meta: {
      cellClassName: "min-w-52 whitespace-normal",
      filter: { kind: "text" },
    },
    cell: ({ row: { original: item } }) => (
      <div className="flex flex-col gap-1.5">
        {item.suggestedUrl ? (
          <OpportunityUrlDisplay url={item.suggestedUrl} />
        ) : (
          <span className="text-xs text-muted-foreground">
            Sem URL definida
          </span>
        )}
        <p className="text-xs text-muted-foreground">
          {item.suggestedUrlReason}
        </p>
        {item.conflictUrls.length > 0 ? (
          <div className="rounded-md border border-destructive/20 bg-destructive/5 px-2 py-1 text-xs">
            <span className="font-medium text-destructive">
              URLs em conflito ({item.conflictUrls.length}):
            </span>
            <ul className="mt-0.5 space-y-0.5 font-mono text-[11px] text-muted-foreground">
              {item.conflictUrls.slice(0, 3).map((url) => (
                <li key={url} className="break-all" title={url}>
                  {formatCompactUrl(url)}
                </li>
              ))}
              {item.conflictUrls.length > 3 ? (
                <li>+{item.conflictUrls.length - 3} outras</li>
              ) : null}
            </ul>
          </div>
        ) : null}
        {item.auditGaps.length > 0 ? (
          <div className="rounded-md border border-warning/30 bg-warning/10 px-2 py-1 text-xs">
            <span className="inline-flex items-center gap-1 font-medium text-warning-foreground dark:text-warning">
              <AlertTriangle className="size-3" />
              Auditoria on-page ({item.auditGaps.length})
            </span>
            <ul className="mt-0.5 space-y-0.5 text-[11px] text-muted-foreground">
              {item.auditGaps.slice(0, 3).map((gap) => (
                <li key={gap}>{gap}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    ),
  },
  {
    id: "competitor",
    header: "Concorrente",
    accessorFn: (item) => item.competitor?.domain ?? "",
    meta: {
      cellClassName: "min-w-44 whitespace-normal",
      filter: { kind: "text" },
    },
    cell: ({ row: { original: item } }) => (
      <>
        {item.competitor ? (
          <div className="flex flex-col gap-1 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="font-medium text-foreground">
                {item.competitor.domain}
              </span>
              {item.competitor.position !== null ? (
                <Badge variant="outline" size="sm">
                  #{item.competitor.position}
                </Badge>
              ) : null}
            </div>
            {item.competitor.url ? (
              <OpportunityUrlDisplay url={item.competitor.url} />
            ) : null}
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">
            Sem concorrente em cache
          </span>
        )}
      </>
    ),
  },
];
