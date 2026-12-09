/**
 * F2 — server-computed preview. Answers, from the real rows, exactly what a
 * commit WILL do: which record classes link, what stays private
 * (`conversations` always), what needs human review, what this deployment
 * cannot do (never guessed), whether the evidence is compatible with the
 * destination framework, and what is already irreversible (e-mailed
 * invitations). Stored on the transition; every preview bumps
 * `previewVersion` so decisions can be pinned to what the party saw.
 */
import type { LearnerContinuityTransition } from "@aivo/db";
import {
  LEARNER_RECORD_LINK_SCOPES,
  LEARNER_RECORD_LINK_NEVER_SHARED,
} from "@aivo/db";
import {
  AFFILIATION_UNAVAILABLE_REASON,
  REASSESSMENT_UNAVAILABLE_REASON,
} from "./transport.js";
import type { LearnerSummary, TransitionContext } from "./context.js";
import { normalizeRole, type LinkScope } from "./state.js";

/** Record classes whose comparability depends on the curriculum framework. */
const EVIDENCE_BEARING_SCOPES: readonly LinkScope[] = [
  "progress_summary",
  "mastery_estimates",
  "assessment_history",
];

export interface ContinuityPreview {
  willLink: string[];
  willTransfer: string[];
  staysPrivate: string[];
  requiresReview: string[];
  unavailable: string[];
  evidence: { compatible: string[]; incompatible: string[]; stale: string[] };
  reassessmentRouted: boolean;
  irreversibleExternal: string[];
  /** Grants a commit will create (family_to_school_link). */
  willGrant: Array<{ userId: string; relationship: string }>;
  /** Links a commit will end (exit / school_change). */
  willEnd: string[];
  /** Grants a commit will revoke (exit / school_change). */
  willRevoke: string[];
  /** Why an item is listed under `unavailable` / `requiresReview`. */
  reasons: Record<string, string>;
  /** Framework comparison inputs, so the party sees what was compared. */
  framework: { source: string | null; destination: string | null; known: boolean };
}

export interface PreviewInput {
  transition: Pick<LearnerContinuityTransition, "kind" | "request" | "destinationTenantId" | "destinationSchoolId">;
  ctx: TransitionContext;
  /** Named staff (family_to_school_link), verified against users. */
  staff: Array<{ id: string; tenantId: string | null; role: string; deactivatedAt: Date | null }>;
  /** duplicate_review: the other record. */
  candidateLearner: LearnerSummary | null;
}

function emptyPreview(): ContinuityPreview {
  return {
    willLink: [],
    willTransfer: [],
    staysPrivate: [...LEARNER_RECORD_LINK_NEVER_SHARED],
    requiresReview: [],
    unavailable: [],
    evidence: { compatible: [], incompatible: [], stale: [] },
    reassessmentRouted: false,
    irreversibleExternal: [],
    willGrant: [],
    willEnd: [],
    willRevoke: [],
    reasons: {},
    framework: { source: null, destination: null, known: false },
  };
}

/** Grant relationship a staff user may receive from a school programme, by their verified role. */
export function staffRelationshipFor(role: string): "district_teacher" | "district_therapist" | null {
  const r = normalizeRole(role);
  if (r === "TEACHER") return "district_teacher";
  if (r === "THERAPIST") return "district_therapist";
  return null;
}

