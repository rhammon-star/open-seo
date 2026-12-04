import { Link } from "@tanstack/react-router";
import { ShieldAlert, Wrench } from "lucide-react";
import { GateCard } from "@/client/components/GateCard";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import { isEveryAppClientAuthMode } from "@/lib/auth-mode";

export function SamSetupGate({
  errorMessage,
  isRefetching,
  onRetry,
}: {
  errorMessage: string | null;
  isRefetching: boolean;
  onRetry: () => void;
}) {
  return (
    <GateCard
      icon={Wrench}
      tone="warning"
      title="Ativar recursos de IA"
      description={
        <>
          {isEveryAppClientAuthMode() ? (
            <p>
              O SAM, agente de IA integrado do OpenSEO, usa o OpenRouter através
              do seu gateway do Every App. Um administrador cria uma chave no
              OpenRouter e a define no gateway com{" "}
              <code>pnpm everyapp secret set OPENROUTER_API_KEY</code>, depois
              confirme aqui.
            </p>
          ) : (
            <p>
              O SAM, agente de IA integrado do OpenSEO, precisa de uma chave de
              API do OpenRouter. Crie uma chave no OpenRouter, defina-a como a
              variável de ambiente <code>OPENROUTER_API_KEY</code>, reinicie o
              OpenSEO e confirme aqui.
            </p>
          )}
          <p className="text-xs">
            Instruções passo a passo para cada implantação estão no{" "}
            <Link
              className="underline underline-offset-2 hover:text-foreground"
              to="/help/openrouter-api-key"
            >
              guia de configuração da chave de API do OpenRouter
            </Link>
            .
          </p>
        </>
      }
      actions={
        <>
          <Button size="lg" pending={isRefetching} onClick={onRetry}>
            Confirmar chave de API
          </Button>
          <Button
            size="lg"
            variant="outline"
            nativeButton={false}
            render={
              <a
                href="https://openrouter.ai/settings/keys"
                target="_blank"
                rel="noreferrer"
              />
            }
          >
            Abrir chaves do OpenRouter
          </Button>
        </>
      }
    >
      {errorMessage ? (
        <Alert variant="warning">
          <ShieldAlert />
          <AlertDescription className="text-foreground">
            {errorMessage}
          </AlertDescription>
        </Alert>
      ) : null}
    </GateCard>
  );
}
