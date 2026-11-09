/**
 * LLM gateway for the web Brain — governed path only (CC-06).
 *
 * Two tiers, and NO local provider cascade:
 *   1. ai-svc governed generation (`POST /api/ai/brain/generate`) through
 *      brain/aiSvcClient.ts — self-hosted-first via the model-serving gateway,
 *      with hosted fallback decided CENTRALLY inside ai-svc. Every answer
 *      carries a central routing receipt. Enabled when AI_SVC_URL is set.
 *   2. Deterministic, grounded fallback — ONLY as the total-failure degraded
 *      path (ai-svc unconfigured / no tenant context / unreachable / timeout /
 *      5xx / malformed / empty completion). It is attributed honestly as
 *      `route: "deterministic-fallback"` with the reason, so the brain still
 *      runs — and CI still runs — with no AI_SVC_URL and no provider key of
 *      any kind.
 *
 * Removed for good: dynamic hosted-provider SDK construction, the provider
 * key/model environment, and the per-student adapter (LoRA) runtime call.
 * No hosted-provider SDK, provider URL, or model-runtime URL exists in the
 * web app's generation path; scripts/check-no-hosted-sdk-imports.mjs and
 * brain/__tests__/no-hosted-sdk-source-invariant.test.ts keep it that way.
 * The web never learns a vendor model id: a hosted answer is attributed to
 * the opaque `hosted` family, a self-hosted one to its AIVO family id.
 *
 * Refusals are surfaced, never retried: a central budget refusal is thrown
 * as BudgetExceeded (the same class the local fast-fail ledger throws), a
 * tenant-scope violation is thrown, and caller cancellation throws
 * GenerationAborted — none of those are ever answered with canned text.
 *
 * Caller contract — tenant scope and authorization:
 *   - `tenantId` is the tenant scope of the resource generated for and is
 *     REQUIRED for a governed call. A caller that omits it gets the floor AND
 *     a structured `llm.governed_path_unavailable` warning (reason
 *     `missing_tenant_context`, with the purpose and request id) — the
 *     omission is a caller bug and is never silent.
 *   - `auth` is the VERIFIED ACTOR's tenant, sourced independently of
 *     `tenantId` where the caller can (the orchestrator passes the actor's
 *     tenant as `auth` and the learner's Brain Clone row's tenant as the
 *     scope). The two are compared before any network call; a disagreement
 *     is a TenantScopeViolation, never text. A caller with a single tenant
 *     value may omit `auth`; the request tenant is then caller-asserted and
 *     the pre-flight is only a consistency guard.
 *   - The authorization that actually isolates tenants is enforced centrally:
 *     ai-svc verifies learner ∈ tenant against the authoritative learners
 *     table before any gateway call (403 → TenantScopeViolation here). The
 *     attribution reports what ai-svc enforced as `tenantAuthorization`
 *     (`verified-learner-scope` | `caller-asserted`; null on the floor) —
 *     the decision trace never claims more than was enforced.
 * A served answer always carries a central receipt id; a receipt-less 200
 * from ai-svc is refused by the client and lands on the floor as
 * `malformed_response`.
 *
 * Every learner-bound generation is screened by guardrails.ts upstream —
 * this layer only produces candidate text.
 */
import { randomUUID } from "node:crypto";
import { recordLlmTrace, estimateCostUsd, type TraceRoute } from "./llmTrace";
import { checkBudget, addSpend, BudgetExceeded } from "./llmBudget";
import {
  brainGenerate,
  aiSvcConfigured,
  resolveAiSvcConfig,
  BRAIN_GENERATE_SCHEMA_VERSION,
  DEFAULT_PROMPT_VERSION,
  TenantScopeViolation,
  GenerationAborted,
  type AuthContext,
  type BrainPurpose,
  type CentralAttribution,
  type ClientDeps,
  type FallbackClass,
  type TenantAuthorization,
  type UnavailableReason,
} from "./aiSvcClient";

export type GenerationRoute = "self-hosted" | "hosted-fallback" | "deterministic-fallback";
/** Why the deterministic floor answered (local, non-secret). */
export type DeterministicFallbackReason =
  | UnavailableReason
  | "empty_completion"
  // Not a fault: the answer needed a third-party transfer this learner has no
  // permission for, so nothing was sent and the floor answered. Callers that
  // can ask a grown-up for permission branch on this reason.
  | "third_party_ai_consent_required";

