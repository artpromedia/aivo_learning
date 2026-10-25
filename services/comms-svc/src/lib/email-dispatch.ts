import { createLogger } from "@aivo/observability";
import { hashAddress } from "./address-hash.js";
import {
  _sendEmailDirect,
  isConfigured as isPostmarkConfigured,
  type EmailOptions,
  type SendResult,
} from "./postmark.js";
import {
  _sendEmailViaSendgrid,
  isSendgridConfigured,
} from "../providers/sendgrid.js";

const logger = createLogger("comms-svc:email-dispatch");

/**
 * Provider-agnostic delivery policy for the transactional-email rail.
 *
 * Postmark and SendGrid are both first-class senders. EMAIL_PROVIDER_PRIMARY
 * ("postmark", the default, or "sendgrid") picks who is tried first; the other
 * provider — when its credential is configured — is the automatic fallback.
 * Failover happens only for errors a different provider could plausibly get
 * right (network failures, 5xx, rate limits, auth/account problems). Errors
 * that indict the message itself (invalid recipient, oversize payload,
 * malformed envelope) are rethrown untouched so the outbox worker dead-letters
 * them instead of hammering a second provider with the same bad envelope.
 *
 * Provider attribution rides on the outbox row's provider_message_id:
 * bare ids are Postmark MessageIDs (unchanged, so webhook reconciliation and
 * historical rows keep working); SendGrid ids carry a "sendgrid:" prefix.
 */

export type EmailProviderName = "postmark" | "sendgrid";

export function primaryEmailProvider(
  env: NodeJS.ProcessEnv = process.env,
): EmailProviderName {
  const raw = (env.EMAIL_PROVIDER_PRIMARY ?? "postmark").trim().toLowerCase();
  return raw === "sendgrid" ? "sendgrid" : "postmark";
}

export interface ProviderAvailability {
  postmark: () => boolean;
  sendgrid: () => boolean;
}

const defaultAvailability: ProviderAvailability = {
  postmark: () => isPostmarkConfigured(),
  sendgrid: () => isSendgridConfigured(),
};

/** Configured providers in try-order: primary first, then the fallback. */
export function configuredEmailProviders(
  env: NodeJS.ProcessEnv = process.env,
  avail: ProviderAvailability = defaultAvailability,
): EmailProviderName[] {
  const order: EmailProviderName[] =
    primaryEmailProvider(env) === "sendgrid"
      ? ["sendgrid", "postmark"]
      : ["postmark", "sendgrid"];
  return order.filter((p) => avail[p]());
}

/**
 * Route-level "is email available at all" — what the /internal/* endpoints
 * actually need to know. Postmark-specific configuration questions belong to
 * isConfigured()/isSendgridConfigured() directly.
 */
export function isEmailConfigured(
  env: NodeJS.ProcessEnv = process.env,
  avail: ProviderAvailability = defaultAvailability,
): boolean {
  return configuredEmailProviders(env, avail).length > 0;
}

/**
 * Provider ErrorCodes/status that indict the MESSAGE (Postmark ErrorCode
 * space): retrying — on this provider or any other — cannot succeed.
 */
const PERMANENT_PROVIDER_ERROR_CODES = new Set<number>([
  300, // Invalid email request
  400, // Invalid JSON
  406, // Inactive recipient
  409, // JSON error
  413, // Message too large
  422, // Invalid template
  501, // Template not found
]);

/**
 * Account-level Postmark ErrorCodes: the credential/account is the problem,
 * not the message. Never permanent — a rotation or an approval fixes them —
 * and always failover-eligible.
 */
const ACCOUNT_LEVEL_PROVIDER_ERROR_CODES = new Set<number>([
  10, // Bad or missing API token
  405, // Account is pending review
  412, // Account is inactive
]);

/**
 * Permanent = dead-letter, no retry, no failover. HTTP 401/403/429 are
 * explicitly NOT permanent: an auth failure is fixed by rotating a secret and
 * a rate limit by waiting, and both are exactly the situations a second
 * provider exists for.
 */
export function isPermanentError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = (err as { code?: unknown }).code;
  if (typeof code === "number" && ACCOUNT_LEVEL_PROVIDER_ERROR_CODES.has(code))
    return false;
  if (typeof code === "number" && PERMANENT_PROVIDER_ERROR_CODES.has(code))
    return true;
  const status = (err as { statusCode?: unknown }).statusCode;
  if (
    typeof status === "number" &&
    status >= 400 &&
    status < 500 &&
    status !== 401 &&
    status !== 403 &&
    status !== 429
  ) {
    return true;
  }
  return false;
}

export interface ProviderSendImpls {
  postmark?: (options: EmailOptions) => Promise<SendResult>;
  sendgrid?: (options: EmailOptions) => Promise<SendResult>;
}

/** Stamp provider attribution into the id the outbox row will store. */
function attributedMessageId(
  provider: EmailProviderName,
  messageId: string,
): string {
  return provider === "postmark" ? messageId : `${provider}:${messageId}`;
}

/**
 * Send one raw email through the configured provider chain. Throws when every
 * eligible provider failed (or the first permanent error is hit); the thrown
 * error keeps the last provider's `code`/`statusCode` so the worker's
 * permanent/retryable classification still sees provider truth, and its
 * message names every provider that was tried.
 */
export async function sendRawWithFailover(
  options: EmailOptions,
  impls: ProviderSendImpls = {},
  env: NodeJS.ProcessEnv = process.env,
  avail: ProviderAvailability = defaultAvailability,
): Promise<SendResult> {
  const providers = configuredEmailProviders(env, avail);
  if (providers.length === 0) {
    throw new Error(
      "no transactional email provider is configured — set POSTMARK_API_TOKEN and/or SENDGRID_API_KEY",
    );
  }

  const failures: string[] = [];
  let lastError: unknown = null;
  for (const provider of providers) {
    const send =
      provider === "postmark"
        ? (impls.postmark ?? _sendEmailDirect)
        : (impls.sendgrid ?? ((o: EmailOptions) => _sendEmailViaSendgrid(o)));
    try {
      const result = await send(options);
      if (failures.length > 0) {
        logger.warn(
          { toHash: hashAddress(options.to), provider, failedFirst: failures },
          "email delivered via fallback provider",
        );
      }
      return {
        ...result,
        messageId: attributedMessageId(provider, result.messageId),
      };
    } catch (err) {
      lastError = err;
      const message = err instanceof Error ? err.message : String(err);
      failures.push(`${provider}: ${message}`);
      if (isPermanentError(err)) break; // same envelope fails everywhere — don't spray it
      logger.warn(
        { toHash: hashAddress(options.to), provider, error: message },
        "email provider send failed; trying next configured provider",
      );
    }
  }

  // Preserve the classification fields of the decisive (last) error while
  // making last_error tell the whole multi-provider story.
  if (lastError instanceof Error && failures.length > 1) {
    lastError.message = failures.join("; ");
  }
  throw lastError instanceof Error ? lastError : new Error(failures.join("; "));
}
