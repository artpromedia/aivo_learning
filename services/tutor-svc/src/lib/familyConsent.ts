/**
 * Speech Buddy parent-consent gate.
 *
 * Calls family-svc's internal consent endpoint with the tutor-svc internal
 * key. Returns the consent record id on success or throws a typed error.
 *
 * The full consent management UI + storage table land in the next task
 * (Speech Buddy child UI + consent + dashboards). This client deliberately
 * keeps the surface minimal so swapping in the real store is a no-op for
 * tutor-svc.
 *
 * Local dev / tests can short-circuit with `SPEECH_BUDDY_DEV_CONSENTS`,
 * format: "tenant1:learner1:consent1,tenant2:learner2:consent2".
 * The dev short-circuits (`SPEECH_BUDDY_DEV_CONSENTS`, `TUTOR_DEV_CONSENTS`)
 * are NEVER honoured when NODE_ENV=production: an env allow-list is not a
 * guardian's decision. A production pod that carries either one logs a
 * warning once and asks family-svc as usual.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { createLogger } from "@aivo/observability";

const logger = createLogger("tutor-svc.family-consent");

const IS_PROD = process.env.NODE_ENV === "production";
function requireUrl(name: string, devDefault: string): string {
  const v = process.env[name];
  if (v) return v;
  if (IS_PROD) throw new Error(`tutor-svc: ${name} must be set in production`);
  return devDefault;
}
// Fail fast at boot in production when the target is unset (unchanged), but
// resolve the URL and key per call so the process env — not the moment the
// module loaded — decides where a consent check goes and what it presents.
requireUrl("FAMILY_SVC_URL", "http://localhost:3007");

/** Env allow-lists that short-circuit the consent check outside production. */
export const DEV_CONSENT_ENVS = ["TUTOR_DEV_CONSENTS", "SPEECH_BUDDY_DEV_CONSENTS"] as const;

let devConsentsProductionWarned = false;

/**
 * Production guard for the dev consent short-circuits. Returns true when
 * NODE_ENV=production (the allow-lists are then ignored) and logs one
 * warning per process naming any that are set (names only, never values).
 * Read per call, so the env at the moment of the check decides.
 */
export function devConsentsDisabled(
  env: Record<string, string | undefined> = process.env,
  warn: (message: string, meta: Record<string, unknown>) => void = (m, meta) =>
    logger.warn(m, meta),
): boolean {
  if (env.NODE_ENV !== "production") return false;
  const set = DEV_CONSENT_ENVS.filter((name) => (env[name] ?? "").trim() !== "");
  if (set.length > 0 && !devConsentsProductionWarned) {
    devConsentsProductionWarned = true;
    warn("dev consent allow-lists are set in production and are ignored", {
      event: "tutor.dev_consents_ignored_in_production",
      envs: set,
    });
  }
  return true;
}
// Boot-time check beside the FAMILY_SVC_URL one: a production pod that
// carries a dev allow-list says so in its first log lines (and ignores it).
devConsentsDisabled();

function familySvcUrl(): string {
  return requireUrl("FAMILY_SVC_URL", "http://localhost:3007").replace(/\/+$/, "");
}
function internalKey(): string {
  return internalSenderSecret("INTERNAL_SERVICE_KEY");
}

export class ConsentError extends Error {
  status: number;
  /** family-svc's typed refusal reason (no_record, withdrawn, revoked, …) when it gave one. */
  reason?: string;
  constructor(msg: string, status = 403, reason?: string) {
    super(msg);
    this.status = status;
    if (reason) this.reason = reason;
  }
}

function devLookup(tenantId: string, learnerId: string, tutorKey?: string): string | null {
  if (devConsentsDisabled()) return null;
  // SPEECH_BUDDY_DEV_CONSENTS is the legacy single-tutor format kept for
  // backward compatibility. TUTOR_DEV_CONSENTS adds an optional 4th
  // segment scoping the consent to a specific tutor key.
  const buddyRaw = process.env.SPEECH_BUDDY_DEV_CONSENTS || "";
  const tutorRaw = process.env.TUTOR_DEV_CONSENTS || "";
  for (const raw of [tutorRaw, buddyRaw]) {
    if (!raw) continue;
    for (const entry of raw.split(",")) {
      const [t, l, c, k] = entry.trim().split(":");
      if (t === tenantId && l === learnerId && c) {
        // If the entry pins a tutor key, only honour it for that tutor.
        if (k && tutorKey && k !== tutorKey) continue;
        return c;
      }
    }
  }
  return null;
}

