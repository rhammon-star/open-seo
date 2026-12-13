import { z } from "zod";
import {
  SEARCH_PERFORMANCE_TABS,
  type SearchPerformanceTab,
  searchPerformanceSearchSchema,
} from "@/types/schemas/search-performance";

export const SEARCH_PERFORMANCE_PAGE_TABS = [
  ...SEARCH_PERFORMANCE_TABS,
  "cannibalization",
  "history",
] as const;

export type SearchPerformancePageTab =
  | SearchPerformanceTab
  | "cannibalization"
  | "history";

export const searchPerformancePageSearchSchema =
  searchPerformanceSearchSchema.extend({
    tab: z.enum(SEARCH_PERFORMANCE_PAGE_TABS).optional().catch(undefined),
  });

export type SearchPerformancePageSearch = z.infer<
  typeof searchPerformancePageSearchSchema
>;
