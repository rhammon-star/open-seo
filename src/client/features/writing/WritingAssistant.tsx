import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { Textarea } from "@/client/components/ui/textarea";
import { analyzeDraft, draftToMarkdown } from "@/shared/writing";
import {
  WRITING_AUDIENCES,
  writingBriefSchema,
  type WritingBrief,
  type WritingAudience,
} from "@/types/schemas/writing";

const AREA_LABELS = {
  titulo: "Título",
  secoes: "Seções",
  cobertura: "Cobertura",
  legibilidade: "Legibilidade",
} as const;

const AUDIENCE_LABELS: Record<WritingAudience, string> = {
  geral: "Público geral",
  profissional: "Profissional",
  tecnico: "Técnico",
};

function storageKey(projectId: string) {
  return `openseo:writing:${projectId}`;
}

/** Lê o rascunho salvo no navegador, por projeto; o briefing vindo da URL
 *  (aberto a partir de uma pauta) prevalece sobre os campos salvos. */
function loadBrief(projectId: string, initial: Partial<WritingBrief>) {
  let saved: unknown = {};
  try {
    saved =
      typeof window === "undefined"
        ? {}
        : JSON.parse(localStorage.getItem(storageKey(projectId)) ?? "{}");
  } catch {
    saved = {};
  }
  const parsed = writingBriefSchema.safeParse(saved);
  const base = parsed.success ? parsed.data : writingBriefSchema.parse({});
  const fromUrl = Object.fromEntries(
    Object.entries(initial).filter(([, v]) => v),
  );
  const merged = writingBriefSchema.safeParse({ ...base, ...fromUrl });
  return merged.success ? merged.data : base;
}

export function WritingAssistant({
  projectId,
  initialBrief,
}: {
  projectId: string;
  initialBrief: Partial<WritingBrief>;
}) {
  const [brief, setBrief] = useState<WritingBrief>(() =>
    loadBrief(projectId, initialBrief),
  );

  useEffect(() => {
    localStorage.setItem(storageKey(projectId), JSON.stringify(brief));
  }, [projectId, brief]);

  const suggestions = useMemo(() => analyzeDraft(brief), [brief]);
  const pending = suggestions.filter((s) => s.status === "atencao").length;

  const update = <K extends keyof WritingBrief>(
    key: K,
    value: WritingBrief[K],
  ) => setBrief((prev) => ({ ...prev, [key]: value }));

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(brief.draft);
      toast.success("Rascunho copiado.");
    } catch {
      toast.error(
        "Não foi possível copiar. Selecione o texto e copie manualmente.",
      );
    }
  };

  const exportFile = () => {
    const blob = new Blob([draftToMarkdown(brief)], {
      type: "text/markdown;charset=utf-8",
    });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = `${brief.term.trim().replace(/\s+/g, "-") || "rascunho"}.md`;
    a.click();
    URL.revokeObjectURL(href);
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">Assistente de escrita</h1>
          <p className="text-sm text-muted-foreground">
            O rascunho fica salvo só neste navegador. Nada é publicado
            automaticamente.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void copy()}>
            Copiar rascunho
          </Button>
          <Button variant="outline" onClick={exportFile}>
            Exportar .md
          </Button>
          <Button
            variant="ghost"
            render={
              <Link to="/p/$projectId/sam" params={{ projectId }} search={{}} />
            }
          >
            Voltar ao SAM
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <div className="flex flex-col gap-3">
          <div className="grid gap-3 md:grid-cols-3">
            <label className="flex flex-col gap-1 text-sm">
              Termo principal
              <Input
                value={brief.term}
                maxLength={200}
                onChange={(e) => update("term", e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Audiência
              <select
                className="h-9 rounded-md border bg-transparent px-2 text-sm"
                value={brief.audience}
                onChange={(e) => {
                  const audience = WRITING_AUDIENCES.find(
                    (a) => a === e.target.value,
                  );
                  if (audience) update("audience", audience);
                }}
              >
                {WRITING_AUDIENCES.map((a) => (
                  <option key={a} value={a}>
                    {AUDIENCE_LABELS[a]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              URL de destino
              <Input
                value={brief.url}
                maxLength={2048}
                placeholder="https://"
                onChange={(e) => update("url", e.target.value)}
              />
            </label>
          </div>
          <label className="flex flex-col gap-1 text-sm">
            Estrutura planejada (um tópico por linha)
            <Textarea
              rows={4}
              value={brief.outline}
              maxLength={5000}
              onChange={(e) => update("outline", e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Rascunho (Markdown: `# título`, `## seção`)
            <Textarea
              rows={22}
              className="font-mono"
              value={brief.draft}
              maxLength={100_000}
              onChange={(e) => update("draft", e.target.value)}
            />
          </label>
        </div>

        <aside className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">
            Sugestões ({pending} pendente{pending === 1 ? "" : "s"})
          </h2>
          {suggestions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Comece a escrever para ver sugestões.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {suggestions.map((s) => (
                <li
                  key={s.id}
                  className={`rounded-md border p-3 text-sm ${
                    s.status === "atencao"
                      ? "border-amber-400/60 bg-amber-50 dark:bg-amber-950/30"
                      : ""
                  }`}
                >
                  <div className="text-xs uppercase text-muted-foreground">
                    {AREA_LABELS[s.area]} ·{" "}
                    {s.status === "ok" ? "ok" : "atenção"}
                  </div>
                  <div className="font-medium">{s.message}</div>
                  <div className="text-muted-foreground">{s.explanation}</div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
