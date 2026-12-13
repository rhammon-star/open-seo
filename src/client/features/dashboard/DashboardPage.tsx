import { Fragment } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Link2, Settings } from "lucide-react";
import { sort } from "remeda";
import { EmptyState } from "@/client/components/EmptyState";
import { QueryError } from "@/client/components/QueryState";
import { Button } from "@/client/components/ui/button";
import { Skeleton } from "@/client/components/ui/skeleton";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/client/components/ui/tabs";
import {
  AuditHealthCard,
  GscCard,
} from "@/client/features/dashboard/DashboardCards";
import { Ga4Card } from "@/client/features/dashboard/Ga4Card";
import { WorkspaceMergeBanner } from "@/client/features/dashboard/WorkspaceMergeBanner";
import { OpportunitiesPanel } from "@/client/features/opportunities/OpportunitiesPanel";
import { SeoGeoPanel } from "@/client/features/opportunities/SeoGeoPanel";
import { SearchOverview } from "@/client/features/searchOverview/SearchOverview";
import { usesBetterAuthClient } from "@/lib/auth-mode";
import {
  getDashboardActivation,
  getDashboardOverview,
} from "@/serverFunctions/dashboard";
import {
  dashboardSiteTabSchema,
  type DashboardSearch,
} from "@/types/schemas/dashboard";
import {
  DashboardAgentCard,
  DashboardAgentPromptCard,
} from "./DashboardAgentCard";
import { DashboardBacklinks } from "./DashboardBacklinks";
import { DashboardKeywords } from "./DashboardKeywords";
import { DashboardLinkActivity } from "./DashboardLinkActivity";
import { DashboardNewQueries } from "./DashboardNewQueries";
import { DashboardOnboarding } from "./DashboardOnboarding";

const DASHBOARD_TABS = [
  ["overview", "Visão geral"],
  ["growth", "Crescimento"],
  ["countries", "Comparação por país"],
  ["keywords", "Palavras-chave"],
  ["backlinks", "Backlinks"],
] as const;

