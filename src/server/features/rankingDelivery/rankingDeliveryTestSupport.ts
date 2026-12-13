import { readdirSync, readFileSync } from "node:fs";
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { sort } from "remeda";
import type {
  RankingEmailTransport,
  RankingTransportMessage,
  RankingTransportSendResult,
} from "@/server/email/rankingTransport";

export const TEST_PROJECT = "project-jaleca";
export const TEST_BASE_URL = "https://app.openseo.so";

export const anaCaller = {
  userId: "user-ana",
  userEmail: "ana@jaleca.com.br",
  emailVerified: true,
  projectId: TEST_PROJECT,
};

export const brunoCaller = {
  userId: "user-bruno",
  userEmail: "bruno@jaleca.com.br",
  emailVerified: true,
  projectId: TEST_PROJECT,
};

export async function createInMemoryTestDb() {
  const client = createClient({ url: "file::memory:" });
  const migrations = sort(
    readdirSync("drizzle/sqlite").filter((file) => file.endsWith(".sql")),
    (a, b) => a.localeCompare(b),
  );
  for (const file of migrations) {
    await client.executeMultiple(
      readFileSync(`drizzle/sqlite/${file}`, "utf8").replaceAll(
        "--> statement-breakpoint",
        "",
      ),
    );
  }
  return { client, db: drizzle(client) };
}

export function createFakeTransport(
  handler?: (
    message: RankingTransportMessage,
    callIndex: number,
  ) => Promise<RankingTransportSendResult> | RankingTransportSendResult,
) {
  const sent: RankingTransportMessage[] = [];
  const transport: RankingEmailTransport = {
    isConfigured: true,
    unconfiguredReason: null,
    async send(message) {
      sent.push(message);
      if (handler) return handler(message, sent.length);
      return {
        status: "sent",
        duplicate: false,
        providerMessageId: `msg-${sent.length}`,
      };
    },
  };
  return { transport, sent };
}

export async function seedRankRun(
  client: Client,
  input: {
    id: string;
    configId?: string;
    startedAt: string;
    snapshots: Array<{
      keyword: string;
      device: "desktop" | "mobile";
      position: number | null;
      url: string | null;
    }>;
  },
) {
  const configId = input.configId ?? "cfg-main";
  const uniqueKeywords = new Set(input.snapshots.map((s) => s.keyword)).size;
  await client.execute({
    sql: `INSERT INTO rank_check_runs (id, config_id, project_id, status, keywords_total, keywords_checked, is_subset_run, started_at, completed_at)
          VALUES (?, ?, ?, 'completed', ?, ?, 0, ?, ?)`,
    args: [
      input.id,
      configId,
      TEST_PROJECT,
      uniqueKeywords,
      uniqueKeywords,
      input.startedAt,
      input.startedAt,
    ],
  });
  for (const snap of input.snapshots) {
    await client.execute({
      sql: `INSERT INTO rank_snapshots (run_id, tracking_keyword_id, keyword, device, position, url, checked_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [
        input.id,
        `kw-${snap.keyword}`,
        snap.keyword,
        snap.device,
        snap.position,
        snap.url,
        input.startedAt,
      ],
    });
  }
}

export async function resetRankingDeliveryFixture(client: Client) {
  await client.executeMultiple(`
    DELETE FROM ranking_alert_deliveries;
    DELETE FROM ranking_alert_subscriptions;
    DELETE FROM rank_snapshots;
    DELETE FROM rank_check_runs;
    DELETE FROM rank_tracking_configs;
    DELETE FROM projects;
    DELETE FROM member;
    DELETE FROM organization;
    DELETE FROM user;

    INSERT INTO user (id, name, email, email_verified) VALUES
      ('user-ana', 'Ana', 'ana@jaleca.com.br', 1),
      ('user-bruno', 'Bruno', 'bruno@jaleca.com.br', 1);
    INSERT INTO organization (id, name, slug, created_at) VALUES
      ('org-jaleca', 'Jaleca', 'jaleca', 0);
    INSERT INTO member (id, organization_id, user_id, role, created_at) VALUES
      ('m-ana', 'org-jaleca', 'user-ana', 'owner', 0),
      ('m-bruno', 'org-jaleca', 'user-bruno', 'member', 0);
    INSERT INTO projects (id, organization_id, name, domain, location_code, language_code) VALUES
      ('${TEST_PROJECT}', 'org-jaleca', 'Jaleca', 'jaleca.com.br', 2076, 'pt');
    INSERT INTO rank_tracking_configs (id, project_id, domain, location_code, language_code, devices, serp_depth, is_active)
      VALUES ('cfg-main', '${TEST_PROJECT}', 'jaleca.com.br', 2076, 'pt', 'both', 20, 1);
  `);
  await seedRankRun(client, {
    id: "run-prev",
    startedAt: "2026-12-12 06:00:00",
    snapshots: [
      {
        keyword: "jaleco branco",
        device: "mobile",
        position: 12,
        url: "https://jaleca.com.br/jaleco-branco",
      },
      {
        keyword: "jaleco branco",
        device: "desktop",
        position: 8,
        url: "https://jaleca.com.br/jaleco-branco",
      },
    ],
  });
  await seedRankRun(client, {
    id: "run-curr",
    startedAt: "2026-12-13 06:00:00",
    snapshots: [
      {
        keyword: "jaleco branco",
        device: "mobile",
        position: 7,
        url: "https://jaleca.com.br/jaleco-branco",
      },
      {
        keyword: "jaleco branco",
        device: "desktop",
        position: 8,
        url: "https://jaleca.com.br/jaleco-branco",
      },
    ],
  });
}

export async function listDeliveryRows(client: Client) {
  const res = await client.execute(
    "SELECT user_id, frequency, period_key, status, attempt, rank_check_run_id, provider_message_id, error_message FROM ranking_alert_deliveries ORDER BY created_at, user_id",
  );
  return res.rows;
}
