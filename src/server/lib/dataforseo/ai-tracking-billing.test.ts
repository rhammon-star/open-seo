import { beforeEach, describe, expect, it, vi } from "vitest";
import { postAiTrackingTasksOnHold } from "./ai-tracking-billing";

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  tryAdd: vi.fn(),
  adjust: vi.fn(),
}));
vi.mock("cloudflare:workers", () => ({ env: {} }));
vi.mock("@/server/lib/runtime-env", () => ({
  isHostedServerAuthMode: async () => false,
  getOptionalEnvValue: async (name: string) =>
    name === "DATAFORSEO_BUDGET_DAILY_USD" ? "1" : undefined,
}));
vi.mock("@/server/lib/dataforseo/ai-tracking", () => ({
  postAiTrackingTasks: mocks.post,
  fetchAiTrackingLiveAnswer: vi.fn(),
}));
vi.mock("@/server/features/provider-budget/providerBudgetRepository", () => ({
  providerBudgetRepository: { tryAdd: mocks.tryAdd, adjust: mocks.adjust },
}));

const customer = {
  organizationId: "organization",
  userId: "user",
  userEmail: "user@example.com",
};
const input = {
  engine: "chatgpt" as const,
  tasks: [{ tag: "a", prompt: "p" }],
  locationCode: 2076,
  languageCode: "pt",
};

beforeEach(() => {
  mocks.post.mockResolvedValue({
    data: [{ tag: "a", taskId: "t", costUsd: 0.002 }],
    billing: { path: [], costUsd: 0.002 },
  });
});

describe("postAiTrackingTasksOnHold (self-hosted)", () => {
  it("posts nothing when the DataForSEO budget is spent", async () => {
    mocks.tryAdd.mockResolvedValue(false);
    await expect(postAiTrackingTasksOnHold(customer, input)).rejects.toThrow(
      expect.objectContaining({ code: "RATE_LIMITED" }),
    );
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it("posts within budget and settles the real cost once", async () => {
    mocks.tryAdd.mockResolvedValue(true);
    const result = await postAiTrackingTasksOnHold(customer, input);
    expect(result).toEqual({
      tasks: [{ tag: "a", taskId: "t", costUsd: 0.002 }],
      hold: null,
    });
    expect(mocks.post).toHaveBeenCalledOnce();
    const [[, , reserved]] = mocks.tryAdd.mock.calls;
    expect(mocks.adjust).toHaveBeenCalledExactlyOnceWith(
      "dataforseo",
      expect.stringMatching(/^day:/),
      2000 - reserved,
    );
  });
});
