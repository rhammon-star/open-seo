import { AuditService } from "@/server/features/audit/services/AuditService";
import { publicFetch } from "@/server/lib/public-fetch";
import { CRAWL_USER_AGENT } from "@/server/lib/audit/web-bot-auth";
import {
  analyzePagesForAi,
  analyzeRobotsForAgents,
  type RobotsFetch,
} from "@/shared/aiAudit";

const MAX_ROBOTS_TXT_BYTES = 500 * 1024;

async function fetchRobots(origin: string): Promise<RobotsFetch> {
  try {
    // Redirects are not followed here (each hop would need re-validation);
    // a redirected robots.txt is reported as "no evidence".
    const response = await publicFetch(`${origin}/robots.txt`, {
      redirect: "manual",
      headers: { "user-agent": CRAWL_USER_AGENT },
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) {
      return {
        kind: "ok",
        text: (await response.text()).slice(0, MAX_ROBOTS_TXT_BYTES),
      };
    }
    if (response.status >= 400 && response.status < 500) {
      return { kind: "missing" };
    }
    return { kind: "error", detail: `HTTP ${response.status}` };
  } catch {
    return { kind: "error", detail: "falha de rede ou tempo esgotado" };
  }
}

async function getAiAudit(auditId: string, projectId: string) {
  // getResults enforces the audit belongs to this project.
  const results = await AuditService.getResults(auditId, projectId);
  const origin = new URL(results.audit.startUrl).origin;
  const robots = await fetchRobots(origin);
  const urls = results.pages
    .filter((p) => p.statusCode !== null && p.statusCode < 300)
    .map((p) => p.url);
  return {
    origin,
    robotsStatus: robots.kind,
    findings: [
      ...analyzeRobotsForAgents(origin, robots, urls),
      ...analyzePagesForAi(results.pages),
    ],
  };
}

export const AiAuditService = { getAiAudit } as const;
