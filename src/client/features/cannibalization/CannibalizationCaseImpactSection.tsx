import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { EmptyState } from "@/client/components/EmptyState";
import { QueryState } from "@/client/components/QueryState";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/client/components/ui/alert";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { Label } from "@/client/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import { CannibalizationImpactWindowCard } from "@/client/features/cannibalization/CannibalizationImpactWindowCard";
import { getCannibalizationCaseImpact } from "@/serverFunctions/cannibalization";
import {
  HUMAN_DECISION_LABELS,
  INTERVENTION_TYPE_LABELS,
} from "@/shared/cannibalization";

function formatDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

export function CannibalizationCaseImpactSection({
  projectId,
  caseId,
  onGoToReview,
}: {
  projectId: string;
  caseId: string;
  onGoToReview?: () => void;
}) {
  const [selectedReviewId, setSelectedReviewId] = useState<string | undefined>(
    undefined,
  );

  const impactQuery = useQuery({
    queryKey: [
      "cannibalizationCaseImpact",
      projectId,
      caseId,
      selectedReviewId ?? "default",
    ],
    queryFn: () =>
      getCannibalizationCaseImpact({
        data: {
          projectId,
          caseId,
          reviewId: selectedReviewId,
        },
      }),
  });

  return (
    <QueryState
      query={impactQuery}
      errorFallback="Não foi possível calcular a comparação de janelas antes e depois."
    >
      {(report) => {
        if (!report.hasIntervention || !report.selectedIntervention) {
          return (
            <div className="space-y-4">
              <Alert variant="info">
                <Info />
                <AlertTitle>
                  Comparação temporal sem atribuição de causalidade
                </AlertTitle>
                <AlertDescription>{report.disclaimer}</AlertDescription>
              </Alert>
              <EmptyState
                kind="no-data"
                title="Nenhuma intervenção humana registrada neste caso"
                description="Registre uma intervenção ou marcação de resolução para comparar janelas equivalentes de 28 e 56 dias antes e depois."
                action={
                  onGoToReview ? (
                    <Button variant="outline" size="sm" onClick={onGoToReview}>
                      Registrar intervenção
                    </Button>
                  ) : undefined
                }
              />
            </div>
          );
        }

        const selected = report.selectedIntervention;
        const interventionOptions = report.availableInterventions.map(
          (item) => ({
            value: item.reviewId,
            label: `${formatDateTime(item.reviewedAt)} · ${
              item.interventionType !== "none"
                ? INTERVENTION_TYPE_LABELS[item.interventionType]
                : HUMAN_DECISION_LABELS[item.humanDecision]
            } (${item.responsible})`,
          }),
        );

        return (
          <div className="space-y-4">
            <Alert variant="info">
              <Info />
              <AlertTitle>
                Correlação temporal não implica causalidade
              </AlertTitle>
              <AlertDescription>{report.disclaimer}</AlertDescription>
            </Alert>

            <div className="space-y-2 rounded-lg border border-border bg-card p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-foreground">
                    Intervenção avaliada:
                  </span>
                  <Badge variant="secondary" size="sm">
                    {HUMAN_DECISION_LABELS[selected.humanDecision]}
                  </Badge>
                  {selected.interventionType !== "none" ? (
                    <Badge variant="outline" size="sm">
                      {INTERVENTION_TYPE_LABELS[selected.interventionType]}
                    </Badge>
                  ) : null}
                </div>
                <span className="text-muted-foreground tabular-nums">
                  {formatDateTime(selected.reviewedAt)} · {selected.responsible}
                </span>
              </div>

              <p className="text-muted-foreground">
                {selected.suggestedAction}
              </p>

              {report.primaryUrl ? (
                <div className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
                  <span>URL principal definida:</span>
                  <SafeExternalLink
                    url={report.primaryUrl}
                    label={report.primaryUrl}
                    className="max-w-md truncate font-mono text-primary hover:underline"
                  />
                </div>
              ) : null}

              {report.availableInterventions.length > 1 ? (
                <div className="pt-1">
                  <Label
                    htmlFor="cannib-impact-intervention"
                    className="mb-1 block text-xs"
                  >
                    Comparar a partir de outra intervenção registrada
                  </Label>
                  <Select
                    items={interventionOptions}
                    value={selected.reviewId}
                    onValueChange={(value) => {
                      if (value != null) setSelectedReviewId(value);
                    }}
                  >
                    <SelectTrigger
                      id="cannib-impact-intervention"
                      size="sm"
                      className="w-full"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {interventionOptions.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}
            </div>

            <div className="space-y-4">
              {report.windows.map((window) => (
                <CannibalizationImpactWindowCard
                  key={window.horizonDays}
                  window={window}
                />
              ))}
            </div>

            {report.limitations.length > 0 ? (
              <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
                <div className="mb-1 font-medium text-foreground">
                  Limitações e notas metodológicas
                </div>
                <ul className="list-disc space-y-1 pl-4">
                  {report.limitations.map((limitation) => (
                    <li key={limitation}>{limitation}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        );
      }}
    </QueryState>
  );
}
