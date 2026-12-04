import { useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { AppBanner } from "@/client/layout/AppBanner";
import { BASE_PLAN_OFFER } from "@/client/features/billing/plan-offers";
import { useCreditBalance } from "@/client/features/billing/useCreditBalance";
import { captureClientEvent } from "@/client/lib/posthog";
import { useCanManageBilling } from "@/client/features/team/organizationQueries";
import { BILLING_ROUTE, SUBSCRIBE_ROUTE } from "@/shared/billing";

export function FreePlanBanner() {
  const {
    accountQuery,
    isFreePlan,
    isOutOfCredits,
    isLowCredits,
    refillDate,
    autoReload,
    autoReloadState,
    isPausedByBudget,
  } = useCreditBalance();
  const canManageBilling = useCanManageBilling();
  const showsOutOfCredits = Boolean(accountQuery.data) && isOutOfCredits;

  useEffect(() => {
    if (showsOutOfCredits)
      captureClientEvent("billing:out_of_credits_shown", { surface: "banner" });
  }, [showsOutOfCredits]);

  if (!accountQuery.data) {
    return null;
  }

  // Credits may be in the balance, but the budget holds them back; buying
  // more would not help, only raising it does.
  if (isPausedByBudget && autoReload) {
    const until = refillDate ? ` até ${refillDate}` : "";
    return (
      <AppBanner variant="warning">
        {canManageBilling ? (
          <>
            Você atingiu seu orçamento mensal de recarga automática de $
            {autoReload.monthlyLimitUsd}, portanto os créditos estão pausados
            {until}.{" "}
            <Link
              to={BILLING_ROUTE}
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Aumente seu orçamento
            </Link>{" "}
            para continuar.
          </>
        ) : (
          <>
            Sua organização atingiu o orçamento mensal de recarga automática,
            portanto os créditos estão pausados{until}. Peça ao proprietário
            para aumentá-lo.
          </>
        )}
      </AppBanner>
    );
  }

  // Out of credits with auto-reload on and working means Autumn is charging
  // the card right now; a "buy more" notice would have them pay twice.
  if (!isFreePlan && isOutOfCredits && autoReloadState === "on" && autoReload) {
    return (
      <AppBanner variant="info">
        Você ficou sem créditos. A recarga automática está adicionando $
        {autoReload.amountUsd} agora.
      </AppBanner>
    );
  }

  // Only the owner can change the plan or buy credits, so a link would lead
  // everyone else to a page where they can't act.
  if (!canManageBilling && (isOutOfCredits || isLowCredits)) {
    return (
      <AppBanner variant={isOutOfCredits ? "destructive" : "warning"}>
        {isOutOfCredits
          ? autoReloadState === "card_failed"
            ? "Sua organização está sem créditos e o cartão foi recusado."
            : "Sua organização usou todos os seus créditos."
          : "Sua organização está com poucos créditos."}{" "}
        Peça ao proprietário da sua organização para{" "}
        {autoReloadState === "card_failed" ? "atualizá-lo" : "adicionar mais"}.
      </AppBanner>
    );
  }

  const creditsActionLink = isFreePlan ? (
    <Link
      to={SUBSCRIBE_ROUTE}
      search={{ upgrade: true }}
      className="font-medium text-primary underline-offset-4 hover:underline"
    >
      Faça upgrade do seu plano
    </Link>
  ) : (
    <Link
      to={BILLING_ROUTE}
      className="font-medium text-primary underline-offset-4 hover:underline"
    >
      Compre mais créditos
    </Link>
  );

  if (isOutOfCredits) {
    return (
      <AppBanner variant="destructive">
        {isFreePlan ? (
          <>
            Você usou seus créditos gratuitos. {creditsActionLink} para receber $
            {BASE_PLAN_OFFER.monthlyCreditsUsd} em créditos todo mês.
          </>
        ) : autoReloadState === "card_failed" ? (
          <>
            Você ficou sem créditos e a recarga automática não conseguiu cobrar
            seu cartão.{" "}
            <Link
              to={BILLING_ROUTE}
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Atualize seu cartão
            </Link>{" "}
            para continuar.
          </>
        ) : autoReloadState === "failed" ? (
          <>
            Você ficou sem créditos e a recarga automática não conseguiu comprar
            mais. {creditsActionLink} para continuar.
          </>
        ) : (
          <>
            Você usou os créditos deste mês. {creditsActionLink} para continuar
            {refillDate ? `, ou aguarde a recarga em ${refillDate}` : ""}.
          </>
        )}
      </AppBanner>
    );
  }

  if (isLowCredits) {
    return (
      <AppBanner variant="warning">
        Você está com poucos créditos. {creditsActionLink} para continuar usando
        o OpenSEO.
      </AppBanner>
    );
  }

  if (isFreePlan) {
    return (
      <AppBanner variant="info">
        Esperamos que você esteja gostando do OpenSEO!{" "}
        <Link
          to={SUBSCRIBE_ROUTE}
          search={{ upgrade: true }}
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Faça upgrade a qualquer momento
        </Link>{" "}
        ou{" "}
        <Link
          to="/support"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          entre em contato se tiver dúvidas
        </Link>
        .
      </AppBanner>
    );
  }

  return null;
}