function applyEvidence(
  p: ContinuityPreview,
  scope: readonly string[],
  sourceFramework: string | null,
  destinationFramework: string | null,
): void {
  p.framework = {
    source: sourceFramework,
    destination: destinationFramework,
    known: !!sourceFramework && !!destinationFramework,
  };
  const evidenceScopes = scope.filter((s) => (EVIDENCE_BEARING_SCOPES as readonly string[]).includes(s));
  if (!sourceFramework || !destinationFramework) {
    p.unavailable.push("evidence_compatibility");
    p.reasons.evidence_compatibility = !sourceFramework
      ? "learner curriculum framework is not recorded"
      : "destination curriculum framework is not recorded (tenants.settings.curriculumFramework)";
    return;
  }
  if (sourceFramework.toLowerCase() === destinationFramework.toLowerCase()) {
    p.evidence.compatible.push(...evidenceScopes);
    return;
  }
  p.evidence.incompatible.push(...evidenceScopes);
  p.reassessmentRouted = true;
  p.requiresReview.push("reassessment");
  p.reasons.reassessment = `curriculum framework differs (${sourceFramework} → ${destinationFramework}); evidence is not comparable without a fresh baseline`;
}

function linkScopeOf(request: Record<string, unknown>, fallback: readonly LinkScope[]): string[] {
  const raw = request.scope;
  return Array.isArray(raw) && raw.length > 0 ? (raw as string[]) : [...fallback];
}

function privateFor(p: ContinuityPreview, linked: readonly string[]): void {
  for (const s of LEARNER_RECORD_LINK_SCOPES) {
    if (!linked.includes(s) && !p.staysPrivate.includes(s)) p.staysPrivate.push(s);
  }
}

function districtGrantsOf(ctx: TransitionContext, tenantId: string): string[] {
  return ctx.liveGrants
    .filter((g) => g.tenantId === tenantId && g.invitationSource === "district")
    .map((g) => g.id);
}

function pendingInvitationsOf(ctx: TransitionContext, tenantId: string): string[] {
  return ctx.pendingInvitations.filter((i) => i.tenantId === tenantId).map((i) => `invitation:${i.id}`);
}

