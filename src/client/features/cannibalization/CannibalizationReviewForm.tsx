import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/client/components/ui/select";
import { Textarea } from "@/client/components/ui/textarea";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { useSession } from "@/lib/auth-client";
import { recordCannibalizationReview } from "@/serverFunctions/cannibalization";
import {
  CASE_STATUS_LABELS,
  HUMAN_DECISION_LABELS,
  INTERVENTION_TYPE_LABELS,
  defaultNextStatusForDecision,
} from "@/shared/cannibalization";
import {
  CANNIBALIZATION_CASE_STATUSES,
  CANNIBALIZATION_HUMAN_DECISIONS,
  CANNIBALIZATION_INTERVENTION_TYPES,
  type CannibalizationCaseStatus,
  type CannibalizationHumanDecision,
  type CannibalizationInterventionType,
} from "@/types/schemas/cannibalization";

const NONE_URL_OPTION = "__NONE__";
const CUSTOM_URL_OPTION = "__CUSTOM__";

function isHumanDecision(value: string): value is CannibalizationHumanDecision {
  return CANNIBALIZATION_HUMAN_DECISIONS.some((item) => item === value);
}

function isCaseStatus(value: string): value is CannibalizationCaseStatus {
  return CANNIBALIZATION_CASE_STATUSES.some((item) => item === value);
}

function isInterventionType(
  value: string,
): value is CannibalizationInterventionType {
  return CANNIBALIZATION_INTERVENTION_TYPES.some((item) => item === value);
}

