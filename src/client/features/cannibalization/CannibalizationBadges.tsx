import { Badge } from "@/client/components/ui/badge";
import {
  CASE_STATUS_LABELS,
  CASE_TREND_LABELS,
  CLASSIFICATION_LABELS,
  CONFIDENCE_LABELS,
  IMPACT_OUTCOME_LABELS,
  PAGE_ROLE_LABELS,
  SEVERITY_LABELS,
  type CannibalizationImpactOutcome,
} from "@/shared/cannibalization";
import type {
  CannibalizationCaseStatus,
  CannibalizationCaseTrend,
  CannibalizationClassification,
  CannibalizationConfidenceLevel,
  CannibalizationPageRole,
  CannibalizationSeverity,
} from "@/types/schemas/cannibalization";

const CLASSIFICATION_VARIANTS: Record<
  CannibalizationClassification,
  "destructive" | "warning" | "success" | "secondary"
> = {
  probable_conflict: "destructive",
  duplication: "warning",
  legitimate_variant: "success",
  inconclusive: "secondary",
};

const CONFIDENCE_VARIANTS: Record<
  CannibalizationConfidenceLevel,
  "info" | "warning" | "outline"
> = {
  high: "info",
  medium: "warning",
  low: "outline",
};

const SEVERITY_VARIANTS: Record<
  CannibalizationSeverity,
  "destructive" | "warning" | "secondary"
> = {
  high: "destructive",
  medium: "warning",
  low: "secondary",
};

export function SeverityBadge({
  severity,
}: {
  severity: CannibalizationSeverity;
}) {
  return (
    <Badge variant={SEVERITY_VARIANTS[severity]} size="sm">
      Gravidade {SEVERITY_LABELS[severity].toLowerCase()}
    </Badge>
  );
}

export function ClassificationBadge({
  classification,
}: {
  classification: CannibalizationClassification;
}) {
  return (
    <Badge variant={CLASSIFICATION_VARIANTS[classification]}>
      {CLASSIFICATION_LABELS[classification]}
    </Badge>
  );
}

export function ConfidenceBadge({
  level,
  score,
}: {
  level: CannibalizationConfidenceLevel;
  score: number;
}) {
  return (
    <Badge variant={CONFIDENCE_VARIANTS[level]}>
      Confiança {CONFIDENCE_LABELS[level].toLowerCase()} ({score}%)
    </Badge>
  );
}

export function HypothesisBadge() {
  return <Badge variant="outline">Hipótese (sem GSC)</Badge>;
}

const CASE_STATUS_VARIANTS: Record<
  CannibalizationCaseStatus,
  "destructive" | "warning" | "info" | "success" | "secondary" | "outline"
> = {
  reopened: "destructive",
  open: "warning",
  in_progress: "info",
  monitoring: "outline",
  resolved: "success",
  ignored: "secondary",
};

const CASE_TREND_VARIANTS: Record<
  CannibalizationCaseTrend,
  "destructive" | "warning" | "success" | "secondary" | "outline"
> = {
  reopened: "destructive",
  worsened: "warning",
  improved: "success",
  stable: "secondary",
  new: "outline",
};

export function CaseStatusBadge({
  status,
  reopenedCount = 0,
}: {
  status: CannibalizationCaseStatus;
  reopenedCount?: number;
}) {
  const label =
    status === "reopened" && reopenedCount > 0
      ? `${CASE_STATUS_LABELS[status]} (${reopenedCount}×)`
      : CASE_STATUS_LABELS[status];
  return (
    <Badge variant={CASE_STATUS_VARIANTS[status]} size="sm">
      {label}
    </Badge>
  );
}

export function CaseTrendBadge({ trend }: { trend: CannibalizationCaseTrend }) {
  return (
    <Badge variant={CASE_TREND_VARIANTS[trend]} size="sm">
      {CASE_TREND_LABELS[trend]}
    </Badge>
  );
}

export function PageRoleBadge({ role }: { role: CannibalizationPageRole }) {
  return (
    <Badge variant="secondary" size="sm">
      {PAGE_ROLE_LABELS[role]}
    </Badge>
  );
}

const IMPACT_OUTCOME_VARIANTS: Record<
  CannibalizationImpactOutcome,
  "success" | "destructive" | "outline"
> = {
  resolved: "success",
  persistent: "destructive",
  insufficient_data: "outline",
};

export function ImpactOutcomeBadge({
  outcome,
}: {
  outcome: CannibalizationImpactOutcome;
}) {
  return (
    <Badge variant={IMPACT_OUTCOME_VARIANTS[outcome]} size="sm">
      {IMPACT_OUTCOME_LABELS[outcome]}
    </Badge>
  );
}
