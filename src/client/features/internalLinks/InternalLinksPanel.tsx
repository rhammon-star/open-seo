import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/client/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import { Input } from "@/client/components/ui/input";
import { Spinner } from "@/client/components/ui/spinner";
import { recommendInternalLinks } from "@/serverFunctions/internalLinks";

export function InternalLinksPanel({
  projectId,
  auditId,
}: {
  projectId: string;
  auditId: string;
}) {
  const [terms, setTerms] = useState("");
  const mutation = useMutation({
    mutationFn: () =>
      recommendInternalLinks({
        data: {
          projectId,
          auditId,
          terms: terms
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
            .slice(0, 20),
        },
      }),
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    mutation.mutate();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Links internos recomendados</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={onSubmit} className="flex flex-wrap gap-2">
          <Input
            className="min-w-64 flex-1"
            placeholder="Termos separados por vírgula (vazio = palavras-chave salvas)"
            value={terms}
            onChange={(e) => setTerms(e.target.value)}
          />
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? <Spinner /> : "Recomendar"}
          </Button>
        </form>
        {mutation.isError && (
          <p className="text-sm text-destructive">
            {mutation.error instanceof Error
              ? mutation.error.message
              : "Falha ao recomendar links"}
          </p>
        )}
        {mutation.data && (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              {mutation.data.notes.join(" ")}
            </p>
            {mutation.data.unmatchedTerms.length > 0 && (
              <p className="text-sm">
                Sem página de destino indexável para:{" "}
                {mutation.data.unmatchedTerms.join(", ")}
              </p>
            )}
            {mutation.data.terms.length > 0 &&
              mutation.data.suggestions.length === 0 && (
                <p className="text-sm">Nenhuma sugestão nova.</p>
              )}
            {mutation.data.suggestions.map((s) => (
              <div
                key={`${s.term}|${s.sourceUrl}`}
                className="rounded-md border p-3 text-sm"
              >
                <p className="break-all">
                  <strong>Origem:</strong> {s.sourceUrl}
                </p>
                <p className="break-all">
                  <strong>Destino:</strong> {s.targetUrl}
                </p>
                <p>
                  <strong>Âncora:</strong> {s.anchor}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {s.justification}
                </p>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
