import { describe, expect, it, vi } from "vitest";
import {
  createLoopsRankingTransport,
  type RankingTransportMessage,
} from "./rankingTransport";

function makeMessage(
  overrides: Partial<RankingTransportMessage> = {},
): RankingTransportMessage {
  return {
    to: "ana@jaleca.com.br",
    idempotencyKey: "rd:d:2026-12-13:0123456789abcdef0123456789abcdef",
    subject: "Jaleca: 13/12/2026 · 1 subiram, 0 caíram",
    text: "Resumo diário de posições monitoradas.",
    html: "<p>Resumo diário</p>",
    projectName: "Jaleca",
    date: "2026-12-13",
    period: "daily",
    reportUrl: "https://app.openseo.so/p/proj-1#movimentos",
    preferencesUrl: "https://app.openseo.so/p/proj-1#movimentos-preferencias",
    ...overrides,
  };
}

describe("createLoopsRankingTransport", () => {
  it("reports unconfigured and never calls fetch when credentials are missing", async () => {
    const fetchFn = vi.fn<typeof fetch>();
    const transport = createLoopsRankingTransport({
      apiKey: "loops-key",
      transactionalId: "",
      fetchFn,
    });

    expect(transport.isConfigured).toBe(false);
    const result = await transport.send(makeMessage());

    expect(result.status).toBe("unconfigured");
    if (result.status === "unconfigured") {
      expect(result.reason).toContain("LOOPS_TRANSACTIONAL_RANKING_DIGEST_ID");
    }
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("sends Loops transactional payload with Idempotency-Key and handles 200 and 409 replay", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, id: "msg-123" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: false, message: "Duplicate" }), {
          status: 409,
          headers: { "Content-Type": "application/json" },
        }),
      );

    const transport = createLoopsRankingTransport({
      apiKey: "loops-secret",
      transactionalId: "tmpl-ranking",
      fetchFn,
    });
    const message = makeMessage();

    const first = await transport.send(message);
    const replay = await transport.send(message);

    expect(first).toEqual({
      status: "sent",
      duplicate: false,
      providerMessageId: "msg-123",
    });
    expect(replay).toEqual({
      status: "sent",
      duplicate: true,
      providerMessageId: null,
    });

    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe("https://app.loops.so/api/v1/transactional");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer loops-secret",
      "Idempotency-Key": message.idempotencyKey,
    });
    expect(typeof init?.body).toBe("string");
    const parsedBody: unknown =
      typeof init?.body === "string" ? JSON.parse(init.body) : null;
    expect(parsedBody).toEqual({
      transactionalId: "tmpl-ranking",
      email: "ana@jaleca.com.br",
      addToAudience: false,
      dataVariables: {
        subject: message.subject,
        html: message.html,
        text: message.text,
        projectName: "Jaleca",
        date: "2026-12-13",
        period: "daily",
        periodLabel: "diário",
        reportUrl: message.reportUrl,
        preferencesUrl: message.preferencesUrl,
      },
    });
  });

  it("classifies 429, 503 and network errors as transient and 400 as permanent", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Rate limit" }), {
          status: 429,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Upstream down" }), {
          status: 503,
        }),
      )
      .mockRejectedValueOnce(new Error("network timeout"))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: "Invalid template" }), {
          status: 400,
        }),
      );

    const transport = createLoopsRankingTransport({
      apiKey: "loops-secret",
      transactionalId: "tmpl-ranking",
      fetchFn,
    });

    expect(await transport.send(makeMessage())).toEqual({
      status: "transient_error",
      statusCode: 429,
      message: "Rate limit",
    });
    expect(await transport.send(makeMessage())).toEqual({
      status: "transient_error",
      statusCode: 503,
      message: "Upstream down",
    });
    expect(await transport.send(makeMessage())).toEqual({
      status: "transient_error",
      statusCode: null,
      message: "network timeout",
    });
    expect(await transport.send(makeMessage())).toEqual({
      status: "permanent_error",
      statusCode: 400,
      message: "Invalid template",
    });
  });

  it("rejects unsafe links before calling fetch", async () => {
    const fetchFn = vi.fn<typeof fetch>();
    const transport = createLoopsRankingTransport({
      apiKey: "loops-secret",
      transactionalId: "tmpl-ranking",
      fetchFn,
    });

    await expect(
      transport.send(makeMessage({ reportUrl: "javascript:alert(1)" })),
    ).rejects.toThrow();
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
