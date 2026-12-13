import { createServerFn } from "@tanstack/react-start";
import { AiAuditService } from "@/server/features/aiAudit/AiAuditService";
import { requireProjectContext } from "@/serverFunctions/middleware";
import { getAiAuditSchema } from "@/types/schemas/aiAudit";

export const getAiAudit = createServerFn({ method: "POST" })
  .middleware(requireProjectContext)
  .validator(getAiAuditSchema)
  .handler(async ({ data, context }) => {
    return AiAuditService.getAiAudit(data.auditId, context.projectId);
  });
