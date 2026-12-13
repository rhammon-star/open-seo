import { TopicEditor } from "@/client/features/editorial/TopicEditor";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { sort } from "remeda";
import { toast } from "sonner";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { getStandardErrorMessage } from "@/client/lib/error-messages";
import {
  getEditorialCalendar,
  unscheduleEditorialTopic,
} from "@/serverFunctions/editorial";
import { EDITORIAL_STATUS_LABELS } from "@/shared/editorial";

type Calendar = Awaited<ReturnType<typeof getEditorialCalendar>>;
export type Topic = Calendar["topics"][number];
export type Member = Calendar["members"][number];

export const MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];
const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const pad = (n: number) => String(n).padStart(2, "0");
export const todayIso = () => new Date().toISOString().slice(0, 10);
export function formatDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

export function EditorialCalendarPanel({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const [view, setView] = useState<"month" | "list">("month");
  const [cursor, setCursor] = useState(() => {
    const [y, m] = todayIso().split("-").map(Number);
    return { year: y, month: m };
  });
  const [editingId, setEditingId] = useState<string | null>(null);

  const calendarQuery = useQuery({
    queryKey: ["editorialCalendar", projectId],
    queryFn: () => getEditorialCalendar({ data: { projectId } }),
  });
  const topics = useMemo(
    () => calendarQuery.data?.topics ?? [],
    [calendarQuery.data],
  );
  const members = calendarQuery.data?.members ?? [];
  const scheduled = useMemo(
    () =>
      sort(
        topics.filter((t) => t.item),
        (a, b) =>
          (a.item?.scheduledDate ?? "").localeCompare(
            b.item?.scheduledDate ?? "",
          ),
      ),
    [topics],
  );
  const backlog = topics.filter((t) => !t.item);
  const editing = topics.find((t) => t.savedKeywordId === editingId) ?? null;

  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: ["editorialCalendar", projectId],
    });

  const unscheduleMutation = useMutation({
    mutationFn: (savedKeywordId: string) =>
      unscheduleEditorialTopic({ data: { projectId, savedKeywordId } }),
    onSuccess: () => {
      setEditingId(null);
      void invalidate();
    },
    onError: (error) => toast.error(getStandardErrorMessage(error)),
  });

  const monthPrefix = `${cursor.year}-${pad(cursor.month)}`;
  const shiftMonth = (delta: number) =>
    setCursor(({ year, month }) => {
      const index = year * 12 + month - 1 + delta;
      return { year: Math.floor(index / 12), month: (index % 12) + 1 };
    });

  if (calendarQuery.isLoading) {
    return <p className="text-sm text-muted-foreground">Carregando agenda…</p>;
  }
  if (calendarQuery.isError) {
    return (
      <p className="text-sm text-destructive">
        {getStandardErrorMessage(calendarQuery.error)}
      </p>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Mês anterior"
            onClick={() => shiftMonth(-1)}
          >
            <ChevronLeft />
          </Button>
          <h2 className="min-w-40 text-center font-medium capitalize">
            {MONTHS[cursor.month - 1]} de {cursor.year}
          </h2>
          <Button
            variant="outline"
            size="icon-sm"
            aria-label="Próximo mês"
            onClick={() => shiftMonth(1)}
          >
            <ChevronRight />
          </Button>
          <div className="ml-auto flex gap-1">
            <Button
              size="sm"
              variant={view === "month" ? "secondary" : "ghost"}
              onClick={() => setView("month")}
            >
              Mês
            </Button>
            <Button
              size="sm"
              variant={view === "list" ? "secondary" : "ghost"}
              onClick={() => setView("list")}
            >
              Lista
            </Button>
          </div>
        </div>

        {view === "month" ? (
          <MonthGrid
            year={cursor.year}
            month={cursor.month}
            topics={scheduled.filter((t) =>
              t.item?.scheduledDate.startsWith(monthPrefix),
            )}
            onSelect={setEditingId}
          />
        ) : (
          <ScheduledList
            topics={scheduled}
            members={members}
            onSelect={setEditingId}
          />
        )}
      </section>

      <aside className="space-y-4">
        {editing ? (
          <TopicEditor
            key={editing.savedKeywordId}
            projectId={projectId}
            topic={editing}
            members={members}
            onDone={() => {
              setEditingId(null);
              void invalidate();
            }}
            onCancel={() => setEditingId(null)}
            onUnschedule={() =>
              unscheduleMutation.mutate(editing.savedKeywordId)
            }
          />
        ) : null}
        <div className="space-y-2 rounded-md border p-3">
          <h3 className="text-sm font-medium">
            Pautas sem data ({backlog.length})
          </h3>
          {topics.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Salve pautas na aba "Pautas do blog" para agendá-las aqui.
            </p>
          ) : null}
          <ul className="space-y-1">
            {backlog.map((topic) => (
              <li
                key={topic.savedKeywordId}
                className="flex items-center gap-2 text-sm"
              >
                <span className="min-w-0 flex-1 truncate">{topic.keyword}</span>
                {topic.duplicateOf.length > 0 ? (
                  <DuplicateIcon names={topic.duplicateOf} />
                ) : null}
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => setEditingId(topic.savedKeywordId)}
                >
                  Agendar
                </Button>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}

function DuplicateIcon({ names }: { names: string[] }) {
  return (
    <span title={`Possível duplicata de: ${names.join(", ")}`}>
      <AlertTriangle className="size-3.5 text-warning" />
    </span>
  );
}

function MonthGrid({
  year,
  month,
  topics,
  onSelect,
}: {
  year: number;
  month: number;
  topics: Topic[];
  onSelect: (id: string) => void;
}) {
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: days }, (_, i) => i + 1),
  ];
  return (
    <div className="grid grid-cols-7 gap-px overflow-hidden rounded-md border bg-border text-xs">
      {WEEKDAYS.map((day) => (
        <div key={day} className="bg-muted px-2 py-1 font-medium">
          {day}
        </div>
      ))}
      {cells.map((day, index) => {
        const date = day ? `${year}-${pad(month)}-${pad(day)}` : null;
        return (
          <div key={date ?? `blank-${index}`} className="min-h-20 bg-card p-1">
            {day ? (
              <div className="mb-1 text-muted-foreground">{day}</div>
            ) : null}
            {topics
              .filter((t) => t.item?.scheduledDate === date)
              .map((topic) => (
                <button
                  key={topic.savedKeywordId}
                  type="button"
                  onClick={() => onSelect(topic.savedKeywordId)}
                  className="mb-1 flex w-full items-center gap-1 truncate rounded bg-primary/10 px-1 py-0.5 text-left hover:bg-primary/20"
                >
                  {topic.duplicateOf.length > 0 ? (
                    <DuplicateIcon names={topic.duplicateOf} />
                  ) : null}
                  <span className="truncate">{topic.keyword}</span>
                </button>
              ))}
          </div>
        );
      })}
    </div>
  );
}