export function CannibalizationReviewForm({
  projectId,
  caseId,
  availableUrls,
  initialPrimaryUrl,
  initialResponsible,
  initialSuggestedAction,
  initialDecision,
  currentStatus,
  onSaved,
}: {
  projectId: string;
  caseId: string;
  availableUrls: string[];
  initialPrimaryUrl: string | null;
  initialResponsible: string | null;
  initialSuggestedAction: string | null;
  initialDecision: CannibalizationHumanDecision | null;
  currentStatus: CannibalizationCaseStatus;
  onSaved?: () => void;
}) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();

  const sessionDefaultUser = session?.user?.name || session?.user?.email || "";

  const defaultDecision: CannibalizationHumanDecision =
    initialDecision ??
    (currentStatus === "resolved" ? "reopen" : "confirm_conflict");

  const [humanDecision, setHumanDecision] =
    useState<CannibalizationHumanDecision>(defaultDecision);
  const [nextStatus, setNextStatus] = useState<CannibalizationCaseStatus>(
    defaultNextStatusForDecision(defaultDecision),
  );
  const [interventionType, setInterventionType] =
    useState<CannibalizationInterventionType>("none");
  const [responsible, setResponsible] = useState(
    initialResponsible ?? sessionDefaultUser,
  );

  const initialUrlSelection = !initialPrimaryUrl
    ? (availableUrls[0] ?? NONE_URL_OPTION)
    : availableUrls.includes(initialPrimaryUrl)
      ? initialPrimaryUrl
      : CUSTOM_URL_OPTION;

  const [urlChoice, setUrlChoice] = useState<string>(initialUrlSelection);
  const [customPrimaryUrl, setCustomPrimaryUrl] = useState(
    initialUrlSelection === CUSTOM_URL_OPTION ? (initialPrimaryUrl ?? "") : "",
  );
  const [suggestedAction, setSuggestedAction] = useState(
    initialSuggestedAction ?? "",
  );
  const [notes, setNotes] = useState("");

  const decisionOptions = CANNIBALIZATION_HUMAN_DECISIONS.map((value) => ({
    value,
    label: HUMAN_DECISION_LABELS[value],
  }));

  const statusOptions = CANNIBALIZATION_CASE_STATUSES.map((value) => ({
    value,
    label: CASE_STATUS_LABELS[value],
  }));

  const interventionOptions = CANNIBALIZATION_INTERVENTION_TYPES.map(
    (value) => ({
      value,
      label: INTERVENTION_TYPE_LABELS[value],
    }),
  );

  const urlOptions = [
    { value: NONE_URL_OPTION, label: "Nenhuma URL principal definida" },
    ...availableUrls.map((url) => ({ value: url, label: url })),
    { value: CUSTOM_URL_OPTION, label: "Informar outra URL manualmente..." },
  ];

  const mutation = useMutation({
    mutationFn: () => {
      const resolvedPrimaryUrl =
        urlChoice === NONE_URL_OPTION
          ? null
          : urlChoice === CUSTOM_URL_OPTION
            ? customPrimaryUrl.trim() || null
            : urlChoice;

      return recordCannibalizationReview({
        data: {
          projectId,
          caseId,
          responsible: responsible.trim(),
          primaryUrl: resolvedPrimaryUrl,
          suggestedAction: suggestedAction.trim(),
          interventionType,
          humanDecision,
          nextStatus,
          notes: notes.trim() ? notes.trim() : null,
        },
      });
    },
    onSuccess: async () => {
      toast.success("Decisão humana e histórico salvos no caso.");
      setNotes("");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["cannibalizationReport"] }),
        queryClient.invalidateQueries({ queryKey: ["cannibalizationHistory"] }),
        queryClient.invalidateQueries({
          queryKey: ["cannibalizationCaseDetail", projectId, caseId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["cannibalizationCaseImpact", projectId, caseId],
        }),
      ]);
      onSaved?.();
    },
    onError: (error) => {
      toast.error(
        getStandardErrorMessage(error, "Não foi possível salvar a revisão."),
      );
    },
  });

  const canSubmit =
    responsible.trim().length > 0 &&
    suggestedAction.trim().length > 0 &&
    !mutation.isPending;

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (canSubmit) mutation.mutate();
      }}
    >
      <Alert variant="info">
        <ShieldAlert />
        <AlertTitle>Registro seguro de decisão humana</AlertTitle>
        <AlertDescription>
          As decisões e intervenções abaixo ficam registradas no histórico deste
          projeto no OpenSEO e não alteram o site monitorado.
        </AlertDescription>
      </Alert>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="cannib-decision">Decisão humana</Label>
          <Select
            items={decisionOptions}
            value={humanDecision}
            onValueChange={(value) => {
              if (value != null && isHumanDecision(value)) {
                setHumanDecision(value);
                setNextStatus(defaultNextStatusForDecision(value));
              }
            }}
          >
            <SelectTrigger id="cannib-decision" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {decisionOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="cannib-status">Status resultante do caso</Label>
          <Select
            items={statusOptions}
            value={nextStatus}
            onValueChange={(value) => {
              if (value != null && isCaseStatus(value)) {
                setNextStatus(value);
              }
            }}
          >
            <SelectTrigger id="cannib-status" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {statusOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="cannib-intervention">Tipo de intervenção</Label>
          <Select
            items={interventionOptions}
            value={interventionType}
            onValueChange={(value) => {
              if (value != null && isInterventionType(value)) {
                setInterventionType(value);
              }
            }}
          >
            <SelectTrigger id="cannib-intervention" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {interventionOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="cannib-responsible">Responsável</Label>
          <Input
            id="cannib-responsible"
            value={responsible}
            onChange={(event) => setResponsible(event.target.value)}
            placeholder="Ex.: Ana (SEO) ou seo@jaleca.com.br"
            required
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="cannib-primary-url">URL principal definida</Label>
        <Select
          items={urlOptions}
          value={urlChoice}
          onValueChange={(value) => {
            if (value != null) setUrlChoice(value);
          }}
        >
          <SelectTrigger id="cannib-primary-url" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {urlOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {urlChoice === CUSTOM_URL_OPTION ? (
          <Input
            value={customPrimaryUrl}
            onChange={(event) => setCustomPrimaryUrl(event.target.value)}
            placeholder="https://jaleca.com.br/categorias/jaleco-feminino"
            type="url"
          />
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="cannib-action">Ação sugerida / plano aplicado</Label>
        <Textarea
          id="cannib-action"
          value={suggestedAction}
          onChange={(event) => setSuggestedAction(event.target.value)}
          placeholder="Descreva a ação técnica ou editorial decidida para este conflito..."
          rows={3}
          required
        />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="cannib-notes">Observações (opcional)</Label>
        <Textarea
          id="cannib-notes"
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Contexto adicional, data prevista de deploy interno, motivos de reabertura ou validação..."
          rows={2}
        />
      </div>

      <div className="flex justify-end gap-2">
        <Button type="submit" disabled={!canSubmit}>
          {mutation.isPending ? "Salvando..." : "Registrar revisão"}
        </Button>
      </div>
    </form>
  );
}
