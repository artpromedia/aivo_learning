/**
 * The ONE place the activation-v2 interface binds to the app's real API
 * client. Every call here reaches a production contract that exists today —
 * no invented endpoints, no synthesized success. See activationApi.ts for the
 * two documented adaptations (consent order, no session wrappers).
 *
 * REAL BINDINGS:
 *   policy versions   → the shipped legal publication registry (@/content/legal)
 *   learner + consent → api.createLearner + api.grantConsent(learnerId,
 *                       "in_app_attestation", {scope, evidenceRef}) — the same pair
 *                       the legacy flow calls, ordered as one retry-idempotent
 *                       operation; the scope is the one the adult agreed to on
 *                       B2: `ai_tutoring,data_processing,third_party_ai` (the
 *                       enrollment consent covers AI — owner decision 2026-12-03)
 *   priorities        → patchAssessmentSection(learnerId, "goals", …)   — real section
 *   access prefs      → patchAssessmentSection(learnerId, "accommodations", …)
 *   snapshot answers  → patchAssessmentSection per canonical `${section}.${field}`
 *   preview           → api.getBrainProfile — the server-derived profile that
 *                       exists for brand-new learners (superpowers/supports)
 *   free plan         → api.activateFreePlan (billing-svc, server-confirmed)
 *   resolved plan     → api.getLearnerPlan (entitlement truth, journey-4 guard)
 */
import { api } from "@mobile/shared";
import { isLivePaidCoverage } from "@aivo/billing-entitlements";
import { LEGAL_PUBLICATION } from "@/content/legal/publication";
import { submitLearnerCreate, type PendingLearnerCreate } from "@/lib/api/learner-create-operation";
import { subscriptionActiveVerdict } from "@/lib/api/wire/free-activation";
import {
  AI_DISCLOSURE_TEXT_VERSION,
  aiDisclosureEvidenceRef,
  ENROLLMENT_CONSENT_SCOPE,
} from "@/lib/consent/enrollment-ai-consent";
import {
  AlreadyCoveredError,
  isCoveringPlan,
  type ActivationApiClient,
  type ConsentAffirmation,
  type StarterPreview,
} from "./activationApi";

function throwResult(where: string, error?: { code: string; message: string }): never {
  const code = error?.code ?? "UNKNOWN";
  const err = new Error(`${where}: ${error?.message ?? "request failed"}`);
  (err as Error & { code: string }).code = code;
  throw err;
}

