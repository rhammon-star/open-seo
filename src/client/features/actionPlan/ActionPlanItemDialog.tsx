import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import {
  ACTION_STATUS_LABELS,
  ActionKindBadge,
  ActionNumber,
  ActionTargetLink,
} from "@/client/features/actionPlan/actionPlanShared";
import type {
  ActionPlanItem,
  ActionPlanResultDelta,
} from "@/types/schemas/actionPlan";

const ROLE_LABELS = {
  competing: "Concorrente interno",
  cited: "Citado pela IA",
  affected: "Afetada",
} as const;

const num = (v: number | null, digits = 0) =>
  v === null
    ? "-"
    : v.toLocaleString("pt-BR", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      });
const pct = (v: number | null) => (v === null ? "-" : `${num(v * 100, 1)}%`);

/** Full evidence of an item and, once done, its before/after result. */
export function ActionPlanItemDialog({
  item,
  onClose,
}: {
  item: ActionPlanItem | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={item !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-2xl">
        {item && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <ActionNumber number={item.number} />
                <ActionKindBadge kind={item.kind} />
                {item.title}
              </DialogTitle>
              <DialogDescription>
                {ACTION_STATUS_LABELS[item.status]}
                {item.queuedRef ? ` · fila ${item.queuedRef}` : ""}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-3 text-sm">
              <Field label="O que fazer">{item.action}</Field>
              <Field label="Página alvo">
                <ActionTargetLink url={item.targetUrl} />
              </Field>
              <Field label="Evidência">{item.evidence}</Field>
              <Field label="Métricas">
                posição {num(item.position, 1)} · {num(item.impressions)}{" "}
                impressões · {num(item.clicks)} cliques · CTR {pct(item.ctr)}
              </Field>
              {item.urls.length > 0 && (
                <Field label="URLs relacionadas">
                  <ul className="space-y-0.5 text-xs">
                    {item.urls.map((u) => (
                      <li key={`${u.role}-${u.url}`}>
                        <span className="text-muted-foreground">
                          {ROLE_LABELS[u.role]}:{" "}
                        </span>
                        <ActionTargetLink url={u.url} />
                        {u.label ? ` (${u.label})` : ""}
                      </li>
                    ))}
                  </ul>
                </Field>
              )}
              {item.status === "done" && (
                <Field label="Resultado">
                  <ResultDelta delta={item.resultDelta} />
                </Field>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className="break-words">{children}</div>
    </div>
  );
}

function ResultDelta({ delta }: { delta: ActionPlanResultDelta | null }) {
  if (!delta) {
    return (
      <span className="text-muted-foreground">
        Aguardando 14 dias para medir o resultado.
      </span>
    );
  }
  return (
    <ul className="text-xs">
      <li>
        Posição: {num(delta.position.before, 1)} → {num(delta.position.now, 1)}
      </li>
      <li>
        CTR: {pct(delta.ctr.before)} → {pct(delta.ctr.now)}
      </li>
      <li>
        Cliques: {num(delta.clicks.before)} → {num(delta.clicks.now)}
      </li>
    </ul>
  );
}