/**
 * Routing attribution stamped on EVERY generation result — the central
 * receipt mapped into the web contract without provider internals.
 */
export interface GenerationAttribution {
  route: GenerationRoute;
  requestId: string;
  schemaVersion: string;
  /**
   * Central routing receipt id. Every served answer has one (a receipt-less
   * answer is refused). Null only on the deterministic floor when no central
   * answer exists (ai-svc unconfigured / unreachable / refused).
   */
  receiptId: string | null;
  /** `aivo-…` (self-hosted) | `hosted` (opaque) | `deterministic`. */
  modelFamily: string;
  /** Keyed digest binding a self-hosted answer to its AIVO artifact; null for hosted and deterministic. */
  modelVersionHash: string | null;
  promptVersion: string | null;
  /** Central fallback class (why hosted served instead of self-hosted). */
  fallbackClass: FallbackClass | null;
  fallbackReasonHash: string | null;
  /** Present only on the deterministic floor: the local reason it served. */
  fallbackReason?: DeterministicFallbackReason;
  servingStage: string | null;
  cacheHit: boolean;
  /**
   * What ai-svc enforced for the tenant scope of THIS answer:
   * `verified-learner-scope` (learner ∈ tenant verified against the
   * authoritative table) or `caller-asserted` (learner-less request; the
   * BFF's assertion under the internal credential). Null on the
   * deterministic floor — no central check happened.
   */
  tenantAuthorization: TenantAuthorization | null;
}

export interface GenerateInput {
  system: string;
  prompt: string;
  maxTokens?: number;
  /** Deterministic text used on the total-failure path (ai-svc unconfigured / failed). */
  fallback: string;
  /**
   * Minimized governed learner context (the byte-stable profile card). Sent
   * to ai-svc as `governed_context`, placed FIRST in the system prompt as the
   * stable prefix. Keep it byte-stable — volatile state belongs in `prompt`.
   */
  cachedContext?: string;
  /**
   * Tenant scope of the resource generated for (the learner's tenant).
   * Required for the governed path: without it no ai-svc call is made and
   * the deterministic floor answers (`missing_tenant_context`). Also keys
   * the local budget fast-fail and the trace/ledger.
   */
  tenantId?: string;
  /** The learner generated for — ai-svc verifies learner ∈ tenant; learner-bound purposes require it. */
  learnerId?: string;
  /**
   * The VERIFIED ACTOR's tenant (server-side auth context — never a client
   * header), sourced independently of `tenantId` where possible. Compared
   * with `tenantId` before any network call; a disagreement throws
   * TenantScopeViolation. When omitted, `tenantId` is caller-asserted (the
   * pre-flight is then a consistency guard) and ai-svc's learner ∈ tenant
   * verification remains the enforced isolation.
   */
  auth?: AuthContext;
  /** Closed purpose vocabulary (ai-svc refuses anything else). Defaults to `brain_generic`. */
  purpose?: BrainPurpose;
  /**
   * Whether an ACTIVE guardian permission scoped to third-party AI exists for
   * this learner — resolved by the caller from `hasThirdPartyAiConsent`,
   * because the consent tables live in this app's own database and the read
   * needs a `Db` this module deliberately does not hold.
   *
   * FAILS CLOSED: omitted means "not asserted", which on a learner-bound
   * purpose stops the request reaching a hosted provider. A caller that
   * forgets it loses hosted generation; it never discloses a learner's
   * prompt content by default. Never hard-code `true`.
   */
  thirdPartyAiConsent?: boolean;
  /** Caller cancellation — propagated to the ai-svc request; aborts throw GenerationAborted. */
  signal?: AbortSignal;
  timeoutMs?: number;
  requestId?: string;
}

export interface GenerateResult {
  text: string;
  /** `aivo-…` | `hosted` | `deterministic` — never a vendor model id. */
  model: string;
  grounded: boolean; // true when produced by the deterministic fallback (no hallucination risk)
  attribution: GenerationAttribution;
}

/** Whether the governed generation path is configured (AI_SVC_URL + credential). */
export function hasModelAccess(): boolean {
  return aiSvcConfigured();
}

