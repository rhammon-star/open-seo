import { beforeEach, describe, expect, it, vi } from "vitest";
import { dataforseoPost } from "@/server/lib/dataforseo/core";
import { fetchAiTrackingLiveAnswer } from "@/server/lib/dataforseo/ai-tracking";

vi.mock("@/server/lib/dataforseo/core", () => ({
  dataforseoGet: vi.fn(),
  dataforseoPost: vi.fn(),
}));

const BRAZIL = { locationCode: 2076, languageCode: "pt" };
const task = { tag: "answer-1", prompt: "melhor jaleco" };

function liveResponse(entry: Record<string, unknown>) {
  return { status_code: 20000, tasks: [{ cost: 0.004, ...entry }] };
}

describe("Google AI Mode collection", () => {
  beforeEach(() => {
    vi.mocked(dataforseoPost).mockResolvedValue(
      liveResponse({ status_code: 20000, result: [{ items: [] }] }),
    );
  });

  it("asks the AI Mode endpoint in pt-BR without AI Overview options", async () => {
    const answer = await fetchAiTrackingLiveAnswer({
      ...BRAZIL,
      engine: "google_ai_mode",
      task,
    });
    const [path, body] = vi.mocked(dataforseoPost).mock.calls[0];
    expect(path).toBe("/v3/serp/google/ai_mode/live/advanced");
    expect(body).toEqual([
      {
        keyword: "melhor jaleco",
        location_code: 2076,
        language_code: "pt-BR",
        tag: "answer-1",
      },
    ]);
    expect(answer).toMatchObject({
      data: { status: "completed", result: { items: [] } },
      billing: { costUsd: 0.004 },
    });
  });

  it("fails only the answer when DataForSEO rejects the market", async () => {
    vi.mocked(dataforseoPost).mockResolvedValue(
      liveResponse({
        status_code: 40501,
        status_message: "Invalid Field: 'location_code'.",
      }),
    );
    const answer = await fetchAiTrackingLiveAnswer({
      ...BRAZIL,
      engine: "google_ai_mode",
      task,
    });
    expect(answer.data).toMatchObject({
      status: "failed",
      code: "INTERNAL_ERROR",
      retryable: false,
    });
  });
});
