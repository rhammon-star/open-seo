import { eq } from "drizzle-orm";
import { db } from "@/db";
import { runBatch } from "@/db/runBatch";
import { projectNonCommercialPaths } from "@/db/schema";

async function list(projectId: string) {
  const rows = await db
    .select({ pathPrefix: projectNonCommercialPaths.pathPrefix })
    .from(projectNonCommercialPaths)
    .where(eq(projectNonCommercialPaths.projectId, projectId))
    .orderBy(projectNonCommercialPaths.pathPrefix);
  return rows.map((row) => row.pathPrefix);
}

/** Replaces the project's whole list atomically. */
async function replace(projectId: string, prefixes: string[]) {
  await runBatch((tx) => [
    tx
      .delete(projectNonCommercialPaths)
      .where(eq(projectNonCommercialPaths.projectId, projectId)),
    ...(prefixes.length
      ? [
          tx
            .insert(projectNonCommercialPaths)
            .values(prefixes.map((pathPrefix) => ({ projectId, pathPrefix }))),
        ]
      : []),
  ]);
}

export const ProjectNonCommercialPathRepository = { list, replace } as const;
