import { Info } from "lucide-react";
import { Alert, AlertDescription } from "@/client/components/ui/alert";

export function RankTrackingChangesAlert() {
  return (
    <Alert variant="info">
      <Info />
      <AlertDescription className="text-foreground">
        <p>
          <span className="font-medium">
            O monitoramento de posições agora tenta novamente alguns resultados.
          </span>{" "}
          Desde setembro, o Google tem retornado resultados incompletos para
          todos os monitores de posição.{" "}
          <a
            href="https://openseo.so/blogs/rank-tracking-changes"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium underline underline-offset-4"
          >
            Leia o que mudou
          </a>
        </p>
      </AlertDescription>
    </Alert>
  );
}
