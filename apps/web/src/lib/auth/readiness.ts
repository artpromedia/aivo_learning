/**
 * Session-bridge boot/readiness contract (workstream 2).
 *
 * The production incident: POST /api/auth/clerk/session can only work when
 * this deployment holds a real cookie-signing secret, an identity-svc URL,
 * and a mountable Clerk configuration — yet none of that was checked before
 * the FIRST USER's exchange. This module is the one shared answer to "may
 * this pod take auth traffic?": consumed by /api/ready (k8s readiness), by
 * instrumentation boot logging, and by tests.
 *
 * Contract: when AUTH_PROVIDER is dual|clerk, readiness REQUIRES
 *   - a non-placeholder COOKIE_SECRET or AUTH_SECRET that actually seals and
 *     re-opens a session payload (the exact code path writeSession uses — a
 *     pod that cannot seal answers session_write_failed to every login);
 *   - IDENTITY_SVC_URL parseable as an http(s) URL;
 *   - a Clerk publishable key whose Frontend API host derives (the same
 *     validation the CSP builder applies — a malformed key mounts a dead
 *     Clerk UI);
 *   - a recognized AUTH_PROVIDER value (a typo silently falls back to legacy
 *     at runtime; readiness makes the typo a deploy failure instead of a
 *     silent rollback);
 *   - in production, a parseable capability manifest (CLERK_METHOD_CAPABILITIES)
 *     — the certification posture spec/03 requires. STALENESS is a warning,
 *     not a problem: the capability model already degrades softly (optional
 *     methods withdraw, baseline survives), and turning that soft degrade
 *     into a readiness outage would take sign-in down to punish an expired
 *     certificate.
 *
 * Under AUTH_PROVIDER=legacy only the cookie-seal check applies (legacy
 * sign-in writes the same cookie). No check here ever logs or returns a
 * secret value — problems name the variable, never its content.
 */
import { sealSession, openSession } from "./cookie-crypto";
import { deriveClerkFrontendApiHost } from "./clerk-csp";

export interface BridgeReadinessReport {
  ok: boolean;
  /** Parsed provider mode ("legacy" | "dual" | "clerk"). */
  mode: string;
  /** Hard failures — readiness must refuse while any is present. */
  problems: string[];
  /** Soft findings — logged and reported, never a refusal. */
  warnings: string[];
}

const VALID_MODES = new Set(["", "legacy", "dual", "clerk"]);

function prodLike(env: NodeJS.ProcessEnv): boolean {
  return env.NODE_ENV === "production";
}

function parseableHttpUrl(raw: string | undefined): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export async function sessionBridgeReadiness(
  env: NodeJS.ProcessEnv = process.env,
): Promise<BridgeReadinessReport> {
  const problems: string[] = [];
  const warnings: string[] = [];

  const rawMode = (env.AUTH_PROVIDER ?? "").trim().toLowerCase();
  const mode = rawMode === "dual" || rawMode === "clerk" ? rawMode : "legacy";
  if (!VALID_MODES.has(rawMode)) {
    problems.push(
      `provider_mode_invalid: AUTH_PROVIDER="${rawMode}" is not legacy|dual|clerk (runtime falls back to legacy — a typo must be a deploy failure, not a silent rollback)`,
    );
  }

  // Cookie sealing — the exact writeSession path. Applies in EVERY mode:
  // legacy sign-in writes the same aivo_session cookie.
  try {
    const probe = { readiness: "probe" };
    const sealed = await sealSession(probe);
    const opened = await openSession<typeof probe>(sealed);
    if (!opened || opened.readiness !== "probe") {
      problems.push("cookie_seal_failed: sealSession produced a cookie openSession rejects");
    }
  } catch (e) {
    problems.push(
      `cookie_secret_missing: ${e instanceof Error ? e.message : "sealSession threw"}`,
    );
  }

  // Session revocation (red team 4 Nov 2026, S6): production sessions are
  // checked against a shared store on every read and fail CLOSED without
  // one, so a pod with no REDIS_URL would sign every user out. Refuse
  // readiness instead. Applies in every mode.
  if (prodLike(env) && !env.REDIS_URL) {
    problems.push(
      "session_revocation_store_missing: REDIS_URL is unset — production sessions are revocable only through the shared store and fail closed without it",
    );
  }

  if (mode !== "legacy") {
    if (!parseableHttpUrl(env.IDENTITY_SVC_URL)) {
      problems.push(
        "identity_svc_url_missing: IDENTITY_SVC_URL is unset or not an http(s) URL — every exchange would answer identity_unconfigured",
      );
    }

    const pk = env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
    if (!pk) {
      problems.push(
        "clerk_publishable_missing: NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is unset — the Clerk UI cannot mount in dual/clerk mode",
      );
    } else if (!deriveClerkFrontendApiHost(pk)) {
      problems.push(
        "clerk_publishable_invalid: NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY does not decode to a Frontend API host",
      );
    }

    const manifestRaw = env.CLERK_METHOD_CAPABILITIES ?? "";
    if (manifestRaw.trim() === "") {
      if (prodLike(env)) {
        problems.push(
          "capability_manifest_missing: CLERK_METHOD_CAPABILITIES is unset — production requires the verifier's certification manifest (seed-clerk-vault.yml --capabilities-out)",
        );
      } else {
        warnings.push("capability_manifest_missing: uncertified-dev posture (policy flags alone decide)");
      }
    } else {
      let malformed = false;
      let generatedAt: string | null = null;
      try {
        const parsed: unknown = JSON.parse(manifestRaw);
        const m = parsed as { schema?: unknown; generatedAt?: unknown; methods?: unknown };
        if (m?.schema !== 1 || typeof m.generatedAt !== "string" || typeof m.methods !== "object" || m.methods === null) {
          malformed = true;
        } else {
          generatedAt = m.generatedAt;
        }
      } catch {
        malformed = true;
      }
      if (malformed) {
        problems.push(
          "capability_manifest_malformed: CLERK_METHOD_CAPABILITIES is not a schema-1 manifest",
        );
      } else if (generatedAt !== null && Number.isNaN(Date.parse(generatedAt))) {
        problems.push("capability_manifest_malformed: generatedAt is not a parseable timestamp");
      }
      // Staleness stays soft — resolveAuthCapabilities withdraws optional
      // methods and warns; the baseline (email code + password) survives.
    }
  }

  return { ok: problems.length === 0, mode, problems, warnings };
}
