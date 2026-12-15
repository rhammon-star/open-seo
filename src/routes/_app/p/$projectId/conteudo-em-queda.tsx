import { createFileRoute } from "@tanstack/react-router";
import { ContentDecayPage } from "@/client/features/contentDecay/ContentDecayPage";

export const Route = createFileRoute("/_app/p/$projectId/conteudo-em-queda")({
  component: ConteudoEmQuedaRoute,
});

function ConteudoEmQuedaRoute() {
  const { projectId } = Route.useParams();
  return <ContentDecayPage projectId={projectId} />;
}