function centralToAttribution(a: CentralAttribution): GenerationAttribution {
  return {
    route: a.route,
    requestId: a.requestId,
    schemaVersion: a.schemaVersion,
    receiptId: a.receiptId,
    modelFamily: a.modelFamily,
    modelVersionHash: a.modelVersionHash,
    promptVersion: a.promptVersion,
    fallbackClass: a.fallbackClass,
    fallbackReasonHash: a.fallbackReasonHash,
    servingStage: a.servingStage,
    cacheHit: a.cacheHit,
    tenantAuthorization: a.tenantAuthorization,
  };
}

function deterministicAttribution(
  requestId: string,
  reason: DeterministicFallbackReason,
  central: CentralAttribution | null,
): GenerationAttribution {
  return {
    route: "deterministic-fallback",
    requestId,
    schemaVersion: BRAIN_GENERATE_SCHEMA_VERSION,
    // An empty central completion still has a receipt — keep it so the
    // degraded turn stays traceable to the central decision.
    receiptId: central?.receiptId ?? null,
    modelFamily: "deterministic",
    modelVersionHash: null,
    promptVersion: central?.promptVersion ?? null,
    fallbackClass: central?.fallbackClass ?? null,
    fallbackReasonHash: central?.fallbackReasonHash ?? null,
    fallbackReason: reason,
    servingStage: null,
    cacheHit: false,
    tenantAuthorization: null,
  };
}

/**
 * Best-effort observability: emit a trace and (for a real cost) add to the tenant ledger. Wrapped so
 * a logging/ledger failure NEVER breaks generation. No-op when there is no tenant context.
 */
function observe(
  input: GenerateInput,
  args: {
    model: string;
    promptTokens: number;
    completionTokens: number;
    latencyMs: number;
    grounded: boolean;
    cacheHit: boolean;
    /** Explicit USD cost from the central receipt (cost_cents / 100). 0 on self-hosted/deterministic. */
    costUsd: number;
    route: TraceRoute;
    receiptId: string | null;
    requestId: string;
    fallbackReason?: string;
  },
): void {
  if (!input.tenantId) return;
  try {
    const trace = recordLlmTrace({
      model: args.model,
      promptTokens: args.promptTokens,
      completionTokens: args.completionTokens,
      latencyMs: args.latencyMs,
      grounded: args.grounded,
      cacheHit: args.cacheHit,
      costUsd: args.costUsd,
      route: args.route,
      receiptId: args.receiptId,
      requestId: args.requestId,
      ...(args.fallbackReason ? { fallbackReason: args.fallbackReason } : {}),
      tenantId: input.tenantId,
      learnerId: input.learnerId,
    });
    if (trace.costUsd > 0) addSpend(input.tenantId, trace.costUsd);
  } catch (err) {
    console.error("[brain/llm] trace/ledger failed (ignored):", err);
  }
}

function deterministic(
  input: GenerateInput,
  requestId: string,
  reason: DeterministicFallbackReason,
  central: CentralAttribution | null,
  latencyMs = 0,
): GenerateResult {
  const attribution = deterministicAttribution(requestId, reason, central);
  observe(input, {
    model: "deterministic",
    promptTokens: 0,
    completionTokens: 0,
    latencyMs,
    grounded: true,
    cacheHit: false,
    costUsd: 0,
    route: "deterministic-fallback",
    receiptId: attribution.receiptId,
    requestId,
    fallbackReason: reason,
  });
  return { text: input.fallback, model: "deterministic", grounded: true, attribution };
}

/**
 * Generate candidate text through the governed path. `deps` is the test seam
 * (injectable fetch/env/clock) and is never needed in production.
 */
