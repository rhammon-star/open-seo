import { useMutation } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import {
  formatDate,
  MONTHS,
  todayIso,
  type Member,
  type Topic,
} from "@/client/features/editorial/EditorialCalendarPanel";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import { scheduleEditorialTopic } from "@/serverFunctions/editorial";
import {
  EDITORIAL_STATUS_LABELS,
  EDITORIAL_STATUSES,
  type EditorialStatus,
} from "@/shared/editorial";

export function TopicEditor({
  projectId,
  topic,
  members,
  onDone,
  onCancel,
  onUnschedule,
}: {
  projectId: string;
  topic: Topic;
  members: Member[];
  onDone: () => void;
  onCancel: () => void;
  onUnschedule: () => void;
}) {
  const suggestion = topic.suggestedWindow;
  const [date, setDate] = useState(
    topic.item?.scheduledDate ?? suggestion?.date ?? todayIso(),
  );
  const [status, setStatus] = useState<EditorialStatus>(
    topic.item?.status ?? "planned",
  );
  const [assignee, setAssignee] = useState(topic.item?.assigneeUserId ?? "");
  const [targetUrl, setTargetUrl] = useState(topic.item?.targetUrl ?? "");

  const saveMutation = useMutation({
    mutationFn: () =>
      scheduleEditorialTopic({
        data: {
          projectId,
          savedKeywordId: topic.savedKeywordId,
          scheduledDate: date,
          status,
          assigneeUserId: assignee || null,
          targetUrl: targetUrl.trim() || null,
        },
      }),
    onSuccess: (result) => {
      if (result.duplicates.length > 0) {
        toast.warning(
          `Pauta agendada, mas parece duplicar: ${result.duplicates.join(", ")}`,
        );
      } else {
        toast.success("Pauta agendada");
      }
      onDone();
    },
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });

  const selectClass = "h-9 w-full rounded-md border bg-background px-2 text-sm";

  return (
    <form
      className="space-y-3 rounded-md border p-3"
      onSubmit={(event) => {
        event.preventDefault();
        saveMutation.mutate();
      }}
    >
      <h3 className="text-sm font-medium">{topic.keyword}</h3>
      {topic.duplicateOf.length > 0 ? (
        <p className="flex items-center gap-1 text-xs text-warning">
          <AlertTriangle className="size-3.5" />
          Possível duplicata de: {topic.duplicateOf.join(", ")}
        </p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        {suggestion
          ? `Janela sugerida: ${formatDate(suggestion.date)} (pico de buscas em ${MONTHS[suggestion.peakMonth - 1]}).`
          : "Sem dados de sazonalidade: escolha a data livremente."}
      </p>
      <label className="block space-y-1 text-xs">
        <span>Data</span>
        <Input
          type="date"
          required
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      <label className="block space-y-1 text-xs">
        <span>Status</span>
        <select
          className={selectClass}
          value={status}
          onChange={(e) =>
            setStatus(
              EDITORIAL_STATUSES.find((s) => s === e.target.value) ?? "planned",
            )
          }
        >
          {EDITORIAL_STATUSES.map((s) => (
            <option key={s} value={s}>
              {EDITORIAL_STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1 text-xs">
        <span>Responsável</span>
        <select
          className={selectClass}
          value={assignee}
          onChange={(e) => setAssignee(e.target.value)}
        >
          <option value="">Sem responsável</option>
          {members.map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.name || m.email}
            </option>
          ))}
        </select>
      </label>
      <label className="block space-y-1 text-xs">
        <span>URL prevista</span>
        <Input
          type="url"
          placeholder="https://..."
          value={targetUrl}
          onChange={(e) => setTargetUrl(e.target.value)}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={saveMutation.isPending}>
          {topic.item ? "Salvar / mover" : "Agendar"}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
        {topic.item ? (
          <Button
            type="button"
            size="sm"
            variant="destructive"
            onClick={onUnschedule}
          >
            Tirar da agenda
          </Button>
        ) : null}
      </div>
    </form>
  );
}
