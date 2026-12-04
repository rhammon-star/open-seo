import { AlertTriangle, Info } from "lucide-react";
import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/client/components/ui/alert";
import { isEveryAppClientAuthMode } from "@/lib/auth-mode";

const EVERY_APP_GOOGLE_SETUP_URL =
  "https://everyapp.com/docs/providers/google#connect-accounts";

export function GoogleOAuthSetupWarning({
  integrationName,
  docsUrl,
}: {
  integrationName: string;
  docsUrl: string;
}) {
  if (isEveryAppClientAuthMode()) {
    // Google connects through the gateway, which holds the Google client;
    // OpenSEO holds none here (server/features/google/googleAccess.ts).
    return (
      <Alert variant="info">
        <Info className="size-4" />
        <AlertTitle>Adicione o Google ao Every App primeiro</AlertTitle>
        <AlertDescription>
          <p>
            Um proprietário ou administrador faz isso uma única vez: crie um
            cliente OAuth do Google com a URI de redirecionamento{" "}
            <code>
              https://&lt;seu-gateway&gt;/connect/google-workspace/callback
            </code>
            , depois cole o ID e o segredo do cliente no Every App em Manage
            workspace → Providers, ou execute{" "}
            <code>
              pnpm everyapp secret set GOOGLE_WORKSPACE_CLIENT_ID
              GOOGLE_WORKSPACE_CLIENT_SECRET
            </code>
            . Em seguida, conecte o {integrationName} aqui.
          </p>
          <SafeExternalLink
            url={EVERY_APP_GOOGLE_SETUP_URL}
            label="Como adicionar um provedor"
            className="inline-flex items-center gap-1 font-medium underline underline-offset-2"
          />
        </AlertDescription>
      </Alert>
    );
  }
  return (
    <Alert variant="warning">
      <AlertTriangle className="size-4" />
      <AlertTitle>Cliente OAuth do Google não configurado</AlertTitle>
      <AlertDescription>
        <p>
          Adicione seu ID e segredo do cliente do Google a esta implantação do
          OpenSEO antes de conectar o {integrationName}.
        </p>
        <SafeExternalLink
          url={docsUrl}
          label="Abrir guia de configuração"
          className="inline-flex items-center gap-1 font-medium underline underline-offset-2"
        />
      </AlertDescription>
    </Alert>
  );
}
