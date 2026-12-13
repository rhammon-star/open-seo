import { describe, expect, it } from "vitest";
import { readReport } from "./reader";

const input = {
  baseUrl: "https://example.test",
  projectId: "p1",
  token: "t",
  from: "2026-01-01",
  to: "2026-01-31",
};
const reply = (status: number, body: unknown = {}) =>
  (() => Promise.resolve(Response.json(body, { status }))) as typeof fetch;

describe("readReport", () => {
  it("lê amostra do projeto", async () => {
    const rows = [
      { date: "2026-01-02", keyword: "jaleca", device: "mobile", position: 3, clicks: 5, impressions: 90 },
    ];
    expect(await readReport(input, reply(200, { projectId: "p1", rows }))).toEqual(rows);
  });

  it("rejeita dados de outro projeto", async () => {
    await expect(
      readReport(input, reply(200, { projectId: "p2", rows: [] })),
    ).rejects.toThrow("outro projeto");
  });

  it("falha com token revogado", async () => {
    await expect(readReport(input, reply(401))).rejects.toThrow("revogada");
  });

  it("valida intervalo de datas", async () => {
    await expect(
      readReport({ ...input, from: "2026-02-01" }, reply(200)),
    ).rejects.toThrow();
  });
});
