import { z } from "zod";

export const aiReferralsInputSchema = z.object({
  projectId: z.string().min(1),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});
