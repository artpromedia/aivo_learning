/**
 * Clerk Backend API client (server-only, ADR 0022).
 *
 * Used for: user profile lookups during account resolution (verified email /
 * phone sets), session revocation + account locking when an AIVO account is
 * deactivated, and the migration CLI. Never used to read authorization data —
 * roles/tenants/permissions come exclusively from the AIVO database.
 */
import { createClerkClient, type ClerkClient, type User } from "@clerk/backend";
import { clerkConfig } from "./config.js";

let cachedClient: ClerkClient | null = null;
let cachedKey = "";

export function clerkBackendClient(): ClerkClient {
  const cfg = clerkConfig();
  if (!cfg.secretKey) throw new Error("CLERK_SECRET_KEY is not configured");
  if (!cachedClient || cachedKey !== cfg.secretKey) {
    cachedClient = createClerkClient({ secretKey: cfg.secretKey });
    cachedKey = cfg.secretKey;
  }
  return cachedClient;
}

/** Test hook. */
export function _resetClerkBackendClient(): void {
  cachedClient = null;
  cachedKey = "";
}

export interface ClerkUserProfile {
  clerkUserId: string;
  passwordEnabled?: boolean;
  /** Lowercased verified email addresses, primary first. */
  verifiedEmails: string[];
  /** E.164 verified phone numbers, primary first. */
  verifiedPhones: string[];
  primaryEmail: string | null;
  primaryPhone: string | null;
  /** Clerk identifier ids keyed by normalized value (idn/email ids, not secrets). */
  identifierIds: Record<string, string>;
  firstName: string | null;
  lastName: string | null;
  imageUrl: string | null;
  /** Clerk externalId — carries the AIVO UUID for migrated users. */
  externalId: string | null;
}

function normalizeEmail(v: string): string {
  return v.trim().toLowerCase();
}

export function profileFromClerkUser(u: User): ClerkUserProfile {
  const identifierIds: Record<string, string> = {};
  const verifiedEmails: string[] = [];
  for (const e of u.emailAddresses ?? []) {
    if (e.verification?.status === "verified") {
      const norm = normalizeEmail(e.emailAddress);
      verifiedEmails.push(norm);
      identifierIds[norm] = e.id;
    }
  }
  const verifiedPhones: string[] = [];
  for (const p of u.phoneNumbers ?? []) {
    if (p.verification?.status === "verified") {
      verifiedPhones.push(p.phoneNumber);
      identifierIds[p.phoneNumber] = p.id;
    }
  }
  const primaryEmailObj = (u.emailAddresses ?? []).find((e) => e.id === u.primaryEmailAddressId);
  const primaryEmail =
    primaryEmailObj && primaryEmailObj.verification?.status === "verified"
      ? normalizeEmail(primaryEmailObj.emailAddress)
      : (verifiedEmails[0] ?? null);
  // Primary-first ordering so projections prefer the user's chosen identifier.
  if (primaryEmail) {
    verifiedEmails.sort((a, b) => (a === primaryEmail ? -1 : b === primaryEmail ? 1 : 0));
  }
  const primaryPhoneObj = (u.phoneNumbers ?? []).find((p) => p.id === u.primaryPhoneNumberId);
  const primaryPhone =
    primaryPhoneObj && primaryPhoneObj.verification?.status === "verified"
      ? primaryPhoneObj.phoneNumber
      : (verifiedPhones[0] ?? null);
  if (primaryPhone) {
    verifiedPhones.sort((a, b) => (a === primaryPhone ? -1 : b === primaryPhone ? 1 : 0));
  }
  return {
    clerkUserId: u.id,
    passwordEnabled: u.passwordEnabled,
    verifiedEmails,
    verifiedPhones,
    primaryEmail,
    primaryPhone,
    identifierIds,
    firstName: u.firstName ?? null,
    lastName: u.lastName ?? null,
    imageUrl: u.imageUrl ?? null,
    externalId: u.externalId ?? null,
  };
}

/** Fetch a Clerk user's verified-identifier profile. Throws on API failure. */
export async function fetchClerkUserProfile(clerkUserId: string): Promise<ClerkUserProfile> {
  const user = await clerkBackendClient().users.getUser(clerkUserId);
  return profileFromClerkUser(user);
}

