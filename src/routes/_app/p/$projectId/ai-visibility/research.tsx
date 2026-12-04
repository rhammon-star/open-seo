import { createFileRoute } from "@tanstack/react-router";
import { Link2, ListPlus, MessagesSquare } from "lucide-react";
import { z } from "zod";
import { PromptResearchPage } from "@/client/features/ai-visibility/PromptResearchPage";
import { PromptTrackingWithoutUpgradeButton } from "@/client/features/ai-visibility/shared";
import { PaidPlanGate } from "@/client/features/billing/PaidPlanGate";

export const Route = createFileRoute(
  "/_app/p/$projectId/ai-visibility/research",
)({
  validateSearch: z.object({ q: z.string().trim().max(100).optional() }),
  component: AiResearchRoute,
});

const PROMPT_RESEARCH_FEATURES = [
  {
    icon: MessagesSquare,
    title: "Perguntas sobre seu mercado",
    body: "Veja as perguntas que as pessoas fazem sobre uma palavra-chave, das mais comuns primeiro, com a resposta do ChatGPT para cada uma.",
  },
  {
    icon: Link2,
    title: "Quem é citado",
    body: "Veja quais sites o ChatGPT citou ao responder e se o seu está entre eles.",
  },
  {
    icon: ListPlus,
    title: "Monitore as que importam",
    body: "Escolha as perguntas que valem acompanhar e adicione-as ao Monitoramento de prompts em uma única etapa.",
  },
];

function AiResearchRoute() {
  const { projectId } = Route.useParams();
  const { q } = Route.useSearch();
  return (
    <PaidPlanGate
      feature="Pesquisa de prompts"
      description="Encontre perguntas que as pessoas fazem sobre seu mercado, veja como o ChatGPT responde e confira quais sites são citados nas respostas."
      features={PROMPT_RESEARCH_FEATURES}
      alternative={<PromptTrackingWithoutUpgradeButton projectId={projectId} />}
    >
      <PromptResearchPage key={projectId} projectId={projectId} keyword={q} />
    </PaidPlanGate>
  );
}
