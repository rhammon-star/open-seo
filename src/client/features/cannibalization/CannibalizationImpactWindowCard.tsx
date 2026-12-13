import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import { Badge } from "@/client/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/client/components/ui/table";
import {
  ClassificationBadge,
  ImpactOutcomeBadge,
} from "@/client/features/cannibalization/CannibalizationBadges";
import type { CannibalizationImpactWindowComparison } from "@/shared/cannibalization";

function formatNumber(value: number | null): string {
  if (value === null) return "—";
  return value.toLocaleString("pt-BR");
}

function formatPct(value: number | null): string {
  if (value === null) return "—";
  return `${Math.round(value * 100)}%`;
}

function formatPosition(value: number | null): string {
  if (value === null) return "—";
  return `#${value.toLocaleString("pt-BR", {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 1,
    maximumFractionDigits: 1,
  })}`;
}

function formatCountDelta(delta: number | null, pct: number | null): string {
  if (delta === null) return "—";
  const sign = delta > 0 ? "+" : "";
  const base = `${sign}${delta.toLocaleString("pt-BR")}`;
  if (pct === null) return base;
  const pctValue = Math.round(pct * 100);
  const pctSign = pctValue > 0 ? "+" : "";
  return `${base} (${pctSign}${pctValue}%)`;
}

function formatPositionDelta(delta: number | null): {
  label: string;
  tone: "positive" | "negative" | "neutral";
} {
  if (delta === null) return { label: "—", tone: "neutral" };
  // Lower rank number = better position, so delta < 0 is a rank gain.
  const gain = -delta;
  const rounded = Math.round(gain * 10) / 10;
  if (rounded === 0) return { label: "0 pos.", tone: "neutral" };
  const sign = rounded > 0 ? "+" : "";
  return {
    label: `${sign}${rounded.toLocaleString("pt-BR", {
      minimumFractionDigits: Number.isInteger(rounded) ? 0 : 1,
      maximumFractionDigits: 1,
    })} pos.`,
    tone: rounded > 0 ? "positive" : "negative",
  };
}

function deltaTextClass(delta: number | null): string {
  if (delta === null || delta === 0) return "text-muted-foreground";
  return delta > 0
    ? "text-emerald-600 dark:text-emerald-400"
    : "text-rose-600 dark:text-rose-400";
}

function positionToneClass(tone: "positive" | "negative" | "neutral"): string {
  if (tone === "positive") return "text-emerald-600 dark:text-emerald-400";
  if (tone === "negative") return "text-rose-600 dark:text-rose-400";
  return "text-muted-foreground";
}

function WinningUrlCell({
  winningUrl,
  gscUrl,
  rankUrl,
}: {
  winningUrl: string | null;
  gscUrl: string | null;
  rankUrl: string | null;
}) {
  if (!winningUrl) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }
  const hasDivergence = Boolean(gscUrl && rankUrl && gscUrl !== rankUrl);
  return (
    <div className="space-y-1">
      <SafeExternalLink
        url={winningUrl}
        label={winningUrl}
        className="block max-w-56 truncate font-mono text-xs text-primary hover:underline"
      />
      {hasDivergence && rankUrl ? (
        <div className="max-w-56 truncate text-[11px] text-muted-foreground">
          SERP tracker: <span className="font-mono">{rankUrl}</span>
        </div>
      ) : null}
    </div>
  );
}

