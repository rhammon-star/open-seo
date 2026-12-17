import { Ga4ConnectionRepository } from "@/server/features/ga4/repositories/Ga4ConnectionRepository";
import { previousPeriod } from "@/server/features/ga4/services/Ga4ReportEnhancements";
import { resolveGa4DateRange } from "@/server/features/ga4/services/Ga4ReportingService";
import {
  AI_SOURCE_REGEX,
  assistantForSource,
} from "@/server/features/aiReferrals/aiAssistants";
import {
  createGa4DataClient,
  type Ga4RunReportRequest,
  type Ga4RunReportResponse,
} from "@/server/lib/ga4Client";
import { Ga4ReportError } from "@/server/lib/ga4Errors";
import { mapGa4ReportError } from "@/server/features/ga4/services/Ga4ReportingService";

const METRICS = [
  "sessions",
  "engagedSessions",
  "keyEvents",
  "transactions",
  "purchaseRevenue",
] as const;

type Totals = Record<(typeof METRICS)[number], number>;
type Range = { startDate: string; endDate: string };

type HealthAlertCode =
  | "no_purchase_event"
  | "key_events_without_transactions"
  | "transactions_without_revenue";

const emptyTotals = (): Totals => ({
  sessions: 0,
  engagedSessions: 0,
  keyEvents: 0,
  transactions: 0,
  purchaseRevenue: 0,
});

function request(
  range: Range,
  opts: {
    dimension?: string;
    metrics?: readonly string[];
    filter?: unknown;
    limit?: number;
  },
): Ga4RunReportRequest {
  return {
    dateRanges: [range],
    dimensions: opts.dimension ? [{ name: opts.dimension }] : [],
    metrics: (opts.metrics ?? METRICS).map((name) => ({ name })),
    dimensionFilter: opts.filter,
    offset: "0",
    limit: String(opts.limit ?? 1000),
    orderBys: [
      { metric: { metricName: opts.metrics?.[0] ?? "sessions" }, desc: true },
    ],
    keepEmptyRows: false,
    returnPropertyQuota: true,
  };
}

const aiFilter = {
  filter: {
    fieldName: "sessionSource",
    stringFilter: { matchType: "PARTIAL_REGEXP", value: AI_SOURCE_REGEX },
  },
};

function toRows(response: Ga4RunReportResponse, metrics: readonly string[]) {
  return (response.rows ?? []).map((row) => {
    const values = Object.fromEntries(
      metrics.map((name, i) => [
        name,
        Number(row.metricValues?.[i]?.value ?? 0) || 0,
      ]),
    );
    return { key: row.dimensionValues?.[0]?.value ?? "", values };
  });
}

function addInto(target: Totals, values: Partial<Totals>) {
  for (const metric of METRICS) target[metric] += values[metric] ?? 0;
}

function groupBy(
  response: Ga4RunReportResponse,
  keyFor: (key: string) => string | null,
) {
  const groups = new Map<string, Totals>();
  for (const { key, values } of toRows(response, METRICS)) {
    const group = keyFor(key);
    if (group == null) continue;
    const totals = groups.get(group) ?? emptyTotals();
    addInto(totals, values);
    groups.set(group, totals);
  }
  const sorted = Array.from(groups, ([name, totals]) => ({ name, ...totals }));
  // oxlint-disable-next-line unicorn/no-array-sort -- toSorted is not in the TS lib target
  return sorted.sort((a, b) => b.sessions - a.sessions);
}

function sumTotals(response: Ga4RunReportResponse): Totals {
  const totals = emptyTotals();
  for (const { values } of toRows(response, METRICS)) addInto(totals, values);
  return totals;
}

function buildHealthAlerts(site: Totals, purchaseEvents: number) {
  const alerts: HealthAlertCode[] = [];
  if (site.keyEvents > 0 && purchaseEvents === 0) {
    alerts.push("no_purchase_event");
  }
  if (site.keyEvents > 0 && site.transactions === 0) {
    alerts.push("key_events_without_transactions");
  }
  if (site.transactions > 0 && site.purchaseRevenue === 0) {
    alerts.push("transactions_without_revenue");
  }
  return alerts;
}

async function getAiReferrals(input: {
  projectId: string;
  startDate?: string;
  endDate?: string;
}) {
  const connection = await Ga4ConnectionRepository.getByProjectId(
    input.projectId,
  );
  if (!connection) {
    throw new Ga4ReportError(
      "ga4_not_connected",
      "Google Analytics is not connected for this project.",
    );
  }
  const { resolvedDateRange } = resolveGa4DateRange(
    input,
    connection.propertyTimeZone,
  );
  const previousRange = previousPeriod(resolvedDateRange);
  const client = createGa4DataClient({
    userId: connection.connectedByUserId,
    ga4AccountId: connection.ga4AccountId,
    propertyId: connection.propertyId,
  });
  const purchaseFilter = {
    filter: {
      fieldName: "eventName",
      stringFilter: { matchType: "EXACT", value: "purchase" },
    },
  };

  try {
    const [bySource, previousBySource, byPage, site, purchase] =
      await Promise.all([
        client.runReport(
          request(resolvedDateRange, {
            dimension: "sessionSource",
            filter: aiFilter,
          }),
        ),
        client.runReport(
          request(previousRange, {
            dimension: "sessionSource",
            filter: aiFilter,
          }),
        ),
        client.runReport(
          request(resolvedDateRange, {
            dimension: "landingPage",
            filter: aiFilter,
            limit: 100,
          }),
        ),
        client.runReport(request(resolvedDateRange, {})),
        client.runReport(
          request(resolvedDateRange, {
            metrics: ["eventCount"],
            filter: purchaseFilter,
          }),
        ),
      ]);

    const assistants = groupBy(bySource, assistantForSource);
    const current = emptyTotals();
    for (const assistant of assistants) addInto(current, assistant);
    const previous = emptyTotals();
    for (const assistant of groupBy(previousBySource, assistantForSource)) {
      addInto(previous, assistant);
    }
    const siteTotals = sumTotals(site);
    const purchaseEvents = toRows(purchase, ["eventCount"]).reduce(
      (sum, row) => sum + (row.values.eventCount ?? 0),
      0,
    );

    return {
      propertyId: connection.propertyId,
      currencyCode: connection.propertyCurrencyCode,
      dateRange: resolvedDateRange,
      previousDateRange: previousRange,
      totals: {
        ...current,
        siteSessions: siteTotals.sessions,
        shareOfSessions:
          siteTotals.sessions > 0 ? current.sessions / siteTotals.sessions : 0,
        previousSessions: previous.sessions,
      },
      assistants,
      landingPages: groupBy(byPage, (page) => page),
      health: {
        keyEvents: siteTotals.keyEvents,
        transactions: siteTotals.transactions,
        purchaseRevenue: siteTotals.purchaseRevenue,
        purchaseEvents,
        alerts: buildHealthAlerts(siteTotals, purchaseEvents),
      },
    };
  } catch (error) {
    mapGa4ReportError(error);
  }
}

export const AiReferralsService = { getAiReferrals };
