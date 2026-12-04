import type { ReactNode } from "react";
import { type AiObservationRow, type AiPrompt } from "@/shared/ai-visibility";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { AnswerContent } from "./AnswerContent";
import { aiEngineLabelPt, aiObservationStatusPt } from "./shared";

export function PromptAnswers({
  projectId,
  prompt,
  observation,
  controls,
}: {
  projectId: string;
  prompt: AiPrompt | undefined;
  observation: AiObservationRow;
  /** Chooses which answer is shown. */
  controls: ReactNode;
}) {
  return (
    <section
      className="overflow-hidden rounded-lg border bg-card border-border"
      aria-label="Resposta da execução selecionada"
    >
      <div className="flex flex-wrap items-center gap-3 border-b px-5 py-3 border-border">
        <h2 className="mr-auto text-sm font-semibold">Resposta</h2>
        {controls}
      </div>
      {prompt && observation.prompt !== prompt.text && (
        <p
          className="border-b px-5 py-3 text-xs text-muted-foreground border-border"
          data-ph-mask
        >
          Prompt coletado: {observation.prompt}
        </p>
      )}
      {observation.status === "completed" ? (
        <AnswerContent
          key={observation.id}
          projectId={projectId}
          observationId={observation.id}
        />
      ) : (
        <div className="space-y-2 p-6">
          <p className="text-sm font-medium">
            {aiEngineLabelPt(observation.engine)} ·{" "}
            {aiObservationStatusPt(observation.status)}
          </p>
          <p className="text-sm text-muted-foreground">
            {observation.error
              ? getStandardErrorMessage(new Error(observation.error))
              : "Ainda não há uma resposta disponível para esta coleta."}
          </p>
          <p className="text-xs text-muted-foreground">
            Esta coleta é excluída das taxas de visibilidade.
          </p>
        </div>
      )}
    </section>
  );
}
