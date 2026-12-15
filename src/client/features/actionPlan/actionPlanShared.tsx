import { SafeExternalLink } from "@/client/components/SafeExternalLink";
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/client/components/ui/badge";
import type {
  ActionPlanKind,
  ActionPlanStatus,
} from "@/types/schemas/actionPlan";

export const ACTION_KIND_LABELS: Record<ActionPlanKind, string> = {
  ai_citation: "IA",
  search_ctr: "Busca",
  search_top10: "Busca",
  cannibalization: "Canibalização",
  technical: "Técnico",
};

export const ACTION_STATUS_LABELS: Record<ActionPlanStatus, string> = {
  todo: "A fazer",
  queued: "Na fila",
  in_progress: "Em andamento",
  done: "Feito",
  dismissed: "Descartado",
};

const KIND_VARIANTS = {
  ai_citation: "info",
  search_ctr: "soft",
  search_top10: "soft",
  cannibalization: "warning",
  technical: "secondary",
} as const;

export function ActionKindBadge({ kind }: { kind: ActionPlanKind }) {
  return (
    <Badge variant={KIND_VARIANTS[kind]}>{ACTION_KIND_LABELS[kind]}</Badge>
  );
}

export function ActionTargetLink({ url }: { url: string | null }) {
  if (!url) return <span className="text-muted-foreground">-</span>;
  return (
    <SafeExternalLink
      url={url}
      label={url}
      className="text-primary hover:underline"
    />
  );
}

/** "#12" with a button that copies it, to quote the item to Claude. */
export function ActionNumber({ number }: { number: number }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="inline-flex items-center gap-1 font-mono text-xs">
      #{number}
      <button
        type="button"
        aria-label={`Copiar #${number}`}
        className="text-muted-foreground hover:text-foreground"
        onClick={() => {
          void navigator.clipboard.writeText(`#${number}`).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          });
        }}
      >
        {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
      </button>
    </span>
  );
}
