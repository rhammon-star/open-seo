import { createFileRoute } from "@tanstack/react-router";
import { AiReferralsPage } from "@/client/features/aiReferrals/AiReferralsPage";

export const Route = createFileRoute("/_app/p/$projectId/trafego-ia")({
  component: TrafegoIaRoute,
});

function TrafegoIaRoute() {
  const { projectId } = Route.useParams();
  return <AiReferralsPage projectId={projectId} />;
}
