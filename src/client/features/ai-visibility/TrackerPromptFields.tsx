import { useId, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import Papa from "papaparse";
import { Plus, Loader2, Sparkles, Upload } from "lucide-react";
import { generateAiVisibilityPrompts } from "@/serverFunctions/ai-visibility";
import { AiQueryError } from "./shared";
import { toast } from "sonner";
import { Button } from "@/client/components/ui/button";
import { Field, FieldLabel } from "@/client/components/ui/field";
import { Input } from "@/client/components/ui/input";
import { Textarea } from "@/client/components/ui/textarea";
import type { AiTrackerState } from "@/shared/ai-visibility";
import {
  MAX_PROMPTS_PER_ADDITION,
  type TrackerDraft,
} from "./TrackerTrackingFields";
import { TopicField } from "./TopicField";
import {
  parsePromptCsv,
  TRACKER_PROMPT_LIMIT,
  type ImportedPrompt,
} from "./promptCsvImport";

export function TrackerPromptFields({
  projectId,
  state,
  value,
  onChange,
  onGeneratingChange,
}: {
  projectId: string;
  state: AiTrackerState;
  value: TrackerDraft;
  onChange: (value: TrackerDraft) => void;
  onGeneratingChange: (pending: boolean) => void;
}) {
  const promptsId = useId();
  const group = value.topic;
  const topicPrompts = state.prompts.filter(
    (prompt) => !prompt.archived && prompt.topic === group.name,
  );
  const generate = useMutation({
    mutationFn: () =>
      generateAiVisibilityPrompts({
        data: {
          projectId,
          topic: group.name.trim() || undefined,
          excludePrompts: group.prompts,
          locationCode: value.locationCode,
          languageCode: value.languageCode,
        },
      }),
    onMutate: () => onGeneratingChange(true),
    onSettled: () => onGeneratingChange(false),
    onSuccess: (suggestions) => {
      const entered = group.prompts.filter((text) => text.trim());
      const accepted = suggestions.prompts.slice(
        0,
        MAX_PROMPTS_PER_ADDITION - entered.length,
      );
      onChange({
        ...value,
        topic: { name: suggestions.topic, prompts: [...entered, ...accepted] },
      });
    },
  });
  const update = (change: Partial<typeof group>) =>
    onChange({ ...value, topic: { ...group, ...change } });
  const insertPrompts = (index: number, prompts: string[]) => {
    const after = group.prompts.slice(index + 1).filter((text) => text.trim());
    const accepted = prompts.slice(
      0,
      MAX_PROMPTS_PER_ADDITION - index - after.length,
    );
    const next = [...group.prompts.slice(0, index), ...accepted, ...after];
    while (next.length < 3) next.push("");
    update({ prompts: next });
    if (accepted.length < prompts.length)
      toast.info(
        `${accepted.length} ${accepted.length === 1 ? "prompt adicionado" : "prompts adicionados"}`,
      );
  };
  return (
    <section className="space-y-4">
      <TopicField
        topics={state.topics}
        value={group.name}
        onChange={(name) => update({ name })}
      />
      {topicPrompts.length > 0 &&
        topicPrompts.every((prompt) => prompt.paused) && (
          <p className="text-xs text-muted-foreground">
            Todos os prompts neste tópico estão pausados. Os prompts que você
            adicionar aqui ainda serão executados.
          </p>
        )}
      <Field aria-label="Prompts a monitorar">
        <div className="flex items-center justify-between gap-3">
          <FieldLabel htmlFor={`${promptsId}-0`}>
            Prompts a monitorar
          </FieldLabel>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={
              generate.isPending ||
              group.prompts.filter((text) => text.trim()).length >=
                MAX_PROMPTS_PER_ADDITION
            }
            onClick={() => generate.mutate()}
          >
            {generate.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Sparkles className="size-4" />
            )}
            {generate.isPending ? "Gerando…" : "Gerar"}
          </Button>
        </div>
        <div className="space-y-2">
          {group.prompts.map((text, index) => (
            <Input
              key={index}
              id={`${promptsId}-${index}`}
              aria-label={`Prompt ${index + 1}`}
              placeholder={`Prompt ${index + 1}`}
              value={text}
              onChange={(event) =>
                update({
                  prompts: group.prompts.map((prompt, position) =>
                    position === index ? event.target.value : prompt,
                  ),
                })
              }
              onPaste={(event) => {
                const pasted = event.clipboardData.getData("text/plain");
                if (!/[\r\n\t]/.test(pasted)) return;
                event.preventDefault();
                const cells = pasted.includes("\t")
                  ? Papa.parse<string[]>(pasted, {
                      delimiter: "\t",
                      skipEmptyLines: true,
                    }).data.flat()
                  : pasted.split(/\r\n|\n|\r/);
                const prompts = cells
                  .map((prompt) => prompt.trim())
                  .filter(Boolean);
                if (prompts.length) insertPrompts(index, prompts);
              }}
              data-ph-mask
            />
          ))}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="self-end w-auto!"
          disabled={group.prompts.length >= MAX_PROMPTS_PER_ADDITION}
          onClick={() => update({ prompts: [...group.prompts, ""] })}
        >
          <Plus /> Adicionar prompt
        </Button>
      </Field>
      {generate.isError && <AiQueryError error={generate.error} />}
    </section>
  );
}

