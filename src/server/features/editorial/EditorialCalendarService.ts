import { z } from "zod";
import { EditorialCalendarRepository } from "@/server/features/editorial/EditorialCalendarRepository";
import { AppError } from "@/server/lib/errors";
import {
  EDITORIAL_STATUSES,
  findDuplicates,
  suggestPublishWindow,
  type DuplicateCandidate,
  type EditorialStatus,
  type MonthlyVolume,
} from "@/shared/editorial";
import { jsonCodec } from "@/shared/json";
import type { ScheduleTopicInput } from "@/types/schemas/editorial";

const monthlyCodec = jsonCodec(
  z.array(
    z.object({
      year: z.number().int(),
      month: z.number().int().min(1).max(12),
      searchVolume: z.number().nonnegative(),
    }),
  ),
);

function parseMonthly(payload: string | null): MonthlyVolume[] {
  if (!payload) return [];
  const result = monthlyCodec.safeParse(payload);
  return result.success ? result.data : [];
}

const statusSchema = z.enum(EDITORIAL_STATUSES).catch("planned");

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

async function getCalendar(projectId: string, organizationId: string) {
  const [rows, members] = await Promise.all([
    EditorialCalendarRepository.listTopics(projectId),
    EditorialCalendarRepository.listMembers(organizationId),
  ]);
  const now = today();
  const scheduled: DuplicateCandidate[] = rows
    .filter((row) => row.scheduledDate !== null)
    .map(({ savedKeywordId, keyword, targetUrl }) => ({
      savedKeywordId,
      keyword,
      targetUrl,
    }));

  const topics = rows.map((row) => ({
    savedKeywordId: row.savedKeywordId,
    keyword: row.keyword,
    suggestedWindow: suggestPublishWindow(
      parseMonthly(row.monthlySearches),
      now,
    ),
    item:
      row.scheduledDate === null
        ? null
        : {
            scheduledDate: row.scheduledDate,
            status: statusSchema.parse(row.status) satisfies EditorialStatus,
            assigneeUserId: row.assigneeUserId,
            targetUrl: row.targetUrl,
          },
    duplicateOf: findDuplicates(
      {
        savedKeywordId: row.savedKeywordId,
        keyword: row.keyword,
        targetUrl: row.targetUrl,
      },
      scheduled,
    ).map((dup) => dup.keyword),
  }));
  return { topics, members };
}

/**
 * Places (or moves) a topic on the calendar. Duplicates warn, they don't
 * block: two posts on one theme can be deliberate.
 */
async function scheduleTopic(
  input: ScheduleTopicInput,
  organizationId: string,
) {
  const topic = await EditorialCalendarRepository.findSavedKeyword(
    input.projectId,
    input.savedKeywordId,
  );
  if (!topic) throw new AppError("NOT_FOUND", "Pauta não encontrada");

  if (input.assigneeUserId) {
    const members =
      await EditorialCalendarRepository.listMembers(organizationId);
    if (!members.some((m) => m.userId === input.assigneeUserId)) {
      throw new AppError(
        "VALIDATION_ERROR",
        "O responsável precisa ser membro do projeto",
      );
    }
  }

  await EditorialCalendarRepository.upsertItem({
    id: crypto.randomUUID(),
    projectId: input.projectId,
    savedKeywordId: input.savedKeywordId,
    scheduledDate: input.scheduledDate,
    status: input.status,
    assigneeUserId: input.assigneeUserId,
    targetUrl: input.targetUrl,
  });

  const rows = await EditorialCalendarRepository.listTopics(input.projectId);
  const duplicates = findDuplicates(
    {
      savedKeywordId: topic.id,
      keyword: topic.keyword,
      targetUrl: input.targetUrl,
    },
    rows.filter((row) => row.scheduledDate !== null),
  );
  return { duplicates: duplicates.map((dup) => dup.keyword) };
}

export const EditorialCalendarService = {
  getCalendar,
  scheduleTopic,
  unscheduleTopic: EditorialCalendarRepository.deleteItem,
};
