import { normalizeNonCommercialPrefix } from "@/shared/nonCommercialPaths";
import { ProjectNonCommercialPathRepository } from "@/server/features/projects/repositories/ProjectNonCommercialPathRepository";

export async function listNonCommercialPaths(projectId: string) {
  return ProjectNonCommercialPathRepository.list(projectId);
}

/** Normalizes, drops blanks and duplicates, then saves the whole list. */
export async function setNonCommercialPaths(
  projectId: string,
  prefixes: string[],
) {
  const normalized = [
    ...new Set(prefixes.map(normalizeNonCommercialPrefix)),
  ].filter((prefix) => prefix !== null);
  await ProjectNonCommercialPathRepository.replace(projectId, normalized);
  return ProjectNonCommercialPathRepository.list(projectId);
}
