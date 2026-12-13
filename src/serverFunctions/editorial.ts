import { createServerFn } from "@tanstack/react-start";
import { EditorialCalendarService } from "@/server/features/editorial/EditorialCalendarService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import {
  getEditorialCalendarInputSchema,
  scheduleTopicInputSchema,
  unscheduleTopicInputSchema,
} from "@/types/schemas/editorial";

// The `projectId` in each validator triggers project authorization; the
// service never authorizes.

export const getEditorialCalendar = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getEditorialCalendarInputSchema)
  .handler(async ({ context }) =>
    EditorialCalendarService.getCalendar(
      context.projectId,
      context.organizationId,
    ),
  );

export const scheduleEditorialTopic = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(scheduleTopicInputSchema)
  .handler(async ({ data, context }) =>
    EditorialCalendarService.scheduleTopic(
      { ...data, projectId: context.projectId },
      context.organizationId,
    ),
  );

export const unscheduleEditorialTopic = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(unscheduleTopicInputSchema)
  .handler(async ({ data, context }) => {
    await EditorialCalendarService.unscheduleTopic(
      context.projectId,
      data.savedKeywordId,
    );
    return { savedKeywordId: data.savedKeywordId };
  });
