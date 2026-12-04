import { ShieldAlert } from "lucide-react";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/client/components/ui/alert";
import type { AuditResultsData } from "@/client/features/audit/results/types";

/** Report notices about JavaScript: app shells, and pages a render missed. */
export function RenderingWarnings({ data }: { data: AuditResultsData }) {
  const rendered = data.audit.config.renderJavaScript;
  const hasShells = data.issues.some(
    (issue) => issue.issueType === "javascript-rendering-suspected",
  );
  const unreadCount = data.pages.filter(
    (page) => page.fetchClass === "error",
  ).length;

  return (
    <>
      {hasShells && (
        <Alert variant="warning">
          <ShieldAlert />
          <AlertTitle>
            Algumas páginas podem precisar de JavaScript para exibir seu
            conteúdo.
          </AlertTitle>
          <AlertDescription>
            {rendered
              ? "Elas ainda estavam carregando após a renderização, portanto não foi possível verificá-las."
              : "Ative Renderizar JavaScript e execute a auditoria novamente para verificá-las."}
          </AlertDescription>
        </Alert>
      )}

      {rendered && unreadCount > 0 && (
        <Alert variant="warning">
          <ShieldAlert />
          <AlertTitle>
            Não foi possível ler {unreadCount}{" "}
            {unreadCount === 1 ? "página" : "páginas"}.
          </AlertTitle>
          <AlertDescription>
            Para vê-las, abra Páginas e filtre Resultado do rastreamento por
            Falhou.
          </AlertDescription>
        </Alert>
      )}

      {rendered && (
        <p className="text-sm text-muted-foreground">
          A renderização de JavaScript foi ativada para esta auditoria.
        </p>
      )}
    </>
  );
}
