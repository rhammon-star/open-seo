import { Info, Sparkles } from "lucide-react";
import { Card, CardContent } from "@/client/components/ui/card";
import { formatStrategyVolume } from "@/client/features/strategy/strategyEditorState";
import type { StrategyPlanSummary } from "@/types/schemas/strategy";

export function StrategySummaryStrip({
  summary,
  projectContextSummary,
  limitations,
}: {
  summary: StrategyPlanSummary;
  projectContextSummary: string | null;
  limitations: string[];
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <KpiBox
          label="Termos mapeados"
          value={`${summary.mappedKeywordsCount} / ${summary.totalSavedKeywords}`}
          hint={`${summary.unassignedKeywordsCount} pendentes`}
        />
        <KpiBox
          label="Grupos salvos"
          value={String(summary.totalGroups)}
          hint={`${summary.suggestedGroupsCount} sugeridos`}
        />
        <KpiBox
          label="Volume planejado"
          value={formatStrategyVolume(summary.totalPlannedVolume)}
          hint="Soma dos grupos salvos"
        />
        <KpiBox
          label="Dificuldade média"
          value={`KD ${summary.avgKeywordDifficulty ?? "-"} · P.${summary.avgPersonalDifficulty ?? "-"}`}
          hint="Geral e pessoal (020)"
        />
        <KpiBox
          label="Conflitos de destino"
          value={String(summary.conflictGroupsCount)}
          hint={
            summary.conflictGroupsCount > 0
              ? "Mesma URL ou canibalização"
              : "Sem conflitos nos salvos"
          }
          highlight={summary.conflictGroupsCount > 0}
        />
      </div>

      {projectContextSummary || limitations.length > 0 ? (
        <div className="flex flex-col gap-1.5 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5 text-xs text-muted-foreground">
          {projectContextSummary ? (
            <div className="flex items-start gap-2 text-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0 text-primary" />
              <span>
                <strong className="font-medium">Contexto do projeto: </strong>
                {projectContextSummary}
              </span>
            </div>
          ) : null}
          {limitations.map((note, idx) => (
            <div key={idx} className="flex items-start gap-2">
              <Sparkles className="mt-0.5 size-3.5 shrink-0" />
              <span>{note}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function KpiBox({
  label,
  value,
  hint,
  highlight = false,
}: {
  label: string;
  value: string;
  hint: string;
  highlight?: boolean;
}) {
  return (
    <Card
      size="sm"
      className={
        highlight ? "border-destructive/50 bg-destructive/5" : undefined
      }
    >
      <CardContent className="space-y-0.5">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div
          className={`text-lg font-semibold ${highlight ? "text-destructive" : ""}`}
        >
          {value}
        </div>
        <div className="text-[11px] text-muted-foreground">{hint}</div>
      </CardContent>
    </Card>
  );
}
