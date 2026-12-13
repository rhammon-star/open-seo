import { Ga4ConnectionRepository } from "@/server/features/ga4/repositories/Ga4ConnectionRepository";
import {
  ga4DateInTimeZone,
  inclusiveGa4Days,
  shiftGa4Date,
} from "@/server/features/ga4/services/Ga4Dates";
import {
  Ga4ReportingService,
  resolveGa4DateRange,
} from "@/server/features/ga4/services/Ga4ReportingService";
import {
  GscService,
  isExpectedGrantFailure,
} from "@/server/features/gsc/services/GscService";
import { Ga4ReportError } from "@/server/lib/ga4Errors";
import { GscNotConnectedError } from "@/server/lib/gscErrors";
import {
  aggregateGa4LandingPages,
  aggregateGscQueryPages,
  buildItemRevenue,
} from "@/server/features/opportunities/services/opportunityRevenueModel";
import {
  applySalesDeduplication,
  summarizeOpportunityRevenue,
} from "@/server/features/opportunities/services/opportunityRevenueDeduplication";
import type {
  OpportunityItem,
  OpportunityRevenueSummary,
} from "@/types/schemas/opportunities";

function resolveRevenueDates(
  input: { startDate?: string; endDate?: string },
  timeZone: string,
  now: Date = new Date(),
) {
  if (!input.startDate && !input.endDate) {
    const endDate = shiftGa4Date(ga4DateInTimeZone(now, timeZone), -3);
    return { startDate: shiftGa4Date(endDate, -27), endDate };
  }
  return resolveGa4DateRange(input, timeZone, now).resolvedDateRange;
}

function emptySummary(
  status: OpportunityRevenueSummary["status"],
): OpportunityRevenueSummary {
  return {
    status,
    currencyCode: null,
    periodStart: null,
    periodEnd: null,
    ga4MatchedOpportunities: 0,
    gscMatchedOpportunities: 0,
    deduplicatedCount: 0,
    totalObservedRevenue: null,
    totalEstimatedRevenue: null,
  };
}

export async function enrichOpportunitiesWithRevenue(input: {
  projectId: string;
  items: OpportunityItem[];
  startDate?: string;
  endDate?: string;
  now?: Date;
}): Promise<{
  items: OpportunityItem[];
  revenueSummary: OpportunityRevenueSummary;
  limitations: string[];
}> {
  const limitations: string[] = [];
  const ga4Connection = await Ga4ConnectionRepository.getByProjectId(
    input.projectId,
  );
  if (!ga4Connection) {
    limitations.push(
      "Google Analytics (GA4) não conectado; receita estimada indisponível e priorização SEO mantida.",
    );
    return {
      items: input.items,
      revenueSummary: emptySummary("ga4_not_connected"),
      limitations,
    };
  }

  const dates = resolveRevenueDates(
    input,
    ga4Connection.propertyTimeZone,
    input.now,
  );
  const periodDays = inclusiveGa4Days(dates.startDate, dates.endDate);

  const [ga4Result, gscResult] = await Promise.all([
    Ga4ReportingService.runReport({
      projectId: input.projectId,
      kind: "landing_pages",
      startDate: dates.startDate,
      endDate: dates.endDate,
      limit: 1_000,
      offset: 0,
      channel: "organic_search",
    }).catch((error: unknown) => {
      if (error instanceof Ga4ReportError) return { error };
      throw error;
    }),
    GscService.getConnection(input.projectId).then((conn) =>
      conn
        ? GscService.getPerformance({
            projectId: input.projectId,
            dimensions: ["query", "page"],
            startDate: dates.startDate,
            endDate: dates.endDate,
            rowLimit: 2_500,
            startRow: 0,
            type: "web",
            dataState: "final",
          }).catch((error: unknown) => {
            if (
              error instanceof GscNotConnectedError ||
              isExpectedGrantFailure(error)
            ) {
              return null;
            }
            throw error;
          })
        : null,
    ),
  ]);

  if ("error" in ga4Result) {
    limitations.push(
      "Dados do GA4 indisponíveis no momento; receita estimada ocultada e priorização SEO mantida.",
    );
    return {
      items: input.items,
      revenueSummary: emptySummary("ga4_unavailable"),
      limitations,
    };
  }

  const ga4ByUrl = aggregateGa4LandingPages(ga4Result.rows);
  const hasAnyGa4Revenue = [...ga4ByUrl.values()].some(
    (row) => row.transactions > 0 && row.purchaseRevenue > 0,
  );
  if (!hasAnyGa4Revenue) {
    limitations.push(
      "GA4 conectado sem transações ou receita de e-commerce orgânica no período; priorização SEO mantida.",
    );
    return {
      items: input.items,
      revenueSummary: emptySummary("no_revenue_data"),
      limitations,
    };
  }

  if (!gscResult) {
    limitations.push(
      "Search Console indisponível para o período; cliques incrementais usaram demanda e curva de posição.",
    );
  }
  if (ga4Result.reportMetadata.hasLimitedData) {
    limitations.push(
      "Relatório do GA4 possui amostragem ou limites de privacidade; confiança das estimativas foi reduzida.",
    );
  }

  const currencyCode =
    ga4Result.request.currencyCode || ga4Connection.propertyCurrencyCode;
  const gscByUrl = aggregateGscQueryPages(gscResult?.rows ?? []);

  const withRevenue = input.items.map((item) => ({
    ...item,
    revenue: buildItemRevenue({
      item,
      ga4ByUrl,
      gscByUrl,
      currencyCode,
      periodStart: dates.startDate,
      periodEnd: dates.endDate,
      periodDays,
      hasLimitedData: ga4Result.reportMetadata.hasLimitedData,
    }),
  }));

  const deduped = applySalesDeduplication(withRevenue);
  return {
    items: deduped.items,
    revenueSummary: summarizeOpportunityRevenue({
      items: deduped.items,
      deduplicatedCount: deduped.deduplicatedCount,
      currencyCode,
      periodStart: dates.startDate,
      periodEnd: dates.endDate,
    }),
    limitations,
  };
}
