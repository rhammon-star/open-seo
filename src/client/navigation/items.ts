import {
  Bookmark,
  Bot,
  Brain,
  ChartLine,
  ClipboardCheck,
  ClipboardList,
  TrendingDown,
  FileText,
  Globe,
  LayoutDashboard,
  ListChecks,
  Link2,
  MapPin,
  MessageSquare,
  Search,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { linkOptions } from "@tanstack/react-router";
import { GoogleGlyphMuted } from "@/client/features/gsc/GoogleGlyph";

const projectNavItems = [
  {
    to: "/p/$projectId" as const,
    label: "Painel",
    icon: LayoutDashboard,
    // Without exact matching, the index path is a prefix of every project
    // route and the Dashboard item would render active everywhere.
    activeOptions: { exact: true, includeSearch: false },
  },
  {
    to: "/p/$projectId/keywords" as const,
    label: "Pesquisa de palavras-chave",
    icon: Search,
  },
  {
    to: "/p/$projectId/saved" as const,
    label: "Palavras-chave salvas",
    icon: Bookmark,
  },
  {
    to: "/p/$projectId/rank-tracking" as const,
    label: "Monitoramento de posições",
    icon: TrendingUp,
  },
  {
    to: "/p/$projectId/local-seo" as const,
    label: "SEO local",
    icon: MapPin,
  },
  {
    to: "/p/$projectId/top10" as const,
    label: "Ações da semana",
    icon: ListChecks,
  },
  {
    to: "/p/$projectId/plano" as const,
    label: "Plano de ação",
    icon: ClipboardList,
  },
  {
    to: "/p/$projectId/curva-ctr" as const,
    label: "Curva de CTR",
    icon: TrendingDown,
  },
  {
    to: "/p/$projectId/conteudo-em-queda" as const,
    label: "Conteúdo em queda",
    icon: TrendingDown,
  },
  {
    to: "/p/$projectId/trafego-ia" as const,
    label: "Tráfego de IA",
    icon: Bot,
  },
  {
    to: "/p/$projectId/search-performance" as const,
    label: "Insights do GSC",
    icon: GoogleGlyphMuted,
  },
  {
    to: "/p/$projectId/ia-google" as const,
    label: "IA generativa do Google",
    icon: Sparkles,
  },
  {
    to: "/p/$projectId/domain" as const,
    label: "Visão geral do domínio",
    icon: Globe,
  },
  {
    to: "/p/$projectId/backlinks" as const,
    label: "Backlinks",
    icon: Link2,
  },
  {
    to: "/p/$projectId/audit" as const,
    label: "Auditoria do site",
    icon: ClipboardCheck,
  },
  {
    to: "/p/$projectId/ai-visibility" as const,
    label: "Monitoramento de prompts",
    icon: ChartLine,
    activeOptions: { exact: true, includeSearch: false },
  },
  {
    to: "/p/$projectId/ai-visibility/research" as const,
    label: "Pesquisa de prompts",
    icon: Search,
  },
  {
    to: "/p/$projectId/prompt-explorer" as const,
    label: "Explorador de prompts",
    icon: MessageSquare,
  },
  {
    to: "/p/$projectId/reports" as const,
    label: "Relatórios",
    icon: FileText,
  },
  {
    to: "/p/$projectId/context" as const,
    label: "Contexto",
    icon: Brain,
  },
] as const;

// Project-independent. Rendered inside the project "AI Tools" group when a project
// is selected, and on its own (connectNavGroup) when none is.
const aiNavItem = linkOptions({
  to: "/ai" as const,
  label: "Configuração de agente",
  icon: Bot,
});

// Shown only when no project is selected; with a project, Agent setup lives in
// the "AI Tools" group below.
export const connectNavGroup = {
  label: "Ferramentas de IA",
  items: [aiNavItem],
};

function getProjectNavItems(projectId: string) {
  return linkOptions(
    projectNavItems.map((item) => ({
      ...item,
      params: { projectId },
      search: {},
    })),
  );
}

// Grouped by scope: "My Site" is the project's own domain (tracked data),
// "Research" is point-at-anything lookup tools.
export function getProjectNavGroups(projectId: string) {
  const all = getProjectNavItems(projectId);
  const byPath = (path: (typeof projectNavItems)[number]["to"]) =>
    all.find((i) => i.to === path)!;

  return [
    {
      label: "Visão geral",
      items: [byPath("/p/$projectId")],
    },
    {
      label: "Pesquisa",
      items: [
        byPath("/p/$projectId/keywords"),
        byPath("/p/$projectId/domain"),
        byPath("/p/$projectId/backlinks"),
      ],
    },
    {
      label: "Visibilidade em IA",
      items: [
        byPath("/p/$projectId/ai-visibility/research"),
        byPath("/p/$projectId/prompt-explorer"),
        byPath("/p/$projectId/ai-visibility"),
        byPath("/p/$projectId/ia-google"),
        byPath("/p/$projectId/trafego-ia"),
      ],
    },
    {
      label: "Meu site",
      items: [
        byPath("/p/$projectId/plano"),
        byPath("/p/$projectId/top10"),
        byPath("/p/$projectId/curva-ctr"),
        byPath("/p/$projectId/conteudo-em-queda"),
        byPath("/p/$projectId/search-performance"),
        byPath("/p/$projectId/rank-tracking"),
        byPath("/p/$projectId/local-seo"),
        byPath("/p/$projectId/saved"),
        byPath("/p/$projectId/audit"),
      ],
    },
    {
      label: "Ferramentas de IA",
      items: [
        byPath("/p/$projectId/reports"),
        byPath("/p/$projectId/context"),
        aiNavItem,
      ],
    },
  ];
}

export const dataforseoHelpLinkOptions = linkOptions({
  to: "/help/dataforseo-api-key",
});
