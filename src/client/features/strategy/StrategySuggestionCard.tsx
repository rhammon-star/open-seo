import { AlertTriangle, Check, SlidersHorizontal } from "lucide-react";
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
import {
  STRATEGY_GROUPING_BASIS_LABELS,
  STRATEGY_PAGE_TYPE_LABELS,
  STRATEGY_TARGET_TYPE_LABELS,
} from "@/shared/strategy";
import type { StrategySuggestedGroup } from "@/types/schemas/strategy";

export function StrategySuggestionCard({
  suggestion,
  busy,
  onReview,
  onAccept,
}: {
  suggestion: StrategySuggestedGroup;
  busy: boolean;
  onReview: (suggestion: StrategySuggestedGroup) => void;
  onAccept: (suggestion: StrategySuggestedGroup) => void;
}) {
  const overlapLabel = formatStrategyOverlap(suggestion.serpOverlapScore);

  return (
    <Card size="sm" className="border-dashed">
      <CardHeader className="gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <CardTitle className="truncate">{suggestion.name}</CardTitle>
            <div className="flex flex-wrap items-center gap-1.5">
              <IntentBadge intent={suggestion.intent} />
              <Badge variant="secondary" size="sm">
                {STRATEGY_PAGE_TYPE_LABELS[suggestion.pageType]}
              </Badge>
              <Badge variant="soft" size="sm">
                {STRATEGY_GROUPING_BASIS_LABELS[suggestion.groupingBasis]}
              </Badge>
              {overlapLabel ? (
                <Badge variant="info" size="sm">
                  {overlapLabel}
                </Badge>
              ) : null}
            </div>
          </div>
          <Badge variant="outline" size="sm">
            {suggestion.metrics.keywordCount}{" "}
            {suggestion.metrics.keywordCount === 1 ? "termo" : "termos"}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="rounded-lg border border-border/70 bg-muted/25 px-2.5 py-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-muted-foreground">
              Destino sugerido
            </span>
            <Badge
              variant={
                suggestion.targetType === "existing" ? "success" : "info"
              }
              size="sm"
            >
              {STRATEGY_TARGET_TYPE_LABELS[suggestion.targetType]}
            </Badge>
          </div>
          <div className="mt-1 truncate font-mono text-xs text-foreground">
            {suggestion.targetUrl ?? "-"}
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {suggestion.targetReason}
          </p>
        </div>

        {suggestion.conflicts.length > 0 ? (
          <div className="space-y-1">
            {suggestion.conflicts.map((conflict, idx) => (
              <div
                key={`${conflict.type}-${idx}`}
                className="flex items-start gap-1.5 rounded-md border border-warning/40 bg-warning/10 px-2 py-1 text-xs text-warning-foreground dark:text-warning"
              >
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                <span>{conflict.message}</span>
              </div>
            ))}
          </div>
        ) : null}

        <div className="grid grid-cols-3 gap-2 text-xs">
          <div>
            <div className="text-muted-foreground">Volume</div>
            <div className="font-semibold">
              {formatStrategyVolume(suggestion.metrics.totalSearchVolume)}
            </div>
          </div>
          <div>
            <div className="text-muted-foreground">KD geral</div>
            <ScoreBadge value={suggestion.metrics.avgKeywordDifficulty} />
          </div>
          <div>
            <div className="text-muted-foreground">KD pessoal</div>
            <ScoreBadge value={suggestion.metrics.avgPersonalDifficulty} />
          </div>
        </div>

        <div className="flex flex-wrap gap-1">
          {suggestion.keywords.slice(0, 6).map((kw) => (
            <Badge key={kw.id} variant="outline" size="sm">
              {kw.keyword}
            </Badge>
          ))}
          {suggestion.keywords.length > 6 ? (
            <Badge variant="ghost" size="sm">
              +{suggestion.keywords.length - 6}
            </Badge>
          ) : null}
        </div>

        {suggestion.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {suggestion.tags.map((tag) => (
              <TagChip key={tag.id} tag={tag} size="xs" />
            ))}
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => onReview(suggestion)}
          >
            <SlidersHorizontal data-icon="inline-start" />
            Revisar e salvar
          </Button>
          <Button
            size="sm"
            disabled={busy}
            onClick={() => onAccept(suggestion)}
          >
            <Check data-icon="inline-start" />
            Aceitar grupo
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
