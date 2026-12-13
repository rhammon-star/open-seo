import { z } from "zod";

export const rankingMovementsInputSchema = z.object({
  projectId: z.string().uuid(),
  configId: z.string().min(1).max(100),
  device: z.enum(["desktop", "mobile"]),
  period: z.enum(["daily", "weekly"]),
  keyword: z.string().trim().min(1).max(500).optional(),
});

export type RankingMovementsInput = z.infer<typeof rankingMovementsInputSchema>;
