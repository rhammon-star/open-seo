import { AppError } from "@/server/lib/errors";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { providerBudgetRepository } from "./providerBudgetRepository";

/**
 * Self-hosted spend caps per paid provider. Each call reserves its estimate
 * on every configured period (UTC day / month) before it runs, then settles
 * to the real cost. Unset limits mean no cap. Hosted mode never comes here:
 * its spend goes through Autumn credits.
 *
 *   DATAFORSEO_BUDGET_DAILY_USD, DATAFORSEO_BUDGET_MONTHLY_USD
 *   OPENROUTER_BUDGET_DAILY_USD, OPENROUTER_BUDGET_MONTHLY_USD
 */
type Provider = "dataforseo" | "openrouter";
type PeriodKind = "day" | "month";

const PERIOD_KINDS: PeriodKind[] = ["day", "month"];
const MICROS_PER_USD = 1_000_000;

type Hold = { period: string; micros: number };

function toMicros(usd: number): number {
  return Math.max(0, Math.ceil(usd * MICROS_PER_USD));
}

function periodKey(kind: PeriodKind, now: Date): string {
  const iso = now.toISOString();
  return kind === "day"
    ? `day:${iso.slice(0, 10)}`
    : `month:${iso.slice(0, 7)}`;
}

async function readLimitUsd(
  provider: Provider,
  kind: PeriodKind,
): Promise<number | null> {
  const name = `${provider.toUpperCase()}_BUDGET_${kind === "day" ? "DAILY" : "MONTHLY"}_USD`;
  const raw = await getOptionalEnvValue(name);
  if (raw === undefined) return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${name} must be a non-negative number of USD`);
  }
  return value;
}

function budgetExceeded(
  provider: Provider,
  kind: PeriodKind,
  limitUsd: number,
) {
  const name = provider === "dataforseo" ? "DataForSEO" : "OpenRouter";
  const window = kind === "day" ? "diário" : "mensal";
  return new AppError(
    "RATE_LIMITED",
    `Limite ${window} de gasto com ${name} (US$ ${limitUsd}) atingido. ` +
      `Os dados já salvos continuam disponíveis; aguarde a virada do período ` +
      `ou aumente ${provider.toUpperCase()}_BUDGET_${kind === "day" ? "DAILY" : "MONTHLY"}_USD.`,
  );
}

async function release(provider: Provider, holds: Hold[]) {
  for (const hold of holds) {
    await providerBudgetRepository.adjust(provider, hold.period, -hold.micros);
  }
}

async function reserve(
  provider: Provider,
  estimateUsd: number,
  now: Date,
): Promise<Hold[]> {
  const micros = toMicros(estimateUsd);
  const holds: Hold[] = [];
  for (const kind of PERIOD_KINDS) {
    const limitUsd = await readLimitUsd(provider, kind);
    if (limitUsd === null) continue;
    const period = periodKey(kind, now);
    const ok = await providerBudgetRepository.tryAdd(
      provider,
      period,
      micros,
      toMicros(limitUsd),
    );
    if (!ok) {
      await release(provider, holds);
      throw budgetExceeded(provider, kind, limitUsd);
    }
    holds.push({ period, micros });
  }
  return holds;
}

/**
 * What a failed call cost: a number when the provider reported it, `null`
 * when unknown (timeout, dropped connection). An unknown cost keeps the whole
 * estimate reserved, so an uncertain failure can't be retried past the cap.
 */
type FailureCost = (error: unknown) => number | null;

export async function withProviderBudget<R>(
  provider: Provider,
  estimateUsd: number,
  execute: () => Promise<R>,
  cost: { ofResult: (result: R) => number; ofFailure: FailureCost },
  now: Date = new Date(),
): Promise<R> {
  const holds = await reserve(provider, estimateUsd, now);
  if (holds.length === 0) return execute();

  let actualUsd: number | null;
  let result: R;
  try {
    result = await execute();
    actualUsd = cost.ofResult(result);
  } catch (error) {
    actualUsd = cost.ofFailure(error);
    if (actualUsd !== null) await settle(provider, holds, actualUsd);
    throw error;
  }
  await settle(provider, holds, actualUsd);
  return result;
}

/** Settles each hold on its own period, so a call crossing midnight or month end lands where it was reserved. */
async function settle(provider: Provider, holds: Hold[], actualUsd: number) {
  const actual = toMicros(actualUsd);
  for (const hold of holds) {
    await providerBudgetRepository.adjust(
      provider,
      hold.period,
      actual - hold.micros,
    );
  }
}
