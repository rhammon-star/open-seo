import { createFileRoute } from "@tanstack/react-router";
import { CtrCurvePage } from "@/client/features/ctrCurve/CtrCurvePage";

export const Route = createFileRoute("/_app/p/$projectId/curva-ctr")({
  component: CurvaCtrRoute,
});

function CurvaCtrRoute() {
  const { projectId } = Route.useParams();
  return <CtrCurvePage projectId={projectId} />;
}
