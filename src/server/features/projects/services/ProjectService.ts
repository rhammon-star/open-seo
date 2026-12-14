import {
  archiveProject,
  createProject,
  getProjectForOrganization,
  listArchivedProjects,
  listProjects,
  listProjectsEnsuringOne,
  restoreProject,
  setProjectWebsite,
  updateProject,
} from "@/server/features/projects/services/projects";
import {
  listNonCommercialPaths,
  setNonCommercialPaths,
} from "@/server/features/projects/services/nonCommercialPaths";
import { deleteArchivedProject } from "@/server/features/projects/services/deleteProject";

export const ProjectService = {
  listProjects,
  listProjectsEnsuringOne,
  createProject,
  updateProject,
  setProjectWebsite,
  archiveProject,
  restoreProject,
  deleteArchivedProject,
  listArchivedProjects,
  getProjectForOrganization,
  listNonCommercialPaths,
  setNonCommercialPaths,
} as const;
