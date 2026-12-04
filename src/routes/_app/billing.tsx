import {
  Link,
  createFileRoute,
  notFound,
  useNavigate,
} from "@tanstack/react-router";
import { z } from "zod";
import { useState } from "react";
import { ErrorState } from "@/client/components/ErrorState";
import { PageHeader } from "@/client/components/PageHeader";
import { QueryError } from "@/client/components/QueryState";
import { Button } from "@/client/components/ui/button";
import { Card, CardContent } from "@/client/components/ui/card";
import { Field } from "@/client/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/client/components/ui/input-group";
import { Skeleton } from "@/client/components/ui/skeleton";
import { queryClient } from "@/client/tanstack-db";
import { isHostedClientAuthMode } from "@/lib/auth-mode";
import { useCanManageBilling } from "@/client/features/team/organizationQueries";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { prefetchBillingAccount } from "@/client/features/billing/billingAccountQuery";
import { AutoReloadSettings } from "@/client/features/billing/AutoReloadSettings";
import { BillingRow } from "@/client/features/billing/BillingRow";
import { BillingTabs } from "@/client/features/billing/BillingTabs";
import { parseTopUpAmount } from "@/client/features/billing/HostedBillingContentUtils";
import { billingUsageQueryOptions } from "@/client/features/billing/useBillingUsage";
import { useCreditBalance } from "@/client/features/billing/useCreditBalance";
import { BASE_PLAN_OFFER } from "@/client/features/billing/plan-offers";
import {
  createBillingPortalSession,
  createTopUpCheckout,
} from "@/serverFunctions/billing";
import {
  BILLING_ROUTE,
  BILLING_TABS,
  SUBSCRIBE_ROUTE,
  TOP_UP_MAX_USD,
  TOP_UP_MIN_USD,
} from "@/shared/billing";

export const Route = createFileRoute("/_app/billing")({
  validateSearch: z.object({
    tab: z
      .enum(BILLING_TABS.map((item) => item.value))
      .optional()
      .catch(undefined),
  }),
  // The loader fills the module-scoped query client, so keep it out of server
  // requests: one worker isolate must not cache another account's billing.
  ssr: false,
  beforeLoad: () => {
    if (!isHostedClientAuthMode()) {
      throw notFound();
    }
  },
  // Start both reads on link intent and on a full load alongside the session
  // check, without holding up navigation.
  loader: () => {
    prefetchBillingAccount();
    void queryClient.prefetchQuery(billingUsageQueryOptions());
  },
  component: BillingPage,
});

type BillingAction = "plan" | "topUp";

