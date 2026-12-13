import { z } from "zod";
import { EDITORIAL_STATUSES } from "@/shared/editorial";

const projectId = z.string().min(1);

const editorialStatusSchema = z.enum(EDITORIAL_STATUSES);

export const getEditorialCalendarInputSchema = z.object({ projectId });

export const scheduleTopicInputSchema = z.object({
  projectId,
  savedKeywordId: z.string().min(1),
  scheduledDate: z.iso.date(),
  status: editorialStatusSchema,
  assigneeUserId: z.string().min(1).nullable(),
  targetUrl: z
    .url({ protocol: /^https?$/ })
    .max(2048)
    .nullable(),
});

export const unscheduleTopicInputSchema = z.object({
  projectId,
  savedKeywordId: z.string().min(1),
});

export type ScheduleTopicInput = z.infer<typeof scheduleTopicInputSchema>;