export async function verifyConsent(args: {
  tenantId: string;
  learnerId: string;
  ageBand: "3-5" | "6-9" | "10-12" | "13-15";
}): Promise<string> {
  const dev = devLookup(args.tenantId, args.learnerId);
  if (dev) return dev;
  const url = `${familySvcUrl()}/api/family/internal/speech-buddy/consent/verify`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-internal-key": internalKey(),
    },
    body: JSON.stringify(args),
  });
  if (res.status === 404) {
    throw new ConsentError("No Speech Buddy consent on file for this learner.", 403);
  }
  if (!res.ok) {
    throw new ConsentError(`Consent check failed (status ${res.status})`, 502);
  }
  const body = (await res.json()) as { consentRecordId?: string; granted?: boolean };
  if (!body.granted || !body.consentRecordId) {
    throw new ConsentError("Speech Buddy consent has been revoked.", 403);
  }
  return body.consentRecordId;
}

/**
 * Generic per-tutor consent gate.
 *
 * Used by the generic `/api/tutors/:tutorKey/plan` route to verify that
 * a consent-required tutor (Harmony, Compass, Pixel, Vigor, Echo, …)
 * has an active family consent on file. The contract intentionally
 * mirrors `verifyConsent` so existing family-svc infra is reused.
 *
 * family-svc (routes/tutor-consent.ts) answers from the canonical consent
 * ledger — the guardian's `child_data_collection` decision for the learner
 * in the learner's tenant: 200 granted; 404 nothing on file (reason
 * no_record / learner_not_found); 403 a decision not in effect (withdrawn /
 * revoked / expired / not_yet_effective). Any other status (401 key
 * mismatch, 400, 5xx) or a network error is a failed check, never a
 * consent answer.
 *
 * Returns the consent record id on success; throws `ConsentError` on
 * any failure (the route maps that to HTTP 403/502). A refusal carries
 * family-svc's typed `reason`.
 *
 * Dev / test short-circuit: set `TUTOR_DEV_CONSENTS` to a comma-list
 * of `tenant:learner:consentId[:tutorKey]` entries. The optional 4th
 * segment scopes a record to a single tutor key. Ignored when
 * NODE_ENV=production (see `devConsentsDisabled`).
 */
export async function verifyTutorConsent(args: {
  tenantId: string;
  learnerId: string;
  tutorKey: string;
  ageBand?: "3-5" | "6-9" | "10-12" | "13-15";
}): Promise<string> {
  const dev = devLookup(args.tenantId, args.learnerId, args.tutorKey);
  if (dev) return dev;
  const url = `${familySvcUrl()}/api/family/internal/tutor/consent/verify`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-internal-key": internalKey(),
      },
      body: JSON.stringify(args),
    });
  } catch (err) {
    throw new ConsentError(
      `Consent check failed: ${err instanceof Error ? err.message : String(err)}`,
      502,
    );
  }
  if (res.status === 404 || res.status === 403) {
    const refusal = (await res.json().catch(() => null)) as { reason?: unknown } | null;
    const reason = typeof refusal?.reason === "string" ? refusal.reason : undefined;
    if (res.status === 404) {
      throw new ConsentError(
        `No consent on file for tutor "${args.tutorKey}".`,
        403,
        reason ?? "no_record",
      );
    }
    throw new ConsentError(
      `Consent for tutor "${args.tutorKey}" is not in effect${reason ? ` (${reason})` : ""}.`,
      403,
      reason ?? "refused",
    );
  }
  if (!res.ok) {
    throw new ConsentError(`Consent check failed (status ${res.status})`, 502);
  }
  const body = (await res.json()) as { consentRecordId?: string; granted?: boolean };
  if (!body.granted || !body.consentRecordId) {
    throw new ConsentError(`Consent for tutor "${args.tutorKey}" has been revoked.`, 403, "revoked");
  }
  return body.consentRecordId;
}

export const __testing = {
  devLookup,
  resetDevConsentsWarning(): void {
    devConsentsProductionWarned = false;
  },
};
