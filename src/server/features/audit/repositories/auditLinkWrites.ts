import { auditPageLinks } from "@/db/schema";
import { executeInBatches } from "@/db/runBatch";
import type { CrawledPageResult } from "@/server/lib/audit/types";

/** Matches the scratchpad cap: mega-menu pages can carry 1000+ links. */
const MAX_PERSISTED_LINKS_PER_PAGE = 500;
/** 4 bound params per row keeps each statement under D1's ~100 cap. */
const LINK_ROWS_PER_STATEMENT = 20;

/** Persists internal link edges (idempotent: insert-or-ignore on the PK). */
export async function insertPageLinks(
  auditId: string,
  pages: CrawledPageResult[],
) {
  const rows = pages.flatMap((page) =>
    page.links
      .filter((link) => link.isInternal)
      .slice(0, MAX_PERSISTED_LINKS_PER_PAGE)
      .map((link) => ({
        auditId,
        sourcePageId: page.id,
        targetUrl: link.targetUrl,
        anchor: link.anchor?.slice(0, 500) ?? null,
      })),
  );
  const chunks: (typeof rows)[] = [];
  for (let i = 0; i < rows.length; i += LINK_ROWS_PER_STATEMENT) {
    chunks.push(rows.slice(i, i + LINK_ROWS_PER_STATEMENT));
  }
  await executeInBatches(chunks, (tx, chunk) =>
    tx.insert(auditPageLinks).values(chunk).onConflictDoNothing(),
  );
}