/**
 * Imports a "Tema;Pergunta" CSV, pasted or uploaded. Imported prompts join
 * the review like typed ones; nothing is saved here.
 */
export function PromptCsvImporter({
  existing,
  room,
  imported,
  onImport,
}: {
  existing: readonly string[];
  room: number;
  imported: ImportedPrompt[];
  onImport: (prompts: ImportedPrompt[]) => void;
}) {
  const id = useId();
  const [csv, setCsv] = useState("");
  const [summary, setSummary] = useState<string | null>(null);
  const importCsv = (text: string) => {
    const result = parsePromptCsv(text, { existing, room });
    const { empty, tooLong, duplicate, overLimit } = result.skipped;
    const ignored = [
      empty && `${empty} vazios`,
      tooLong && `${tooLong} longos demais`,
      duplicate && `${duplicate} duplicados`,
      overLimit && `${overLimit} acima do limite de ${TRACKER_PROMPT_LIMIT}`,
    ].filter(Boolean);
    setSummary(
      `${result.prompts.length} prompts importados${ignored.length ? `; ignorados: ${ignored.join(", ")}` : ""}.`,
    );
    onImport(result.prompts);
  };
  return (
    <Field>
      <FieldLabel htmlFor={id}>Importar CSV (Tema;Pergunta)</FieldLabel>
      <Textarea
        id={id}
        rows={3}
        placeholder={"Tema;Pergunta\nJalecos;Onde comprar jaleco?"}
        value={csv}
        onChange={(event) => setCsv(event.target.value)}
        data-ph-mask
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!csv.trim()}
          onClick={() => importCsv(csv)}
        >
          <Upload /> Importar texto
        </Button>
        <Input
          type="file"
          accept=".csv,text/csv,text/plain"
          aria-label="Enviar arquivo CSV"
          className="w-auto"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void file.text().then(importCsv);
            event.target.value = "";
          }}
        />
        {imported.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              onImport([]);
              setSummary(null);
            }}
          >
            Limpar importação
          </Button>
        )}
      </div>
      {summary && <p className="text-xs text-muted-foreground">{summary}</p>}
      {imported.length > 0 && (
        <ul className="max-h-40 space-y-1 overflow-y-auto text-xs">
          {imported.map((prompt) => (
            <li key={prompt.text} data-ph-mask>
              <span className="text-muted-foreground">{prompt.topic}:</span>{" "}
              {prompt.text}
            </li>
          ))}
        </ul>
      )}
    </Field>
  );
}
