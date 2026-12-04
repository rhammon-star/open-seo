import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { everyAppAccountQueryOptions } from "@/client/features/every-app/everyAppAccountQueries";
import { z } from "zod";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/client/components/ui/tabs";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/client/components/ui/card";
import { PageHeader } from "@/client/components/PageHeader";
import { ArrowUpRight, Info } from "lucide-react";
import { getClientAuthMode } from "@/lib/auth-mode";
import { captureClientEvent } from "@/client/lib/posthog";
import {
  agentUpdatePrompt,
  getAgentSetupPrompt,
} from "@/client/features/ai-mcp/agentSetupPrompt";
import { CopyButton } from "@/client/components/CopyButton";
import { AgentList } from "@/client/features/ai-mcp/AgentList";

const DOCS_URL = "https://openseo.so/docs/agent-setup";

const COACH_DOCS_URL = "https://openseo.so/docs/skills/seo-coach";
const LINK_CLASS =
  "text-foreground underline decoration-foreground/25 underline-offset-4 hover:decoration-foreground";
const MUTED_LINK_CLASS =
  "inline-flex items-center gap-1 text-sm text-muted-foreground underline decoration-foreground/25 underline-offset-4 hover:text-foreground";
const SKILLS = [
  ["seo-coach", "Explica onde você está e define seu próximo passo."],
  [
    "seo-project-setup",
    "Salva seus objetivos, concorrentes e páginas principais como contexto compartilhado.",
  ],
  [
    "seo-audit",
    "Auditoria do site em uma página focada em uma única ação para fazer esta semana.",
  ],
  [
    "ai-visibility-audit",
    "Encontra as poucas mudanças com maior chance de fazer você ser citado em respostas de IA.",
  ],
  [
    "ai-prompt-research",
    "Descobre o que as pessoas perguntam ao ChatGPT sobre o seu mercado e quem é citado.",
  ],
  [
    "keyword-research",
    "Encontra oportunidades de palavras-chave a partir de alguns tópicos iniciais.",
  ],
  [
    "keyword-clustering",
    "Agrupa palavras-chave por intenção e as mapeia para páginas.",
  ],
  ["competitive-landscape", "Mapeia quem vence no seu mercado e por quê."],
  [
    "competitor-analysis",
    "Analisa palavras-chave, conteúdo e backlinks de um concorrente.",
  ],
  [
    "link-prospecting",
    "Encontra oportunidades de links e rascunha mensagens de abordagem.",
  ],
  [
    "local-seo",
    "Audita um Google Business Profile e a visibilidade no Maps.",
  ],
  [
    "seo-report",
    "Salva qualquer análise acima como um relatório na página Relatórios.",
  ],
];

const aiSearchSchema = z.object({
  // Active tab. Omitted for the default "setup" tab.
  tab: z.enum(["skills"]).optional().catch(undefined),
});

export const Route = createFileRoute("/_app/ai")({
  validateSearch: aiSearchSchema,
  component: AiPage,
});

const everyApp = getClientAuthMode() === "everyapp";

