import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RankingEmailTransport } from "@/server/email/rankingTransport";
import { RankingSubscriptionService } from "@/server/features/rankingSubscriptions/RankingSubscriptionService";
import { runScheduledRankingDeliveries } from "./RankingDeliveryService";
import {
  anaCaller,
  brunoCaller,
  createFakeTransport,
  listDeliveryRows,
  resetRankingDeliveryFixture,
  seedRankRun,
  TEST_BASE_URL,
} from "./rankingDeliveryTestSupport";

const { testDb } = await vi.hoisted(async () => {
  const { createInMemoryTestDb } = await import("./rankingDeliveryTestSupport");
  return { testDb: await createInMemoryTestDb() };
});

vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
vi.mock("@/db", () => ({ db: testDb.db }));

beforeEach(async () => {
  await resetRankingDeliveryFixture(testDb.client);
});

describe("runScheduledRankingDeliveries scheduling and consolidation", () => {
  it("never declares delivery when the provider or baseUrl is absent", async () => {
    await RankingSubscriptionService.saveSubscription(anaCaller, {
      enabled: true,
      frequency: "daily",
      timezone: "America/Sao_Paulo",
      sendHour: 8,
      weeklyDay: 1,
      minPositionChange: 3,
    });
    vi.spyOn(console, "warn").mockImplementation(() => {});

    const unconfigured: RankingEmailTransport = {
      isConfigured: false,
      unconfiguredReason: "Provedor ausente",
      send: vi.fn(),
    };
    const noProvider = await runScheduledRankingDeliveries({
      now: new Date("2026-12-13T11:05:00.000Z"),
      transport: unconfigured,
      baseUrl: TEST_BASE_URL,
    });
    const noUrl = await runScheduledRankingDeliveries({
      now: new Date("2026-12-13T11:05:00.000Z"),
      transport: createFakeTransport().transport,
      baseUrl: null,
    });

    expect(noProvider).toMatchObject({ status: "unconfigured", sent: 0 });
    expect(noUrl).toMatchObject({ status: "unconfigured", sent: 0 });
    expect(await listDeliveryRows(testDb.client)).toEqual([]);
  });

  it("respects timezone, sendHour, minPositionChange and consolidates devices per project", async () => {
    await RankingSubscriptionService.saveSubscription(anaCaller, {
      enabled: true,
      frequency: "daily",
      timezone: "America/Sao_Paulo",
      sendHour: 8,
      weeklyDay: 1,
      minPositionChange: 3,
    });
    await RankingSubscriptionService.saveSubscription(brunoCaller, {
      enabled: true,
      frequency: "daily",
      timezone: "America/Manaus",
      sendHour: 8,
      weeklyDay: 1,
      minPositionChange: 6,
    });

    const { transport, sent } = createFakeTransport();

    // 11:05Z = 08:05 Sao Paulo (due), 07:05 Manaus (not due yet).
    const firstTick = await runScheduledRankingDeliveries({
      now: new Date("2026-12-13T11:05:00.000Z"),
      transport,
      baseUrl: TEST_BASE_URL,
    });
    expect(firstTick).toMatchObject({ status: "ok", due: 1, sent: 1 });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: "ana@jaleca.com.br",
      date: "2026-12-13",
      period: "daily",
      reportUrl:
        "https://app.openseo.so/p/project-jaleca?periodo=diario&dispositivo=celular&configId=cfg-main#movimentos",
      preferencesUrl:
        "https://app.openseo.so/p/project-jaleca#movimentos-preferencias",
    });
    expect(sent[0]?.text).toContain("Celular · Brasil");

    // 12:05Z = 08:05 Manaus (due), delta +5 < minPositionChange 6 -> skipped.
    const secondTick = await runScheduledRankingDeliveries({
      now: new Date("2026-12-13T12:05:00.000Z"),
      transport,
      baseUrl: TEST_BASE_URL,
    });
    expect(secondTick).toMatchObject({
      alreadyDelivered: 1,
      skippedNoMovements: 1,
      sent: 0,
    });
    expect(sent).toHaveLength(1);
  });

  it("supports weekly schedules using 7+ day run comparison and ISO week periodKey", async () => {
    await seedRankRun(testDb.client, {
      id: "run-week-ago",
      startedAt: "2026-12-06 06:00:00",
      snapshots: [
        {
          keyword: "jaleco branco",
          device: "mobile",
          position: 18,
          url: "https://jaleca.com.br/jaleco-branco",
        },
      ],
    });
    await RankingSubscriptionService.saveSubscription(anaCaller, {
      enabled: true,
      frequency: "weekly",
      timezone: "America/Sao_Paulo",
      sendHour: 9,
      weeklyDay: 1,
      minPositionChange: 3,
    });
    const { transport, sent } = createFakeTransport();

    const sunday = await runScheduledRankingDeliveries({
      now: new Date("2026-12-13T12:05:00.000Z"),
      transport,
      baseUrl: TEST_BASE_URL,
    });
    expect(sunday).toMatchObject({ due: 0, sent: 0 });

    const monday = await runScheduledRankingDeliveries({
      now: new Date("2026-12-14T12:05:00.000Z"),
      transport,
      baseUrl: TEST_BASE_URL,
    });
    expect(monday).toMatchObject({ due: 1, sent: 1 });
    expect(sent[0]?.period).toBe("weekly");
    expect(await listDeliveryRows(testDb.client)).toEqual([
      expect.objectContaining({
        user_id: "user-ana",
        frequency: "weekly",
        period_key: "2026-W51",
        status: "sent",
        rank_check_run_id: "run-curr",
      }),
    ]);
  });

  it("never repeats an old or stale collection and delivers once a fresh run arrives", async () => {
    await RankingSubscriptionService.saveSubscription(anaCaller, {
      enabled: true,
      frequency: "daily",
      timezone: "America/Sao_Paulo",
      sendHour: 8,
      weeklyDay: 1,
      minPositionChange: 3,
    });
    const { transport, sent } = createFakeTransport();

    await runScheduledRankingDeliveries({
      now: new Date("2026-12-13T11:05:00.000Z"),
      transport,
      baseUrl: TEST_BASE_URL,
    });
    expect(sent).toHaveLength(1);

    // Next day, no new rank check run yet: run-curr was already sent.
    const nextDayNoNewRun = await runScheduledRankingDeliveries({
      now: new Date("2026-12-14T11:05:00.000Z"),
      transport,
      baseUrl: TEST_BASE_URL,
    });
    expect(nextDayNoNewRun).toMatchObject({ deferredNoNewRun: 1, sent: 0 });
    expect(sent).toHaveLength(1);

    // Three days later without new runs: run-curr is also outside the 48h freshness window.
    const staleDay = await runScheduledRankingDeliveries({
      now: new Date("2026-12-16T11:05:00.000Z"),
      transport,
      baseUrl: TEST_BASE_URL,
    });
    expect(staleDay).toMatchObject({ deferredNoNewRun: 1, sent: 0 });

    // New run completes on 2026-12-14 -> next tick delivers 2026-12-14.
    await seedRankRun(testDb.client, {
      id: "run-day2",
      startedAt: "2026-12-14 11:20:00",
      snapshots: [
        {
          keyword: "jaleco branco",
          device: "mobile",
          position: 3,
          url: "https://jaleca.com.br/jaleco-branco",
        },
      ],
    });
    const nextTick = await runScheduledRankingDeliveries({
      now: new Date("2026-12-14T11:25:00.000Z"),
      transport,
      baseUrl: TEST_BASE_URL,
    });
    expect(nextTick).toMatchObject({ sent: 1 });
    expect(sent).toHaveLength(2);
    expect(sent[1]?.date).toBe("2026-12-14");
  });
});