export async function generate(input: GenerateInput, deps: ClientDeps = {}): Promise<GenerateResult> {
  const env = deps.env ?? process.env;
  const requestId = input.requestId ?? (deps.newRequestId ?? randomUUID)();
  const governedPathPossible = aiSvcConfigured(env);

  // Local budget fast-fail (PRD gap C): if the tenant already burned its daily cap on THIS replica,
  // refuse BEFORE the governed call. The central ledger in ai-svc is the authority (its refusal is
  // surfaced below as the same BudgetExceeded); this is the per-replica floor. Only enforced when a
  // governed call is possible — the deterministic floor costs nothing and must still answer with no
  // AI_SVC_URL. A non-BudgetExceeded error in the check is swallowed (best-effort) so a ledger bug
  // can't break generation.
  if (input.tenantId && governedPathPossible) {
    try {
      checkBudget(input.tenantId);
    } catch (err) {
      if (err instanceof BudgetExceeded) throw err;
      console.error("[brain/llm] budget check failed (ignored):", err);
    }
  }

  if (!governedPathPossible) return deterministic(input, requestId, "unconfigured", null);
  // No tenant authorization context → no governed call can be authorized. Fail closed to the floor —
  // loudly: with ai-svc configured this is a caller-contract bug (the call site must pass the actor's
  // tenant), and a tenant-less generation leaves no trace, so the warning is its only footprint.
  if (!input.tenantId) {
    console.warn(
      JSON.stringify({
        name: "llm.governed_path_unavailable",
        requestId,
        reason: "missing_tenant_context",
        purpose: input.purpose ?? "brain_generic",
        detail: "caller passed no tenantId; pass the verified actor's tenant to reach ai-svc",
      }),
    );
    return deterministic(input, requestId, "missing_tenant_context", null);
  }

  // Auth context: the verified actor's tenant when the caller supplied it separately (the
  // orchestrator does), else the request tenant itself — caller-asserted, see the module doc.
  const auth: AuthContext = input.auth ?? { tenantId: input.tenantId };

  // TenantScopeViolation / GenerationAborted propagate deliberately: neither may be answered with text.
  const outcome = await brainGenerate(
    {
      purpose: input.purpose ?? "brain_generic",
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      system: input.system,
      prompt: input.prompt,
      governedContext: input.cachedContext,
      maxTokens: input.maxTokens ?? 600,
      timeoutMs: input.timeoutMs,
      requestId,
      promptVersion: DEFAULT_PROMPT_VERSION,
      thirdPartyAiConsent: input.thirdPartyAiConsent,
      signal: input.signal,
    },
    auth,
    deps,
  );

  switch (outcome.kind) {
    case "budget_refused": {
      console.warn(
        JSON.stringify({
          name: "llm.budget_refused",
          requestId,
          tenantId: outcome.tenantId,
          status: outcome.status,
          spendCents: outcome.spendCents,
          capCents: outcome.capCents,
        }),
      );
      throw BudgetExceeded.fromCentralRefusal(outcome.tenantId, outcome.spendCents, outcome.capCents);
    }
    case "consent_required": {
      // Nothing was sent. The deterministic floor answers so the learner is
      // never left with a blank surface, and the reason is NAMED so a caller
      // can ask a grown-up for permission instead of reporting a fault.
      console.warn(
        JSON.stringify({
          name: "llm.third_party_ai_consent_required",
          requestId,
          purpose: input.purpose ?? "brain_generic",
          status: outcome.status,
        }),
      );
      return deterministic(input, requestId, "third_party_ai_consent_required", null, outcome.latencyMs);
    }
    case "unavailable": {
      console.warn(
        JSON.stringify({
          name: "llm.governed_path_unavailable",
          requestId,
          reason: outcome.reason,
          ...(outcome.status !== undefined ? { status: outcome.status } : {}),
          ...(outcome.detail ? { detail: outcome.detail } : {}),
        }),
      );
      return deterministic(input, requestId, outcome.reason, null, outcome.latencyMs);
    }
    case "served": {
      const text = outcome.text.trim();
      if (!text) return deterministic(input, requestId, "empty_completion", outcome.attribution, outcome.latencyMs);
      const attribution = centralToAttribution(outcome.attribution);
      observe(input, {
        model: attribution.modelFamily,
        promptTokens: outcome.usage.promptTokens,
        completionTokens: outcome.usage.completionTokens,
        latencyMs: outcome.latencyMs,
        grounded: false,
        cacheHit: attribution.cacheHit,
        costUsd: outcome.usage.costCents / 100,
        route: attribution.route,
        receiptId: attribution.receiptId,
        requestId,
      });
      return { text, model: attribution.modelFamily, grounded: false, attribution };
    }
  }
}

export { BudgetExceeded, estimateCostUsd, TenantScopeViolation, GenerationAborted, BRAIN_GENERATE_SCHEMA_VERSION };
export type { AuthContext, BrainPurpose, CentralAttribution, FallbackClass, TenantAuthorization };

/** Human-readable name of what serves the brain: the configured AIVO family, `ai-svc` (central choice), or `deterministic`. */
export const brainModelName = (): string => {
  const config = resolveAiSvcConfig();
  return config ? (config.modelFamily ?? "ai-svc") : "deterministic";
};
