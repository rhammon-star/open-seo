import { matchesNonCommercialPath } from "@/shared/nonCommercialPaths";
import { sort } from "remeda";
import { AuditRepository } from "@/server/features/audit/repositories/AuditRepository";
import { CannibalizationService } from "@/server/features/cannibalization/services/CannibalizationService";
import { SearchOpportunityService } from "@/server/features/ga4/services/SearchOpportunityService";
import { Top10ActionsService } from "@/server/features/top10Actions/top10ActionsService";
import { Ga4ReportError } from "@/server/lib/ga4Errors";
import { GscNotConnectedError } from "@/server/lib/gscErrors";
import { getIssueDescriptor } from "@/shared/audit-issues";
import type {
  ActionPlanCandidate,
  ActionPlanKind,
  ActionPlanSourceStatus,
} from "@/types/schemas/actionPlan";

// Each loader turns one existing analysis into action plan candidates and
// never throws: a failure becomes a status and a note for the plan.

const MIN_CTR_IMPRESSIONS = 200;
const MAX_AUDIT_URLS = 10;

/** Typical organic CTR for positions 1-10 (rounded public click-curve studies). */
const EXPECTED_CTR = [
  0.28, 0.15, 0.1, 0.07, 0.05, 0.04, 0.03, 0.025, 0.02, 0.018,
];

const SEVERITY_SCORE = { high: 85, medium: 65, low: 45 } as const;
const AUDIT_SCORE = { critical: 70, warning: 45 } as const;

const pct = (value: number) => `${(value * 100).toFixed(1).replace(".", ",")}%`;
const round1 = (value: number) => Math.round(value * 10) / 10;

export type SourceResult = {
  kinds: ActionPlanKind[];
  status: ActionPlanSourceStatus;
  items: ActionPlanCandidate[];
  notes: string[];
};

function failure(
  kinds: ActionPlanKind[],
  label: string,
  error: unknown,
): SourceResult {
  const notConnected =
    error instanceof GscNotConnectedError ||
    (error instanceof Ga4ReportError && error.code === "ga4_not_connected");
  return {
    kinds,
    status: notConnected ? "not_connected" : "unavailable",
    items: [],
    notes: [
      notConnected
        ? `${label}: conexão ausente; estes itens ficaram de fora.`
        : `${label}: não foi possível consultar agora; estes itens ficaram de fora.`,
    ],
  };
}

/** Top 10 (positions 11-20) and AI citation gaps from the weekly actions. */
export async function fromWeeklyActions(
  projectId: string,
): Promise<SourceResult> {
  const kinds: ActionPlanKind[] = ["search_top10", "ai_citation"];
  try {
    const weekly = await Top10ActionsService.getWeeklyActions({ projectId });
    const items: ActionPlanCandidate[] = [];
    for (const group of weekly.groups)
      for (const action of group.actions) {
        const ai = action.kind === "earn_ai_citation";
        const term = ai ? (action.prompt?.text ?? "") : (action.query ?? "");
        items.push({
          kind: ai ? "ai_citation" : "search_top10",
          identity: term,
          title: ai
            ? `Conquistar citação em IA: ${term}`
            : `Levar ao Top 10: ${term}`,
          action: ai
            ? action.url
              ? "Atualizar a página para responder ao prompt e ser citada no lugar dos concorrentes."
              : "Criar conteúdo que responda ao prompt; hoje só concorrentes são citados."
            : "Reforçar a página (título, conteúdo e links internos) para subir da segunda página ao Top 10.",
          targetUrl: action.url,
          term,
          evidence: action.evidence.join(" · "),
          position: null,
          impressions: null,
          clicks: null,
          ctr: null,
          score: action.priority,
          urls: [],
        });
      }
    return { kinds, status: "ready", items, notes: weekly.notes };
  } catch (error) {
    return failure(kinds, "Ações da semana (Top 10 e IA)", error);
  }
}

/**
 * Pages already on page one with a CTR far below the typical curve, plus a
 * technical item when GA4 records key events but no purchase at all.
 */
export async function fromSearchOpportunities(
  projectId: string,
): Promise<SourceResult> {
  const kinds: ActionPlanKind[] = ["search_ctr"];
  try {
    const result = await SearchOpportunityService.getOpportunities({
      projectId,
      limit: 100,
    });
    const items: ActionPlanCandidate[] = [];
    for (const row of result.rows) {
      const expected = EXPECTED_CTR[Math.round(row.position) - 1];
      if (!expected || row.impressions < MIN_CTR_IMPRESSIONS) continue;
      if (row.ctr >= expected / 2) continue;
      const lost = Math.round(row.impressions * (expected - row.ctr));
      items.push({
        kind: "search_ctr",
        identity: "ctr",
        title: `CTR baixo na posição ${round1(row.position)}`,
        action:
          "Reescrever título e meta descrição com benefício, preço ou frete e o termo principal no início.",
        targetUrl: row.page,
        term: null,
        evidence: `Search Console: posição ${round1(row.position)} · ${row.impressions} impressões · ${row.clicks} cliques · CTR ${pct(row.ctr)} (esperado ~${pct(expected)}) · ~${lost} cliques perdidos`,
        position: round1(row.position),
        impressions: row.impressions,
        clicks: row.clicks,
        ctr: row.ctr,
        score:
          row.score ?? Math.min(100, Math.round(Math.log10(lost + 1) * 30)),
        urls: [],
      });
    }

    const joined = result.rows.filter((row) => row.ga4);
    const keyEvents = joined.reduce(
      (sum, row) => sum + (row.ga4?.keyEvents ?? 0),
      0,
    );
    const transactions = joined.reduce(
      (sum, row) => sum + (row.ga4?.transactions ?? 0),
      0,
    );
    if (keyEvents > 0 && transactions === 0)
      items.push({
        kind: "technical",
        identity: "ga4_purchase_missing",
        title: "Compras não aparecem no GA4",
        action:
          "Conferir se a loja envia o evento purchase (com value e currency) ao GA4; sem ele não dá para medir receita por página.",
        targetUrl: null,
        term: null,
        evidence: `GA4 (páginas orgânicas): ${keyEvents} eventos-chave e 0 transações no período.`,
        position: null,
        impressions: null,
        clicks: null,
        ctr: null,
        score: 90,
        urls: [],
      });
    return { kinds, status: "ready", items, notes: [] };
  } catch (error) {
    return failure(
      kinds,
      "Oportunidades de busca (Search Console + GA4)",
      error,
    );
  }
}

