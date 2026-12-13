import { BacklinksService } from "@/server/features/backlinks/services/BacklinksService";
import type { BillingCustomerContext } from "@/server/billing/subscription";
import { buildBacklinkRiskReport } from "@/shared/backlinkRisk";
import type { BacklinkRiskInput } from "@/types/schemas/backlinkRisk";

const SAMPLE_SIZE = 200;

/**
 * Consulta explícita que ignora o filtro padrão de spam das listas: busca os
 * domínios e links de maior spam score e monta o relatório de risco. Só lê;
 * nenhuma ação automática é tomada sobre os links.
 */
export const BacklinkRiskService = {
  async analyze(
    input: Pick<BacklinkRiskInput, "target" | "scope">,
    billingCustomer: BillingCustomerContext,
  ) {
    const base = {
      target: input.target,
      scope: input.scope,
      page: 1,
      pageSize: SAMPLE_SIZE,
      sortField: "spamScore" as const,
      sortOrder: "desc" as const,
      filters: {},
    };
    const [domains, links] = await Promise.all([
      BacklinksService.profileReferringDomainsPage(base, billingCustomer, {
        hideSpam: false,
      }),
      BacklinksService.profileBacklinksPage(
        { ...base, mode: "as_is" },
        billingCustomer,
        { hideSpam: false },
      ),
    ]);

    return {
      report: buildBacklinkRiskReport({
        domains: domains.rows,
        links: links.rows,
      }),
      sample: {
        domainsTotal: domains.totalCount,
        linksTotal: links.totalCount,
        sampleSize: SAMPLE_SIZE,
      },
      fetchedAt: new Date().toISOString(),
    };
  },
};
