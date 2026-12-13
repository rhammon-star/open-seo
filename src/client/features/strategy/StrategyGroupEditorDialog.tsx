import { useMemo, useState } from "react";
import { AlertTriangle, Sparkles } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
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
import { StrategyKeywordPicker } from "@/client/features/strategy/StrategyKeywordPicker";
import {
  previewDraftConflicts,
  type StrategyGroupDraft,
} from "@/client/features/strategy/strategyEditorState";
import {
  buildProposedTargetUrl,
  STRATEGY_INTENT_LABELS,
  STRATEGY_PAGE_TYPE_LABELS,
  STRATEGY_STATUS_LABELS,
  STRATEGY_TARGET_TYPE_LABELS,
} from "@/shared/strategy";
import {
  STRATEGY_GROUP_STATUSES,
  STRATEGY_INTENTS,
  STRATEGY_PAGE_TYPES,
  STRATEGY_TARGET_TYPES,
  type StrategyCannibalizationSignal,
  type StrategyExistingUrlOption,
  type StrategyGroupItem,
  type StrategyGroupStatus,
  type StrategyIntent,
  type StrategyKeywordItem,
  type StrategyPageType,
  type StrategyTargetType,
} from "@/types/schemas/strategy";

const INTENT_OPTIONS = STRATEGY_INTENTS.map((value) => ({
  value,
  label: STRATEGY_INTENT_LABELS[value],
}));
const PAGE_TYPE_OPTIONS = STRATEGY_PAGE_TYPES.map((value) => ({
  value,
  label: STRATEGY_PAGE_TYPE_LABELS[value],
}));
const STATUS_OPTIONS = STRATEGY_GROUP_STATUSES.map((value) => ({
  value,
  label: STRATEGY_STATUS_LABELS[value],
}));
const TARGET_TYPE_OPTIONS = STRATEGY_TARGET_TYPES.map((value) => ({
  value,
  label: STRATEGY_TARGET_TYPE_LABELS[value],
}));

const isIntent = (v: string): v is StrategyIntent =>
  (STRATEGY_INTENTS as readonly string[]).includes(v);
const isPageType = (v: string): v is StrategyPageType =>
  (STRATEGY_PAGE_TYPES as readonly string[]).includes(v);
const isStatus = (v: string): v is StrategyGroupStatus =>
  (STRATEGY_GROUP_STATUSES as readonly string[]).includes(v);
const isTargetType = (v: string): v is StrategyTargetType =>
  (STRATEGY_TARGET_TYPES as readonly string[]).includes(v);