export async function fromCannibalization(project: {
  projectId: string;
  domain: string | null;
  locationCode: number;
  languageCode: string;
}): Promise<SourceResult> {
  const kinds: ActionPlanKind[] = ["cannibalization"];
  try {
    const report = await CannibalizationService.getReport({
      projectId: project.projectId,
      projectMarket: {
        domain: project.domain,
        locationCode: project.locationCode,
        languageCode: project.languageCode,
      },
      device: "all",
      limit: 100,
    });
    const items: ActionPlanCandidate[] = [];
    for (const diag of report.items) {
      if (
        diag.classification !== "probable_conflict" &&
        diag.classification !== "duplication"
      )
        continue;
      const byClicks = sort(
        diag.urls,
        (a, b) => (b.gsc?.clicks ?? 0) - (a.gsc?.clicks ?? 0),
      );
      const winner =
        diag.metrics.rankTrackingLatestUrl ?? byClicks[0]?.url ?? null;
      const rivals = diag.urls.filter((u) => u.url !== winner);
      items.push({
        kind: "cannibalization",
        identity: diag.query,
        title: `${diag.classification === "duplication" ? "Duplicação" : "Canibalização"}: ${diag.query}`,
        action: diag.recommendation,
        targetUrl: winner,
        term: diag.query,
        evidence: `${diag.metrics.urlCount} páginas disputam a consulta${diag.metrics.gscTotalImpressions != null ? ` · ${diag.metrics.gscTotalImpressions} impressões` : ""}${diag.metrics.secondaryUrlShare != null ? ` · ${pct(diag.metrics.secondaryUrlShare)} para a página secundária` : ""}`,
        position: diag.metrics.rankTrackingLatestPosition,
        impressions: diag.metrics.gscTotalImpressions,
        clicks: diag.metrics.gscTotalClicks,
        ctr: null,
        score: SEVERITY_SCORE[diag.severity],
        urls: rivals.map((u) => ({
          url: u.url,
          role: "competing" as const,
          label: u.gsc ? `${u.gsc.clicks} cliques` : null,
        })),
      });
    }
    return {
      kinds,
      // Without Search Console the report still diagnoses from Rank Tracker.
      status: "ready",
      items,
      notes: report.limitations,
    };
  } catch (error) {
    return failure(kinds, "Canibalização", error);
  }
}

/** One item per critical or warning issue type of the latest site audit. */
export async function fromAudit(
  projectId: string,
  prefixes: readonly string[],
): Promise<SourceResult> {
  const kinds: ActionPlanKind[] = ["technical"];
  try {
    const audit = await AuditRepository.getLatestAuditForProject(projectId);
    if (!audit)
      return {
        kinds,
        status: "not_connected",
        items: [],
        notes: [
          "Nenhuma auditoria do site ainda: as correções técnicas da auditoria ficaram de fora.",
        ],
      };
    const issues = await AuditRepository.getIssuesForAudit(audit.id, {});
    const byType = new Map<string, typeof issues>();
    for (const issue of issues) {
      if (
        issue.severity === "info" ||
        (prefixes.length && matchesNonCommercialPath(issue.pageUrl, prefixes))
      )
        continue;
      byType.set(issue.issueType, [
        ...(byType.get(issue.issueType) ?? []),
        issue,
      ]);
    }
    const items: ActionPlanCandidate[] = [];
    for (const [issueType, list] of byType) {
      const descriptor = getIssueDescriptor(issueType);
      const severity =
        list[0]?.severity === "critical" ? "critical" : "warning";
      const urls = [...new Set(list.map((issue) => issue.pageUrl))];
      items.push({
        kind: "technical",
        identity: `audit:${issueType}`,
        title: descriptor?.title ?? issueType,
        action:
          descriptor?.howToFix ??
          "Corrigir o problema apontado pela auditoria.",
        targetUrl: urls.length === 1 ? (urls[0] ?? null) : null,
        term: null,
        evidence: `Auditoria do site: ${urls.length} página(s) afetada(s).`,
        position: null,
        impressions: null,
        clicks: null,
        ctr: null,
        score: Math.min(
          95,
          AUDIT_SCORE[severity] + Math.round(Math.log10(urls.length + 1) * 10),
        ),
        urls: urls.slice(0, MAX_AUDIT_URLS).map((url) => ({
          url,
          role: "affected" as const,
          label: null,
        })),
      });
    }
    return { kinds, status: "ready", items, notes: [] };
  } catch (error) {
    return failure(kinds, "Auditoria do site", error);
  }
}
