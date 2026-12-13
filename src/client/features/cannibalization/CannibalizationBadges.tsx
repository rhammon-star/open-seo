import { Badge } from "@/client/components/ui/badge";
import {
  CLASSIFICATION_LABELS,
  CONFIDENCE_LABELS,
  PAGE_ROLE_LABELS,
  SEVERITY_LABELS,
} from "@/shared/cannibalization";
import type {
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

export function PageRoleBadge({ role }: { role: CannibalizationPageRole }) {
  return (
    <Badge variant="secondary" size="sm">
      {PAGE_ROLE_LABELS[role]}
    </Badge>
  );
}
