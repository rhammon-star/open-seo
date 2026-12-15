import { createFileRoute } from "@tanstack/react-router";
import { GoogleAiSearchPage } from "@/client/features/googleAiSearch/GoogleAiSearchPage";

export const Route = createFileRoute("/_app/p/$projectId/ia-google")({
  component: IaGoogleRoute,
});

function IaGoogleRoute() {
  const { projectId } = Route.useParams();
  return <GoogleAiSearchPage projectId={projectId} />;
}
