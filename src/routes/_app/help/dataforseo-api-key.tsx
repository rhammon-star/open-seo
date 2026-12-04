import { createFileRoute } from "@tanstack/react-router";
import {
  CommandBlock,
  helpLinkClassName,
  SecretHelpPage,
} from "@/client/features/help/SecretHelpPage";

const DATAFORSEO_API_ACCESS_URL = "https://app.dataforseo.com/api-access";

export const Route = createFileRoute("/_app/help/dataforseo-api-key")({
  component: DataforseoApiKeyHelpPage,
});

function DataforseoApiKeyHelpPage() {
  const requestStep = (
    <li>
      Acesse{" "}
      <a
        className={helpLinkClassName}
        href={DATAFORSEO_API_ACCESS_URL}
        target="_blank"
        rel="noreferrer"
      >
        DataForSEO API Access
      </a>{" "}
      e solicite suas credenciais de API por e-mail.
    </li>
  );
  const encodeStep = (
    <li>
      Codifique em Base64 seu login e senha de API do DataForSEO neste formato:
      <CommandBlock command="printf '%s' 'YOUR_LOGIN:YOUR_PASSWORD' | base64" />
    </li>
  );
  return (
    <SecretHelpPage
      title="Configure sua chave de API do DataForSEO"
      intro={
        <>
          O OpenSEO precisa do segredo <code>DATAFORSEO_API_KEY</code> antes de
          poder executar fluxos de palavras-chave, domínios e dados de SEO.
        </>
      }
      everyAppIntro="Os dados de palavras-chave, domínio, backlinks e posições do OpenSEO vêm do DataForSEO. No Every App, o gateway armazena a chave uma única vez para todos os aplicativos."
      secretName="DATAFORSEO_API_KEY"
      steps={
        <>
          {requestStep}
          {encodeStep}
          <li>
            Salve o resultado como o segredo <code>DATAFORSEO_API_KEY</code> no
            seu ambiente.
          </li>
        </>
      }
      everyAppSteps={
        <>
          {requestStep}
          {encodeStep}
          <li>
            Um proprietário ou administrador executa isto no checkout do Every
            App e cola o valor:
            <CommandBlock command="pnpm everyapp secret set DATAFORSEO_API_KEY" />
          </li>
          <li>Recarregue o OpenSEO: ele usará a chave na próxima requisição.</li>
        </>
      }
      dashboardPasteStep="Cole o valor em base64 obtido pelo comando de terminal acima e salve."
      terminalPromptHint={
        <>
          Use o valor em base64 de <code>login:password</code> quando solicitado.
        </>
      }
    />
  );
}
