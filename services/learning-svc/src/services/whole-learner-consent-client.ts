/**
 * SEC-4 — learning-svc's read of a learner's per-topic parent consent for
 * sensitive whole-learner content. family-svc owns the decision
 * (GET /api/family/internal/learners/:learnerId/whole-learner/consents);
 * this client calls it through the canonical @aivo/security
 * `callInternalService` contract (service token, audience family-svc,
 * tenant scope) and NEVER throws.
 *
 * Fail closed: an unset FAMILY_SVC_URL in production, a network error, a
 * timeout, any non-200, or a body that is not exactly this learner's answer
 * is `{ ok: false }` — and the serve gate then serves no sensitive step.
 */
import { callInternalService } from "@aivo/security";
import { isWholeLearnerSensitiveTopic, type WholeLearnerSensitiveTopic } from "@aivo/db";

export interface WholeLearnerConsentDecision {
  topic: WholeLearnerSensitiveTopic;
  granted: boolean;
  policyVersion: string | null;
  effectiveUntil: string | null;
}

export interface WholeLearnerConsentFacts {
  rightsTransferred: boolean;
  consents: WholeLearnerConsentDecision[];
}

export type WholeLearnerConsentFetch = { ok: true; facts: WholeLearnerConsentFacts } | { ok: false; reason: string };

/** family-svc's base URL; null (⇒ unavailable) when unset in production. */
export function familySvcBaseUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  const configured = env.FAMILY_SVC_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return env.NODE_ENV === "production" ? null : "http://localhost:3007";
}

function parseFacts(json: unknown, tenantId: string, learnerId: string): WholeLearnerConsentFacts {
  if (!json || typeof json !== "object") throw new Error("not an object");
  const o = json as Record<string, unknown>;
  if (o.learnerId !== learnerId || o.tenantId !== tenantId) throw new Error("answer is for another learner or tenant");
  if (typeof o.rightsTransferred !== "boolean" || !Array.isArray(o.consents)) throw new Error("missing fields");
  const consents: WholeLearnerConsentDecision[] = [];
  for (const raw of o.consents) {
    const c = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    if (!isWholeLearnerSensitiveTopic(c.topic) || typeof c.granted !== "boolean") throw new Error("malformed consent");
    consents.push({
      topic: c.topic,
      granted: c.granted,
      policyVersion: typeof c.policyVersion === "string" ? c.policyVersion : null,
      effectiveUntil: typeof c.effectiveUntil === "string" ? c.effectiveUntil : null,
    });
  }
  return { rightsTransferred: o.rightsTransferred, consents };
}

export async function fetchWholeLearnerConsents(tenantId: string, learnerId: string): Promise<WholeLearnerConsentFetch> {
  const base = familySvcBaseUrl();
  if (!base) return { ok: false, reason: "family_svc_unconfigured" };
  const result = await callInternalService<WholeLearnerConsentFacts>({
    serviceName: "learning-svc",
    audience: "family-svc",
    method: "GET",
    url: `${base}/api/family/internal/learners/${encodeURIComponent(learnerId)}/whole-learner/consents`,
    tenantId,
    timeoutMs: 2_000,
    retries: 1,
    retryBaseMs: 100,
    parse: (json) => parseFacts(json, tenantId, learnerId),
  });
  if (!result.ok) return { ok: false, reason: result.error };
  return { ok: true, facts: result.data };
}
