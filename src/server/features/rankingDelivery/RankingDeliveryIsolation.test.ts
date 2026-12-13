import { beforeEach, describe, expect, it, vi } from "vitest";
import { RankingSubscriptionService } from "@/server/features/rankingSubscriptions/RankingSubscriptionService";
import { runScheduledRankingDeliveries } from "./RankingDeliveryService";
import {
  anaCaller,
  createFakeTransport,
  listDeliveryRows,
  resetRankingDeliveryFixture,
  TEST_BASE_URL,
} from "./rankingDeliveryTestSupport";

const { testDb } = await vi.hoisted(async () => {
  const { createInMemoryTestDb } = await import("./rankingDeliveryTestSupport");
  return { testDb: await createInMemoryTestDb() };
});

vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
vi.mock("@/db", () => ({ db: testDb.db }));

const RIVAL_PROJECT = "project-rival";
const carlaCaller = {
  userId: "user-carla",
  userEmail: "carla@rival.com.br",
  emailVerified: true,
  projectId: RIVAL_PROJECT,
};
const subscription = {
  enabled: true,
  frequency: "daily" as const,
  timezone: "America/Sao_Paulo",
  sendHour: 8,
  weeklyDay: 1,
  minPositionChange: 3,
};

async function seedRivalRun(
  id: string,
  startedAt: string,
  position: number,
  status = "completed",
) {
  await testDb.client.execute({
    sql: `INSERT INTO rank_check_runs (id, config_id, project_id, status, keywords_total, keywords_checked, is_subset_run, started_at, completed_at)
          VALUES (?, 'cfg-rival', ?, ?, 1, 1, 0, ?, ?)`,
    args: [id, RIVAL_PROJECT, status, startedAt, startedAt],
  });
  await testDb.client.execute({
    sql: `INSERT INTO rank_snapshots (run_id, tracking_keyword_id, keyword, device, position, url, checked_at)
          VALUES (?, 'kw-rival', 'avental rival', 'mobile', ?, 'https://rival.com.br/avental', ?)`,
    args: [id, position, startedAt],
  });
}

beforeEach(async () => {
  await resetRankingDeliveryFixture(testDb.client);
  await testDb.client.executeMultiple(`
    INSERT INTO user (id, name, email, email_verified) VALUES
      ('user-carla', 'Carla', 'carla@rival.com.br', 1);
    INSERT INTO organization (id, name, slug, created_at) VALUES
      ('org-rival', 'Rival', 'rival', 0);
    INSERT INTO member (id, organization_id, user_id, role, created_at) VALUES
      ('m-carla', 'org-rival', 'user-carla', 'owner', 0);
    INSERT INTO projects (id, organization_id, name, domain, location_code, language_code) VALUES
      ('${RIVAL_PROJECT}', 'org-rival', 'Rival', 'rival.com.br', 2076, 'pt');
    INSERT INTO rank_tracking_configs (id, project_id, domain, location_code, language_code, devices, serp_depth, is_active)
      VALUES ('cfg-rival', '${RIVAL_PROJECT}', 'rival.com.br', 2076, 'pt', 'mobile', 20, 1);
  `);
  // Queda 4 -> 10 no projeto rival; uma coleta falha mais recente deve ser ignorada.
  await seedRivalRun("rival-prev", "2026-12-12 06:00:00", 4);
  await seedRivalRun("rival-curr", "2026-12-13 06:00:00", 10);
  await seedRivalRun("rival-failed", "2026-12-13 07:00:00", 1, "failed");
});

describe("runScheduledRankingDeliveries across projects", () => {
  it("keeps each project's rise/fall in its own e-mail, ignores failed runs, dedupes reruns and honours unsubscribe", async () => {
    await RankingSubscriptionService.saveSubscription(anaCaller, subscription);
    await RankingSubscriptionService.saveSubscription(carlaCaller, subscription);
    const { transport, sent } = createFakeTransport();
    const tick = (iso: string) =>
      runScheduledRankingDeliveries({
        now: new Date(iso),
        transport,
        baseUrl: TEST_BASE_URL,
      });

    expect(await tick("2026-12-13T11:05:00.000Z")).toMatchObject({ sent: 2 });
    const ana = sent.find((m) => m.to === "ana@jaleca.com.br");
    const carla = sent.find((m) => m.to === "carla@rival.com.br");
    expect(ana?.text).toContain("jaleco branco");
    expect(ana?.text).not.toContain("avental rival");
    expect(carla?.text).toContain("avental rival");
    expect(carla?.text).not.toContain("jaleco branco");
    expect(carla?.reportUrl).toBe(
      "https://app.openseo.so/p/project-rival?periodo=diario&dispositivo=celular&configId=cfg-rival#movimentos",
    );
    const rows = await listDeliveryRows(testDb.client);
    expect(rows).toContainEqual(
      expect.objectContaining({
        user_id: "user-carla",
        rank_check_run_id: "rival-curr",
      }),
    );

    // Reexecução na mesma janela não duplica.
    expect(await tick("2026-12-13T11:10:00.000Z")).toMatchObject({ sent: 0 });
    expect(sent).toHaveLength(2);

    // Descadastro: nova coleta no dia seguinte não gera e-mail para Carla.
    await RankingSubscriptionService.cancelSubscription(carlaCaller);
    await seedRivalRun("rival-next", "2026-12-14 06:00:00", 2);
    await tick("2026-12-14T11:05:00.000Z");
    expect(sent.filter((m) => m.to === "carla@rival.com.br")).toHaveLength(1);
  });
});
