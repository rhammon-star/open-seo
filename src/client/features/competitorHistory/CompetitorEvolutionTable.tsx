import { ExternalLink } from "lucide-react";
import { Badge } from "@/client/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import {
  COMPETITOR_CATEGORY_LABELS,
  COMPETITOR_SOURCE_LABELS,
  classifyCompetitorChange,
  formatCompactEvidenceUrl,
  formatCompetitorDate,
  formatPositionDelta,
} from "@/shared/competitorHistory";
import type {
  CompetitorChangeDisplayCategory,
  CompetitorSeriesChange,
  CompetitorSeriesStatus,
} from "@/types/schemas/competitorHistory";

const CATEGORY_BADGE_VARIANT: Record<
  CompetitorChangeDisplayCategory,
  "success" | "destructive" | "info" | "warning" | "soft" | "outline"
> = {
  gain: "success",
  loss: "destructive",
  entered: "info",
  exited: "warning",
  url_changed: "soft",
  collection_failed: "outline",
  unknown: "outline",
};

const CATEGORY_NOTE: Partial<Record<CompetitorChangeDisplayCategory, string>> =
  {
    exited: "Ausência confirmada na coleta completa",
    collection_failed: "Amostra incompleta ou falha — não é saída",
    unknown: "Sem linha de base na data inicial",
  };

function formatStatusEndpoint(
  status: CompetitorSeriesStatus | null,
  position: number | null,
): string {
  if (status === "ranked" && position !== null) return `#${position}`;
  if (status === "not_ranked") return "Ausente";
  if (status === "collection_failed") return "Falha";
  return "Sem coleta";
}

function EvidenceLink({
  prefix,
  url,
}: {
  prefix?: string;
  url: string | null;
}) {
  const safe = formatCompactEvidenceUrl(url);
  if (!safe) return null;

  return (
    <div className="flex flex-wrap items-center gap-1 text-xs">
      {prefix ? (
        <span className="text-muted-foreground">{prefix}</span>
      ) : null}
      <a
        href={safe.href}
        target="_blank"
        rel="noopener noreferrer"
        title={safe.href}
        aria-label={`Abrir evidência ${safe.href}`}
        className="inline-flex max-w-64 items-center gap-1 truncate font-mono text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="truncate">{safe.label}</span>
        <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
      </a>
    </div>
  );
}

function EvidenceCell({ change }: { change: CompetitorSeriesChange }) {
  const hasFrom = formatCompactEvidenceUrl(change.fromUrl) !== null;
  const hasTo = formatCompactEvidenceUrl(change.toUrl) !== null;

  if (!hasFrom && !hasTo) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }

  if (change.kind === "url_changed" || (hasFrom && hasTo && change.fromUrl !== change.toUrl)) {
    return (
      <div className="flex flex-col gap-1">
        <EvidenceLink prefix="Antes:" url={change.fromUrl} />
        <EvidenceLink prefix="Depois:" url={change.toUrl} />
      </div>
    );
  }

  return <EvidenceLink url={change.toUrl ?? change.fromUrl} />;
}

export function CompetitorEvolutionTable({
  changes,
  targetDomain,
  fromDate,
  toDate,
}: {
  changes: readonly CompetitorSeriesChange[];
  targetDomain: string | null;
  fromDate: string;
  toDate: string;
}) {
  if (changes.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
        Nenhuma mudança encontrada com os filtros atuais.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <Table>
        <caption className="sr-only">
          Comparação de evolução dos concorrentes entre{" "}
          {formatCompetitorDate(fromDate)} e {formatCompetitorDate(toDate)}
        </caption>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">Termo</TableHead>
            <TableHead scope="col">Domínio</TableHead>
            <TableHead scope="col">Evento</TableHead>
            <TableHead scope="col">Posição</TableHead>
            <TableHead scope="col">Evidências (URLs)</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {changes.map((change) => {
            const category = classifyCompetitorChange(change);
            const note = CATEGORY_NOTE[category];
            const isTarget =
              targetDomain !== null && change.domain === targetDomain;
            const deltaText = formatPositionDelta(change);

            return (
              <TableRow
                key={`${change.domain}\u0000${change.keyword}\u0000${change.kind}`}
                className="align-top"
              >
                <TableCell className="min-w-40 whitespace-normal">
                  <div className="flex flex-col gap-1">
                    <span className="font-medium text-foreground">
                      {change.keyword}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      Fonte: {COMPETITOR_SOURCE_LABELS[change.source]}
                    </span>
                  </div>
                </TableCell>

                <TableCell className="min-w-36 whitespace-normal">
                  <div className="flex flex-col gap-1">
                    <span className="font-medium text-foreground">
                      {change.domain}
                    </span>
                    <Badge
                      variant={isTarget ? "soft" : "outline"}
                      size="sm"
                    >
                      {isTarget ? "Seu domínio" : "Concorrente"}
                    </Badge>
                  </div>
                </TableCell>

                <TableCell className="min-w-44 whitespace-normal">
                  <div className="flex flex-col gap-1">
                    <Badge variant={CATEGORY_BADGE_VARIANT[category]}>
                      {COMPETITOR_CATEGORY_LABELS[category]}
                    </Badge>
                    {note ? (
                      <span className="text-[11px] text-muted-foreground">
                        {note}
                      </span>
                    ) : null}
                  </div>
                </TableCell>

                <TableCell className="min-w-36 whitespace-normal tabular-nums">
                  <div className="flex flex-col gap-1">
                    <span>
                      {formatStatusEndpoint(
                        change.fromStatus,
                        change.fromPosition,
                      )}{" "}
                      →{" "}
                      {formatStatusEndpoint(change.toStatus, change.toPosition)}
                    </span>
                    {deltaText !== "—" ? (
                      <span className="text-xs font-medium text-muted-foreground">
                        {deltaText}
                      </span>
                    ) : null}
                  </div>
                </TableCell>

                <TableCell className="min-w-52 whitespace-normal">
                  <EvidenceCell change={change} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
