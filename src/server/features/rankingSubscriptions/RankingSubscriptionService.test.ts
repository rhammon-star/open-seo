import { sortBy } from "remeda";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RankingSubscriptionService } from "@/server/features/rankingSubscriptions/RankingSubscriptionService";

// `vi.hoisted` runs before static imports, so the in-memory SQLite client and
// Drizzle migrations load inside the hoisted factory while the module under
// test stays statically imported above.
const { testDb } = await vi.hoisted(async () => {
  const [
    { readdirSync, readFileSync },
    { createClient },
    { drizzle },
    { sort },
  ] = await Promise.all([
    import("node:fs"),
    import("@libsql/client"),
    import("drizzle-orm/libsql"),
    import("remeda"),
  ]);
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
  return { testDb: { client, db: drizzle(client) } };
});

vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));
vi.mock("@/db", () => ({ db: testDb.db }));

const PROJECT = "project-jaleca";
const SHARED_PROJECT = "project-shared";

const ana = {
  userId: "user-ana",
  userEmail: "ana@jaleca.com.br",
  emailVerified: true,
  projectId: PROJECT,
};
const bruno = {
  userId: "user-bruno",
  userEmail: "bruno@jaleca.com.br",
  emailVerified: true,
  projectId: PROJECT,
};

const preferences = {
  enabled: true,
  frequency: "weekly" as const,
  timezone: "America/Manaus",
  sendHour: 7,
  weeklyDay: 5,
  minPositionChange: 2,
};

beforeEach(async () => {
  await testDb.client.executeMultiple(`
    DELETE FROM ranking_alert_deliveries;
    DELETE FROM ranking_alert_subscriptions;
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
      ('org-jaleca', 'Jaleca', 'jaleca', 0),
      ('org-shared', 'Shared', 'shared', 0);
    INSERT INTO member (id, organization_id, user_id, role, created_at) VALUES
      ('m-ana', 'org-jaleca', 'user-ana', 'owner', 0),
      ('m-bruno', 'org-jaleca', 'user-bruno', 'member', 0);
    INSERT INTO projects (id, organization_id, name, domain, location_code, language_code) VALUES
      ('${PROJECT}', 'org-jaleca', 'Jaleca', 'jaleca.com.br', 2076, 'pt'),
      ('${SHARED_PROJECT}', 'org-shared', 'Shared', 'shared.com.br', 2076, 'pt');
    INSERT INTO rank_tracking_configs (id, project_id, domain, location_code, language_code, devices, serp_depth, is_active)
      VALUES ('cfg', '${PROJECT}', 'jaleca.com.br', 2076, 'pt', 'mobile', 20, 1);
    INSERT INTO rank_check_runs (id, config_id, project_id, status)
      VALUES ('run-1', 'cfg', '${PROJECT}', 'completed');
  `);
});

async function deliverableEmails(projectId = PROJECT) {
  const rows = await RankingSubscriptionService.listDeliverable(projectId);
  return sortBy(
    rows.map((row) => row.email),
    (email) => email,
  );
}

