import { z } from "zod";

export const getAiAuditSchema = z.object({
  projectId: z.string().min(1),
  auditId: z.string().min(1),
});