export function DashboardPage({
  projectId,
  search = {},
  onSearchChange,
}: {
  projectId: string;
  search?: DashboardSearch;
  onSearchChange: (patch: Partial<DashboardSearch>) => void;
}) {
  const tab = search.tab ?? "overview";
  const source = search.source ?? "ai";
  const period = search.period ?? "1A";
  const granularity = search.granularity ?? "day";

  const activationQuery = useQuery({
    queryKey: ["dashboardActivation", projectId],
    queryFn: () => getDashboardActivation({ data: { projectId } }),
    // Setup steps complete from research pages and agents, so recheck on
    // every return to the dashboard.
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });
  const overviewQuery = useQuery({
    queryKey: ["dashboardOverview", projectId],
    queryFn: () => getDashboardOverview({ data: { projectId } }),
    refetchInterval: (query) =>
      query.state.data?.audit?.status === "running" ? 3000 : false,
  });

  const activation = activationQuery.data;
  const overview = overviewQuery.data;

  if (activationQuery.isError && !activation) {
    return (
      <div className="px-4 py-4 md:px-6 md:py-6">
        <QueryError
          error={activationQuery.error}
          fallback="Não foi possível carregar o painel"
          onRetry={() => void activationQuery.refetch()}
          isRetrying={activationQuery.isFetching}
        />
      </div>
    );
  }

  // Wait for the overview too: rendering cards from `overview === undefined`
  // flashes their empty states (and reshuffles the data-first sort) once the
  // real data lands. An overview error falls through so the page still loads,
  // with the error in place of the audit card.
  if (!activation || overviewQuery.isPending) {
    return (
      <div className="px-4 py-4 md:px-6 md:py-6" aria-busy="true">
        <div className="mx-auto flex max-w-7xl flex-col gap-5">
          <Skeleton className="h-8 w-52" />
          <Skeleton className="h-36" />
          <div className="grid gap-5 lg:grid-cols-2">
            <Skeleton className="h-44" />
            <Skeleton className="h-44" />
          </div>
        </div>
      </div>
    );
  }

  const showBacklinks = activation.domain !== null;
  const gscConnected = activation.gsc.connected;
  const ga4Connected = activation.ga4.connected;
  const agentConnected =
    activation.mcp.authorizedAt !== null ||
    activation.mcp.firstToolCallAt !== null;
  // An agent is connected, but no one in the organization has used OpenSEO
  // from one yet.
  const agentNeverUsed =
    activation.mcp.authorizedAt !== null &&
    activation.mcp.firstToolCallAt === null;

  // Search Console always renders: connected shows the report, otherwise the
  // connect pitch. It sits ahead of the optional GA4 pitch.
  const cards = [
    {
      key: "newQueries",
      hasData: gscConnected,
      node: (
        <DashboardNewQueries
          projectId={projectId}
          connected={gscConnected}
          siteUrl={activation.gsc.siteUrl}
        />
      ),
    },
    {
      key: "gsc",
      hasData: gscConnected,
      node: (
        <GscCard
          projectId={projectId}
          connected={gscConnected}
          siteUrl={activation.gsc.siteUrl}
        />
      ),
    },
    ...(ga4Connected || !activation.ga4.cardDismissedAt
      ? [
          {
            key: "ga4",
            hasData: ga4Connected,
            node: <Ga4Card projectId={projectId} connected={ga4Connected} />,
          },
        ]
      : []),
    ...(overview
      ? [
          {
            key: "audit",
            hasData: overview.audit != null,
            node: (
              <AuditHealthCard
                projectId={projectId}
                audit={overview.audit}
                domain={activation.domain}
              />
            ),
          },
        ]
      : []),
    ...(showBacklinks
      ? [
          {
            key: "backlinks",
            hasData: true,
            node: (
              <DashboardLinkActivity
                projectId={projectId}
                domain={activation.domain!}
              />
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="min-h-full bg-muted/35 px-4 py-4 pb-24 md:px-6 md:py-6 md:pb-8 dark:bg-transparent">
      <div className="mx-auto flex max-w-7xl flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="mb-1 text-xs font-medium tracking-wider text-muted-foreground uppercase">
              Seu site
            </p>
            <h1 className="text-2xl font-semibold">
              {activation.domain || "Painel"}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Visibilidade nas buscas, links e saúde do site em um só lugar.
            </p>
          </div>
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link to="/p/$projectId/settings" params={{ projectId }} />}
          >
            <Settings />
            Configurações do projeto
          </Button>
        </div>

        {/* The agent cards are separate from the checklist's agent step:
            skipping the step leaves the cards, and dismissing the cards leaves
            the step. */}
        {usesBetterAuthClient() && !activation.mcp.cardDismissed ? (
          !agentConnected ? (
            <DashboardAgentCard projectId={projectId} />
          ) : agentNeverUsed ? (
            <DashboardAgentPromptCard
              projectId={projectId}
              domain={activation.domain}
            />
          ) : null
        ) : null}

        <WorkspaceMergeBanner />

        {activationQuery.isError ? (
          <QueryError
            error={activationQuery.error}
            fallback="Não foi possível atualizar o painel"
            onRetry={() => void activationQuery.refetch()}
            isRetrying={activationQuery.isFetching}
          />
        ) : null}

        {overviewQuery.isError ? (
          <QueryError
            error={overviewQuery.error}
            fallback="Não foi possível carregar a saúde do site"
            onRetry={() => void overviewQuery.refetch()}
            isRetrying={overviewQuery.isFetching}
          />
        ) : null}

        <DashboardOnboarding
          key={projectId}
          projectId={projectId}
          activation={activation}
        />

        <Tabs
          value={tab}
          onValueChange={(value) => {
            const parsed = dashboardSiteTabSchema.safeParse(value);
            if (parsed.success) onSearchChange({ tab: parsed.data });
          }}
          className="gap-5"
        >
          <TabsList
            variant="line"
            aria-label="Painel do seu site"
            className="h-auto w-full justify-start gap-2 overflow-x-auto border-b border-border pb-1"
          >
            {DASHBOARD_TABS.map(([value, label]) => (
              <TabsTrigger
                key={value}
                value={value}
                className="flex-none px-3 py-2 data-active:text-foreground data-active:after:bg-indigo-600 dark:data-active:after:bg-indigo-400"
              >
                {label}
              </TabsTrigger>
            ))}
          </TabsList>

          {/* Base UI unmounts inactive panels, so paid detail queries load only on opening their tab. */}
          <TabsContent
            value="overview"
            className="flex flex-col gap-5"
            keepMounted={false}
          >
            <SearchOverview
              projectId={projectId}
              tab="overview"
              source={source}
              period={period}
              granularity={granularity}
              country={search.country}
              onSearchChange={onSearchChange}
            />
            <OpportunitiesPanel projectId={projectId} />
            <SeoGeoPanel projectId={projectId} />
            <div className="grid gap-5 lg:grid-cols-2">
              {sort(cards, (a, b) => Number(b.hasData) - Number(a.hasData)).map(
                (card) => (
                  <Fragment key={card.key}>{card.node}</Fragment>
                ),
              )}
            </div>
          </TabsContent>

          <TabsContent value="growth" keepMounted={false}>
            <SearchOverview
              projectId={projectId}
              tab="growth"
              source={source}
              period={period}
              granularity={granularity}
              country={search.country}
              onSearchChange={onSearchChange}
            />
          </TabsContent>

          <TabsContent value="countries" keepMounted={false}>
            <SearchOverview
              projectId={projectId}
              tab="countries"
              source={source}
              period={period}
              granularity={granularity}
              country={search.country}
              onSearchChange={onSearchChange}
            />
          </TabsContent>

          <TabsContent value="keywords" keepMounted={false}>
            <DashboardKeywords
              key={`${projectId}:${activation.domain}`}
              projectId={projectId}
              connected={gscConnected}
              siteUrl={activation.gsc.siteUrl}
            />
          </TabsContent>

          <TabsContent value="backlinks" keepMounted={false}>
            {activation.domain ? (
              <DashboardBacklinks
                key={activation.domain}
                projectId={projectId}
                domain={activation.domain}
              />
            ) : (
              <EmptyState
                variant="card"
                icon={Link2}
                title="Veja quem aponta para o seu site"
                description="Adicione seu site para acompanhar backlinks novos e perdidos e os sites que os enviam."
                action={
                  <Button
                    nativeButton={false}
                    render={
                      <Link
                        to="/p/$projectId/settings"
                        params={{ projectId }}
                      />
                    }
                  >
                    Adicionar seu site
                  </Button>
                }
              />
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
