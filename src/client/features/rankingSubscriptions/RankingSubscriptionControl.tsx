import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { revalidateLogic } from "@tanstack/react-form";
import { BellRing, MailCheck, MailWarning } from "lucide-react";
import { toast } from "sonner";
import { CardShell } from "@/client/components/CardShell";
import { QueryError } from "@/client/components/QueryState";
import { useAppForm } from "@/client/components/form/useAppForm";
import { Button } from "@/client/components/ui/button";
import {
  cancelRankingSubscription,
  getRankingSubscription,
  saveRankingSubscription,
} from "@/serverFunctions/rankingSubscriptions";
import {
  rankingSubscriptionPreferencesSchema,
  type RankingAlertFrequency,
  type RankingSubscriptionPreferences,
} from "@/types/schemas/rankingSubscriptions";

const FREQUENCY_ITEMS: { value: RankingAlertFrequency; label: string }[] = [
  { value: "daily", label: "Diário (só quando houver mudanças)" },
  { value: "weekly", label: "Semanal" },
];

const WEEKDAY_ITEMS = [
  { value: 1, label: "Segunda-feira" },
  { value: 2, label: "Terça-feira" },
  { value: 3, label: "Quarta-feira" },
  { value: 4, label: "Quinta-feira" },
  { value: 5, label: "Sexta-feira" },
  { value: 6, label: "Sábado" },
  { value: 7, label: "Domingo" },
];

const HOUR_ITEMS = Array.from({ length: 24 }, (_, hour) => ({
  value: hour,
  label: `${String(hour).padStart(2, "0")}:00`,
}));

const THRESHOLD_ITEMS = [1, 2, 3, 5, 10].map((value) => ({
  value,
  label: `${value} ${value === 1 ? "posição" : "posições"} ou mais`,
}));

const BR_TIMEZONES = [
  { value: "America/Sao_Paulo", label: "Brasília (America/Sao_Paulo)" },
  { value: "America/Manaus", label: "Manaus (America/Manaus)" },
  { value: "America/Cuiaba", label: "Cuiabá (America/Cuiaba)" },
  { value: "America/Rio_Branco", label: "Rio Branco (America/Rio_Branco)" },
  { value: "America/Noronha", label: "Fernando de Noronha (America/Noronha)" },
  { value: "UTC", label: "UTC" },
];

function timezoneItems(current: string) {
  return BR_TIMEZONES.some((item) => item.value === current)
    ? BR_TIMEZONES
    : [...BR_TIMEZONES, { value: current, label: current }];
}

/**
 * Per-user, per-project opt-in for the ranking movement summary. Reusable in
 * any project page: it only needs the project id. Positions are the tracked
 * (rank-tracking) positions, not Search Console's average position.
 */
export function RankingSubscriptionControl({
  projectId,
}: {
  projectId: string;
}) {
  const queryClient = useQueryClient();
  const queryKey = ["ranking-subscription", projectId];
  const subscriptionQuery = useQuery({
    queryKey,
    queryFn: () => getRankingSubscription({ data: { projectId } }),
  });

  const saveMutation = useMutation({
    mutationFn: (preferences: RankingSubscriptionPreferences) =>
      saveRankingSubscription({ data: { projectId, ...preferences } }),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKey, data);
      toast.success(
        data.preferences.enabled
          ? "Alertas de posições ativados"
          : "Preferências salvas",
      );
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => cancelRankingSubscription({ data: { projectId } }),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKey, data);
      toast.success("Alertas de posições cancelados");
    },
  });

  if (subscriptionQuery.isError) {
    return (
      <CardShell title="Alertas de posições por e-mail">
        <QueryError
          error={subscriptionQuery.error}
          fallback="Não foi possível carregar suas preferências de alerta."
          onRetry={() => void subscriptionQuery.refetch()}
          isRetrying={subscriptionQuery.isFetching}
        />
      </CardShell>
    );
  }
  if (!subscriptionQuery.data) return null;

  return (
    <RankingSubscriptionForm
      // Remount with fresh defaults whenever the saved state changes.
      key={subscriptionQuery.data.updatedAt ?? "new"}
      subscription={subscriptionQuery.data}
      onSave={(preferences) => saveMutation.mutateAsync(preferences)}
      onCancel={() => cancelMutation.mutate()}
      isCancelling={cancelMutation.isPending}
    />
  );
}

