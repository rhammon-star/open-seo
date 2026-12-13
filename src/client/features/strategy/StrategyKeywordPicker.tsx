import { useMemo, useState } from "react";
import { Badge } from "@/client/components/ui/badge";
import { Checkbox } from "@/client/components/ui/checkbox";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { formatStrategyVolume } from "@/client/features/strategy/strategyEditorState";
import type { StrategyKeywordItem } from "@/types/schemas/strategy";

export function StrategyKeywordPicker({
  allKeywords,
  selectedIds,
  currentGroupName,
  keywordGroupOwner,
  onToggle,
}: {
  allKeywords: StrategyKeywordItem[];
  selectedIds: string[];
  currentGroupName: string;
  keywordGroupOwner: Map<string, string>;
  onToggle: (keywordId: string) => void;
}) {
  const [search, setSearch] = useState("");
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allKeywords;
    return allKeywords.filter((kw) => kw.keyword.toLowerCase().includes(q));
  }, [allKeywords, search]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label>Termos do grupo ({selectedIds.length} selecionados)</Label>
        <Input
          value={search}
          placeholder="Filtrar palavras salvas..."
          className="h-8 max-w-56 text-xs"
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
        {filtered.length === 0 ? (
          <p className="py-3 text-center text-xs text-muted-foreground">
            Nenhuma palavra-chave encontrada.
          </p>
        ) : (
          filtered.map((kw) => {
            const checked = selectedSet.has(kw.id);
            const ownerName = keywordGroupOwner.get(kw.id);
            const isOtherOwner =
              ownerName && ownerName !== currentGroupName && !checked;
            return (
              <label
                key={kw.id}
                className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1 text-xs hover:bg-muted/50"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Checkbox
                    checked={checked}
                    onCheckedChange={() => onToggle(kw.id)}
                  />
                  <span className="truncate font-medium">{kw.keyword}</span>
                  {isOtherOwner ? (
                    <Badge variant="outline" size="sm">
                      Em: {ownerName}
                    </Badge>
                  ) : null}
                </div>
                <span className="shrink-0 text-muted-foreground">
                  Vol. {formatStrategyVolume(kw.searchVolume)} · KD{" "}
                  {kw.keywordDifficulty ?? "-"}
                  {kw.personalDifficulty !== null
                    ? ` · P.${kw.personalDifficulty}`
                    : ""}
                </span>
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}
