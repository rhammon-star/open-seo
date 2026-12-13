import { z } from "zod";

/** Dimensões e métricas expostas ao Looker Studio (relatório de posições). */
export const dimensions = [
  { id: "date", type: "YEAR_MONTH_DAY" },
  { id: "keyword", type: "TEXT" },
  { id: "device", type: "TEXT" },
] as const;

export const metrics = [
  { id: "position", type: "NUMBER", aggregation: "AVG" },
  { id: "clicks", type: "NUMBER", aggregation: "SUM" },
  { id: "impressions", type: "NUMBER", aggregation: "SUM" },
] as const;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use AAAA-MM-DD");

export const requestSchema = z
  .object({
    baseUrl: z.url(),
    projectId: z.string().min(1),
    token: z.string().min(1),
    from: day,
    to: day,
  })
  .refine((v) => v.from <= v.to, { message: "from deve ser <= to" });

export const rowSchema = z.object({
  date: day,
  keyword: z.string(),
  device: z.string(),
  position: z.number().nullable(),
  clicks: z.number(),
  impressions: z.number(),
});

export const responseSchema = z.object({
  projectId: z.string().min(1),
  rows: z.array(rowSchema),
});

export type ReportRequest = z.infer<typeof requestSchema>;
export type ReportRow = z.infer<typeof rowSchema>;