function RankingSubscriptionForm({
  subscription,
  onSave,
  onCancel,
  isCancelling,
}: {
  subscription: Awaited<ReturnType<typeof getRankingSubscription>>;
  onSave: (preferences: RankingSubscriptionPreferences) => Promise<unknown>;
  onCancel: () => void;
  isCancelling: boolean;
}) {
  const { email, emailVerified, preferences } = subscription;
  const form = useAppForm({
    defaultValues: preferences,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: rankingSubscriptionPreferencesSchema },
    onSubmit: async ({ value }) => {
      await onSave(value);
    },
  });

  return (
    <CardShell
      title="Alertas de posições por e-mail"
      icon={
        <BellRing className="size-4 text-indigo-500 dark:text-indigo-300" />
      }
    >
      <div className="flex flex-1 flex-col gap-4 text-sm">
        <p className="text-muted-foreground">
          Receba um resumo das páginas que subiram ou caíram nas posições
          monitoradas deste projeto. São as posições das coletas de
          monitoramento, não a posição média do Search Console. Os alertas ficam
          desligados até você ativá-los.
        </p>

        <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2">
          {emailVerified ? (
            <MailCheck className="size-4 shrink-0 text-indigo-500 dark:text-indigo-300" />
          ) : (
            <MailWarning className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          )}
          <span className="min-w-0 truncate font-medium">{email}</span>
          <span className="ml-auto shrink-0 text-xs text-muted-foreground">
            {emailVerified ? "E-mail verificado" : "E-mail não verificado"}
          </span>
        </div>
        {!emailVerified ? (
          <p className="text-xs text-muted-foreground">
            Verifique o e-mail da sua conta para ativar os alertas.
          </p>
        ) : null}

        <form.AppForm>
          <form.Form className="space-y-4">
            <form.AppField name="enabled">
              {(field) => (
                <field.SwitchField
                  label="Receber resumo de posições"
                  description="Ativação individual: vale só para você neste projeto."
                  disabled={!emailVerified && !preferences.enabled}
                />
              )}
            </form.AppField>
            <div className="grid gap-4 sm:grid-cols-2">
              <form.AppField name="frequency">
                {(field) => (
                  <field.SelectField
                    label="Frequência"
                    items={FREQUENCY_ITEMS}
                  />
                )}
              </form.AppField>
              <form.Subscribe selector={(state) => state.values.frequency}>
                {(frequency) =>
                  frequency === "weekly" ? (
                    <form.AppField name="weeklyDay">
                      {(field) => (
                        <field.SelectField
                          label="Dia da semana"
                          items={WEEKDAY_ITEMS}
                        />
                      )}
                    </form.AppField>
                  ) : null
                }
              </form.Subscribe>
              <form.AppField name="sendHour">
                {(field) => (
                  <field.SelectField label="Horário" items={HOUR_ITEMS} />
                )}
              </form.AppField>
              <form.AppField name="timezone">
                {(field) => (
                  <field.SelectField
                    label="Fuso horário"
                    items={timezoneItems(preferences.timezone)}
                  />
                )}
              </form.AppField>
              <form.AppField name="minPositionChange">
                {(field) => (
                  <field.SelectField
                    label="Variação mínima"
                    description="Movimentos menores que isso não entram no resumo."
                    items={THRESHOLD_ITEMS}
                  />
                )}
              </form.AppField>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              {preferences.enabled ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  pending={isCancelling}
                  onClick={onCancel}
                >
                  Cancelar alertas
                </Button>
              ) : null}
              <form.SubmitButton size="sm">
                Salvar preferências
              </form.SubmitButton>
            </div>
          </form.Form>
        </form.AppForm>
      </div>
    </CardShell>
  );
}