function ScheduledList({
  topics,
  members,
  onSelect,
}: {
  topics: Topic[];
  members: Member[];
  onSelect: (id: string) => void;
}) {
  if (topics.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">Nenhuma pauta agendada.</p>
    );
  }
  const memberName = (userId: string | null) =>
    members.find((m) => m.userId === userId)?.name ?? "Sem responsável";
  return (
    <ul className="divide-y rounded-md border">
      {topics.map((topic) =>
        topic.item ? (
          <li key={topic.savedKeywordId}>
            <button
              type="button"
              onClick={() => onSelect(topic.savedKeywordId)}
              className="flex w-full flex-wrap items-center gap-3 px-3 py-2 text-left text-sm hover:bg-muted"
            >
              <span className="w-24 tabular-nums text-muted-foreground">
                {formatDate(topic.item.scheduledDate)}
              </span>
              <span className="min-w-0 flex-1 truncate font-medium">
                {topic.keyword}
              </span>
              {topic.duplicateOf.length > 0 ? (
                <DuplicateIcon names={topic.duplicateOf} />
              ) : null}
              <Badge variant="outline">
                {EDITORIAL_STATUS_LABELS[topic.item.status]}
              </Badge>
              <span className="text-xs text-muted-foreground">
                {memberName(topic.item.assigneeUserId)}
              </span>
              {topic.item.targetUrl ? (
                <span className="w-full truncate text-xs text-muted-foreground">
                  {topic.item.targetUrl}
                </span>
              ) : null}
            </button>
          </li>
        ) : null,
      )}
    </ul>
  );
}
