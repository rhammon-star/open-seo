import { useEffect, type ReactElement } from "react";
import { Link } from "@tanstack/react-router";
import { ErrorState } from "@/client/components/ErrorState";
import { Button } from "@/client/components/ui/button";
import { BASE_PLAN_OFFER } from "@/client/features/billing/plan-offers";
import { billingAccountQueryOptions } from "@/client/features/billing/billingAccountQuery";
import { useCreditBalance } from "@/client/features/billing/useCreditBalance";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { captureClientEvent } from "@/client/lib/posthog";
import { queryClient } from "@/client/tanstack-db";
import { BILLING_ROUTE, SUBSCRIBE_ROUTE } from "@/shared/billing";

/**
 * An out-of-credits failure that says how to get more: a free plan upgrades,
 * a paid plan buys credits, and until the customer loads the generic copy
 * points at Billing. A retry can't fix it, so there is no retry button.
 *
 * The member role is left to the banner and the billing page: reading it here
 * would pull a server function into every page error (and every test that
 * renders one).
 */
export function InsufficientCreditsError({
  variant,
  title,
}: {
  variant?: "inline" | "card" | "page";
  title?: string;
}) {
  const { message, action } = useCreditsOffer("card");
  return (
    <ErrorState
      variant={variant}
      title={title}
      message={message}
      action={action}
    />
  );
}

/** The card's button alone, for a spot too small for the card. */
export function GetCreditsButton() {
  return useCreditsOffer("button").action;
}

function useCreditsOffer(surface: "card" | "button") {
  const {
    accountQuery,
    isFreePlan,
    isOutOfCredits,
    refillDate,
    autoReload,
    autoReloadState,
  } = useCreditBalance();

  useEffect(() => {
    captureClientEvent("billing:out_of_credits_shown", { surface });
  }, [surface]);

  // The balance the page shows is up to a minute old; a fresh refusal means
  // it moved, and with auto-reload on it is about to move again. The button
  // alone sits on stored skip reasons, one per row, which say nothing new.
  useEffect(() => {
    if (surface !== "card") return;
    void queryClient.invalidateQueries({
      queryKey: billingAccountQueryOptions().queryKey,
    });
  }, [surface]);

  let message: string;
  let action: ReactElement;
  if (!accountQuery.data) {
    message = getStandardErrorMessage(new Error("INSUFFICIENT_CREDITS"));
    action = (
      <CreditsButton link={<Link to={BILLING_ROUTE} />} label="Ir para Cobrança" />
    );
  } else if (isFreePlan) {
    message = `Você não tem créditos suficientes para isso. Faça upgrade para receber $${BASE_PLAN_OFFER.monthlyCreditsUsd} em créditos todo mês.`;
    action = (
      <CreditsButton
        link={<Link to={SUBSCRIBE_ROUTE} search={{ upgrade: true }} />}
        label="Fazer upgrade"
      />
    );
  } else if (autoReloadState === "on" && isOutOfCredits && autoReload) {
    // The refused call is what told Autumn to reload; the credits are coming.
    // A balance that is not out means this is an old refusal (a scheduled
    // run's stored skip reason), so it gets the general copy below.
    message = `Você ficou sem créditos. A recarga automática está adicionando $${autoReload.amountUsd} agora, então tente novamente em instantes.`;
    action = (
      <CreditsButton link={<Link to={BILLING_ROUTE} />} label="Ir para Cobrança" />
    );
  } else if (autoReloadState === "card_failed") {
    message =
      "Você ficou sem créditos e a recarga automática não conseguiu cobrar seu cartão. Atualize seu cartão para continuar.";
    action = (
      <CreditsButton
        link={<Link to={BILLING_ROUTE} />}
        label="Atualizar cartão"
      />
    );
  } else if (autoReloadState === "failed") {
    message =
      "Você ficou sem créditos e a recarga automática não conseguiu comprar mais. Compre créditos para continuar.";
    action = (
      <CreditsButton
        link={<Link to={BILLING_ROUTE} />}
        label="Comprar créditos"
      />
    );
  } else if (autoReloadState === "budget_spent" && autoReload) {
    // Buying credits would not help: the budget counts those too.
    message = `Você atingiu seu orçamento mensal de recarga automática de $${autoReload.monthlyLimitUsd}, portanto os créditos estão pausados${refillDate ? ` até ${refillDate}` : ""}. Aumente o limite para continuar.`;
    action = (
      <CreditsButton
        link={<Link to={BILLING_ROUTE} />}
        label="Aumentar orçamento"
      />
    );
  } else {
    message = refillDate
      ? `Você não tem créditos suficientes para isso. Compre mais ou aguarde sua recarga mensal em ${refillDate}. A recarga automática pode comprá-los para você na próxima vez.`
      : "Você não tem créditos suficientes para isso. Compre mais para continuar. A recarga automática pode comprá-los para você na próxima vez.";
    action = (
      <CreditsButton
        link={<Link to={BILLING_ROUTE} />}
        label="Comprar créditos"
      />
    );
  }

  return { message, action };
}

function CreditsButton({ link, label }: { link: ReactElement; label: string }) {
  return (
    // Its own text color: a red error around it would otherwise tint it.
    <Button
      variant="outline"
      size="sm"
      className="text-foreground"
      nativeButton={false}
      render={link}
    >
      {label}
    </Button>
  );
}
