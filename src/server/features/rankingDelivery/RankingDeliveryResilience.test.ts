import { beforeEach, describe, expect, it, vi } from "vitest";
import { RankingSubscriptionService } from "@/server/features/rankingSubscriptions/RankingSubscriptionService";
import { RankingDeliveryRepository } from "./RankingDeliveryRepository";
import { runScheduledRankingDeliveries } from "./RankingDeliveryService";
import {
  anaCaller,
  brunoCaller,
  createFakeTransport,
  listDeliveryRows,
  resetRankingDeliveryFixture,
  TEST_BASE_URL,
  TEST_PROJECT,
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

describe("runScheduledRankingDeliveries resilience and revalidation", () => {
  it("retries transient failures with the same Idempotency-Key (handling 409) and stops on day rollover", async () => {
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
      timezone: "America/Sao_Paulo",
      sendHour: 23,
      weeklyDay: 1,
      minPositionChange: 3,
    });

    const { transport, sent } = createFakeTransport((message, call) => {
      if (message.to === "ana@jaleca.com.br" && call === 1) {
        return { status: "transient_error", statusCode: 503, message: "down" };
      }
      if (message.to === "ana@jaleca.com.br") {
        return { status: "sent", duplicate: true, providerMessageId: "dup-1" };
      }
      return { status: "transient_error", statusCode: 429, message: "rate" };
    });

    const failTick = await runScheduledRankingDeliveries({
      now: new Date("2026-12-13T11:05:00.000Z"),
      transport,
      baseUrl: TEST_BASE_URL,
    });
    expect(failTick).toMatchObject({ failedTransient: 1, sent: 0 });

    const retryTick = await runScheduledRankingDeliveries({
      now: new Date("2026-12-13T11:10:00.000Z"),
      transport,
      baseUrl: TEST_BASE_URL,
    });
    expect(retryTick).toMatchObject({ sent: 1, duplicates: 1 });
    expect(sent[0]?.idempotencyKey).toBe(sent[1]?.idempotencyKey);

    // Bruno fails at 23:55 BRT (02:55Z on 2026-12-14).
    const lateFail = await runScheduledRankingDeliveries({
      now: new Date("2026-12-14T02:55:00.000Z"),
      transport,
      baseUrl: TEST_BASE_URL,
    });
    expect(lateFail).toMatchObject({ failedTransient: 1 });

    // Day rollover: 00:05 BRT (03:05Z on 2026-12-14) -> NOT due, no overnight catch-up.
    const afterMidnight = await runScheduledRankingDeliveries({
      now: new Date("2026-12-14T03:05:00.000Z"),
      transport,
      baseUrl: TEST_BASE_URL,
    });
    expect(afterMidnight).toMatchObject({ due: 0, sent: 0 });
  });

  it("does not retry permanent provider errors", async () => {
    await RankingSubscriptionService.saveSubscription(anaCaller, {
      enabled: true,
      frequency: "daily",
      timezone: "America/Sao_Paulo",
      sendHour: 8,
      weeklyDay: 1,
      minPositionChange: 3,
    });

    const { transport, sent } = createFakeTransport(() => ({
      status: "permanent_error",
      statusCode: 400,
      message: "invalid template",
    }));

    const first = await runScheduledRankingDeliveries({
      now: new Date("2026-12-13T11:05:00.000Z"),
      transport,
      baseUrl: TEST_BASE_URL,
    });
    const second = await runScheduledRankingDeliveries({
      now: new Date("2026-12-13T11:10:00.000Z"),
      transport,
      baseUrl: TEST_BASE_URL,
    });

    expect(first).toMatchObject({ failedPermanent: 1, sent: 0 });
    expect(second).toMatchObject({ failedPermanent: 0, sent: 0 });
    expect(sent).toHaveLength(1);
  });

  it("re-validates immediately before send and cancels on subscription cancel or revoked access", async () => {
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
      timezone: "America/Sao_Paulo",
      sendHour: 8,
      weeklyDay: 1,
      minPositionChange: 3,
    });

    const failing = createFakeTransport(() => ({
      status: "transient_error",
      statusCode: 503,
      message: "temp",
    }));
    await runScheduledRankingDeliveries({
      now: new Date("2026-12-13T11:05:00.000Z"),
      transport: failing.transport,
      baseUrl: TEST_BASE_URL,
    });
    await RankingSubscriptionService.cancelSubscription(brunoCaller);

    // Simulate Ana losing project membership between claim and pre-send re-validation.
    const originalReverify = RankingDeliveryRepository.reverifyDeliverable;
    const reverifySpy = vi
      .spyOn(RankingDeliveryRepository, "reverifyDeliverable")
      .mockImplementation(async (input) => {
        if (input.userId === "user-ana") {
          await testDb.client.execute("DELETE FROM member WHERE id = 'm-ana'");
        }
        return originalReverify(input);
      });

    const secondTransport = createFakeTransport();
    const summary = await runScheduledRankingDeliveries({
      now: new Date("2026-12-13T11:10:00.000Z"),
      transport: secondTransport.transport,
      baseUrl: TEST_BASE_URL,
    });
    reverifySpy.mockRestore();

    expect(summary).toMatchObject({ sent: 0, cancelled: 2 });
    expect(secondTransport.sent).toHaveLength(0);
    expect(await listDeliveryRows(testDb.client)).toEqual([
      expect.objectContaining({ user_id: "user-ana", status: "cancelled" }),
      expect.objectContaining({ user_id: "user-bruno", status: "cancelled" }),
    ]);
  });

  it("recovers stale sending rows and skips accounts whose email became unverified", async () => {
    await RankingSubscriptionService.saveSubscription(anaCaller, {
      enabled: true,
      frequency: "daily",
      timezone: "America/Sao_Paulo",
      sendHour: 8,
      weeklyDay: 1,
      minPositionChange: 3,
    });
    await testDb.client.execute(`
      INSERT INTO ranking_alert_deliveries (id, user_id, project_id, frequency, period_key, status, attempt, rank_check_run_id, created_at, updated_at)
      VALUES ('del-stuck', 'user-ana', '${TEST_PROJECT}', 'daily', '2026-12-13', 'sending', 1, 'run-curr', '2026-12-13T11:00:00.000Z', '2026-12-13T11:00:00.000Z')
    `);

    const { transport, sent } = createFakeTransport();
    const recovered = await runScheduledRankingDeliveries({
      now: new Date("2026-12-13T11:15:00.000Z"),
      transport,
      baseUrl: TEST_BASE_URL,
    });
    expect(recovered).toMatchObject({ recoveredStale: 1, sent: 1 });
    expect(sent).toHaveLength(1);

    await RankingSubscriptionService.saveSubscription(brunoCaller, {
      enabled: true,
      frequency: "daily",
      timezone: "America/Sao_Paulo",
      sendHour: 8,
      weeklyDay: 1,
      minPositionChange: 3,
    });
    await testDb.client.execute(
      "UPDATE user SET email_verified = 0 WHERE id = 'user-bruno'",
    );
    const afterUnverify = await runScheduledRankingDeliveries({
      now: new Date("2026-12-13T11:20:00.000Z"),
      transport,
      baseUrl: TEST_BASE_URL,
    });
    expect(afterUnverify).toMatchObject({
      due: 1,
      alreadyDelivered: 1,
      sent: 0,
    });
    expect(sent).toHaveLength(1);
  });
});
