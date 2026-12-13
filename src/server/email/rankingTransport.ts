import { z } from "zod";
import { safeUrl } from "@/server/email/rankingDigest/rankingDigestHtml";
import { getOptionalEnvValue } from "@/server/lib/runtime-env";
import { RANKING_ALERT_FREQUENCIES } from "@/types/schemas/rankingSubscriptions";

const LOOPS_TRANSACTIONAL_URL = "https://app.loops.so/api/v1/transactional";
const REQUEST_TIMEOUT_MS = 10_000;

const safeHttpUrlSchema = z
  .string()
  .trim()
  .refine((value) => safeUrl(value) !== null, {
    message: "URL must be a safe http(s) link",
  });

const rankingTransportMessageSchema = z.object({
  to: z.string().trim().email(),
  idempotencyKey: z.string().trim().min(1).max(100),
  subject: z.string().trim().min(1).max(300),
  text: z.string().min(1),
  html: z.string().min(1),
  projectName: z.string().trim().min(1).max(200),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  period: z.enum(RANKING_ALERT_FREQUENCIES),
  reportUrl: safeHttpUrlSchema,
  preferencesUrl: safeHttpUrlSchema,
});

export type RankingTransportMessage = z.infer<
  typeof rankingTransportMessageSchema
>;

export type RankingTransportSendResult =
  | {
      status: "sent";
      duplicate: boolean;
      providerMessageId: string | null;
    }
  | {
      status: "transient_error";
      statusCode: number | null;
      message: string;
    }
  | {
      status: "permanent_error";
      statusCode: number;
      message: string;
    }
  | {
      status: "unconfigured";
      reason: string;
    };

export type RankingEmailTransport = {
  readonly isConfigured: boolean;
  readonly unconfiguredReason: string | null;
  send(message: RankingTransportMessage): Promise<RankingTransportSendResult>;
};

const loopsResponseSchema = z
  .object({
    id: z.string().optional(),
    messageId: z.string().optional(),
    message: z.string().optional(),
    error: z.string().optional(),
  })
  .passthrough();

function parseLoopsBody(raw: unknown): {
  providerMessageId: string | null;
  errorMessage: string | null;
} {
  const parsed = loopsResponseSchema.safeParse(raw);
  if (!parsed.success) {
    return { providerMessageId: null, errorMessage: null };
  }
  const providerMessageId = parsed.data.id ?? parsed.data.messageId ?? null;
  const errorMessage = parsed.data.message ?? parsed.data.error ?? null;
  return { providerMessageId, errorMessage };
}

function isTransientHttpStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

function describeMissingConfig(
  apiKey: string | null,
  transactionalId: string | null,
): string | null {
  const missing: string[] = [];
  if (!apiKey) missing.push("LOOPS_API_KEY");
  if (!transactionalId) missing.push("LOOPS_TRANSACTIONAL_RANKING_DIGEST_ID");
  if (missing.length === 0) return null;
  return `Provedor de e-mail ausente (${missing.join(", ")}).`;
}

function trimOptional(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/**
 * Loops transactional transport for ranking digests.
 *
 * Uses `POST /api/v1/transactional` with `addToAudience: false` and the
 * `Idempotency-Key` header (24h provider-side deduplication; HTTP 409 counts
 * as an already-queued delivery). Never sends or reports delivery when the
 * provider credentials or transactional template ID are absent.
 */
export function createLoopsRankingTransport(options: {
  apiKey?: string | null;
  transactionalId?: string | null;
  fetchFn?: typeof fetch;
}): RankingEmailTransport {
  const apiKey = trimOptional(options.apiKey);
  const transactionalId = trimOptional(options.transactionalId);
  const unconfiguredReason = describeMissingConfig(apiKey, transactionalId);
  const fetchFn = options.fetchFn ?? globalThis.fetch;

  if (!apiKey || !transactionalId || unconfiguredReason) {
    return {
      isConfigured: false,
      unconfiguredReason:
        unconfiguredReason ?? "Provedor de e-mail não configurado.",
      send() {
        return Promise.resolve({
          status: "unconfigured",
          reason: unconfiguredReason ?? "Provedor de e-mail não configurado.",
        });
      },
    };
  }

  return {
    isConfigured: true,
    unconfiguredReason: null,
    async send(rawMessage) {
      const message = rankingTransportMessageSchema.parse(rawMessage);
      let response: Response;
      try {
        response = await fetchFn(LOOPS_TRANSACTIONAL_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
            "Idempotency-Key": message.idempotencyKey,
          },
          body: JSON.stringify({
            transactionalId,
            email: message.to,
            addToAudience: false,
            dataVariables: {
              subject: message.subject,
              html: message.html,
              text: message.text,
              projectName: message.projectName,
              date: message.date,
              period: message.period,
              periodLabel: message.period === "daily" ? "diário" : "semanal",
              reportUrl: message.reportUrl,
              preferencesUrl: message.preferencesUrl,
            },
          }),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch (error) {
        const reason =
          error instanceof Error ? error.message : "Erro de rede no provedor";
        return {
          status: "transient_error",
          statusCode: null,
          message: reason,
        };
      }

      const body = await response.json().catch(() => null);
      const { providerMessageId, errorMessage } = parseLoopsBody(body);

      if (response.status === 409) {
        return {
          status: "sent",
          duplicate: true,
          providerMessageId,
        };
      }

      if (response.ok) {
        return {
          status: "sent",
          duplicate: false,
          providerMessageId,
        };
      }

      const detail = errorMessage ?? `HTTP ${response.status}`;
      if (isTransientHttpStatus(response.status)) {
        return {
          status: "transient_error",
          statusCode: response.status,
          message: detail,
        };
      }

      return {
        status: "permanent_error",
        statusCode: response.status,
        message: detail,
      };
    },
  };
}

export async function resolveRankingTransportFromEnv(): Promise<RankingEmailTransport> {
  const [apiKey, transactionalId] = await Promise.all([
    getOptionalEnvValue("LOOPS_API_KEY"),
    getOptionalEnvValue("LOOPS_TRANSACTIONAL_RANKING_DIGEST_ID"),
  ]);
  return createLoopsRankingTransport({ apiKey, transactionalId });
}