export function computePreview(input: PreviewInput): ContinuityPreview {
  const { transition, ctx } = input;
  const request = (transition.request ?? {}) as Record<string, unknown>;
  const p = emptyPreview();
  const learner = ctx.learner;
  const destTenantId = transition.destinationTenantId ?? null;
  const destFramework = ctx.destinationTenant?.curriculumFramework ?? null;

  switch (transition.kind) {
    case "family_to_school_link": {
      const scope = linkScopeOf(request, []);
      p.willLink = scope;
      privateFor(p, scope);
      for (const s of input.staff) {
        const rel = staffRelationshipFor(s.role);
        if (s.tenantId !== destTenantId || s.deactivatedAt) {
          p.unavailable.push(`staff:${s.id}`);
          p.reasons[`staff:${s.id}`] = "user is not an active member of the destination tenant";
        } else if (!rel) {
          p.unavailable.push(`staff:${s.id}`);
          p.reasons[`staff:${s.id}`] = "only TEACHER / THERAPIST roles receive programme grants";
        } else {
          p.willGrant.push({ userId: s.id, relationship: rel });
        }
      }
      const requested = Array.isArray(request.staffUserIds) ? (request.staffUserIds as string[]) : [];
      for (const id of requested) {
        if (!input.staff.some((s) => s.id === id)) {
          p.unavailable.push(`staff:${id}`);
          p.reasons[`staff:${id}`] = "unknown user";
        }
      }
      const affiliationItem = destTenantId === learner.tenantId ? "affiliation" : "external_school";
      if (input.transition.destinationSchoolId && !(process.env.IDENTITY_SVC_URL || "").trim()) {
        p.unavailable.push(affiliationItem);
        p.reasons[affiliationItem] = AFFILIATION_UNAVAILABLE_REASON;
      }
      applyEvidence(p, scope, learner.curriculumFramework, destFramework);
      if (p.reassessmentRouted && !(process.env.RECOMMENDATION_SVC_URL || "").trim()) {
        p.unavailable.push("reassessment_routing");
        p.reasons.reassessment_routing = REASSESSMENT_UNAVAILABLE_REASON;
      }
      if (destTenantId) p.irreversibleExternal = pendingInvitationsOf(ctx, destTenantId);
      break;
    }
    case "school_programme_exit": {
      privateFor(p, []);
      const link = ctx.links.find((l) => l.status === "active" && l.linkedTenantId === destTenantId);
      if (link) p.willEnd.push(link.id);
      else {
        p.unavailable.push("link");
        p.reasons.link = "no active link to the named tenant";
      }
      if (destTenantId) {
        p.willRevoke = districtGrantsOf(ctx, destTenantId);
        p.irreversibleExternal = pendingInvitationsOf(ctx, destTenantId);
      }
      p.reasons.history = "permitted history stays readable: the link row is retained as ended with its provenance";
      break;
    }
    case "school_change": {
      const sameTenant = destTenantId === learner.tenantId;
      const scope = sameTenant ? [] : linkScopeOf(request, []);
      if (sameTenant) {
        privateFor(p, []);
        if (!(process.env.IDENTITY_SVC_URL || "").trim()) {
          p.unavailable.push("affiliation");
          p.reasons.affiliation = AFFILIATION_UNAVAILABLE_REASON;
        }
      } else {
        p.willLink = scope;
        privateFor(p, scope);
        if (!(process.env.IDENTITY_SVC_URL || "").trim()) {
          p.unavailable.push("external_school");
          p.reasons.external_school = AFFILIATION_UNAVAILABLE_REASON;
        }
        for (const l of ctx.links) {
          if (l.status === "active" && l.linkedTenantId !== destTenantId) {
            p.willEnd.push(l.id);
            p.willRevoke.push(...districtGrantsOf(ctx, l.linkedTenantId));
            p.irreversibleExternal.push(...pendingInvitationsOf(ctx, l.linkedTenantId));
          }
        }
      }
      applyEvidence(
        p,
        sameTenant ? [...EVIDENCE_BEARING_SCOPES] : scope,
        learner.curriculumFramework,
        destFramework,
      );
      if (p.reassessmentRouted && !(process.env.RECOMMENDATION_SVC_URL || "").trim()) {
        p.unavailable.push("reassessment_routing");
        p.reasons.reassessment_routing = REASSESSMENT_UNAVAILABLE_REASON;
      }
      break;
    }
    case "payer_change": {
      privateFor(p, []);
      p.willTransfer = ["payer"];
      p.reasons.payer = "changes who pays only: authority, grants, links and history are untouched";
      if (!ctx.planAssignment) {
        p.unavailable.push("plan_assignment");
        p.reasons.plan_assignment = "learner has no live plan assignment";
      }
      p.framework = { source: learner.curriculumFramework, destination: null, known: false };
      break;
    }
    case "duplicate_review": {
      const scope = linkScopeOf(request, []);
      p.willLink = scope;
      privateFor(p, scope);
      p.reasons.identity = "both records are kept; a link is created both ways — never a merge";
      const other = input.candidateLearner;
      applyEvidence(p, scope, learner.curriculumFramework, other?.curriculumFramework ?? null);
      if (!other) {
        p.unavailable.push("candidate");
        p.reasons.candidate = "candidate record not found";
      }
      break;
    }
    case "account_manager_recovery": {
      privateFor(p, []);
      p.willTransfer = ["account_management"];
      p.requiresReview.push("guardian_verification");
      p.reasons.guardian_verification =
        "the verified adult's identity must be attested (guardian_verification | admin_review) on every decision";
      if (ctx.seats.some((s) => !s.isPrimary && s.userId)) {
        p.requiresReview.push("second_guardian");
        p.reasons.second_guardian = "a co-parent seat exists; that guardian must also approve";
      }
      p.framework = { source: learner.curriculumFramework, destination: null, known: false };
      break;
    }
  }
  p.willLink = [...new Set(p.willLink)];
  p.unavailable = [...new Set(p.unavailable)];
  p.willRevoke = [...new Set(p.willRevoke)];
  p.irreversibleExternal = [...new Set(p.irreversibleExternal)];
  return p;
}
