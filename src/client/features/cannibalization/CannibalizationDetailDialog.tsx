import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/client/components/ui/tabs";
import { QueryState } from "@/client/components/QueryState";
import {
  CaseStatusBadge,
  CaseTrendBadge,
  ClassificationBadge,
  ConfidenceBadge,
  HypothesisBadge,
  SeverityBadge,
} from "@/client/features/cannibalization/CannibalizationBadges";
import { CannibalizationCaseEvolutionSection } from "@/client/features/cannibalization/CannibalizationCaseEvolutionSection";
import { CannibalizationCaseImpactSection } from "@/client/features/cannibalization/CannibalizationCaseImpactSection";
import {
  LiveDiagnosisTabContent,
  PersistedUrlsTabContent,
} from "@/client/features/cannibalization/CannibalizationDiagnosisTab";
import { CannibalizationReviewForm } from "@/client/features/cannibalization/CannibalizationReviewForm";
import { getCannibalizationCaseDetail } from "@/serverFunctions/cannibalization";
import { DEVICE_LABELS, formatMarketLabel } from "@/shared/cannibalization";
import type {
  CannibalizationCaseDetail,
  CannibalizationQueryDiagnostic,
} from "@/types/schemas/cannibalization";

function CannibalizationDialogHeader({
  item,
  caseDetail,
}: {
  item: CannibalizationQueryDiagnostic | null;
  caseDetail: CannibalizationCaseDetail | null;
}) {
  const title = item?.query ?? caseDetail?.query ?? "Caso de canibalização";
  const market = item?.market ?? caseDetail?.market ?? null;
  const device = item?.device ?? caseDetail?.device ?? null;
  const classification =
    item?.classification ?? caseDetail?.latestClassification ?? null;
  const severity = item?.severity ?? caseDetail?.latestSeverity ?? null;
  const isHypothesis =
    item?.isHypothesis ?? caseDetail?.latestIsHypothesis ?? false;
  const statusInfo = caseDetail ?? item?.caseState ?? null;

  return (
    <DialogHeader>
      <div className="flex flex-wrap items-center gap-2 pr-8">
        <DialogTitle className="text-lg">{title}</DialogTitle>
        {classification ? (
          <ClassificationBadge classification={classification} />
        ) : null}
        {severity ? <SeverityBadge severity={severity} /> : null}
        {item ? (
          <ConfidenceBadge
            level={item.confidence.level}
            score={item.confidence.score}
          />
        ) : null}
        {isHypothesis ? <HypothesisBadge /> : null}
        {statusInfo ? (
          <CaseStatusBadge
            status={statusInfo.status}
            reopenedCount={statusInfo.reopenedCount}
          />
        ) : null}
        {item?.caseState ? (
          <CaseTrendBadge trend={item.caseState.trend} />
        ) : null}
      </div>
      <DialogDescription>
        {market ? formatMarketLabel(market) : ""}
        {device ? ` · ${DEVICE_LABELS[device]}` : ""}
        {item ? ` · ${item.confidence.reason}` : ""}
      </DialogDescription>
    </DialogHeader>
  );
}

export function CannibalizationDetailDialog({
  projectId,
  item,
  caseId: explicitCaseId,
  open,
  onOpenChange,
}: {
  projectId: string;
  item: CannibalizationQueryDiagnostic | null;
  caseId?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [activeTab, setActiveTab] = useState("diagnosis");
  const resolvedCaseId = explicitCaseId ?? item?.caseState?.caseId ?? null;

  const detailQuery = useQuery({
    queryKey: ["cannibalizationCaseDetail", projectId, resolvedCaseId],
    queryFn: () => {
      if (!resolvedCaseId) throw new Error("Caso não identificado");
      return getCannibalizationCaseDetail({
        data: { projectId, caseId: resolvedCaseId },
      });
    },
    enabled: open && resolvedCaseId !== null,
  });

  if (!item && !resolvedCaseId) return null;

  const caseDetail = detailQuery.data ?? null;
  const primaryUrl =
    caseDetail?.primaryUrl ?? item?.caseState?.primaryUrl ?? null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl">
        <CannibalizationDialogHeader item={item} caseDetail={caseDetail} />

        <Tabs
          value={activeTab}
          onValueChange={(value: unknown) => {
            if (
              value === "diagnosis" ||
              value === "review" ||
              value === "impact" ||
              value === "history"
            ) {
              setActiveTab(value);
            }
          }}
        >
          <TabsList>
            <TabsTrigger value="diagnosis">Diagnóstico e URLs</TabsTrigger>
            {resolvedCaseId ? (
              <>
                <TabsTrigger value="review">
                  Decisão humana e intervenção
                </TabsTrigger>
                <TabsTrigger value="impact">Impacto (28d / 56d)</TabsTrigger>
                <TabsTrigger value="history">
                  Evolução e histórico
                  {caseDetail
                    ? ` (${caseDetail.snapshots.length + caseDetail.reviews.length})`
                    : ""}
                </TabsTrigger>
              </>
            ) : null}
          </TabsList>

          <TabsContent value="diagnosis" className="mt-4">
            {item ? (
              <LiveDiagnosisTabContent item={item} primaryUrl={primaryUrl} />
            ) : (
              <QueryState
                query={detailQuery}
                errorFallback="Não foi possível carregar os detalhes do caso."
              >
                {(detail) => <PersistedUrlsTabContent detail={detail} />}
              </QueryState>
            )}
          </TabsContent>

          {resolvedCaseId ? (
            <>
              <TabsContent value="review" className="mt-4">
                <QueryState
                  query={detailQuery}
                  errorFallback="Não foi possível carregar o caso para revisão."
                >
                  {(detail) => (
                    <CannibalizationReviewForm
                      key={`${detail.id}:${detail.lastReviewedAt ?? "none"}`}
                      projectId={projectId}
                      caseId={detail.id}
                      availableUrls={detail.urls.map((u) => u.url)}
                      initialPrimaryUrl={detail.primaryUrl}
                      initialResponsible={detail.responsible}
                      initialSuggestedAction={
                        detail.suggestedAction ?? item?.recommendation ?? null
                      }
                      initialDecision={detail.latestHumanDecision}
                      currentStatus={detail.status}
                      onSaved={() => setActiveTab("history")}
                    />
                  )}
                </QueryState>
              </TabsContent>
              <TabsContent value="impact" className="mt-4">
                <CannibalizationCaseImpactSection
                  projectId={projectId}
                  caseId={resolvedCaseId}
                  onGoToReview={() => setActiveTab("review")}
                />
              </TabsContent>
              <TabsContent value="history" className="mt-4">
                <QueryState
                  query={detailQuery}
                  errorFallback="Não foi possível carregar a evolução do caso."
                >
                  {(detail) => (
                    <CannibalizationCaseEvolutionSection
                      snapshots={detail.snapshots}
                      reviews={detail.reviews}
                    />
                  )}
                </QueryState>
              </TabsContent>
            </>
          ) : null}
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
