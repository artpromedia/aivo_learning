/**
 * Consent forwarding — web BFF → data-governance-svc canonical consent ledger
 * (ADR 0014 Decision 7).
 *
 * The web-local `consents` table gates the in-process teach path, but in the
 * microservice topology brain-svc's clone-job worker enforces its COPPA gate
 * against data-governance-svc's canonical `consents` table. A consent that is
 * only recorded locally is invisible there, so every local grant/revoke is
 * mirrored via POST /api/data-governance/internal/consents (x-service-token).
 *
 * Durability: the mirror rides the durable event-consumer pattern
 * (events/durable.ts) — the consent event is persisted to event_log inside
 * publish(), the forwarder retries with backoff, and an exhausted delivery is
 * DEAD-LETTERED (queryable + replayable, logged) instead of silently dropped.
 * A forwarding failure never voids the local consent write — but it is never
 * faked as success either.
 */
import { serviceBaseUrl } from "@/lib/services/registry";
import { subscribeDurable } from "../../events/durable";
import { EVENTS, type AivoEvent, type ConsentChangedPayload } from "../../events/types";

/** Consent types the web onboarding consent covers in the canonical ledger. */
export const FORWARDED_CONSENT_TYPES = ["child_data_collection", "ai_personalization"] as const;

export class ConsentForwardError extends Error {
  readonly retryable: boolean;
  constructor(message: string, retryable: boolean) {
    super(message);
    this.name = "ConsentForwardError";
    this.retryable = retryable;
  }
}

export type ConsentForwardResult =
  | { forwarded: true }
  | { forwarded: false; skipped: "unconfigured" };

/**
 * Forward one consent change to data-governance-svc. Throws ConsentForwardError
 * on failure (the durable consumer's retry/dead-letter contract). Returns
 * `skipped: "unconfigured"` when this deployment has no data-governance-svc —
 * the self-contained topology, where the local table IS the ledger of record.
 */
export async function forwardConsentToGovernance(payload: {
  learnerId: string;
  granted: boolean;
  actorId?: string;
  actorRole?: string;
  tenantId?: string;
  /** The consent policy the decision was recorded under (migration 0073). */
  policyVersion?: string;
  /** Explicit canonical consent types to forward (defaults to FORWARDED_CONSENT_TYPES). */
  consentTypes?: readonly string[];
}): Promise<ConsentForwardResult> {
  const base = serviceBaseUrl("governance");
  if (!base) return { forwarded: false, skipped: "unconfigured" };
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  if (!token) {
    // The service is configured but we cannot authenticate to it — a real
    // deployment misconfiguration, not a topology choice. Fail (retryably:
    // the token may be provisioned while the retry window is open).
    throw new ConsentForwardError("INTERNAL_SERVICE_TOKEN is not configured", true);
  }

  const consentTypes =
    payload.consentTypes && payload.consentTypes.length > 0
      ? [...payload.consentTypes]
      : [...FORWARDED_CONSENT_TYPES];

  let res: Response;
  try {
    res = await fetch(`${base}/api/data-governance/internal/consents`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-service-token": token,
        "x-internal-service": "web-bff",
      },
      body: JSON.stringify({
        subjectId: payload.learnerId,
        consentTypes,
        granted: payload.granted,
        source: "web_bff",
        ...(payload.actorId ? { actorId: payload.actorId } : {}),
        ...(payload.actorRole ? { actorRole: payload.actorRole } : {}),
        ...(payload.tenantId ? { tenantId: payload.tenantId } : {}),
        ...(payload.policyVersion ? { policyVersion: payload.policyVersion } : {}),
      }),
    });
  } catch (err) {
    throw new ConsentForwardError(
      `data-governance-svc unreachable: ${err instanceof Error ? err.message : String(err)}`,
      true,
    );
  }
  if (!res.ok) {
    const retryable = res.status >= 500 || res.status === 429;
    throw new ConsentForwardError(`data-governance-svc responded ${res.status}`, retryable);
  }
  return { forwarded: true };
}

let registered = false;

/**
 * Wire the durable forwarder onto the event spine. Idempotent per process.
 * Consumer id is the dedup namespace — one delivery per consent event even
 * under redelivery.
 */
export function registerConsentGovernanceForwarder(): void {
  if (registered) return;
  registered = true;
  const handler = async (_db: unknown, event: AivoEvent) => {
    const p = event.payload as unknown as ConsentChangedPayload & { consentTypes?: string[] };
    const explicitTypes = Array.isArray(p.consentTypes)
      ? p.consentTypes.filter((t): t is string => typeof t === "string" && t.length > 0)
      : undefined;
    const scopeHasSpeechCapture =
      typeof p.scope === "string" &&
      p.scope
        .split(",")
        .map((s) => s.trim())
        .includes("speech_capture");
    const inferredTypes =
      explicitTypes && explicitTypes.length > 0
        ? explicitTypes
        : scopeHasSpeechCapture
          ? [...FORWARDED_CONSENT_TYPES, "speech_capture"]
          : undefined;
    const result = await forwardConsentToGovernance({
      learnerId: p.learnerId,
      granted: p.granted,
      actorId: p.actorId,
      actorRole: p.actorRole,
      tenantId: event.tenantId,
      policyVersion: typeof p.policyVersion === "string" ? p.policyVersion : undefined,
      ...(inferredTypes ? { consentTypes: inferredTypes } : {}),
    });
    if (!result.forwarded) {
      // Topology without data-governance-svc: nothing to mirror to (the local
      // table is the ledger of record). Deliberate no-op, not a swallowed error.
      return;
    }
  };
  subscribeDurable(EVENTS.CONSENT_RECORDED, "governance-consent-forwarder", handler);
  subscribeDurable(EVENTS.CONSENT_REVOKED, "governance-consent-forwarder", handler);
}

/** Test hook — allows re-registration in an isolated subscriber map. */
export function _resetConsentForwarderRegistration(): void {
  registered = false;
}