/**
 * True when a Backend API throw means Clerk REFUSED THE SECRET KEY — revoked,
 * mistyped, or belonging to another instance — as opposed to not answering.
 *
 * The distinction decides retry semantics: production verifies session tokens
 * networkless (CLERK_JWT_KEY is mandatory there), so a dead secret key
 * produces working sign-in screens and a profile fetch that fails on every
 * exchange, forever, with no boot error. That is a deterministic operator
 * fault (reseed the key), not a transient outage — retrying it lies to the
 * person waiting.
 *
 * Shape, not instanceof: @clerk/backend's ClerkAPIResponseError carries a
 * numeric HTTP `status` and an `errors` array parsed from Clerk's JSON body
 * (empty when the body wasn't Clerk's — e.g. an edge/WAF HTML page). Rules:
 *   - 401 → always the key: api.clerk.com only 401s a refused credential.
 *   - 403 WITH a parsed Clerk error body → the key/permissions. A bare 403
 *     (no parseable errors) is Cloudflare in front of api.clerk.com blocking
 *     the caller BEFORE auth (the clerk_verify_instance.py lesson) — that is
 *     egress trouble, kept transient.
 *   - anything else (429, 5xx, no status = network throw) → transient.
 */
export function isClerkKeyRejection(err: unknown): boolean {
  const e = err as { status?: unknown; errors?: unknown } | null;
  if (!e || typeof e.status !== "number" || !Array.isArray(e.errors)) return false;
  if (e.status === 401) return true;
  return (
    e.status === 403 &&
    e.errors.length > 0 &&
    typeof (e.errors[0] as { code?: unknown } | undefined)?.code === "string"
  );
}

export type SecretKeyCheckOutcome = "ok" | "key_rejected" | "unreachable" | "skipped";

/**
 * Prove the configured CLERK_SECRET_KEY against the live instance WITHOUT
 * reading any user data: GET api.clerk.com/v1/jwks authenticates with the
 * secret key and returns only public keys — the same probe the reseed
 * tooling and seed-clerk-vault workflow use.
 *
 * Exists because production verifies session tokens networkless
 * (CLERK_JWT_KEY), so a revoked/foreign secret key survives boot silently
 * and first surfaces as the 2026-08-21 outage: working sign-in screens,
 * every unlinked adult's exchange dead. Called at boot as an ADVISORY check
 * (never fatal, never gating readiness — an api.clerk.com blip must not
 * evict pods); the deterministic clerk_key_invalid exchange fault remains
 * the runtime enforcement.
 *
 * Never throws. 401, or 403 with a parsed Clerk error body, names the key;
 * everything else (edge/WAF 403 included) is reported unreachable.
 */
export async function checkClerkSecretKey(
  deps: { fetchImpl?: typeof fetch; timeoutMs?: number } = {},
): Promise<{ outcome: SecretKeyCheckOutcome; status?: number }> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const timeoutMs = deps.timeoutMs ?? 5_000;
  let secretKey: string;
  try {
    secretKey = clerkConfig().secretKey;
  } catch {
    return { outcome: "skipped" };
  }
  if (!secretKey) return { outcome: "skipped" };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl("https://api.clerk.com/v1/jwks", {
      headers: { authorization: `Bearer ${secretKey}` },
      signal: controller.signal,
    });
    if (res.ok) return { outcome: "ok" };
    if (res.status === 401) return { outcome: "key_rejected", status: 401 };
    if (res.status === 403) {
      const body = (await res.json().catch(() => null)) as { errors?: unknown } | null;
      if (Array.isArray(body?.errors) && body.errors.length > 0) {
        return { outcome: "key_rejected", status: 403 };
      }
    }
    return { outcome: "unreachable", status: res.status };
  } catch {
    return { outcome: "unreachable" };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Revoke every Clerk session for a user and lock the account. Used when an
 * AIVO account is deactivated. Throws on failure — callers own the durable
 * retry (state-driven reconciliation from identity_links.status).
 */
export async function revokeClerkUserAccess(clerkUserId: string): Promise<void> {
  const client = clerkBackendClient();
  const sessions = await client.sessions.getSessionList({
    userId: clerkUserId,
    status: "active",
  });
  for (const s of sessions.data ?? []) {
    await client.sessions.revokeSession(s.id);
  }
  await client.users.lockUser(clerkUserId);
}

/** Re-enable a previously locked Clerk account (AIVO reactivation). */
export async function unlockClerkUser(clerkUserId: string): Promise<void> {
  await clerkBackendClient().users.unlockUser(clerkUserId);
}