export function CannibalizationImpactWindowCard({
  window,
}: {
  window: CannibalizationImpactWindowComparison;
}) {
  const { before, after, deltas } = window;
  const gscPosDelta = formatPositionDelta(deltas.gscPosition);
  const rankPosDelta = formatPositionDelta(deltas.rankPosition);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-sm font-semibold">
              Janela equivalente de {window.horizonDays} dias
            </CardTitle>
            <ImpactOutcomeBadge outcome={window.outcome} />
          </div>
          <span className="text-xs text-muted-foreground tabular-nums">
            Antes: {before.windowStart} a {before.windowEnd} · Depois:{" "}
            {after.windowStart} a {after.windowEnd}
          </span>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {window.outcomeReason}
        </p>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="overflow-x-auto rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Métrica</TableHead>
                <TableHead className="text-right">
                  Antes ({window.horizonDays}d)
                </TableHead>
                <TableHead className="text-right">
                  Depois ({window.horizonDays}d)
                </TableHead>
                <TableHead className="text-right">Variação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell className="text-xs font-medium">
                  Cliques (GSC)
                </TableCell>
                <TableCell className="text-right text-xs tabular-nums">
                  {formatNumber(before.gscClicks)}
                </TableCell>
                <TableCell className="text-right text-xs tabular-nums">
                  {formatNumber(after.gscClicks)}
                </TableCell>
                <TableCell
                  className={`text-right text-xs font-medium tabular-nums ${deltaTextClass(deltas.clicks)}`}
                >
                  {formatCountDelta(deltas.clicks, deltas.clicksPct)}
                </TableCell>
              </TableRow>

              <TableRow>
                <TableCell className="text-xs font-medium">
                  Impressões (GSC)
                </TableCell>
                <TableCell className="text-right text-xs tabular-nums">
                  {formatNumber(before.gscImpressions)}
                </TableCell>
                <TableCell className="text-right text-xs tabular-nums">
                  {formatNumber(after.gscImpressions)}
                </TableCell>
                <TableCell
                  className={`text-right text-xs font-medium tabular-nums ${deltaTextClass(deltas.impressions)}`}
                >
                  {formatCountDelta(deltas.impressions, deltas.impressionsPct)}
                </TableCell>
              </TableRow>

              <TableRow>
                <TableCell className="text-xs font-medium">
                  Posição média (GSC)
                </TableCell>
                <TableCell className="text-right text-xs tabular-nums">
                  {formatPosition(before.gscPosition)}
                </TableCell>
                <TableCell className="text-right text-xs tabular-nums">
                  {formatPosition(after.gscPosition)}
                </TableCell>
                <TableCell
                  className={`text-right text-xs font-medium tabular-nums ${positionToneClass(gscPosDelta.tone)}`}
                >
                  {gscPosDelta.label}
                </TableCell>
              </TableRow>

              <TableRow>
                <TableCell className="text-xs font-medium">
                  Posição (Rank-tracking)
                </TableCell>
                <TableCell className="text-right text-xs tabular-nums">
                  {formatPosition(before.rankLatestPosition)}
                  {before.hasRankData ? (
                    <div className="text-[11px] text-muted-foreground">
                      {before.rankSwitchCount} troca(s) ·{" "}
                      {before.rankSnapshotsCount} coleta(s)
                    </div>
                  ) : null}
                </TableCell>
                <TableCell className="text-right text-xs tabular-nums">
                  {formatPosition(after.rankLatestPosition)}
                  {after.hasRankData ? (
                    <div className="text-[11px] text-muted-foreground">
                      {after.rankSwitchCount} troca(s) ·{" "}
                      {after.rankSnapshotsCount} coleta(s)
                    </div>
                  ) : null}
                </TableCell>
                <TableCell
                  className={`text-right text-xs font-medium tabular-nums ${positionToneClass(rankPosDelta.tone)}`}
                >
                  {rankPosDelta.label}
                </TableCell>
              </TableRow>

              <TableRow>
                <TableCell className="text-xs font-medium">
                  Divisão secundária / diagnóstico
                </TableCell>
                <TableCell className="text-right text-xs tabular-nums">
                  <div className="flex flex-col items-end gap-1">
                    <span>{formatPct(before.secondaryUrlShare)}</span>
                    {before.classification ? (
                      <ClassificationBadge
                        classification={before.classification}
                      />
                    ) : null}
                  </div>
                </TableCell>
                <TableCell className="text-right text-xs tabular-nums">
                  <div className="flex flex-col items-end gap-1">
                    <span>{formatPct(after.secondaryUrlShare)}</span>
                    {after.classification ? (
                      <ClassificationBadge
                        classification={after.classification}
                      />
                    ) : null}
                  </div>
                </TableCell>
                <TableCell className="text-right text-xs tabular-nums">
                  {deltas.secondaryUrlShare !== null
                    ? `${deltas.secondaryUrlShare > 0 ? "+" : ""}${Math.round(deltas.secondaryUrlShare * 100)} p.p.`
                    : "—"}
                </TableCell>
              </TableRow>

              <TableRow>
                <TableCell className="align-top text-xs font-medium">
                  URL vencedora
                </TableCell>
                <TableCell className="align-top">
                  <div className="flex justify-end text-right">
                    <WinningUrlCell
                      winningUrl={before.winningUrl}
                      gscUrl={before.gscWinningUrl}
                      rankUrl={before.rankWinningUrl}
                    />
                  </div>
                </TableCell>
                <TableCell className="align-top">
                  <div className="flex justify-end text-right">
                    <WinningUrlCell
                      winningUrl={after.winningUrl}
                      gscUrl={after.gscWinningUrl}
                      rankUrl={after.rankWinningUrl}
                    />
                  </div>
                </TableCell>
                <TableCell className="text-right align-top">
                  <div className="flex flex-col items-end gap-1">
                    {deltas.winningUrlChanged !== null ? (
                      <Badge
                        variant={
                          deltas.winningUrlChanged ? "info" : "secondary"
                        }
                        size="sm"
                      >
                        {deltas.winningUrlChanged ? "Alterada" : "Mantida"}
                      </Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                    {deltas.matchesPrimaryUrl !== null ? (
                      <Badge
                        variant={
                          deltas.matchesPrimaryUrl ? "success" : "warning"
                        }
                        size="sm"
                      >
                        {deltas.matchesPrimaryUrl
                          ? "Coincide com principal"
                          : "Difere da principal"}
                      </Badge>
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
