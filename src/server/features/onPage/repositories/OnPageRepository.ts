import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditPages, audits } from "@/db/schema";

/** Reads one crawled page, scoped to the project that owns the audit. */
async function getAuditPage(input: {
  projectId: string;
  auditId: string;
  pageUrl: string;
}) {
  const rows = await db
    .select({
      url: auditPages.url,
      startUrl: audits.startUrl,
      title: auditPages.title,
      h1Count: auditPages.h1Count,
      wordCount: auditPages.wordCount,
      internalLinkCount: auditPages.internalLinkCount,
    })
    .from(auditPages)
    .innerJoin(audits, eq(auditPages.auditId, audits.id))
    .where(
      and(
        eq(audits.projectId, input.projectId),
        eq(audits.id, input.auditId),
        eq(auditPages.url, input.pageUrl),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

export const OnPageRepository = { getAuditPage };
