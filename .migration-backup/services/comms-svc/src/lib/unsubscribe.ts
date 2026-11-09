import crypto from "node:crypto";
import { templateUnsubscribeCategory } from "./templates.js";

/**
 * Signed, stateless unsubscribe tokens: one per (recipient, category).
 *
 *   v1.<base64url(JSON{h, c})>.<base64url(HMAC-SHA256)>
 *
 * `h` is the full sha256 hex of the normalized address (never the address
 * itself, so the URL a mail client, proxy or log sees carries no address) and
 * `c` the opt-out category. The token is deterministic, so the
 * List-Unsubscribe header and the footer link of one email are the same URL,
 * and it does not expire: RFC 8058 links must keep working after the mail is
 * read. Replaying it only repeats an idempotent opt-out.
 *
 * Key: COMMS_UNSUBSCRIBE_SECRET when set, else derived from the internal
 * service key with a domain label (the internal key is mandatory in every
 * deployed environment). Rotating whichever key is in use invalidates links
 * already sent; their recipients can still opt out from a newer email.
 */

const TOKEN_VERSION = "v1";
const KEY_LABEL = "aivo-comms-unsubscribe-v1";
const CATEGORY_RE = /^[a-z][a-z0-9_]{0,63}$/;

export const ONE_CLICK_POST_VALUE = "List-Unsubscribe=One-Click";

export function normalizedAddressHash(address: string): string {
  return crypto.createHash("sha256").update(address.trim().toLowerCase()).digest("hex");
}

function signingKey(env: NodeJS.ProcessEnv): Buffer {
  const explicit = (env.COMMS_UNSUBSCRIBE_SECRET ?? "").trim();
  if (explicit) return Buffer.from(explicit, "utf8");
  const internal = (env.INTERNAL_SERVICE_KEY || env.INTERNAL_SERVICE_TOKEN || "").trim();
  if (internal) return crypto.createHmac("sha256", internal).update(KEY_LABEL).digest();
  if (env.NODE_ENV === "production" || env.NODE_ENV === "staging") {
    throw new Error("unsubscribe signing key unavailable: set COMMS_UNSUBSCRIBE_SECRET or INTERNAL_SERVICE_KEY");
  }
  return Buffer.from(`${KEY_LABEL}:dev-only`, "utf8");
}

function mac(payload: string, env: NodeJS.ProcessEnv): Buffer {
  return crypto.createHmac("sha256", signingKey(env)).update(`${TOKEN_VERSION}.${payload}`).digest();
}

export function isUnsubscribeCategory(value: unknown): value is string {
  return typeof value === "string" && CATEGORY_RE.test(value);
}

export function mintUnsubscribeToken(
  address: string,
  category: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  if (!isUnsubscribeCategory(category)) throw new Error(`invalid unsubscribe category: ${category}`);
  const payload = Buffer.from(
    JSON.stringify({ h: normalizedAddressHash(address), c: category }),
    "utf8",
  ).toString("base64url");
  return `${TOKEN_VERSION}.${payload}.${mac(payload, env).toString("base64url")}`;
}

export interface UnsubscribeClaim {
  addressHash: string;
  category: string;
}

export function verifyUnsubscribeToken(
  token: unknown,
  env: NodeJS.ProcessEnv = process.env,
): UnsubscribeClaim | null {
  if (typeof token !== "string" || token.length > 512) return null;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== TOKEN_VERSION) return null;
  const [, payload, sig] = parts as [string, string, string];
  const expected = mac(payload, env);
  const presented = Buffer.from(sig, "base64url");
  if (presented.length !== expected.length || !crypto.timingSafeEqual(presented, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { h?: unknown; c?: unknown };
    if (typeof parsed.h !== "string" || !/^[0-9a-f]{64}$/.test(parsed.h)) return null;
    if (!isUnsubscribeCategory(parsed.c)) return null;
    return { addressHash: parsed.h, category: parsed.c };
  } catch {
    return null;
  }
}

/** Public origin the unsubscribe link is served from (through the web BFF). */
function appOrigin(env: NodeJS.ProcessEnv): string {
  const raw = env.APP_URL || env.EMAIL_APP_BASE_URL || env.WEB_APP_URL || "https://app.aivolearning.com";
  return raw.replace(/\/+$/, "");
}

export const UNSUBSCRIBE_BFF_PATH = "/api/bff/comms/api/comms/public/unsubscribe";

export function unsubscribeUrl(token: string, env: NodeJS.ProcessEnv = process.env): string {
  return `${appOrigin(env)}${UNSUBSCRIBE_BFF_PATH}?token=${encodeURIComponent(token)}`;
}

/**
 * Template data with `unsubscribeUrl` set to the signed link when the
 * template is non-transactional. A caller-supplied URL is replaced: the old
 * values pointed at web pages that do not exist.
 */
export function withUnsubscribeLink<T extends Record<string, unknown>>(
  templateId: string | null | undefined,
  to: string,
  data: T,
  env: NodeJS.ProcessEnv = process.env,
): T {
  const category = templateUnsubscribeCategory(templateId);
  if (!category) return data;
  return { ...data, unsubscribeUrl: unsubscribeUrl(mintUnsubscribeToken(to, category, env), env) };
}

/**
 * RFC 2369 / RFC 8058 headers for a non-transactional template, or {} for
 * transactional mail. The mailto alternative goes to COMMS_UNSUBSCRIBE_MAILTO
 * (default SUPPORT_EMAIL); set it to "off" to send the HTTPS link only.
 */
export function listUnsubscribeHeaders(
  templateId: string | null | undefined,
  to: string,
  env: NodeJS.ProcessEnv = process.env,
): Record<string, string> {
  const category = templateUnsubscribeCategory(templateId);
  if (!category || !to) return {};
  const link = unsubscribeUrl(mintUnsubscribeToken(to, category, env), env);
  const mailbox = (env.COMMS_UNSUBSCRIBE_MAILTO ?? env.SUPPORT_EMAIL ?? "support@aivolearning.com").trim();
  const mailto =
    mailbox && mailbox !== "off" && /^[^\s@<>,]+@[^\s@<>,]+$/.test(mailbox)
      ? `, <mailto:${mailbox}?subject=${encodeURIComponent(`unsubscribe ${category}`)}>`
      : "";
  return {
    "List-Unsubscribe": `<${link}>${mailto}`,
    "List-Unsubscribe-Post": ONE_CLICK_POST_VALUE,
  };
}
