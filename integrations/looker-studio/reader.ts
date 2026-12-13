import { requestSchema, responseSchema, type ReportRow } from "./schema";

/**
 * Lê o relatório exportado de um projeto. O token é revogável (revogue no
 * OpenSEO e a leitura passa a falhar com 401/403) e nunca é logado.
 */
export async function readReport(
  input: unknown,
  fetchImpl: typeof fetch = fetch,
): Promise<ReportRow[]> {
  const req = requestSchema.parse(input);
  const url = new URL("/export/rank-tracking", req.baseUrl);
  url.searchParams.set("projectId", req.projectId);
  url.searchParams.set("from", req.from);
  url.searchParams.set("to", req.to);

  const res = await fetchImpl(url, {
    headers: { Authorization: `Bearer ${req.token}` },
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error("Credencial inválida ou revogada");
  }
  if (!res.ok) throw new Error(`Falha na exportação (HTTP ${res.status})`);

  const body = responseSchema.parse(await res.json());
  if (body.projectId !== req.projectId) {
    throw new Error("Resposta de outro projeto rejeitada");
  }
  return body.rows;
}
