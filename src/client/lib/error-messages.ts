import { FREE_MAX_AUDIT_PAGES } from "@/shared/audit-limits";
import { GATEWAY_RENDERING_NOT_SET_UP_MESSAGE } from "@/shared/audit-rendering";
import { isErrorCode, type ErrorCode } from "@/shared/error-codes";
import {
  isEveryAppClientAuthMode,
  isHostedClientAuthMode,
} from "@/lib/auth-mode";

/**
 * Copy for an error we did not expect. Hosted users cannot read our logs, so
 * they get support; a self-hoster runs the server and can.
 */
export const UNEXPECTED_ERROR_MESSAGE = isHostedClientAuthMode()
  ? "Algo deu errado do nosso lado. Tente novamente e entre em contato com o suporte se o problema continuar."
  : "Algo deu errado. Tente novamente ou verifique os logs do servidor para mais detalhes.";

const STANDARD_MESSAGES: Record<ErrorCode, string> = {
  UNAUTHENTICATED: "Entre na sua conta e tente novamente.",
  AUTH_CONFIG_MISSING: isEveryAppClientAuthMode()
    ? "O OpenSEO não consegue acessar seu gateway do Every App no momento. Um proprietário ou administrador pode verificar a configuração com pnpm everyapp status."
    : "A autenticação do OpenSEO não está configurada. Siga as etapas de configuração do README para o Cloudflare Access.",
  PAYMENT_REQUIRED:
    "É necessária uma assinatura hospedada ativa antes de usar o OpenSEO.",
  INSUFFICIENT_CREDITS:
    "Você não tem créditos suficientes para isso. Faça upgrade do seu plano ou compre mais créditos para continuar.",
  PAYMENT_METHOD_REQUIRED:
    "Não foi possível cobrar o cartão cadastrado. Adicione ou atualize seu cartão no portal de cobrança e tente novamente.",
  PAYMENT_ACTION_REQUIRED:
    "Seu banco precisa de mais tempo ou de uma confirmação para esta cobrança. Verifique seu saldo em um minuto; se nada tiver chegado, compre sua primeira recarga no botão Comprar créditos e depois ative a recarga automática.",
  AUDIT_RENDERING_UNAVAILABLE: isEveryAppClientAuthMode()
    ? GATEWAY_RENDERING_NOT_SET_UP_MESSAGE
    : "A renderização de JavaScript não está configurada nesta implantação. Peça ao administrador para ativar um renderizador.",
  FORBIDDEN: "Você não tem acesso a este recurso.",
  NOT_FOUND: "O recurso solicitado não foi encontrado.",
  AUDIT_CAPACITY_REACHED:
    "Você atingiu o limite de auditorias da sua conta. Exclua auditorias antigas dos seus projetos para iniciar uma nova.",
  AUDIT_PAGE_LIMIT_EXCEEDED: `As auditorias do plano gratuito são limitadas a ${FREE_MAX_AUDIT_PAGES} páginas. Faça upgrade para executar auditorias maiores.`,
  AUDIT_ALREADY_RUNNING:
    "Você atingiu o limite de auditorias em execução ao mesmo tempo. Aguarde uma terminar ou exclua antes de iniciar outra.",
  VALIDATION_ERROR: "Verifique os dados informados e tente novamente.",
  UNKNOWN_LOCATION:
    "Não encontramos essa cidade, condado ou região. Escolha uma localização na lista ou limpe o campo para pesquisar o país inteiro.",
  CRAWL_TARGET_BLOCKED:
    "Este destino de rastreamento foi bloqueado pela política de segurança.",
  BACKLINKS_BILLING_ISSUE:
    "A conta conectada do DataForSEO tem um problema de cobrança ou saldo.",
  AI_SEARCH_BILLING_ISSUE:
    "A conta conectada do DataForSEO tem um problema de cobrança ou saldo.",
  AI_VISIBILITY_ERROR:
    "Não foi possível concluir a solicitação de visibilidade em IA. Revise as configurações de monitoramento e tente novamente.",
  DATAFORSEO_AUTH_FAILED: isEveryAppClientAuthMode()
    ? "O DataForSEO ainda não está configurado no seu gateway do Every App ou rejeitou a chave atual. Um proprietário ou administrador pode configurá-la com pnpm everyapp secret set DATAFORSEO_API_KEY."
    : "O DataForSEO rejeitou as credenciais. Verifique se DATAFORSEO_API_KEY é o base64 de login:senha do DataForSEO e se a conta está verificada e com acesso à API.",
  RATE_LIMITED: "Muitas solicitações. Aguarde e tente novamente.",
  UPSTREAM_UNAVAILABLE:
    "O provedor de dados está temporariamente indisponível. Tente novamente em instantes.",
  CONFLICT: "Esta solicitação entra em conflito com dados existentes.",
  INTERNAL_ERROR: UNEXPECTED_ERROR_MESSAGE,
};

export function getStandardErrorMessage(
  error: unknown,
  fallback: string = STANDARD_MESSAGES.INTERNAL_ERROR,
): string {
  if (!(error instanceof Error)) return fallback;
  if (isErrorCode(error.message)) return STANDARD_MESSAGES[error.message];
  if (error.message) return error.message;
  return fallback;
}

export function getErrorCode(error: unknown): ErrorCode | null {
  if (!(error instanceof Error)) return null;
  return isErrorCode(error.message) ? error.message : null;
}