/** Local id for affirmation correlation — explicitly NOT a server row id. */
function affirmationId(): string {
  return `affirmation-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface BindDeps {
  /** The signed-in tenant id (useSessionTenantId) — activateFreePlan needs it. */
  tenantId: string;
  /** The signed-in adult's user id — the roster read is scoped to it. */
  userId: string;
}

export function bindRealActivationApi(deps: BindDeps): ActivationApiClient {
  // Retry idempotency for createConsentedLearner: when creation succeeded but
  // the consent grant failed, the retry must finish the GRANT, never mint a
  // second learner. Keyed by normalized nickname so a genuinely different
  // learner still creates fresh.
  let pendingCreated: { key: string; learnerId: string } | null = null;
  let pendingLearnerCreate: PendingLearnerCreate | null = null;

  return {
    async getCurrentPolicyVersions() {
      // Real data: the publication registry ships in the binary and states the
      // revision date of each legal document the flow links to.
      return {
        privacy: LEGAL_PUBLICATION.privacy.lastUpdated,
        coppa: LEGAL_PUBLICATION.coppa.lastUpdated,
      };
    },

    async recordConsentAffirmation({ authority }) {
      return {
        affirmationId: affirmationId(),
        policyVersion: LEGAL_PUBLICATION.privacy.lastUpdated,
        coppaVersion: LEGAL_PUBLICATION.coppa.lastUpdated,
        authority,
        // B2 shows the AI-use disclosure above the agreement: the one
        // enrollment consent covers third-party AI.
        scope: ENROLLMENT_CONSENT_SCOPE,
        disclosureVersion: AI_DISCLOSURE_TEXT_VERSION,
        affirmedAt: new Date().toISOString(),
      } satisfies ConsentAffirmation;
    },

    async createConsentedLearner({ nickname, grade, affirmation }) {
      const key = nickname.trim().toLowerCase();

      // G2 duplicate guard — the platform has no server-side duplicate
      // detection on create, so check the real roster first. Only when no
      // creation is already pending (a retry must not re-ask).
      if (!pendingLearnerCreate && (!pendingCreated || pendingCreated.key !== key)) {
        const roster = await api.listLearnersForParent(deps.userId);
        if (roster.status === "success") {
          const existing = (roster.data ?? []).find(
            (l) => `${l.firstName ?? ""}`.trim().toLowerCase() === key,
          );
          if (existing) {
            return { learnerId: existing.id, consentRowId: "", duplicateOf: existing.id };
          }
        }
        // Roster read failure is NOT fatal: creation itself is still safe, and
        // failing the whole step on a listing hiccup would block activation on
        // a read the flow only uses as a courtesy check.
      }

      let learnerId: string;
      if (!pendingLearnerCreate && pendingCreated && pendingCreated.key === key) {
        learnerId = pendingCreated.learnerId; // finish the grant, don't re-create
      } else {
        const { result: created, pending } = await submitLearnerCreate(
          pendingLearnerCreate,
          { firstName: nickname.trim(), grade },
          api.createLearner,
        );
        pendingLearnerCreate = pending;
        if (created.status !== "success" || !created.data) {
          throwResult("createLearner", created.error);
        }
        learnerId = created.data.id;
        pendingCreated = { key, learnerId };
      }

      // The guardian's on-screen affirmative check is recorded with its
      // HONEST method — an authenticated in-app attestation, not a signed
      // form (M06). The scope is exactly what the adult agreed to on B2;
      // evidenceRef binds the row to the exact policy revision and AI-use
      // disclosure text the adult saw.
      const granted = await api.grantConsent(learnerId, undefined, "in_app_attestation", {
        scope: affirmation.scope,
        evidenceRef: aiDisclosureEvidenceRef(
          `activation-v2:${affirmation.affirmationId}:coppa=${affirmation.coppaVersion}`,
          affirmation.disclosureVersion,
        ),
      });
      if (granted.status !== "success" || !granted.data) {
        // Learner exists but is INERT: the orchestrator refuses tutoring
        // without an active consent row, so nothing can touch the child's
        // data. The retry path above finishes the grant.
        throwResult("grantConsent", granted.error);
      }
      pendingCreated = null;
      return { learnerId, consentRowId: granted.data.id };
    },

    async setLearnerPriorities(learnerId, goalIds) {
      const res = await api.patchAssessmentSection(learnerId, "goals", { goals: goalIds });
      if (res.status !== "success") throwResult("setLearnerPriorities", res.error);
    },

    async setLearnerAccessPrefs(learnerId, prefs) {
      // Canonical `accommodations.known` option ids (assessment instrument).
      const known: string[] = [];
      if (prefs.readAloud) known.push("read_aloud");
      if (prefs.reducedMotion) known.push("visual_supports");
      if (prefs.softAudio) known.push("quiet_space");
      if (prefs.extraTime) known.push("extended_time");
      const res = await api.patchAssessmentSection(learnerId, "accommodations", { known });
      if (res.status !== "success") throwResult("setLearnerAccessPrefs", res.error);
    },

    async submitSnapshotAnswer({ learnerId, section, field, value }) {
      const res = await api.patchAssessmentSection(learnerId, section, { [field]: value });
      if (res.status !== "success") throwResult("submitSnapshotAnswer", res.error);
    },

    async requestStarterPreview(learnerId) {
      // The profile derive reads the SAVED answers; submit is what marks the
      // instrument's snapshot subset complete and triggers the canonical sync.
      // A submit failure is not fatal to the preview (the derive also reads
      // draft answers) — the poll below decides ready/failed from the READ.
      await api.submitAssessment(learnerId, { relationship: "parent" }).catch(() => undefined);
    },

    async getStarterPreview(learnerId) {
      const res = await api.getBrainProfile(learnerId);
      if (res.status === "error") {
        // Transient/unconfigured reads poll again; a hard error is failed.
        const code = res.error?.code ?? "";
        if (code === "NETWORK" || code.endsWith("_UNCONFIGURED") || code.endsWith("_UNREACHABLE")) {
          return { status: "generating" };
        }
        return { status: "failed" };
      }
      const p = res.data;
      if (!p) return { status: "generating" };
      // Honest readiness: a derive with no content yet keeps generating.
      if ((p.superpowers?.length ?? 0) === 0 && (p.supports?.length ?? 0) === 0) {
        return { status: "generating" };
      }
      const preview: StarterPreview = {
        strengths: p.superpowers ?? [],
        supports: p.supports ?? [],
        // The first activity IS the existing adaptive warm-up runner; the
        // tutor persona names who hosts it. estMinutes mirrors the runner's
        // design budget — it is a UI hint, not a server claim.
        firstActivity: { id: "adaptive-warmup", tutorKey: p.tutorPersona || "nova", estMinutes: 5 },
        provisional: true,
      };
      return { status: "ready", preview };
    },

    async activateFree(learnerId) {
      const res = await api.activateFreePlan(deps.tenantId, learnerId);
      if (res.status === "success") return;
      const verdict = subscriptionActiveVerdict(res.error);
      if (verdict && learnerId) {
        // Server-confirmed for THIS learner (the same rule as the onboarding
        // PlanStep, h4): a live paid/sponsored plan already covers them, Free
        // was not applied and nothing was downgraded — a state answer the
        // plan step renders as "already on a plan", never the failure copy.
        if (verdict.learnerId === learnerId && isCoveringPlan(verdict.plan)) {
          throw new AlreadyCoveredError(verdict.plan);
        }
        // A TENANT-level verdict (a billing-svc that predates per-learner
        // coverage) says nothing about this child: re-read THIS learner's
        // plan, and only live coverage there resolves the step.
        if (verdict.learnerId === null) {
          const current = await resolvedPlanFor(learnerId);
          if (isCoveringPlan(current)) throw new AlreadyCoveredError(current);
        }
      }
      throwResult("activateFreePlan", res.error);
    },

    getResolvedPlan: resolvedPlanFor,
  };
}

/**
 * The plan that already resolves the plan step for this learner, or null
 * when the parent still has to choose (h4, P05 review). "none" source = no
 * explicit choice yet. A paid or sponsored plan counts only while it LIVES —
 * `isLivePaidCoverage`, the predicate billing-svc's Free activation and the
 * onboarding PlanStep use: a lapsed/canceled Pro is served as Free, so it is
 * not "an existing subscriber" and must not skip the explicit choice.
 */
async function resolvedPlanFor(learnerId: string): Promise<"free" | "pro" | "premium" | "enterprise" | null> {
  const res = await api.getLearnerPlan(learnerId);
  if (res.status !== "success" || !res.data) return null;
  const { planId, status, source } = res.data;
  if (source === "none") return null;
  if (planId === "free") return "free";
  if (isCoveringPlan(planId)) return isLivePaidCoverage(planId, status) ? planId : null;
  return null;
}
