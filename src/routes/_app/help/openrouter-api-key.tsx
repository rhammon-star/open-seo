import { createFileRoute } from "@tanstack/react-router";
import {
  CommandBlock,
  helpLinkClassName,
  SecretHelpPage,
} from "@/client/features/help/SecretHelpPage";

const OPENROUTER_KEYS_URL = "https://openrouter.ai/settings/keys";

export const Route = createFileRoute("/_app/help/openrouter-api-key")({
  component: OpenrouterApiKeyHelpPage,
});

function OpenrouterApiKeyHelpPage() {
  const accountStep = (
    <li>
      Crie uma conta em{" "}
      <a
        className={helpLinkClassName}
        href="https://openrouter.ai"
        target="_blank"
        rel="noreferrer"
      >
        openrouter.ai
      </a>{" "}
      e adicione créditos (pagamento conforme o uso, como no DataForSEO).
    </li>
  );
  const keyStep = (
    <li>
      Acesse{" "}
      <a
        className={helpLinkClassName}
        href={OPENROUTER_KEYS_URL}
        target="_blank"
        rel="noreferrer"
      >
        OpenRouter API Keys
      </a>{" "}
      e clique em "Create API Key".
    </li>
  );
  return (
    <SecretHelpPage
      title="Configure sua chave de API do OpenRouter"
      intro={
        <>
          O OpenSEO precisa do segredo <code>OPENROUTER_API_KEY</code> para que
          recursos de IA como o SAM, o agente de SEO integrado, possam funcionar.
          Ela é opcional — todo o restante do OpenSEO funciona sem ela.
        </>
      }
      everyAppIntro="O SAM, as sugestões de prompts e a pesquisa de sites funcionam via OpenRouter. No Every App, o gateway armazena a chave uma única vez para todos os aplicativos."
      secretName="OPENROUTER_API_KEY"
      steps={
        <>
          {accountStep}
          {keyStep}
          <li>
            Salve a chave como o segredo <code>OPENROUTER_API_KEY</code> no seu
            ambiente:
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>
                Auto-hospedagem Docker: <code>.env</code>
              </li>
              <li>Cloudflare: defina na interface do Workers (veja abaixo)</li>
              <li>
                Desenvolvimento local: <code>.env.local</code>
              </li>
            </ul>
          </li>
          <li>Reinicie o OpenSEO.</li>
        </>
      }
      everyAppSteps={
        <>
          {accountStep}
          {keyStep}
          <li>
            Um proprietário ou administrador executa isto no checkout do Every
            App e cola a chave:
            <CommandBlock command="pnpm everyapp secret set OPENROUTER_API_KEY" />
          </li>
          <li>Recarregue o OpenSEO.</li>
        </>
      }
      dashboardPasteStep="Cole sua chave de API do OpenRouter e salve."
      terminalPromptHint="Cole sua chave de API do OpenRouter quando solicitado."
    />
  );
}
