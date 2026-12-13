import { Button } from "@/client/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import {
  CLASSIFICATION_DESCRIPTIONS,
  CLASSIFICATION_LABELS,
} from "@/shared/cannibalization";
import type {
  CannibalizationClassification,
  CannibalizationSummary,
} from "@/types/schemas/cannibalization";

export function CannibalizationSummaryCards({
  summary,
  activeClassification,
  onSelectClassification,
}: {
  summary: CannibalizationSummary;
  activeClassification: CannibalizationClassification | "ALL";
  onSelectClassification: (
    value: CannibalizationClassification | "ALL",
  ) => void;
}) {
  const cards: Array<{
    key: CannibalizationClassification;
    count: number;
  }> = [
    { key: "probable_conflict", count: summary.probableConflictCount },
    { key: "duplication", count: summary.duplicationCount },
    { key: "legitimate_variant", count: summary.legitimateVariantCount },
    { key: "inconclusive", count: summary.inconclusiveCount },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => {
        const isActive = activeClassification === card.key;
        return (
          <Card
            key={card.key}
            className={
              isActive ? "border-primary ring-1 ring-primary" : undefined
            }
          >
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center justify-between gap-2 text-sm font-medium">
                <span>{CLASSIFICATION_LABELS[card.key]}</span>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() =>
                    onSelectClassification(isActive ? "ALL" : card.key)
                  }
                >
                  {isActive ? "Limpar" : "Filtrar"}
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1">
              <div className="text-2xl font-semibold tabular-nums">
                {card.count}
              </div>
              <p className="text-xs text-muted-foreground">
                {CLASSIFICATION_DESCRIPTIONS[card.key]}
              </p>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
