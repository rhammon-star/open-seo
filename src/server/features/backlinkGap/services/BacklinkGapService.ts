import type { BillingCustomerContext } from "@/server/billing/subscription";
import { BacklinksService } from "@/server/features/backlinks/services/BacklinksService";
import { normalizeBacklinksTarget } from "@/server/lib/dataforseoBacklinksTarget";
import { AppError } from "@/server/lib/errors";
import { buildBacklinkGap } from "@/shared/backlinkGap";
import { buildBacklinkRiskReport } from "@/shared/backlinkRisk";
import {
  BACKLINK_GAP_MAX_RIVALS,
  BACKLINK_GAP_MIN_RIVALS,
  type BacklinkGapInput,
} from "@/types/schemas/backlinkGap";

const SAMPLE_SIZE = 200;

type Site = BacklinkGapInput["own"];

function siteIdentityKey(
  normalized: ReturnType<typeof normalizeBacklinksTarget>,
) {
  return `${normalized.scope}:${normalized.apiTarget}:${normalized.includeSubdomains}:${normalized.path}`;
}

function validateAndDeduplicateSites(own: Site, rivals: Site[]) {
  const ownNormalized = normalizeBacklinksTarget(own.target, {
    scope: own.scope,
  });
  if (ownNormalized.scope === "subfolder") {
    throw new AppError(
      "VALIDATION_ERROR",
      "Domínios de referência não podem ser detalhados por subpasta — use o escopo Domínio, Subdomínios ou URL exata.",
    );
  }

  const ownKey = siteIdentityKey(ownNormalized);
  const seenRivals = new Set<string>();
  const distinctRivals: Array<{
    site: Site;
    normalized: ReturnType<typeof normalizeBacklinksTarget>;
  }> = [];

  for (const rival of rivals) {
    const normalized = normalizeBacklinksTarget(rival.target, {
      scope: rival.scope,
    });
    if (normalized.scope === "subfolder") {
      throw new AppError(
        "VALIDATION_ERROR",
        `O rival "${rival.target}" está em escopo de subpasta; informe apenas o domínio ou uma URL exata.`,
      );
    }
    const key = siteIdentityKey(normalized);
    if (key === ownKey || seenRivals.has(key)) continue;
    seenRivals.add(key);
    distinctRivals.push({ site: rival, normalized });
  }

  if (distinctRivals.length < BACKLINK_GAP_MIN_RIVALS) {
    throw new AppError(
      "VALIDATION_ERROR",
      `Informe pelo menos ${BACKLINK_GAP_MIN_RIVALS} rivais distintos do site do projeto.`,
    );
  }
  if (distinctRivals.length > BACKLINK_GAP_MAX_RIVALS) {
    throw new AppError(
      "VALIDATION_ERROR",
      `Informe no máximo ${BACKLINK_GAP_MAX_RIVALS} rivais por comparação.`,
    );
  }

  return {
    ownEntry: { site: own, normalized: ownNormalized },
    rivalEntries: distinctRivals,
  };
}

/**
 * Lê os domínios de origem do projeto e dos rivais (maiores primeiro, spam
 * incluído para o risco aparecer) e devolve o que só os rivais têm. Só lê.
 */
export const BacklinkGapService = {
  async analyze(
    input: { own: Site; rivals: Site[] },
    billingCustomer: BillingCustomerContext,
  ) {
    // Valida e deduplica antes de disparar qualquer chamada paga ao DataForSEO.
    const { ownEntry, rivalEntries } = validateAndDeduplicateSites(
      input.own,
      input.rivals,
    );

    const fetchSite = async (entry: {
      site: Site;
      normalized: ReturnType<typeof normalizeBacklinksTarget>;
    }) => {
      const page = await BacklinksService.profileReferringDomainsPage(
        {
          target: entry.site.target,
          scope: entry.site.scope,
          page: 1,
          pageSize: SAMPLE_SIZE,
          sortField: "backlinks",
          sortOrder: "desc",
          filters: {},
        },
        billingCustomer,
        { hideSpam: false },
      );
      return {
        target: entry.normalized.displayTarget,
        rows: page.rows,
        totalCount: page.totalCount,
      };
    };

    const [own, ...rivals] = await Promise.all([
      fetchSite(ownEntry),
      ...rivalEntries.map(fetchSite),
    ]);

    const items = buildBacklinkGap({ own, rivals });
    const riskReport = buildBacklinkRiskReport({
      domains: items.map((item) => ({
        domain: item.domain,
        spamScore: item.spamScore,
        backlinks: item.totalBacklinks,
      })),
      links: [],
    });

    return {
      items,
      riskSummary: {
        levelCounts: riskReport.levelCounts,
        healthPercent: riskReport.healthPercent,
        flaggedCount: riskReport.reviewList.length,
      },
      sites: [own, ...rivals].map((site) => ({
        target: site.target,
        sampled: site.rows.length,
        domainsTotal: site.totalCount,
      })),
      sampleSize: SAMPLE_SIZE,
      fetchedAt: new Date().toISOString(),
    };
  },
};
