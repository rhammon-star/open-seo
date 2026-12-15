import { createFileRoute } from "@tanstack/react-router";
import { ActionPlanPage } from "@/client/features/actionPlan/ActionPlanPage";

export const Route = createFileRoute("/_app/p/$projectId/plano")({
  component: PlanoRoute,
});

function PlanoRoute() {
  const { projectId } = Route.useParams();
  return <ActionPlanPage projectId={projectId} />;
}
