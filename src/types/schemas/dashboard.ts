import { z } from "zod";

export const dashboardProjectInputSchema = z.object({
  projectId: z.string().min(1),
});

export const dashboardSetupStepSchema = z.enum([
  "competitor",
  "keywords",
  "audit",
  "mcp",
  "team",
  "project",
]);
export type DashboardSetupStep = z.infer<typeof dashboardSetupStepSchema>;
// Steps that complete when the workspace first runs that research, from the
// app or an agent.
export type DashboardResearchStep = Extract<
  DashboardSetupStep,
  "competitor" | "keywords"
>;
export const dashboardStepDismissalSchema = dashboardProjectInputSchema.extend({
  step: dashboardSetupStepSchema,
  dismissed: z.boolean(),
});

const searchOverviewTabSchema = z.enum(["overview", "growth", "countries"]);
export type SearchOverviewTab = z.infer<typeof searchOverviewTabSchema>;

export const dashboardSiteTabSchema = z.enum([
  "overview",
  "growth",
  "countries",
  "keywords",
  "backlinks",
]);
type DashboardSiteTab = z.infer<typeof dashboardSiteTabSchema>;

const searchOverviewSourceSchema = z.enum(["ai", "google"]);
export type SearchOverviewSourceMode = z.infer<
  typeof searchOverviewSourceSchema
>;

const searchOverviewPeriodSchema = z.enum(["1M", "6M", "1A", "2A", "all"]);
export type SearchOverviewPeriod = z.infer<typeof searchOverviewPeriodSchema>;

const searchOverviewGranularitySchema = z.enum(["day", "month"]);
export type SearchOverviewGranularity = z.infer<
  typeof searchOverviewGranularitySchema
>;

const TAB_ALIASES: Record<string, DashboardSiteTab> = {
  overview: "overview",
  visao: "overview",
  "visao-geral": "overview",
  growth: "growth",
  crescimento: "growth",
  countries: "countries",
  paises: "countries",
  comparacao: "countries",
  keywords: "keywords",
  "palavras-chave": "keywords",
  backlinks: "backlinks",
};

const SOURCE_ALIASES: Record<string, SearchOverviewSourceMode> = {
  ai: "ai",
  ia: "ai",
  google: "google",
};

const PERIOD_ALIASES: Record<string, SearchOverviewPeriod> = {
  "1m": "1M",
  "6m": "6M",
  "1a": "1A",
  "2a": "2A",
  all: "all",
  "tempo-total": "all",
  total: "all",
};

const GRANULARITY_ALIASES: Record<string, SearchOverviewGranularity> = {
  day: "day",
  dias: "day",
  month: "month",
  meses: "month",
};

function aliasParam<T extends string>(aliases: Record<string, T>) {
  return (value: unknown) => {
    if (typeof value !== "string") return value;
    const key = value.trim().toLowerCase();
    return aliases[key] ?? value;
  };
}

// TanStack Router parses numeric search values (e.g. ?country=2076) as numbers.
const routerTextSchema = z.preprocess(
  (value) => (typeof value === "number" ? String(value) : value),
  z.string().trim().min(1).max(200),
);

const countryParamSchema = z.preprocess(
  (value) => (typeof value === "number" ? String(value) : value),
  z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[A-Za-z0-9_-]+(,[A-Za-z0-9_-]+)*$/),
);

const optionalRouterText = routerTextSchema.optional().catch(undefined);

export const dashboardSearchSchema = z.object({
  tab: z
    .preprocess(aliasParam(TAB_ALIASES), dashboardSiteTabSchema)
    .optional()
    .catch(undefined),
  source: z
    .preprocess(aliasParam(SOURCE_ALIASES), searchOverviewSourceSchema)
    .optional()
    .catch(undefined),
  period: z
    .preprocess(aliasParam(PERIOD_ALIASES), searchOverviewPeriodSchema)
    .optional()
    .catch(undefined),
  granularity: z
    .preprocess(
      aliasParam(GRANULARITY_ALIASES),
      searchOverviewGranularitySchema,
    )
    .optional()
    .catch(undefined),
  country: countryParamSchema.optional().catch(undefined),
  // Optional email-link query params preserved for #movimentos deep links.
  secao: optionalRouterText,
  periodo: optionalRouterText,
  dispositivo: optionalRouterText,
  aba: optionalRouterText,
  configId: optionalRouterText,
  mercado: optionalRouterText,
  busca: optionalRouterText,
  keyword: optionalRouterText,
  preferencias: optionalRouterText,
  preferences: optionalRouterText,
});

export type DashboardSearch = z.infer<typeof dashboardSearchSchema>;

export function mergeDashboardSearch(
  prev: DashboardSearch,
  patch: Partial<DashboardSearch>,
): DashboardSearch {
  const next: DashboardSearch = { ...prev, ...patch };
  const cleaned: DashboardSearch = {};
  for (const [key, value] of Object.entries(next)) {
    if (value !== undefined) {
      Object.assign(cleaned, { [key]: value });
    }
  }
  return cleaned;
}

export const dashboardBacklinksInputSchema = dashboardProjectInputSchema.extend(
  { kind: z.enum(["new", "lost", "all"]).default("new") },
);
