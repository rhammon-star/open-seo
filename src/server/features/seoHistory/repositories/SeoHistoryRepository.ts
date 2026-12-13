import { and, asc, eq, gte, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { auditPages, audits, rankCheckRuns, rankSnapshots } from "@/db/schema";

const ROW_LIMIT = 5000;

/** Snapshots de posição concluídos do projeto, a partir de `startDate`. */
async function listRankSnapshots(input: {
  projectId: string;
  startDate: string;
  term?: string;
  device?: "desktop" | "mobile";
}) {
  return db
    .select({
      keyword: rankSnapshots.keyword,
      device: rankSnapshots.device,
      position: rankSnapshots.position,
      url: rankSnapshots.url,
      checkedAt: rankSnapshots.checkedAt,
    })
    .from(rankSnapshots)
    .innerJoin(rankCheckRuns, eq(rankSnapshots.runId, rankCheckRuns.id))
    .where(
      and(
        eq(rankCheckRuns.projectId, input.projectId),
        eq(rankCheckRuns.status, "completed"),
        gte(rankSnapshots.checkedAt, input.startDate),
        input.term
          ? sql`lower(${rankSnapshots.keyword}) = ${input.term.toLowerCase()}`
          : undefined,
        input.device ? eq(rankSnapshots.device, input.device) : undefined,
      ),
    )
    .orderBy(asc(rankSnapshots.checkedAt))
    .limit(ROW_LIMIT);
}

/** Uma linha por auditoria concluída que rastreou alguma das variantes da URL. */
async function listAuditPageHistory(input: {
  projectId: string;
  startDate: string;
  urls: string[];
}) {
  const completed = await db
    .select({ id: audits.id, completedAt: audits.completedAt })
    .from(audits)
    .where(
      and(
        eq(audits.projectId, input.projectId),
        eq(audits.status, "completed"),
        gte(audits.completedAt, input.startDate),
      ),
    )
    .orderBy(asc(audits.completedAt))
    .limit(500);
  if (completed.length === 0) return [];

  const pages = await db
    .select({
      auditId: auditPages.auditId,
      statusCode: auditPages.statusCode,
      title: auditPages.title,
      isIndexable: auditPages.isIndexable,
      wordCount: auditPages.wordCount,
    })
    .from(auditPages)
    .where(
      and(
        inArray(
          auditPages.auditId,
          completed.map((a) => a.id),
        ),
        inArray(auditPages.url, input.urls),
      ),
    );
  const byAudit = new Map(pages.map((p) => [p.auditId, p]));
  return completed.flatMap((audit) => {
    const page = byAudit.get(audit.id);
    return page && audit.completedAt
      ? [{ completedAt: audit.completedAt, ...page }]
      : [];
  });
}

export const SeoHistoryRepository = {
  listRankSnapshots,
  listAuditPageHistory,
};
