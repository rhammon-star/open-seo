import { ExternalLink, MessageSquare, RefreshCw } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import { safeHttpUrl } from "@/shared/safe-url";
import type { SearchConsoleData } from "@/shared/mcp-contracts";
import type { WidgetHost } from "./useWidgetHost";

export function SearchConsoleConnection({
  host,
  data,
}: {
  host: WidgetHost;
  data: SearchConsoleData;
}) {
  const input = host.snapshot!.context.arguments;
  const busy = host.action.isPending;
  const connectUrl = safeHttpUrl(data.connectUrl);
  const setupUrl = safeHttpUrl(data.setupDocsUrl);
  const connection = data.reason === "not_connected" || data.connectionRequired;
  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-5">
      <div>
        <h1 className="text-xl font-semibold">
          {setupUrl
            ? "Configurar o Google Search Console"
            : connection
              ? "Conectar o Google Search Console"
              : "Não foi possível carregar os dados do Search Console"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {setupUrl
            ? "Esta instância self-hosted do OpenSEO precisa de configuração do OAuth do Google antes que você possa conectar uma propriedade."
            : connection
              ? "Conecte o Google e escolha uma propriedade do Search Console no OpenSEO. Depois, volte aqui e verifique a conexão. Seu login do Google permanece no OpenSEO."
              : host.snapshot?.text}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {(connectUrl || setupUrl) && (
          <Button
            disabled={busy}
            onClick={() => host.open((setupUrl ?? connectUrl)!)}
          >
            {setupUrl
              ? "Instruções de configuração"
              : connection
                ? "Conectar no OpenSEO"
                : "Verificar conexão no OpenSEO"}
            <ExternalLink />
          </Button>
        )}
        <Button
          variant="outline"
          pending={busy}
          onClick={() => host.call(host.snapshot!.context)}
        >
          <RefreshCw />
          {connection ? "Verificar conexão" : "Tentar novamente"}
        </Button>
      </div>
      <div className="border-t border-border pt-4">
        <Button
          variant="outline"
          disabled={busy}
          onClick={() =>
            host.ask(
              "Ajude-me a pesquisar resultados de busca do Google para este projeto do OpenSEO. Pergunte-me primeiro qual palavra-chave e mercado usar.",
              { projectId: input.projectId },
            )
          }
        >
          <MessageSquare />
          Pesquisar uma palavra-chave em vez disso
        </Button>
      </div>
    </section>
  );
}