export function StrategyGroupEditorDialog({
  initialDraft,
  projectDomain,
  allKeywords,
  keywordGroupOwner,
  existingUrls,
  savedGroups,
  cannibalizationSignals,
  isPending,
  onClose,
  onSave,
}: {
  initialDraft: StrategyGroupDraft;
  projectDomain: string | null;
  allKeywords: StrategyKeywordItem[];
  keywordGroupOwner: Map<string, string>;
  existingUrls: StrategyExistingUrlOption[];
  savedGroups: StrategyGroupItem[];
  cannibalizationSignals: StrategyCannibalizationSignal[];
  isPending: boolean;
  onClose: () => void;
  onSave: (draft: StrategyGroupDraft) => void;
}) {
  const [draft, setDraft] = useState<StrategyGroupDraft>(initialDraft);

  const allKeywordsById = useMemo(
    () => new Map(allKeywords.map((kw) => [kw.id, kw])),
    [allKeywords],
  );
  const liveConflicts = useMemo(
    () =>
      previewDraftConflicts({
        draft,
        savedGroups,
        cannibalizationSignals,
        projectDomain,
        allKeywordsById,
      }),
    [draft, savedGroups, cannibalizationSignals, projectDomain, allKeywordsById],
  );
  const existingUrlItems = useMemo(
    () => existingUrls.map((item) => ({ value: item.url, label: item.label })),
    [existingUrls],
  );

  const toggleKeyword = (id: string) => {
    setDraft((prev) => {
      const nextIds = prev.keywordIds.includes(id)
        ? prev.keywordIds.filter((item) => item !== id)
        : [...prev.keywordIds, id];
      const nextPrimary =
        prev.primaryKeywordId && nextIds.includes(prev.primaryKeywordId)
          ? prev.primaryKeywordId
          : (nextIds[0] ?? null);
      return { ...prev, keywordIds: nextIds, primaryKeywordId: nextPrimary };
    });
  };

  const handleSuggestUrl = () => {
    const primaryText =
      (draft.primaryKeywordId
        ? allKeywordsById.get(draft.primaryKeywordId)?.keyword
        : null) ?? draft.name;
    if (!primaryText.trim()) return;
    setDraft((prev) => ({
      ...prev,
      targetType: "proposed",
      targetUrl: buildProposedTargetUrl({
        domain: projectDomain,
        pageType: prev.pageType,
        primaryKeyword: primaryText,
      }),
    }));
  };

  const missingUrl =
    draft.targetType !== "unassigned" && draft.targetUrl.trim().length === 0;
  const canSubmit = draft.name.trim().length > 0 && !missingUrl && !isPending;

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {draft.groupId
              ? "Editar grupo de página"
              : "Revisar e salvar grupo de página"}
          </DialogTitle>
          <DialogDescription>
            Associe os termos à intenção, tipo de página e URL existente ou
            proposta. O mapeamento fica salvo neste projeto.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="strategy-group-name">Nome do grupo / página</Label>
              <Input
                id="strategy-group-name"
                value={draft.name}
                placeholder="Ex.: Jaleco feminino acinturado"
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, name: e.target.value }))
                }
              />
            </div>

            <FieldSelect
              label="Intenção"
              value={draft.intent}
              items={INTENT_OPTIONS}
              onChange={(v) =>
                isIntent(v) && setDraft((prev) => ({ ...prev, intent: v }))
              }
            />
            <FieldSelect
              label="Tipo de página"
              value={draft.pageType}
              items={PAGE_TYPE_OPTIONS}
              onChange={(v) =>
                isPageType(v) && setDraft((prev) => ({ ...prev, pageType: v }))
              }
            />
            <FieldSelect
              label="Tipo de destino"
              value={draft.targetType}
              items={TARGET_TYPE_OPTIONS}
              onChange={(v) =>
                isTargetType(v) &&
                setDraft((prev) => ({ ...prev, targetType: v }))
              }
            />
            <FieldSelect
              label="Status"
              value={draft.status}
              items={STATUS_OPTIONS}
              onChange={(v) =>
                isStatus(v) && setDraft((prev) => ({ ...prev, status: v }))
              }
            />
          </div>

          {draft.targetType !== "unassigned" ? (
            <div className="space-y-2 rounded-lg border border-border p-3">
              {draft.targetType === "existing" && existingUrls.length > 0 ? (
                <div className="space-y-1.5">
                  <Label>Selecionar página existente do projeto</Label>
                  <Select
                    items={existingUrlItems}
                    value={
                      existingUrls.some((u) => u.url === draft.targetUrl)
                        ? draft.targetUrl
                        : null
                    }
                    onValueChange={(value) => {
                      if (value) {
                        setDraft((prev) => ({ ...prev, targetUrl: value }));
                      }
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Escolha uma página existente..." />
                    </SelectTrigger>
                    <SelectContent>
                      {existingUrls.map((opt) => (
                        <SelectItem key={opt.normalizedUrl} value={opt.url}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="strategy-target-url">
                    {draft.targetType === "existing"
                      ? "URL existente"
                      : "URL proposta"}
                  </Label>
                  {draft.targetType === "proposed" ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={handleSuggestUrl}
                    >
                      <Sparkles className="size-3" />
                      Gerar URL sugerida
                    </Button>
                  ) : null}
                </div>
                <Input
                  id="strategy-target-url"
                  value={draft.targetUrl}
                  placeholder={
                    projectDomain
                      ? `https://${projectDomain}/categorias/exemplo`
                      : "/categorias/exemplo"
                  }
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, targetUrl: e.target.value }))
                  }
                />
                {missingUrl ? (
                  <p className="text-xs text-destructive">
                    Informe a URL de destino ou selecione &ldquo;Sem destino&rdquo;.
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          {liveConflicts.length > 0 ? (
            <div className="space-y-1.5">
              {liveConflicts.map((conflict, idx) => (
                <div
                  key={`${conflict.type}-${idx}`}
                  className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                >
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <span>{conflict.message}</span>
                </div>
              ))}
            </div>
          ) : null}

          <StrategyKeywordPicker
            allKeywords={allKeywords}
            selectedIds={draft.keywordIds}
            currentGroupName={draft.name}
            keywordGroupOwner={keywordGroupOwner}
            onToggle={toggleKeyword}
          />

          <div className="space-y-1.5">
            <Label htmlFor="strategy-group-notes">Observações / briefing</Label>
            <Textarea
              id="strategy-group-notes"
              rows={2}
              value={draft.notes}
              placeholder="Ângulo editorial, páginas para linkar ou observações de consolidação..."
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, notes: e.target.value }))
              }
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isPending}>
            Cancelar
          </Button>
          <Button disabled={!canSubmit} onClick={() => onSave(draft)}>
            {isPending ? "Salvando..." : "Salvar mapeamento"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FieldSelect({
  label,
  value,
  items,
  onChange,
}: {
  label: string;
  value: string;
  items: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Select
        items={items}
        value={value}
        onValueChange={(next) => {
          if (next) onChange(next);
        }}
      >
        <SelectTrigger className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
