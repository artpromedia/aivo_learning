import { createLogger } from "@aivo/observability";
import { hashAddress } from "../lib/address-hash.js";
import { templateTracking } from "../lib/templates.js";
import { listUnsubscribeHeaders } from "../lib/unsubscribe.js";
import type { HealthCheckOutcome } from "@aivo/observability";
import type { EmailOptions, SendResult } from "../lib/postmark.js";

const logger = createLogger("comms-svc:sendgrid");

/**
 * SendGrid mail-send adapter — the second transactional-email provider next
 * to Postmark. Deliberately fetch-based (no @sendgrid/mail dependency): the
 * v3 send call is one POST, and keeping the surface tiny means one fewer
 * supply-chain trust decision on the rail that carries MFA codes and
 * password-reset links.
 *
 * Scope: raw sends only. Template-alias rows are rendered locally by
 * renderKnownTemplate() before they reach a provider, so the only thing a
 * provider ever needs to do is deliver subject+html/text. (The legacy
 * Postmark-server-template fallback for aliases this repo cannot render
 * stays Postmark-only.)
 */

const SENDGRID_API_BASE = "https://api.sendgrid.com";

/**
 * Open/click tracking follows the per-template policy (templates.ts), with
 * one more gate: click tracking rewrites every link through the branded
 * tracking domain (url####.aivolearning.com → CNAME sendgrid.net), which
 * serves sendgrid.net's certificate until SendGrid link-branding SSL is
 * provisioned. Browsers then throw ERR_CERT_COMMON_NAME_INVALID and the apex's
 * HSTS-with-subdomains policy removes the bypass button, so a tracked link is
 * a broken link (and the open pixel loads from the same domain). Tracking
 * therefore stays off on SendGrid, even for tracked templates, until the
 * operator sets SENDGRID_LINK_BRANDING_SSL=true.
 */
export function sendgridTrackingEnabled(
  templateId: string | null | undefined,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return templateTracking(templateId) === "on" && env.SENDGRID_LINK_BRANDING_SSL === "true";
}

export function isSendgridConfigured(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return !!(env.SENDGRID_API_KEY ?? "").trim();
}

interface SendgridErrorBody {
  errors?: Array<{ message?: string; field?: string | null }>;
}

/**
 * Direct SendGrid send. Mirrors the `_sendEmailDirect` contract: resolves
 * ONLY with an explicit `sent` + provider message id, throws on everything
 * else so the outbox worker's retry / permanent-error classification stays
 * authoritative. Thrown errors carry `statusCode` (HTTP) and
 * `provider: "sendgrid"`.
 */
export async function _sendEmailViaSendgrid(
  options: EmailOptions,
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
): Promise<SendResult> {
  const key = (env.SENDGRID_API_KEY ?? "").trim();
  if (!key) {
    throw new Error("SENDGRID_API_KEY is not configured");
  }
  const fromEmail = env.FROM_EMAIL || "noreply@aivolearning.com";
  const fromName = env.FROM_NAME || "AIVO Learning";

  // SendGrid requires the content array ordered text/plain before text/html,
  // and rejects empty content values — a blank-body row that Postmark would
  // accept must not dead-letter here.
  const content: Array<{ type: string; value: string }> = [];
  if (options.textBody)
    content.push({ type: "text/plain", value: options.textBody });
  if (options.htmlBody)
    content.push({ type: "text/html", value: options.htmlBody });
  if (content.length === 0) content.push({ type: "text/plain", value: " " });

  const headers = listUnsubscribeHeaders(options.tag, options.to, env);
  const tracked = sendgridTrackingEnabled(options.tag, env);
  const payload = {
    personalizations: [{ to: [{ email: options.to }] }],
    from: { email: fromEmail, name: fromName },
    subject: options.subject || "(no subject)",
    content,
    ...(options.replyTo ? { reply_to: { email: options.replyTo } } : {}),
    ...(options.tag ? { categories: [options.tag.slice(0, 255)] } : {}),
    ...(options.metadata ? { custom_args: options.metadata } : {}),
    ...(Object.keys(headers).length ? { headers } : {}),
    tracking_settings: {
      click_tracking: { enable: tracked, enable_text: tracked },
      open_tracking: { enable: tracked },
    },
  };

  const res = await fetchImpl(`${SENDGRID_API_BASE}/v3/mail/send`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
  });

  if (res.status !== 202) {
    let detail = "";
    try {
      const body = (await res.json()) as SendgridErrorBody | null;
      detail = (body?.errors ?? [])
        .map((e) => e.message)
        .filter(Boolean)
        .join("; ");
    } catch {
      // no JSON body — the status alone will have to carry the story
    }
    const error = new Error(
      `SendGrid rejected the message: HTTP ${res.status}${detail ? ` — ${detail}` : ""}`,
    ) as Error & { statusCode?: number; provider?: string };
    error.statusCode = res.status;
    error.provider = "sendgrid";
    throw error;
  }

  const messageId = res.headers.get("x-message-id") ?? "accepted";
  logger.info(
    { toHash: hashAddress(options.to), messageId },
    "Email sent via SendGrid (direct)",
  );
  return { messageId, status: "sent" };
}

/**
 * Strict SendGrid credential/readiness probe, symmetric with pingPostmark:
 * authenticates with the configured key and requires a real 2xx. Also checks
 * that the key actually carries the `mail.send` scope — a restricted key
 * without it authenticates fine everywhere except the one endpoint that
 * matters.
 */
export async function pingSendgrid(
  key = process.env.SENDGRID_API_KEY ?? "",
  fetchImpl: typeof fetch = fetch,
): Promise<HealthCheckOutcome> {
  const started = Date.now();
  const trimmed = key.trim();
  if (!trimmed) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: "SENDGRID_API_KEY is not configured",
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5_000);
  try {
    const response = await fetchImpl(`${SENDGRID_API_BASE}/v3/scopes`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${trimmed}`,
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      let providerMessage = "";
      try {
        const body = (await response.json()) as SendgridErrorBody | null;
        const first = body?.errors?.[0]?.message;
        if (first) providerMessage = ` — ${first}`;
      } catch {
        // no JSON body — status alone will have to do
      }
      return {
        ok: false,
        latencyMs: Date.now() - started,
        error: `SendGrid credential probe returned HTTP ${response.status}${providerMessage}`,
      };
    }
    const body = (await response.json()) as { scopes?: string[] } | null;
    const scopes = body?.scopes ?? [];
    if (!scopes.includes("mail.send")) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        error:
          "SendGrid key authenticates but lacks the mail.send scope — mail cannot be sent with it",
      };
    }
    return { ok: true, latencyMs: Date.now() - started };
  } catch (error) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: error instanceof Error ? error.message : String(error),
    };
  } finally {
    clearTimeout(timeout);
  }
}
