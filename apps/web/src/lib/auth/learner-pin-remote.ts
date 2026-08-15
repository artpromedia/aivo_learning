/**
 * Learner-PIN delegation to identity-svc — the authoritative store.
 *
 * The platform keeps learner PIN credentials in identity-svc's
 * `learner_pin_credentials` (argon2 + per-account lockout). The web BFF created
 * the learner there canonically (same id; see provisionLearnerInIdentitySvc), so
 * when IDENTITY_SVC_URL is configured PIN *set* and *verify* both delegate here
 * — there is exactly ONE store of record in that deployment. When IDENTITY_SVC_URL
 * is unset (local/PGlite dev) these return `unconfigured` and the caller uses the
 * in-process scrypt fallback, which is then the only store present.
 */
import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";

/**
 * INTERNAL_SERVICE_TOKEN is the canonical fleet-wide name. Keep KEY as a
 * compatibility alias because older deployments and a few services still use
 * it. Never inject the public development key in production-like environments:
 * that turns a configuration error into a misleading upstream 401.
 */
function internalKey(): string {
  const configured =
    process.env.INTERNAL_SERVICE_TOKEN?.trim() || process.env.INTERNAL_SERVICE_KEY?.trim();
  if (configured) return configured;
  const runtimeEnv = String(process.env.NODE_ENV ?? "");
  return runtimeEnv === "production" || runtimeEnv === "staging" ? "" : "aivo-internal-dev-key";
}

export type RemoteVerifyResult =
  | { status: "ok"; learnerId: string; tenantId: string | null; name: string | null }
  | { status: "invalid" } // wrong PIN / unknown learner
  | { status: "not_set" } // no credential in identity for this learner
  | { status: "locked"; retryAfterSeconds?: number }
  | { status: "unconfigured" } // IDENTITY_SVC_URL not set → use local fallback
  | { status: "unreachable" };

/**
 * Verify a learner PIN against identity-svc (kid-safe gate: learner id + PIN, no
 * parent context). Returns a typed outcome the caller maps to its session/error
 * states. Never throws.
 */
export async function verifyLearnerPinRemote(
  learnerId: string,
  pin: string,
): Promise<RemoteVerifyResult> {
  const base = serviceBaseUrl("identity");
  if (!base) return { status: "unconfigured" };
  const key = internalKey();
  if (!key) return { status: "unreachable" };
  const url = buildUpstreamUrl(base, ["api", "auth", "internal", "learner-pin-login"], "");
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": key },
      body: JSON.stringify({ learnerId, pin }),
    });
  } catch {
    return { status: "unreachable" };
  }
  if (res.ok) {
    const body = (await res.json().catch(() => null)) as
      | { ok?: boolean; learner?: { id: string; tenantId: string | null; name: string | null } }
      | null;
    if (body?.ok && body.learner) {
      return {
        status: "ok",
        learnerId: body.learner.id,
        tenantId: body.learner.tenantId ?? null,
        name: body.learner.name ?? null,
      };
    }
    return { status: "invalid" };
  }
  if (res.status === 404) return { status: "not_set" };
  if (res.status === 429) {
    const body = (await res.json().catch(() => null)) as { retryAfterSeconds?: number } | null;
    return { status: "locked", retryAfterSeconds: body?.retryAfterSeconds };
  }
  if (res.status === 401 || res.status === 403) {
    // identity-svc intentionally uses HTTP 401 both for a wrong learner PIN
    // and for a rejected x-internal-key. The response envelope distinguishes
    // them: service-auth rejection is `{ error: "unauthorized" }`, while a
    // credential failure is `{ ok: false, error: <pin reason> }`. Treating a
    // bad service key as `invalid` made every correct learner PIN look wrong
    // and consumed the learner's brute-force budget. Surface it as dependency
    // unavailability instead, without exposing learner/account existence.
    const body = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (body?.error === "unauthorized" || body?.error === "internal key not configured") {
      return { status: "unreachable" };
    }
    return { status: "invalid" };
  }
  // Once the URL is configured, any 5xx/misconfiguration response is an
  // unavailable authoritative service — never reinterpret it as permission to
  // consult the local store.
  if (res.status >= 500) return { status: "unreachable" };
  return { status: "invalid" };
}

/** Outcome of importing one legacy PIN hash into identity-svc (WS2 migration). */
export type PinImportResult =
  | { status: "imported" } // hash written to identity-svc
  | { status: "already_present" } // learner already had a credential — left untouched
  | { status: "learner_not_found" } // no such learner in identity-svc
  | { status: "invalid_hash" } // identity-svc rejected the hash format
  | { status: "unconfigured" } // IDENTITY_SVC_URL not set
  | { status: "unreachable" }; // network/service error

/**
 * Import a learner's legacy scrypt PIN hash into identity-svc's authoritative
 * `learner_pin_credentials` store VERBATIM (the one-time cut-over migration; see
 * scripts/backfill-learner-pins.ts). Service-to-service via the shared internal
 * key. Non-destructive: a learner that already has a credential is reported as
 * `already_present` and left untouched. Never throws.
 *
 * Both `imported` and `already_present` mean the learner HAS an authoritative
 * credential afterwards (i.e. migration coverage is satisfied for that learner);
 * only `learner_not_found` / `invalid_hash` leave a learner uncovered.
 */
export async function importLearnerPinRemote(
  learnerId: string,
  pinHash: string,
): Promise<PinImportResult> {
  const base = serviceBaseUrl("identity");
  if (!base) return { status: "unconfigured" };
  const key = internalKey();
  if (!key) return { status: "unreachable" };
  const url = buildUpstreamUrl(base, ["api", "auth", "internal", "learner-pin-import"], "");
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": key },
      body: JSON.stringify({ learnerId, pinHash }),
    });
  } catch {
    return { status: "unreachable" };
  }
  if (res.ok) {
    const body = (await res.json().catch(() => null)) as { imported?: boolean } | null;
    return { status: body?.imported ? "imported" : "already_present" };
  }
  if (res.status === 404) return { status: "learner_not_found" };
  if (res.status === 400) return { status: "invalid_hash" };
  return { status: "unreachable" };
}

/**
 * Set/replace a learner's PIN in identity-svc (the authoritative store), using
 * the guardian's own access token (the `PUT /api/users/learners/:id` route is
 * guardian-scoped). Returns true on success. Never throws.
 */
export async function setLearnerPinRemote(
  learnerId: string,
  pin: string,
  bearerToken: string,
  actor: { id: string; role: string },
): Promise<{ ok: boolean; status: number }> {
  const base = serviceBaseUrl("identity");
  if (!base) return { ok: false, status: 0 }; // unconfigured → caller may use local dev store
  const url = buildUpstreamUrl(base, ["api", "users", "learners", learnerId], "");
  try {
    const res = await fetch(url, {
      method: "PUT",
      headers: {
        authorization: `Bearer ${bearerToken}`,
        "content-type": "application/json",
        "x-aivo-user": actor.id,
        "x-aivo-active-role": actor.role,
      },
      body: JSON.stringify({ pin }),
    });
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false, status: 502 };
  }
}
