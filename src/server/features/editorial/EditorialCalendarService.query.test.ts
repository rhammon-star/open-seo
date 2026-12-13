import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type * as ServiceModule from "./EditorialCalendarService";

vi.mock("cloudflare:workers", () => ({ env: { DATABASE_PROVIDER: "d1" } }));

let client: Client;
let EditorialCalendarService: typeof ServiceModule.EditorialCalendarService;

beforeAll(async () => {
  client = createClient({ url: "file::memory:" });
  // Load the real service after installing the in-memory database.
  vi.doMock("@/db", () => ({ db: drizzle(client) }));
  await client.executeMultiple(`
    CREATE TABLE saved_keywords (id TEXT PRIMARY KEY, project_id TEXT, keyword TEXT,
      location_code INTEGER, language_code TEXT);
    CREATE TABLE saved_keyword_tags (id TEXT PRIMARY KEY, project_id TEXT, name TEXT);
    CREATE TABLE saved_keyword_tag_assignments (saved_keyword_id TEXT, tag_id TEXT);
    CREATE TABLE keyword_metrics (project_id TEXT, keyword TEXT, location_code INTEGER,
      language_code TEXT, monthly_searches TEXT);
    CREATE TABLE user (id TEXT PRIMARY KEY, name TEXT, email TEXT);
    CREATE TABLE member (id TEXT PRIMARY KEY, organization_id TEXT, user_id TEXT);
    CREATE TABLE editorial_calendar_items (id TEXT PRIMARY KEY, project_id TEXT NOT NULL,
      saved_keyword_id TEXT NOT NULL UNIQUE, scheduled_date TEXT NOT NULL, status TEXT NOT NULL,
      assignee_user_id TEXT, target_url TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    INSERT INTO saved_keyword_tags VALUES ('tag-a', 'p1', 'Pauta'), ('tag-b', 'p2', 'Pauta');
    INSERT INTO saved_keywords VALUES
      ('k1', 'p1', 'jaleco médico', 2076, 'pt'),
      ('k2', 'p1', 'Jaleco Medico', 2076, 'pt'),
      ('k3', 'p2', 'scrub', 2076, 'pt');
    INSERT INTO saved_keyword_tag_assignments VALUES ('k1', 'tag-a'), ('k2', 'tag-a'), ('k3', 'tag-b');
    INSERT INTO user VALUES ('u1', 'Ana', 'ana@example.com');
    INSERT INTO member VALUES ('m1', 'org1', 'u1');
  `);
  ({ EditorialCalendarService } = await import("./EditorialCalendarService"));
});

const base = {
  projectId: "p1",
  status: "planned" as const,
  assigneeUserId: null,
  targetUrl: null,
};

describe("EditorialCalendarService", () => {
  it("saves, moves and reads back topics, warning on duplicates", async () => {
    await EditorialCalendarService.scheduleTopic(
      { ...base, savedKeywordId: "k1", scheduledDate: "2027-01-10" },
      "org1",
    );
    const second = await EditorialCalendarService.scheduleTopic(
      {
        ...base,
        savedKeywordId: "k2",
        scheduledDate: "2027-01-12",
        assigneeUserId: "u1",
      },
      "org1",
    );
    expect(second.duplicates).toEqual(["jaleco médico"]);

    await EditorialCalendarService.scheduleTopic(
      { ...base, savedKeywordId: "k1", scheduledDate: "2027-02-03" },
      "org1",
    );
    const { topics, members } = await EditorialCalendarService.getCalendar(
      "p1",
      "org1",
    );
    expect(members.map((m) => m.userId)).toEqual(["u1"]);
    expect(
      topics.map((t) => [t.savedKeywordId, t.item?.scheduledDate]),
    ).toEqual([
      ["k2", "2027-01-12"],
      ["k1", "2027-02-03"],
    ]);
    // No trend data: still schedulable, just no suggested window.
    expect(topics[0].suggestedWindow).toBeNull();
  });

  it("does not schedule another project's topic", async () => {
    await expect(
      EditorialCalendarService.scheduleTopic(
        { ...base, savedKeywordId: "k3", scheduledDate: "2027-01-10" },
        "org1",
      ),
    ).rejects.toThrow("Pauta não encontrada");
  });
});
