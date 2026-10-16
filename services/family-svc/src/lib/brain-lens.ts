/**
 * D04 brain lens — server-side projection the lens route, the brain feed,
 * the corrections write and exports all share (brief P3 §1).
 *
 * One decision path: resolve the caller's relationship for the learner,
 * load the effective permission keys, then project the field capability
 * table from the pure registry in @aivo/security (`projectBrainLens`).
 * Every caller gets the SAME projection shape; hidden fields are counted,
 * never named, for non-guardian roles.
 */
import { learners } from "@aivo/db";
import { eq } from "drizzle-orm";
import {
  projectBrainLens,
  type BrainLensProjection,
  type EffectiveGrant,
  type LensRelationship,
} from "@aivo/security";
import { resolveEffectivePermissions, resolveGuardianSeat } from "./policy.js";

export interface LensDecision {
  allow: boolean;
  /** Stable codes per brief P3: relationship_not_found | learner_not_permitted | access_revoked */
  code?: "relationship_not_found" | "learner_not_permitted" | "access_revoked";
  at?: string | null;
  relationship?: LensRelationship;
  isGuardian?: boolean;
  grant?: EffectiveGrant | null;
  schoolingMode?: string | null;
}

/**
 * Resolve WHICH relationship the caller holds on this learner.
 * Order: guardian seat → canonical ACCEPTED grant (first live relationship).
 * SUSPENDED grants count as access paused (access_revoked per the lens
 * contract — the client shows the ended-access gate either way).
 */
export async function resolveLensRelationship(
  db: any,
  claims: { sub: string; tenantId: string; role?: string },
  learnerId: string,
): Promise<LensDecision> {
  const [learner] = await db
    .select({ id: learners.id, tenantId: learners.tenantId, parentId: learners.parentId, schoolingMode: learners.schoolingMode })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  if (!learner) return { allow: false, code: "learner_not_permitted" };
  if (String(learner.tenantId) !== String(claims.tenantId)) {
    return { allow: false, code: "learner_not_permitted" };
  }
  const schoolingMode = (learner.schoolingMode as string | null) ?? null;

  // Owner / co-parent guardian seat.
  if (learner.parentId === claims.sub) {
    return { allow: true, relationship: "guardian", isGuardian: true, schoolingMode };
  }
  try {
    const seat = await resolveGuardianSeat(db, claims as any, learnerId);
    if (seat && (seat as any).allow !== false && (seat as any).status !== "REVOKED") {
      return { allow: true, relationship: "guardian", isGuardian: true, schoolingMode };
    }
  } catch {
    // guardian seat resolver absent/failed — fall through to grants.
  }

  const effective = await resolveEffectivePermissions(db, claims, learnerId);
  const grants = (effective.grants ?? []) as EffectiveGrant[];
  const live = grants.filter((g) => g.status === "ACCEPTED");
  const suspended = grants.filter((g) => g.status === "SUSPENDED");

  if (live.length === 0) {
    if (suspended.length > 0) {
      return { allow: false, code: "access_revoked", at: null, relationship: suspended[0].relationship };
    }
    return { allow: false, code: "relationship_not_found", schoolingMode };
  }
  const grant = live[0];
  return { allow: true, relationship: grant.relationship, isGuardian: false, grant, schoolingMode };
}

/** Domains the learner carries — the live subject-program slugs when present,
 *  else the domain list stays empty and `domains.*` fields stay unexpanded. */
export async function learnerLensDomains(db: any, learnerId: string): Promise<string[]> {
  try {
    const { learnerSubjectPrograms } = await import("@aivo/db");
    const rows = await db
      .select({ subject: learnerSubjectPrograms.subject })
      .from(learnerSubjectPrograms)
      .where(eq(learnerSubjectPrograms.learnerId, learnerId));
    const out = new Set<string>();
    for (const r of rows as any[]) {
      const s = typeof r.subject === "string" ? r.subject : (r.subject?.key ?? r.subject?.slug ?? null);
      if (typeof s === "string" && s) out.add(s);
    }
    return [...out];
  } catch {
    return [];
  }
}

/**
 * Full projection for one caller+learner — the lens route's output and the
 * gate for writes that consult the projection (corrections, exports).
 * Returns null when the relationship does not allow ANY lens (caller should
 * map the LensDecision code instead).
 */
export async function projectLensFor(
  db: any,
  claims: { sub: string; tenantId: string; role?: string },
  learnerId: string,
): Promise<{ decision: LensDecision; projection: BrainLensProjection | null; provenance: { policy: "default" | "district" | "family"; grantId: string | null; grantedAt: string | null } }> {
  const decision = await resolveLensRelationship(db, claims, learnerId);
  const emptyProv = { policy: "default" as const, grantId: null, grantedAt: null };
  if (!decision.allow) return { decision, projection: null, provenance: emptyProv };

  const domains = await learnerLensDomains(db, learnerId);
  const isGuardian = decision.isGuardian === true;
  // Family curriculum authority: the owning parent on a homeschool/family
  // learner IS the curriculum authority (§18 "Family authority (homeschool)").
  const familyOwned = decision.schoolingMode === "homeschool" || decision.schoolingMode === "not_in_school";
  const projection = projectBrainLens(
    { grants: decision.grant ? [decision.grant] : [] },
    {
      educationContext: decision.schoolingMode ?? null,
      relationship: isGuardian && familyOwned ? "family_authority" : (decision.relationship ?? "caregiver"),
      familyCurriculumAuthority: isGuardian && familyOwned,
      isGuardian,
      domains,
    },
  );
  const prov = {
    policy: familyOwned ? ("family" as const) : (decision.grant as any)?.organizationId ? ("district" as const) : ("default" as const),
    grantId: decision.grant?.id ?? null,
    grantedAt: (decision.grant as any)?.grantedAt ?? (decision.grant as any)?.createdAt ?? null,
  };
  return { decision, projection, provenance: prov };
}

/**
 * Capability check used by write paths: is `fieldId` at least `min`
 * (request or edit) for this caller? Returns the capability so routes can
 * emit `field_not_permitted` without re-deriving the table.
 */
export async function lensCapabilityFor(
  db: any,
  claims: { sub: string; tenantId: string; role?: string },
  learnerId: string,
  fieldId: string,
): Promise<{ allowed: boolean; capability: "view" | "request" | "edit" | "hidden" | null; decision: LensDecision }> {
  const { decision, projection } = await projectLensFor(db, claims, learnerId);
  if (!decision.allow || !projection) return { allowed: false, capability: null, decision };
  // Map the write surface to a registry field: a correction on any
  // correctable profile field is the corrections.submit capability; field
  // ids matching the registry resolve directly.
  const REGISTRY = new Set(projection.scope.fields.map((f) => f.id));
  let cap: "view" | "request" | "edit" | "hidden";
  if (REGISTRY.has(fieldId)) {
    cap = projection.scope.fields.find((f) => f.id === fieldId)!.capability;
  } else {
    // Field-level correction → the corrections.submit capability governs.
    cap = projection.scope.fields.find((f) => f.id === "corrections.submit")?.capability ?? "hidden";
  }
  return { allowed: cap === "request" || cap === "edit", capability: cap, decision };
}
