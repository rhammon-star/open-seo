import { queryOptions } from "@tanstack/react-query";
import { getNonCommercialPaths, getProjects } from "@/serverFunctions/projects";

// The org's active projects. Invalidating this key also refreshes the
// archived list, which lives under ["projects", "archived"].
export const projectsQueryOptions = () =>
  queryOptions({
    queryKey: ["projects"],
    queryFn: () => getProjects(),
  });

export const nonCommercialPathsQueryOptions = (projectId: string) =>
  queryOptions({
    queryKey: ["projects", projectId, "nonCommercialPaths"],
    queryFn: () => getNonCommercialPaths({ data: { projectId } }),
  });
