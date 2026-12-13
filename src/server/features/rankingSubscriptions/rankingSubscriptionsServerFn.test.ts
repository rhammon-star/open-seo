import { describe, expect, it, vi } from "vitest";
import type { z } from "zod";
import { saveRankingSubscription } from "@/serverFunctions/rankingSubscriptions";

const { saveSubscription } = vi.hoisted(() => ({ saveSubscription: vi.fn() }));

vi.mock(
  "@/server/features/rankingSubscriptions/RankingSubscriptionService",
  () => ({ RankingSubscriptionService: { saveSubscription } }),
);
vi.mock("@/serverFunctions/middleware", () => ({ requireProjectContext: [] }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({
    middleware: () => ({
      validator: (schema: z.ZodType) => ({
        handler:
          (handler: (input: { data: unknown; context: unknown }) => unknown) =>
          async ({ data }: { data: unknown }) =>
            handler({
              data: schema.parse(data),
              context: {
                userId: "user-session",
                userEmail: "ana@jaleca.com.br",
                emailVerified: true,
                projectId: "project-authorized",
              },
            }),
      }),
    }),
  }),
}));

describe("saveRankingSubscription", () => {
  it("takes the user and e-mail from the session, never from the payload", async () => {
    await saveRankingSubscription({
      data: {
        projectId: "project-authorized",
        enabled: true,
        frequency: "daily",
        timezone: "America/Sao_Paulo",
        sendHour: 8,
        weeklyDay: 1,
        minPositionChange: 3,
        // @ts-expect-error -- a forged payload field must be ignored
        userId: "someone-else",
        email: "billing@example.com",
      },
    });

    expect(saveSubscription).toHaveBeenCalledWith(
      {
        userId: "user-session",
        userEmail: "ana@jaleca.com.br",
        emailVerified: true,
        projectId: "project-authorized",
      },
      {
        enabled: true,
        frequency: "daily",
        timezone: "America/Sao_Paulo",
        sendHour: 8,
        weeklyDay: 1,
        minPositionChange: 3,
      },
    );
  });

  it("rejects an unknown time zone", async () => {
    await expect(
      saveRankingSubscription({
        data: {
          projectId: "project-authorized",
          enabled: true,
          frequency: "daily",
          timezone: "Mars/Olympus",
          sendHour: 8,
          weeklyDay: 1,
          minPositionChange: 3,
        },
      }),
    ).rejects.toThrow();
  });
});
