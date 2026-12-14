import { isHostedServerAuthMode } from "@/server/lib/runtime-env";
import { withProviderBudget } from "./providerBudget";

/**
 * Upper bound reserved per OpenRouter request before it is sent. Settled to
 * the real `usage.cost` the response reports (usage accounting is on).
 */
const ESTIMATE_USD = 0.25;

/** The last `"cost": <number>` in a JSON or SSE body: OpenRouter's usage.cost. */
function reportedCost(body: string): number | null {
  const matches = [...body.matchAll(/"cost"\s*:\s*([0-9.eE+-]+)/g)];
  const value = Number(matches.at(-1)?.[1]);
  return Number.isFinite(value) ? value : null;
}

/**
 * fetch for the OpenRouter provider that runs each request through the
 * self-hosted spend cap. The response is handed back as soon as it arrives
 * (streams keep streaming); the hold settles once the body has been read.
 * Hosted mode bills through Autumn and skips this.
 */
export const openRouterBudgetFetch: typeof fetch = async (input, init) => {
  if (await isHostedServerAuthMode()) return fetch(input, init);
  return new Promise<Response>((resolve, reject) => {
    withProviderBudget(
      "openrouter",
      ESTIMATE_USD,
      async () => {
        const response = await fetch(input, init);
        if (!response.body) {
          resolve(response);
          return { ok: response.ok, body: "" };
        }
        const [forCaller, forMeter] = response.body.tee();
        resolve(
          new Response(forCaller, {
            status: response.status,
            statusText: response.statusText,
            headers: response.headers,
          }),
        );
        return { ok: response.ok, body: await new Response(forMeter).text() };
      },
      {
        // OpenRouter does not charge refused requests; a success without a
        // reported cost keeps the estimate.
        ofResult: (result) =>
          result.ok ? (reportedCost(result.body) ?? ESTIMATE_USD) : 0,
        // Network failure: unknown whether it was billed.
        ofFailure: () => null,
      },
    ).catch(reject);
  });
};
