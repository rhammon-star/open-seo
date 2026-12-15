import type { ReactNode } from "react";
import { ChevronRight, ExternalLink } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { SeverityBadge } from "@/client/features/audit/shared";
import type { LighthouseIssue } from "./types";
import { categoryLabel } from "./utils";

const SEVERITY_LABEL: Record<LighthouseIssue["severity"], string> = {
  critical: "Crítico",
  warning: "Aviso",
  info: "Info",
};

const SEVERITY_ORDER: LighthouseIssue["severity"][] = [
  "critical",
  "warning",
  "info",
];

export const hasIssueDetails = (issue: LighthouseIssue) =>
  !!(issue.description || issue.items.length > 0);

export const lighthouseIssueColumns: ColumnDef<LighthouseIssue>[] = [
  {
    id: "expand",
    enableSorting: false,
    enableColumnFilter: false,
    meta: { headerClassName: "w-8", cellClassName: "py-3" },
    header: () => <span className="sr-only">Detalhes</span>,
    cell: ({ row }) =>
      hasIssueDetails(row.original) ? (
        <ChevronRight
          className={`size-3.5 text-muted-foreground transition-transform ${row.getIsExpanded() ? "rotate-90" : ""}`}
        />
      ) : null,
  },
  {
    id: "severity",
    header: "Severidade",
    accessorFn: (issue) => SEVERITY_LABEL[issue.severity],
    // Most severe first.
    sortingFn: (a, b) =>
      SEVERITY_ORDER.indexOf(a.original.severity) -
      SEVERITY_ORDER.indexOf(b.original.severity),
    meta: {
      headerClassName: "w-24",
      cellClassName: "py-3",
      filter: { kind: "select" },
    },
    cell: ({ row: { original: issue } }) => (
      <SeverityBadge severity={issue.severity}>
        {SEVERITY_LABEL[issue.severity]}
      </SeverityBadge>
    ),
  },
  {
    id: "title",
    header: "Problema",
    accessorFn: (issue) => issue.title,
    meta: { cellClassName: "py-3" },
    cell: ({ row: { original: issue } }) => (
      <div>
        <p className="font-medium text-sm leading-snug">{issue.title}</p>
        {issue.displayValue ? (
          <p className="text-xs text-muted-foreground mt-0.5">
            {issue.displayValue}
          </p>
        ) : null}
      </div>
    ),
  },
  {
    id: "category",
    header: "Categoria",
    accessorFn: (issue) => categoryLabel(issue.category),
    meta: {
      headerClassName: "hidden w-28 sm:table-cell",
      cellClassName: "py-3 hidden sm:table-cell",
      filter: { kind: "select" },
    },
    cell: ({ getValue }) => (
      <span className="text-xs text-muted-foreground">
        {getValue<string>()}
      </span>
    ),
  },
  {
    id: "impact",
    header: "Impacto",
    // Time first, then size, as the cell shows them.
    accessorFn: (issue) => issue.impactMs ?? issue.impactBytes ?? null,
    meta: {
      headerClassName: "hidden w-28 md:table-cell text-right",
      cellClassName: "py-3 hidden md:table-cell text-right",
      filter: { kind: "number" },
    },
    cell: ({ row: { original: issue } }) =>
      issue.impactMs != null || issue.impactBytes != null ? (
        <span className="text-xs tabular-nums text-muted-foreground">
          {issue.impactMs ? formatMs(issue.impactMs) : null}
          {issue.impactMs && issue.impactBytes ? " / " : null}
          {issue.impactBytes ? formatBytes(issue.impactBytes) : null}
        </span>
      ) : null,
  },
  {
    id: "score",
    header: "Pontuação",
    accessorFn: (issue) => issue.score,
    meta: {
      headerClassName: "w-14 text-right",
      cellClassName: "py-3 text-right",
      filter: { kind: "number" },
    },
    cell: ({ row: { original: issue } }) =>
      issue.score != null ? (
        <span className="text-xs tabular-nums text-muted-foreground">
          {issue.score}
        </span>
      ) : null,
  },
];

export function LighthouseIssueDetails({ issue }: { issue: LighthouseIssue }) {
  return (
    <div className="space-y-3 pb-2 pl-6 sm:pl-[7rem]">
      {issue.description ? (
        <div className="text-sm text-muted-foreground leading-relaxed">
          {renderInlineMarkdown(issue.description)}
        </div>
      ) : null}
      {issue.items.length > 0 ? (
        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-muted-foreground text-xs">
            Itens afetados ({issue.items.length})
          </summary>
          <div className="mt-2 space-y-1.5">
            {issue.items.map((item, itemIndex) => (
              <pre
                key={`${issue.auditKey}-${itemIndex}`}
                className="bg-muted p-2 rounded overflow-x-auto text-xs leading-relaxed"
              >
                {item}
              </pre>
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}

function formatMs(ms: number) {
  if (ms >= 1000) return `${(ms / 1000).toFixed(1)}s`;
  return `${ms}ms`;
}

function formatBytes(bytes: number) {
  if (bytes === 0) return "0 B";
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${bytes} B`;
}

function renderInlineMarkdown(markdown: string): ReactNode {
  const linkPattern = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let match = linkPattern.exec(markdown);

  while (match) {
    const [raw, label, href] = match;
    const index = match.index;

    if (index > cursor) {
      nodes.push(markdown.slice(cursor, index));
    }

    nodes.push(
      <a
        key={`${href}-${index}`}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 text-primary hover:underline"
      >
        {label}
        <ExternalLink className="size-3" />
      </a>,
    );

    cursor = index + raw.length;
    match = linkPattern.exec(markdown);
  }

  if (cursor < markdown.length) {
    nodes.push(markdown.slice(cursor));
  }

  return nodes.length ? nodes : markdown;
}
