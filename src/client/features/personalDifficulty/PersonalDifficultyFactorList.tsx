import { ScoreBadge } from "@/client/components/table/ScoreBadge";
import { Badge } from "@/client/components/ui/badge";
import type { PersonalDifficultyFactor } from "@/types/schemas/personalDifficulty";

export function PersonalDifficultyFactorList({
  factors,
}: {
  factors: PersonalDifficultyFactor[];
}) {
  return (
    <div className="space-y-2">
      {factors.map((factor) => (
        <div
          key={factor.key}
          className="rounded-lg border border-border bg-muted/20 p-2.5 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-medium text-foreground">{factor.label}</div>
            <div className="flex items-center gap-1.5">
              <Badge variant="outline" size="sm">
                Peso {Math.round(factor.weight * 100)}%
                {factor.available &&
                Math.abs(factor.effectiveWeight - factor.weight) > 0.01
                  ? ` (efetivo ${Math.round(factor.effectiveWeight * 100)}%)`
                  : ""}
              </Badge>
              {factor.available && factor.score !== null ? (
                <ScoreBadge value={factor.score} />
              ) : (
                <Badge variant="secondary" size="sm">
                  Sem dados
                </Badge>
              )}
            </div>
          </div>
          <p className="mt-1 text-muted-foreground">{factor.summary}</p>
          <div className="mt-1 text-[11px] text-muted-foreground">
            Fonte: {factor.source}
          </div>
        </div>
      ))}
    </div>
  );
}
