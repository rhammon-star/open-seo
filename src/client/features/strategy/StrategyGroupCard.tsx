import { useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { ScoreBadge } from "@/client/components/table/ScoreBadge";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import { IntentBadge } from "@/client/features/keywords/components";
import { TagChip } from "@/client/features/saved-keywords/TagChip";
import {
  formatStrategyOverlap,
  formatStrategyVolume,
} from "@/client/features/strategy/strategyEditorState";
import { safeHttpUrl } from "@/shared/safe-url";
import {
  STRATEGY_GROUPING_BASIS_LABELS,
  STRATEGY_PAGE_TYPE_LABELS,
  STRATEGY_STATUS_LABELS,
  STRATEGY_TARGET_TYPE_LABELS,
} from "@/shared/strategy";
import type { StrategyGroupItem } from "@/types/schemas/strategy";

export function StrategyGroupCard({
  group,
  busy,
  onEdit,
  onDelete,
  onRemoveKeyword,
}: {
  group: StrategyGroupItem;
  busy: boolean;
  onEdit: (group: StrategyGroupItem) => void;
  onDelete: (group: StrategyGroupItem) => void;
  onRemoveKeyword: (savedKeywordId: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const href = safeHttpUrl(group.targetUrl);
  const overlapLabel = formatStrategyOverlap(group.serpOverlapScore);

  return (
    <Card
      size="sm"
      className={
        group.conflicts.length > 0 ? "border-destructive/50" : undefined
      }
    >
      <CardHeader className="gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <CardTitle className="truncate">{group.name}</CardTitle>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="outline" size="sm">
                {STRATEGY_STATUS_LABELS[group.status]}
              </Badge>
              <IntentBadge intent={group.intent} />
              <Badge variant="secondary" size="sm">
                {STRATEGY_PAGE_TYPE_LABELS[group.pageType]}
              </Badge>
              <Badge variant="soft" size="sm">
                {STRATEGY_GROUPING_BASIS_LABELS[group.groupingBasis]}
              </Badge>
              {overlapLabel ? (
                <Badge variant="info" size="sm">
                  {overlapLabel}
                </Badge>
              ) : null}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={busy}
              title="Editar grupo"
              onClick={() => onEdit(group)}
            >
              <Pencil className="size-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={busy}
              title="Excluir grupo"
              onClick={() => onDelete(group)}
            >
              <Trash2 className="size-3.5 text-destructive" />
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="rounded-lg border border-border/70 bg-muted/30 px-2.5 py-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="font-medium text-muted-foreground">Destino</span>
            <Badge
              variant={
                group.targetType === "existing"
                  ? "success"
                  : group.targetType === "proposed"
                    ? "info"
                    : "outline"
              }
              size="sm"
            >
              {STRATEGY_TARGET_TYPE_LABELS[group.targetType]}
            </Badge>
          </div>
          {group.targetUrl ? (
            <div className="mt-1 flex items-center gap-1.5 break-all font-mono text-xs text-foreground">
              <span className="truncate">{group.targetUrl}</span>
              {href ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 text-muted-foreground hover:text-foreground"
                  title="Abrir URL"
                >
                  <ExternalLink className="size-3" />
                </a>
              ) : null}
            </div>
          ) : (
            <p className="mt-1 text-muted-foreground">
              Nenhuma URL associada ainda.
            </p>
          )}
        </div>

        {group.conflicts.length > 0 ? (
          <div className="space-y-1.5">
            {group.conflicts.map((conflict, idx) => (
              <div
                key={`${conflict.type}-${idx}`}
                className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive"
              >
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                <span>{conflict.message}</span>
              </div>
            ))}
          </div>
        ) : null}

        <div className="grid grid-cols-4 gap-2 rounded-lg border border-border/60 p-2 text-xs">
          <div>
            <div className="text-muted-foreground">Termos</div>
            <div className="font-semibold">{group.metrics.keywordCount}</div>
          </div>
          <div>
            <div className="text-muted-foreground">Volume</div>
            <div className="font-semibold">
              {formatStrategyVolume(group.metrics.totalSearchVolume)}
            </div>
          </div>
          <div>
            <div className="text-muted-foreground">KD geral</div>
            <div className="mt-0.5">
              <ScoreBadge value={group.metrics.avgKeywordDifficulty} />
            </div>
          </div>
          <div>
            <div className="text-muted-foreground">KD pessoal</div>
            <div className="mt-0.5">
              <ScoreBadge value={group.metrics.avgPersonalDifficulty} />
            </div>
          </div>
        </div>

        {group.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {group.tags.map((tag) => (
              <TagChip key={tag.id} tag={tag} size="xs" />
            ))}
          </div>
        ) : null}

        {group.notes ? (
          <p className="text-xs text-muted-foreground">{group.notes}</p>
        ) : null}

        <div className="border-t border-border/60 pt-2">
          <button
            type="button"
            className="flex w-full items-center justify-between text-xs font-medium text-muted-foreground hover:text-foreground"
            onClick={() => setExpanded((v) => !v)}
          >
            <span>
              {expanded ? "Ocultar termos" : `Ver ${group.keywords.length} termos`}
            </span>
            {expanded ? (
              <ChevronUp className="size-3.5" />
            ) : (
              <ChevronDown className="size-3.5" />
            )}
          </button>

          {expanded ? (
            <div className="mt-2 space-y-1.5">
              {group.keywords.map((kw) => (
                <div
                  key={kw.id}
                  className="flex items-center justify-between gap-2 rounded-md bg-muted/40 px-2 py-1 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-medium">{kw.keyword}</span>
                      {kw.isPrimary ? (
                        <Badge variant="soft" size="sm">
                          Principal
                        </Badge>
                      ) : null}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Vol. {formatStrategyVolume(kw.searchVolume)} · KD{" "}
                      {kw.keywordDifficulty ?? "-"} · Pessoal{" "}
                      {kw.personalDifficulty ?? "-"}
                      {kw.rankingPosition !== null
                        ? ` · Pos. #${kw.rankingPosition}`
                        : ""}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={busy}
                    title="Remover termo do grupo"
                    onClick={() => onRemoveKeyword(kw.id)}
                  >
                    <X className="size-3" />
                  </Button>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