function AiPage() {
  const { tab = "setup" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const origin = window.location.origin;
  const mcpUrl = `${origin}/mcp`;
  const prompt = getAgentSetupPrompt(origin);

  return (
    <div className="h-full overflow-auto px-4 py-4 pb-24 md:px-6 md:py-6 md:pb-8">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          title="Configuração de agente"
          description="A forma mais poderosa de usar o OpenSEO é pelo agente de IA que você já usa. Configure uma vez e pergunte qualquer coisa."
        />

        <Tabs
          value={tab}
          onValueChange={(value) =>
            void navigate({
              search: { tab: value === "skills" ? "skills" : undefined },
              replace: true,
            })
          }
          className="mt-8"
        >
          <TabsList variant="line">
            <TabsTrigger value="setup">Configurar seu agente</TabsTrigger>
            <TabsTrigger value="skills">Habilidades</TabsTrigger>
          </TabsList>
          <TabsContent value="setup">
            {everyApp ? (
              <EveryAppAgentSetup />
            ) : (
              <>
                <div className="mt-6 space-y-5">
                  <Card size="lg">
                    <CardHeader>
                      <CardTitle>
                        <h2>Configurar seu agente</h2>
                      </CardTitle>
                      <CardDescription>
                        Cole o prompt de configuração no seu agente para conectar
                        o OpenSEO e instalar suas habilidades de SEO. Ele guiará
                        você por qualquer etapa manual.
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <AgentList />
                      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
                        <CopyButton
                          variant="default"
                          size="lg"
                          value={prompt}
                          label="Copiar prompt de configuração"
                          successMessage="Prompt de configuração copiado"
                          onCopy={() =>
                            captureClientEvent("mcp:setup_prompt_copy")
                          }
                        />
                        <a
                          href={`${DOCS_URL}#set-up-your-agent`}
                          target="_blank"
                          rel="noreferrer"
                          className={MUTED_LINK_CLASS}
                        >
                          Instruções de configuração
                          <ArrowUpRight className="size-3.5" />
                        </a>
                      </div>
                    </CardContent>
                    <CardFooter className="text-muted-foreground">
                      <p>
                        Depois de conectado, peça ao seu agente para usar{" "}
                        <a
                          href={COACH_DOCS_URL}
                          target="_blank"
                          rel="noreferrer"
                          className={LINK_CLASS}
                        >
                          SEO Coach
                        </a>{" "}
                        para ajudar a escolher o que fazer em seguida.
                      </p>
                    </CardFooter>
                  </Card>

                  <Card size="lg">
                    <CardHeader>
                      <CardTitle>
                        <h2>Atualize suas habilidades</h2>
                      </CardTitle>
                      <CardDescription>
                        Já conectado? Cole o prompt de atualização no seu agente
                        para obter as habilidades mais recentes do OpenSEO
                        preservando suas configurações de conexão e edições
                        pessoais.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-wrap items-center gap-x-5 gap-y-3">
                      <CopyButton
                        variant="default"
                        size="lg"
                        value={agentUpdatePrompt}
                        label="Copiar prompt de atualização"
                        successMessage="Prompt de atualização copiado"
                        onCopy={() =>
                          captureClientEvent("mcp:update_prompt_copy")
                        }
                      />
                      <a
                        href={`${DOCS_URL}#update-your-skills`}
                        target="_blank"
                        rel="noreferrer"
                        className={MUTED_LINK_CLASS}
                      >
                        Instruções de atualização
                        <ArrowUpRight className="size-3.5" />
                      </a>
                    </CardContent>
                  </Card>
                </div>

                {getClientAuthMode() === "cloudflare_access" ? (
                  <Alert className="mt-8">
                    <Info />
                    <AlertDescription>
                      Esta instância está atrás do Cloudflare Access, então
                      clientes MCP se conectam via Managed OAuth no seu
                      aplicativo do Access. Se um cliente receber uma página de
                      login em vez de conectar, verifique se o Managed OAuth
                      está ativado.{" "}
                      <a
                        href="https://openseo.so/docs/self-hosting/cloudflare#connect-the-mcp-server-through-cloudflare-access"
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium"
                      >
                        Guia de configuração
                      </a>
                    </AlertDescription>
                  </Alert>
                ) : null}

                <div className="mt-10 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border pt-5 text-xs text-muted-foreground">
                  <span>
                    URL do servidor MCP desta instância:{" "}
                    <code className="font-mono text-foreground/80">
                      {mcpUrl}
                    </code>
                  </span>
                  <CopyButton
                    value={mcpUrl}
                    successMessage="URL do MCP copiada"
                    onCopy={() => captureClientEvent("mcp:setup_url_copy")}
                  />
                </div>
              </>
            )}
          </TabsContent>
          <TabsContent value="skills">
            <section className="mt-6">
              <p className="text-sm text-muted-foreground">
                {everyApp
                  ? "Instale-as com npx skills add every-app/open-seo."
                  : "O prompt de configuração instala estas habilidades."}{" "}
                Execute uma pelo nome quando quiser um relatório completo em vez
                de uma resposta rápida.
              </p>
              <ul className="mt-5 space-y-3 text-sm sm:space-y-2">
                {SKILLS.map(([name, blurb]) => (
                  <li
                    key={name}
                    className="flex flex-col gap-0.5 sm:flex-row sm:gap-3"
                  >
                    <a
                      href={`https://openseo.so/docs/skills/${name}`}
                      target="_blank"
                      rel="noreferrer"
                      className={`shrink-0 font-mono text-[13px] sm:w-48 ${LINK_CLASS}`}
                    >
                      /{name}
                    </a>
                    <span className="text-muted-foreground">{blurb}</span>
                  </li>
                ))}
              </ul>
            </section>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

const EVERY_APP_SKILLS_COMMAND = "npx skills add every-app/open-seo";

/**
 * Behind Every App the agent connects to the gateway's MCP address, which
 * covers every app on it; OpenSEO serves no MCP of its own here. The skills
 * install on their own.
 */
function EveryAppAgentSetup() {
  const gatewayUrl = useQuery(everyAppAccountQueryOptions()).data?.gatewayUrl;
  return (
    <div className="mt-6 space-y-5">
      <Card size="lg">
        <CardHeader>
          <CardTitle>
            <h2>Conecte seu agente ao Every App</h2>
          </CardTitle>
          <CardDescription>
            O Every App tem um endereço único para o seu agente, cobrindo o
            OpenSEO e seus outros aplicativos. Conecte uma vez.
          </CardDescription>
        </CardHeader>
        {gatewayUrl ? (
          <CardContent className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <code className="font-mono text-sm">{gatewayUrl}/mcp</code>
            <CopyButton
              value={`${gatewayUrl}/mcp`}
              successMessage="URL do MCP copiada"
            />
          </CardContent>
        ) : null}
      </Card>

      <Card size="lg">
        <CardHeader>
          <CardTitle>
            <h2>Instale as habilidades de SEO</h2>
          </CardTitle>
          <CardDescription>
            Execute isto em um terminal para adicionar as habilidades do OpenSEO
            ao seu agente. Elas usam o OpenSEO pela sua conexão com o Every App.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <code className="font-mono text-sm">{EVERY_APP_SKILLS_COMMAND}</code>
          <CopyButton
            value={EVERY_APP_SKILLS_COMMAND}
            successMessage="Comando copiado"
          />
        </CardContent>
        <CardFooter className="text-muted-foreground">
          <p>
            Depois de conectado, peça ao seu agente para usar{" "}
            <a
              href={COACH_DOCS_URL}
              target="_blank"
              rel="noreferrer"
              className={LINK_CLASS}
            >
              SEO Coach
            </a>{" "}
            para ajudar a escolher o que fazer em seguida.
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}
