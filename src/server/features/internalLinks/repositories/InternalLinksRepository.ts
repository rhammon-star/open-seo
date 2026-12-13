import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { auditPageLinks, auditPages, audits, savedKeywords } from "@/db/schema";

/** Crawled pages and stored link edges of one audit, scoped to the project. */
async function getAuditGraph(input: { projectId: string; auditId: string }) {
  const audit = await db
    .select({ id: audits.id })
    .from(audits)
    .where(
      and(eq(audits.id, input.auditId), eq(audits.projectId, input.projectId)),
    )
    .limit(1);
  if (audit.length === 0) return null;

  const pages = await db
    .select({
      id: auditPages.id,
      url: auditPages.url,
      title: auditPages.title,
      metaDescription: auditPages.metaDescription,
      statusCode: auditPages.statusCode,
      redirectUrl: auditPages.redirectUrl,
      canonicalUrl: auditPages.canonicalUrl,
      isIndexable: auditPages.isIndexable,
      fetchClass: auditPages.fetchClass,
    })
    .from(auditPages)
    .where(eq(auditPages.auditId, input.auditId));

  const links = await db
    .select({
      sourcePageId: auditPageLinks.sourcePageId,
      targetUrl: auditPageLinks.targetUrl,
    })
    .from(auditPageLinks)
    .where(eq(auditPageLinks.auditId, input.auditId));

  return { pages, links };
}

async function getSavedKeywordTerms(projectId: string, limit: number) {
  const rows = await db
    .select({ keyword: savedKeywords.keyword })
    .from(savedKeywords)
    .where(eq(savedKeywords.projectId, projectId))
    .orderBy(desc(savedKeywords.createdAt))
    .limit(limit);
  return rows.map((row) => row.keyword);
}

export const InternalLinksRepository = { getAuditGraph, getSavedKeywordTerms };
