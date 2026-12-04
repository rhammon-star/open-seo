import { ACCOUNT_DELETION_SCHEDULED_ERROR } from "@/shared/account-deletion";

/**
 * Plain-language copy for Google OAuth failures, shared by the connect-surface
 * inline alert (GoogleLinkErrorAlert) and the /auth-error fallback page.
 * `code` is the `error` query param on the redirect: Google's own error code
 * (access_denied), or one set by googleOAuth.ts / Better Auth.
 *
 * `providerLabel` ("Search Console" / "Google Analytics") is set when the
 * failure came from a connect flow; without it the copy reads as a Google
 * sign-in failure.
 */
export function googleAuthErrorCopy(
  code: string,
  providerLabel?: string,
): { title: string; description: string } {
  const unfinishedTitle = providerLabel
    ? `A conexão com o ${providerLabel} não foi concluída`
    : "O login com o Google não foi concluído";

  switch (code) {
    case ACCOUNT_DELETION_SCHEDULED_ERROR:
      return {
        title: "Esta conta está sendo excluída",
        description:
          "Você solicitou a exclusão desta conta, portanto não é possível entrar nela. Para mantê-la, envie um e-mail para support@openseo.so antes da data de exclusão.",
      };
    case "state_mismatch":
      return {
        title: unfinishedTitle,
        description:
          "A tentativa expirou ou foi interrompida. Tente novamente em uma única aba do navegador e conclua as etapas do Google em até 10 minutos. Se continuar acontecendo, verifique se o navegador permite cookies para este site.",
      };
    case "access_denied":
      return {
        title: providerLabel
          ? `A conexão com o ${providerLabel} foi cancelada`
          : "O login com o Google foi cancelado",
        description:
          "A tela de permissão do Google foi fechada ou recusada. Tente novamente quando quiser.",
      };
    case "scope_not_granted":
      return {
        title: providerLabel
          ? `Falta uma permissão na conexão com o ${providerLabel}`
          : "Falta uma permissão no login com o Google",
        description: `O OpenSEO não recebeu acesso aos seus dados do ${providerLabel ?? "Google"} porque uma caixa na tela de permissão do Google não foi marcada. Tente novamente e marque todas as caixas antes de continuar.`,
      };
    case "connection_save_failed":
      return {
        title: unfinishedTitle,
        description:
          "Não foi possível salvar a conexão. Tente novamente — se o erro persistir, entre em contato com o suporte.",
      };
    default:
      return {
        title: unfinishedTitle,
        description:
          "Algo deu errado ao se comunicar com o Google. Tente novamente — se o erro persistir, entre em contato com o suporte.",
      };
  }
}
