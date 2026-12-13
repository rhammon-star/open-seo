import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import { Input } from "@/client/components/ui/input";
import { Spinner } from "@/client/components/ui/spinner";
import { analyzeOnPage } from "@/serverFunctions/onPage";
import { ON_PAGE_SIGNAL_LABELS } from "@/shared/onPage";

const STATUS_LABELS = {
  gap: "Ajustar",
  ok: "Ok",
  unknown: "Sem evidência",
} as const;

export function OnPagePanel({
  projectId,
  auditId,
}: {
  projectId: string;
  auditId: string;
}) {
  const [pageUrl, setPageUrl] = useState("");
  const [keyword, setKeyword] = useState("");
  const mutation = useMutation({
    mutationFn: () =>
      analyzeOnPage({
        data: { projectId, auditId, pageUrl: pageUrl.trim(), keyword },
      }),
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    mutation.mutate();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Melhorias on-page frente ao top 10</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={onSubmit} className="flex flex-wrap gap-2">
          <Input
            className="min-w-64 flex-1"
            placeholder="URL da página auditada"
            value={pageUrl}
            onChange={(e) => setPageUrl(e.target.value)}
          />
          <Input
            className="min-w-48 flex-1"
            placeholder="Termo"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
          <Button
            type="submit"
            disabled={!pageUrl.trim() || !keyword.trim() || mutation.isPending}
          >
            {mutation.isPending ? <Spinner /> : "Comparar"}
          </Button>
        </form>
        {mutation.isError && (
          <p className="text-sm text-destructive">
            {mutation.error instanceof Error
              ? mutation.error.message
              : "Falha ao comparar a página"}
          </p>
        )}
        {mutation.data && (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              {mutation.data.serpCovered} resultados do top 10 em cache.{" "}
              {mutation.data.notes.join(" ")}
            </p>
            {mutation.data.recommendations.map((rec) => (
              <div key={rec.signal} className="rounded-md border p-3 text-sm">
                <div className="flex items-center gap-2 font-medium">
                  {ON_PAGE_SIGNAL_LABELS[rec.signal]}
                  <Badge variant={rec.status === "gap" ? "warning" : "outline"}>
                    {STATUS_LABELS[rec.status]}
                  </Badge>
                </div>
                <p className="mt-1">{rec.evidence}</p>
                <p className="mt-1">
                  <strong>Ação:</strong> {rec.action}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Referência:{" "}
                  {rec.referenceUrl
                    ? `#${rec.referenceRank} ${rec.referenceUrl}`
                    : "nenhuma"}
                  . Limitação: {rec.coverageLimit}
                </p>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
