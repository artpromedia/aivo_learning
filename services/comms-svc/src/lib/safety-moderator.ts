/**
 * The on-call safety moderator address (SEC-3, red team 2026-11-04).
 *
 * Hard Speech Buddy flags (self-harm, abuse disclosure) always page this
 * address. It used to default to `safety@aivo.local` everywhere, so a
 * production pod without SAFETY_MODERATOR_EMAIL "paged" an address that
 * cannot receive mail and reported success. Now:
 *
 *   - production and staging: the boot contract (src/boot-env.ts) refuses
 *     to start without a well-formed SAFETY_MODERATOR_EMAIL;
 *   - development and test (NODE_ENV exactly "development" or "test"): a
 *     clearly local default keeps the local stack working;
 *   - anything else with the variable unset: null — callers treat the
 *     moderator as unconfigured and fall back to the durable safety queue,
 *     never to a made-up address.
 */

/** Local-only default; `localhost` can never be a deliverable address. */
export const LOCAL_SAFETY_MODERATOR_EMAIL = "safety@localhost";

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Domains that can never receive a moderator page: mDNS `.local`, and the
 * RFC 2606 / RFC 6761 reserved names — the second-level documentation
 * domains example.com/.net/.org (and any subdomain) and the reserved TLDs
 * `.test`, `.example`, `.invalid`, `.localhost`.
 */
const PLACEHOLDER_SECOND_LEVEL = ["example.com", "example.net", "example.org"];
const PLACEHOLDER_TLDS = ["local", "localhost", "test", "example", "invalid"];

function isPlaceholderDomain(domain: string): boolean {
  const d = domain.replace(/\.+$/, ""); // a trailing root dot names the same domain
  const labels = d.split(".");
  if (PLACEHOLDER_TLDS.includes(labels[labels.length - 1] ?? "")) return true;
  return PLACEHOLDER_SECOND_LEVEL.some((reserved) => d === reserved || d.endsWith(`.${reserved}`));
}

/** Boot-contract validator: an address, not a placeholder or a local host. */
export function validateSafetyModeratorEmail(value: string): string | null {
  const v = value.trim();
  if (!EMAIL_SHAPE.test(v)) return "SAFETY_MODERATOR_EMAIL must be an email address";
  const domain = v.slice(v.lastIndexOf("@") + 1).toLowerCase();
  if (domain === "localhost" || isPlaceholderDomain(domain)) {
    return "SAFETY_MODERATOR_EMAIL must be a deliverable address (not a local or placeholder domain)";
  }
  return null;
}

export function safetyModeratorEmail(env: Record<string, string | undefined> = process.env): string | null {
  const configured = (env.SAFETY_MODERATOR_EMAIL ?? "").trim();
  if (configured) return configured;
  return env.NODE_ENV === "development" || env.NODE_ENV === "test" ? LOCAL_SAFETY_MODERATOR_EMAIL : null;
}