describe("RankingSubscriptionService preferences", () => {
  it("is off by default and shows the account e-mail", async () => {
    const view = await RankingSubscriptionService.getSubscription(ana);

    expect(view.email).toBe("ana@jaleca.com.br");
    expect(view.preferences.enabled).toBe(false);
    expect(await deliverableEmails()).toEqual([]);
  });

  it("enables, edits and cancels while keeping the settings", async () => {
    await RankingSubscriptionService.saveSubscription(ana, preferences);
    const edited = await RankingSubscriptionService.saveSubscription(ana, {
      ...preferences,
      sendHour: 9,
    });
    expect(edited.preferences).toEqual({ ...preferences, sendHour: 9 });
    expect(await deliverableEmails()).toEqual(["ana@jaleca.com.br"]);

    const cancelled = await RankingSubscriptionService.cancelSubscription(ana);

    expect(cancelled.preferences).toEqual({
      ...preferences,
      sendHour: 9,
      enabled: false,
    });
    expect(cancelled.cancelledAt).not.toBeNull();
    expect(await deliverableEmails()).toEqual([]);
  });

  it("refuses to enable alerts for an unverified e-mail", async () => {
    await expect(
      RankingSubscriptionService.saveSubscription(
        { ...ana, emailVerified: false },
        preferences,
      ),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("keeps each user's preference separate on the same project", async () => {
    await RankingSubscriptionService.saveSubscription(ana, preferences);

    const brunoView = await RankingSubscriptionService.getSubscription(bruno);
    await RankingSubscriptionService.cancelSubscription(bruno);

    expect(brunoView.preferences.enabled).toBe(false);
    expect(await deliverableEmails()).toEqual(["ana@jaleca.com.br"]);
  });

  it("keeps one row under concurrent saves", async () => {
    await Promise.all(
      [7, 8, 9, 10].map((sendHour) =>
        RankingSubscriptionService.saveSubscription(ana, {
          ...preferences,
          sendHour,
        }),
      ),
    );

    const count = await testDb.client.execute(
      "SELECT count(*) AS n FROM ranking_alert_subscriptions",
    );
    expect(count.rows[0]?.n).toBe(1);
  });
});

describe("RankingSubscriptionService delivery eligibility", () => {
  it("drops a user whose project access was revoked", async () => {
    await RankingSubscriptionService.saveSubscription(ana, preferences);
    await RankingSubscriptionService.saveSubscription(bruno, preferences);

    await testDb.client.execute("DELETE FROM member WHERE id = 'm-bruno'");

    expect(await deliverableEmails()).toEqual(["ana@jaleca.com.br"]);
  });

  it("drops a user whose e-mail is no longer verified", async () => {
    await RankingSubscriptionService.saveSubscription(ana, preferences);

    await testDb.client.execute(
      "UPDATE user SET email_verified = 0 WHERE id = 'user-ana'",
    );

    expect(await deliverableEmails()).toEqual([]);
  });

  it("trusts the org boundary in workspaces without member rows", async () => {
    await RankingSubscriptionService.saveSubscription(
      { ...ana, projectId: SHARED_PROJECT },
      preferences,
    );

    expect(await deliverableEmails(SHARED_PROJECT)).toEqual([
      "ana@jaleca.com.br",
    ]);
  });
});

describe("RankingSubscriptionService delivery records", () => {
  const claim = {
    userId: ana.userId,
    projectId: PROJECT,
    frequency: "daily" as const,
    periodKey: "2026-12-13",
    rankCheckRunId: "run-1",
    now: "2026-12-13T11:00:00.000Z",
  };

  it("lets only one concurrent claim and one attempt win", async () => {
    const claims = await Promise.all(
      [1, 2, 3].map(() => RankingSubscriptionService.claimDelivery(claim)),
    );
    expect(claims.filter((result) => result.claimed)).toHaveLength(1);
    const deliveryId = claims[0]?.delivery?.id ?? "";
    expect(claims.every((result) => result.delivery?.id === deliveryId)).toBe(
      true,
    );

    const attempts = await Promise.all(
      [1, 2].map(() =>
        RankingSubscriptionService.startDeliveryAttempt(deliveryId, claim.now),
      ),
    );
    expect(attempts.filter(Boolean)).toHaveLength(1);
    expect(attempts.find(Boolean)).toMatchObject({
      status: "sending",
      attempt: 1,
      rankCheckRunId: "run-1",
    });
  });

  it("retries a failed delivery and never downgrades a sent one", async () => {
    const { delivery } = await RankingSubscriptionService.claimDelivery(claim);
    const id = delivery?.id ?? "";
    await RankingSubscriptionService.startDeliveryAttempt(id, claim.now);
    await RankingSubscriptionService.finishDelivery({
      deliveryId: id,
      status: "failed",
      errorMessage: "timeout",
      now: claim.now,
    });

    const retry = await RankingSubscriptionService.startDeliveryAttempt(
      id,
      claim.now,
    );
    expect(retry).toMatchObject({ attempt: 2, errorMessage: null });
    await RankingSubscriptionService.finishDelivery({
      deliveryId: id,
      status: "sent",
      providerMessageId: "msg-1",
      now: claim.now,
    });

    expect(
      await RankingSubscriptionService.finishDelivery({
        deliveryId: id,
        status: "failed",
        now: claim.now,
      }),
    ).toBeNull();
    expect(
      await RankingSubscriptionService.startDeliveryAttempt(id, claim.now),
    ).toBeNull();
  });
});
