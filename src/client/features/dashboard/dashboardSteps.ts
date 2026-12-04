import {
  Bot,
  ClipboardCheck,
  FolderPlus,
  Globe,
  Lightbulb,
  Users,
} from "lucide-react";
import type { DashboardActivation } from "@/server/features/dashboard/services/DashboardService";
import type { DashboardSetupStep } from "@/types/schemas/dashboard";

export const setupSteps: {
  id: DashboardSetupStep;
  label: string;
  detail: string;
  icon: typeof Globe;
  skipLabel: string;
}[] = [
  {
    id: "competitor",
    label: "Explorar um concorrente",
    detail: "Encontre tópicos e links com os quais vale a pena aprender.",
    icon: Globe,
    skipLabel: "Pular por enquanto",
  },
  {
    id: "keywords",
    label: "Obter ideias de palavras-chave",
    detail: "Comece por uma palavra-chave e veja o que as pessoas buscam.",
    icon: Lightbulb,
    skipLabel: "Pular por enquanto",
  },
  {
    id: "audit",
    label: "Auditar seu site",
    detail:
      "Rastreie em busca de links quebrados, tags ausentes e problemas de indexabilidade.",
    icon: ClipboardCheck,
    skipLabel: "Pular por enquanto",
  },
  {
    id: "mcp",
    label: "Conectar seu agente de IA",
    detail: "Use o OpenSEO dentro do Claude ou do seu agente favorito.",
    icon: Bot,
    skipLabel: "Pular por enquanto",
  },
  {
    id: "team",
    label: "Convidar um colega de equipe",
    detail: "Compartilhe o trabalho ou mantenha tudo individual por enquanto.",
    icon: Users,
    skipLabel: "Pular",
  },
  {
    id: "project",
    label: "Trabalhando em vários sites?",
    detail:
      "Crie outro projeto ou deixe seu agente de IA configurar uma lista de sites.",
    icon: FolderPlus,
    skipLabel: "Só preciso de um projeto",
  },
];

export function getStepStatus(
  activation: DashboardActivation,
  step: DashboardSetupStep,
): "done" | "skipped" | "todo" {
  const completed: Record<DashboardSetupStep, boolean> = {
    competitor: activation.competitorResearchedAt !== null,
    keywords: activation.keywordsResearchedAt !== null,
    audit: activation.hasAudit,
    mcp:
      activation.mcp.authorizedAt !== null ||
      activation.mcp.firstToolCallAt !== null,
    team: activation.hasTeammate,
    project: activation.hasMultipleProjects,
  };
  if (completed[step]) return "done";
  if (!activation.dismissedSteps.includes(step)) return "todo";
  return completeWhenSkipped.has(step) ? "done" : "skipped";
}

// Skipping these marks them complete, so they never wait in "saved for later".
const completeWhenSkipped = new Set<DashboardSetupStep>(["team", "project"]);
