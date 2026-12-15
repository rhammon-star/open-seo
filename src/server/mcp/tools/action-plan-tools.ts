import { z } from "zod";
import { ActionPlanService } from "@/server/features/actionPlan/actionPlanService";
import { buildProjectMeta } from "@/server/mcp/context";
import { mcpResponse } from "@/server/mcp/formatters";
import {
  looseObjectOutputSchema,
  optionalMetaOutputSchema,
} from "@/server/mcp/output-schemas";
import { withMcpProjectAuth } from "@/server/mcp/project-auth";
import { projectIdSchema } from "@/server/mcp/schemas";
import {
  ACTION_PLAN_KINDS,
  ACTION_PLAN_STATUSES,
  actionPlanSetStatusBaseSchema,
  type ActionPlanItem,
} from "@/types/schemas/actionPlan";

// Rows stay loose objects: clients cache this schema across deployments and
// the full detail is in the rendered text and structuredContent.
const itemsOutputSchema = z.array(looseObjectOutputSchema);

const listInputSchema = {
  projectId: projectIdSchema,
  kind: z.enum(ACTION_PLAN_KINDS).optional(),
  status: z
    .array(z.enum(ACTION_PLAN_STATUSES))
    .max(ACTION_PLAN_STATUSES.length)
    .optional()
    .describe("Only items in these statuses. Omit for every status."),
  limit: z.number().int().min(1).max(100).default(50),
  cursor: z
    .number()
    .int()
    .min(0)
    .default(0)
    .describe("nextCursor from the previous page; 0 for the first page."),
  refresh: z
    .boolean()
    .default(false)
    .describe(
      "Recompute the plan from the latest Search Console, AI visibility, cannibalization and audit data before listing. Uses no credits.",
    ),
} as const;

const setStatusInputSchema = {
  projectId: projectIdSchema,
  itemIds: actionPlanSetStatusBaseSchema.shape.itemIds.describe(
    "Action plan item IDs from list_action_plan (1-50). Pass itemIds, numbers or both.",
  ),
  numbers: actionPlanSetStatusBaseSchema.shape.numbers.describe(
    "Item numbers (the #N shown in list_action_plan and the app), 1-50. Use when the user says 'put #12 in the queue'.",
  ),
  status: actionPlanSetStatusBaseSchema.shape.status,
  queuedRef: actionPlanSetStatusBaseSchema.shape.queuedRef.describe(
    "Reference of the task created for these items (for example the task ID), when status is queued.",
  ),
} as const;

const planPath = (projectId: string) => `/p/${projectId}/plano`;

function formatItem(item: ActionPlanItem) {
  const ref = item.queuedRef ? ` ref:${item.queuedRef}` : "";
  return `- #${item.number} ${item.id} [${item.kind}] ${item.status}${ref} score ${item.score}: ${item.title}${item.targetUrl ? ` (${item.targetUrl})` : ""}\n  Action: ${item.action}\n  Evidence: ${item.evidence}`;
}

export const listActionPlanTool = {
  name: "list_action_plan",
  config: {
    title: "List action plan",
    description:
      "Lists the project's unified SEO and AI action plan: prioritized items from Search Console opportunities, AI citation gaps, cannibalization and technical audit issues, each with number (the short #N the user can quote), id, kind, targetUrl, action, evidence, score, status, queuedRef and resultDelta (before/after measurement for items done at least 14 days ago). This is the starting point for planning SEO and AI work: read it first, pick items with the user, then record them with set_action_plan_status. Pass refresh=true to recompute the plan first. Uses no credits.",
    inputSchema: listInputSchema,
    outputSchema: z
      .object({
        items: itemsOutputSchema,
        totalCount: z.number(),
        nextCursor: z.number().nullable(),
        counts: looseObjectOutputSchema,
        refresh: looseObjectOutputSchema.nullable(),
        ...optionalMetaOutputSchema,
      })
      .passthrough(),
    annotations: {
      // refresh=true writes plan rows, so the tool is not read-only.
      readOnlyHint: false,
      openWorldHint: false,
      destructiveHint: false,
    },
  },
  handler: withMcpProjectAuth(
    async (args: z.infer<z.ZodObject<typeof listInputSchema>>, context) => {
      const refresh = args.refresh
        ? await ActionPlanService.refreshActionPlan({
            projectId: args.projectId,
            domain: context.project.domain,
            locationCode: context.project.locationCode,
            languageCode: context.project.languageCode,
          })
        : null;
      const list = await ActionPlanService.listActionPlan({
        projectId: args.projectId,
        kind: args.kind,
        status: args.status,
        limit: args.limit,
        cursor: args.cursor,
      });
      const header = `Action plan: ${list.items.length} of ${list.totalCount} items.${list.nextCursor === null ? "" : ` Next cursor ${list.nextCursor}.`}${refresh?.notes.length ? ` Refresh notes: ${refresh.notes.join("; ")}` : ""}`;
      return mcpResponse({
        text: [header, ...list.items.map(formatItem)].join("\n"),
        meta: buildProjectMeta(
          context,
          args.projectId,
          planPath(args.projectId),
        ),
        structuredContent: { ...list, refresh },
      });
    },
  ),
};

export const setActionPlanStatusTool = {
  name: "set_action_plan_status",
  config: {
    title: "Set action plan status",
    description:
      "Changes the status of action plan items (todo, queued, in_progress, done, dismissed). Use queued with queuedRef set to the created task's ID after sending items to a task queue, and done once the work shipped. Identify items by itemIds or by numbers (#N) from list_action_plan. Uses no credits. Returns the updated items.",
    inputSchema: setStatusInputSchema,
    outputSchema: z
      .object({
        items: itemsOutputSchema,
        updated: z.number(),
        ...optionalMetaOutputSchema,
      })
      .passthrough(),
    annotations: {
      readOnlyHint: false,
      openWorldHint: false,
      destructiveHint: false,
      idempotentHint: true,
    },
  },
  handler: withMcpProjectAuth(
    async (
      args: z.infer<z.ZodObject<typeof setStatusInputSchema>>,
      context,
    ) => {
      if (!args.itemIds?.length && !args.numbers?.length)
        throw new Error("Provide itemIds or numbers.");
      const result = await ActionPlanService.setActionPlanItemStatus({
        projectId: args.projectId,
        itemIds: args.itemIds,
        numbers: args.numbers,
        status: args.status,
        queuedRef: args.queuedRef,
      });
      return mcpResponse({
        text: [
          `Set ${result.updated} of ${(args.itemIds?.length ?? 0) + (args.numbers?.length ?? 0)} item(s) to ${args.status}.`,
          ...result.items.map(formatItem),
        ].join("\n"),
        meta: buildProjectMeta(
          context,
          args.projectId,
          planPath(args.projectId),
        ),
        structuredContent: result,
      });
    },
  ),
};