function BillingPage() {
  const { tab } = Route.useSearch();
  const navigate = useNavigate();
  const [topUpAmount, setTopUpAmount] = useState("20");
  const [buyingCredits, setBuyingCredits] = useState(false);
  const [pendingAction, setPendingAction] = useState<BillingAction | null>(
    null,
  );
  const [error, setError] = useState<{
    action: BillingAction;
    message: string;
  } | null>(null);

  const {
    accountQuery,
    isFreePlan,
    monthlyRemaining,
    topUpRemaining,
    totalRemaining,
    isOutOfCredits,
    isLowCredits,
    refillDate,
    autoReloadState,
  } = useCreditBalance();
  const account = accountQuery.data;
  // The budget counts bought credits too, so a purchase now would sit
  // unspent until it is raised; the notice below the button says so.
  const budgetSpent = autoReloadState === "budget_spent";

  // Subscription changes are owner-only; other members see balances but are
  // pointed at the owner instead of checkout (the server enforces this too).
  const canManageBilling = useCanManageBilling();

  const { isValid: isValidTopUp, parsed: parsedTopUpAmount } =
    parseTopUpAmount(topUpAmount);
  const showTopUpError = topUpAmount.trim() !== "" && !isValidTopUp;

  // Each action ends by sending the browser to Stripe, so the button stays
  // pending unless it fails.
  async function runAction(
    action: BillingAction,
    callback: () => Promise<void>,
    fallbackMessage: string,
  ) {
    setError(null);
    setPendingAction(action);
    try {
      await callback();
    } catch (err) {
      setError({
        action,
        message: getStandardErrorMessage(err, fallbackMessage),
      });
      setPendingAction(null);
    }
  }

  async function startTopUpCheckout() {
    window.location.assign(
      await createTopUpCheckout({ data: { amountUsd: parsedTopUpAmount } }),
    );
  }

  async function openPortal() {
    window.location.assign(
      await createBillingPortalSession({ data: { returnTo: BILLING_ROUTE } }),
    );
  }

  function actionError(action: BillingAction) {
    return error?.action === action ? (
      <ErrorState message={error.message} />
    ) : null;
  }

  return (
    <div className="mx-auto box-content max-w-7xl space-y-5 px-4 py-4 pb-24 md:px-6 md:py-6 md:pb-8">
      <PageHeader title="Cobrança" />

      {accountQuery.isPending ? (
        <SubscriptionCardSkeleton />
      ) : !account ? (
        <QueryError
          cause={accountQuery.error}
          fallback="Não foi possível carregar os detalhes da sua cobrança agora. Tente novamente."
          onRetry={() => void accountQuery.refetch()}
          isRetrying={accountQuery.isFetching}
        />
      ) : (
        <>
          {accountQuery.isError ? (
            <QueryError
              cause={accountQuery.error}
              fallback="Falha ao atualizar detalhes da cobrança"
              onRetry={() => void accountQuery.refetch()}
              isRetrying={accountQuery.isFetching}
            />
          ) : null}

          <Card className="max-w-4xl gap-0 divide-y divide-border py-0">
            <div className="px-4 py-4">
              <div className="text-2xl font-semibold tabular-nums">
                ${totalRemaining.toFixed(2)}{" "}
                <span className="text-sm font-normal text-muted-foreground">
                  restantes
                </span>
              </div>
              {!isFreePlan ? (
                <div className="mt-1 flex gap-3 text-xs text-muted-foreground">
                  <span className="tabular-nums">
                    Mensal ${monthlyRemaining.toFixed(2)}
                  </span>
                  <span>&middot;</span>
                  <span className="tabular-nums">
                    Adicionais ${topUpRemaining.toFixed(2)}
                  </span>
                </div>
              ) : null}
              {isOutOfCredits ? (
                <p className="mt-2 text-xs text-destructive">
                  {isFreePlan
                    ? "Você usou seus créditos gratuitos. Faça upgrade do seu plano para continuar."
                    : `Você usou os créditos deste mês. Compre mais abaixo para continuar${
                        refillDate
                          ? `, ou aguarde a renovação em ${refillDate}`
                          : ""
                      }.`}
                </p>
              ) : isLowCredits ? (
                <p className="mt-2 text-xs text-amber-600">
                  Seus créditos estão acabando.{" "}
                  {isFreePlan
                    ? `Faça upgrade para receber $${BASE_PLAN_OFFER.monthlyCreditsUsd}/mês.`
                    : "Compre mais créditos abaixo."}
                </p>
              ) : null}
            </div>

            <BillingRow
              label="Plano"
              summary={
                account.paidPlanId ? (
                  <>
                    <span className="text-foreground">
                      {account.paidPlanName}
                    </span>{" "}
                    &middot; ${account.monthlyCreditsUsd.toFixed(2)} em créditos
                    por mês
                  </>
                ) : (
                  <>
                    <span className="text-foreground">Plano gratuito</span>
                    {canManageBilling ? (
                      <>
                        {" "}
                        &middot; Faça upgrade para acessar todos os recursos e
                        mais créditos por mês
                      </>
                    ) : null}
                  </>
                )
              }
              action={
                !canManageBilling ? null : isFreePlan ? (
                  <Button
                    size="sm"
                    nativeButton={false}
                    render={
                      <Link to={SUBSCRIBE_ROUTE} search={{ upgrade: true }} />
                    }
                  >
                    Fazer upgrade do plano
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    pending={pendingAction === "plan"}
                    disabled={pendingAction !== null}
                    onClick={() =>
                      void runAction(
                        "plan",
                        openPortal,
                        "Não foi possível abrir o portal de cobrança. Tente novamente.",
                      )
                    }
                  >
                    {pendingAction === "plan"
                      ? "Redirecionando para o Stripe..."
                      : "Gerenciar assinatura"}
                  </Button>
                )
              }
            >
              {!canManageBilling ? (
                <p className="text-sm text-muted-foreground">
                  Apenas o proprietário da organização pode alterar o plano ou
                  comprar créditos. Peça a ele se precisar de mais.
                </p>
              ) : (
                actionError("plan")
              )}
            </BillingRow>

            {/* Owner-only. Buying needs a paid plan; free plans see what one
                adds, so the base plan's credits aren't read as a cap. */}
            {canManageBilling ? (
              <BillingRow
                label="Créditos adicionais"
                summary={
                  isFreePlan
                    ? "Precisa de mais do que os créditos mensais? Em um plano pago, compre quantos precisar. Eles nunca expiram."
                    : "Nunca expiram e são usados após seus créditos mensais."
                }
                action={
                  isFreePlan || buyingCredits ? null : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setBuyingCredits(true)}
                    >
                      Comprar créditos
                    </Button>
                  )
                }
              >
                {!isFreePlan && buyingCredits ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-start gap-2">
                      <Field data-invalid={showTopUpError} className="w-36">
                        <InputGroup>
                          <InputGroupAddon>$</InputGroupAddon>
                          <InputGroupInput
                            type="number"
                            min={TOP_UP_MIN_USD}
                            max={TOP_UP_MAX_USD}
                            step={1}
                            inputMode="numeric"
                            aria-label="Valor da recarga em USD"
                            aria-invalid={showTopUpError}
                            autoFocus
                            value={topUpAmount}
                            onChange={(e) => setTopUpAmount(e.target.value)}
                          />
                        </InputGroup>
                      </Field>
                      <Button
                        className="h-10"
                        pending={pendingAction === "topUp"}
                        disabled={
                          !isValidTopUp || pendingAction !== null || budgetSpent
                        }
                        onClick={() =>
                          void runAction(
                            "topUp",
                            startTopUpCheckout,
                            "Não foi possível iniciar o checkout. Tente novamente.",
                          )
                        }
                      >
                        {pendingAction === "topUp"
                          ? "Redirecionando para o Stripe..."
                          : `Comprar $${parsedTopUpAmount} em créditos`}
                      </Button>
                      <Button
                        variant="ghost"
                        className="h-10"
                        disabled={pendingAction !== null}
                        onClick={() => setBuyingCredits(false)}
                      >
                        Cancelar
                      </Button>
                    </div>
                    {showTopUpError ? (
                      <p className="text-xs text-destructive">
                        Insira um valor entre ${TOP_UP_MIN_USD} e ${TOP_UP_MAX_USD}.
                      </p>
                    ) : null}
                    {budgetSpent ? (
                      <p className="text-xs text-muted-foreground">
                        Você atingiu seu orçamento mensal de recarga automática.
                        Aumente-o abaixo para comprar mais.
                      </p>
                    ) : null}
                    {actionError("topUp")}
                  </div>
                ) : null}
              </BillingRow>
            ) : null}

            {/* The sync turns auto-reload off when a plan ends; until that
                lands, an owner who left the plan still sees it, so they can
                turn it off. */}
            {canManageBilling &&
            (!isFreePlan || account.autoReload?.enabled) ? (
              <AutoReloadSettings />
            ) : canManageBilling ? (
              <BillingRow
                label="Recarga automática"
                summary="Em um plano pago, compra mais automaticamente quando o saldo estiver baixo, até um orçamento mensal definido por você."
              />
            ) : null}
          </Card>
        </>
      )}

      <BillingTabs
        tab={tab ?? "usage"}
        onTabChange={(next) =>
          void navigate({
            to: BILLING_ROUTE,
            // Like other tabbed pages, Back leaves the page.
            replace: true,
            search: { tab: next === "usage" ? undefined : next },
          })
        }
        invoiceEmailsEnabled={
          canManageBilling && account ? account.invoiceEmailsEnabled : null
        }
      />

      <p className="text-xs text-muted-foreground">
        Cobrança processada pelo Stripe.
      </p>
    </div>
  );
}

/** The billing summary's shape while the billing account loads. */
function SubscriptionCardSkeleton() {
  return (
    <Card aria-busy>
      <CardContent className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-4 w-56" />
        <Skeleton className="h-9 w-full" />
      </CardContent>
    </Card>
  );
}
