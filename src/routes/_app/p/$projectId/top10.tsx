import { createFileRoute } from "@tanstack/react-router";
import { Top10ActionsPage } from "@/client/features/top10Actions/Top10ActionsPage";

export const Route = createFileRoute("/_app/p/$projectId/top10")({
  component: Top10Route,
});

function Top10Route() {
  const { projectId } = Route.useParams();
  return <Top10ActionsPage projectId={projectId} />;
}
