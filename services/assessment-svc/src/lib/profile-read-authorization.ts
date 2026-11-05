/**
 * Authorized learner-profile reads (four-area Discovery implementation
 * contract §2.4, §7) — THE decision every adult/raw learner-profile surface
 * in this service makes before it reads a revision:
 *
 *   family_view     GET …/profile/family-view         owner or guardian seat
 *   care_team_view  GET …/profile/care-team-view      teacher / therapist / caregiver
 *   raw_revision    GET …/profile/revisions[/latest], …/evidence, …/dual-read,
 *                   GET /api/baseline/:id/adaptive-profile,
 *                   GET /api/assessments/learner-profile/:id
 *                                                     guardian, school-scoped
 *                                                     reviewer, service
 *
 * Built on the canonical @aivo/db learner-policy engine (grants, expiry,
 * tombstones, permission keys) — never on the legacy ACCEPTED-link check
 * (lib/learner-access.ts before P05), which let a revoked teacher, an expired
 * caregiver or any same-tenant admin read the full parent payload.
 *
 * Rules, in order:
 *   1. A LEARNER session is refused before any engine call
 *      (`learner_token_refused`): the engine allows `self`, and these are
 *      adult surfaces.
 *   2. The SERVICE principal (x-service-token) reads raw revisions only (the
 *      web brain build, apps/web profileRevision.ts); it holds no family or
 *      care-team audience.
 *   3. PLATFORM_ADMIN is platform support: an `x-support-reason` is required
 *      (`admin_requires_reason` without one) and the read is audited by the
 *      route. Support never impersonates a care-team audience.
 *   4. family_view: the owner (learners.parent_id) or a guardian seat
 *      (`resolveGuardianSeat`: an ACCEPTED guardian grant or ACCEPTED/ACTIVE
 *      learner_parents seat, tombstoned by an ended row in EITHER store).
 *   5. care_team_view: the caller's audiences are PROVEN from their own live
 *      authorities (`loadLearnerGrantEntries`): teacher = an ACCEPTED teacher
 *      relationship; therapist = an active caseload or a therapist grant
 *      carrying a base read key; caregiver = a caregiver grant carrying a base
 *      read key. Expired / revoked / suspended / narrowed canonical grants
 *      override a stale ACCEPTED legacy link (the engine's tombstones). The
 *      `role` query parameter only SELECTS among proven audiences — it never
 *      widens — and the tiers are computed from THAT audience's entries only,
 *      so a teacher who is also a caregiver never mixes grant scopes.
 *   6. SCHOOL_ADMIN / DISTRICT_ADMIN / SPED_LEAD hold no family or care-team
 *      view; they read raw review surfaces only through the canonical
 *      school-scope resolver (assignment to the learner's campus). Ownership
 *      and guardian seats are personal relationships and decide FIRST on the
 *      READ surfaces, whatever the role claim (a school admin who is the
 *      learner's parent reads their child's family view) — but never the
 *      professional REVIEW of a revision, which is school assignment alone
 *      (`authorizeSchoolReview`).
 *   7. A lookup failure is `authorization_unavailable` (HTTP 503 — the
 *      designed "service unavailable + retry" state), never an allow and
 *      never a 500. Policy denials are 403 with a `policy.*` code, and a
 *      missing learner answers exactly like an unauthorized one: a denial
 *      names another surface (`policy.denied_not_in_scope`) only to a caller
 *      whose live authority already proves the learner exists — never on the
 *      strength of a role claim, in any tenant (no existence oracle).
 *
 * The allow carries the proven audience, the tiers (the contracts
 * OmittedGroup vocabulary) and an opaque fingerprint of the grant facts the
 * decision rests on, so clients key caches on learnerId + revisionId +
 * fingerprint and a narrowed grant never serves a cached wider response.
 */
import { createHash } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import type { FastifyReply, FastifyRequest } from "fastify";
import {
  IEP_PROFILE_READ,
  authorizeLearnerRead,
  decideFromGrants,
  learnerParents,
  learners,
  loadLearnerGrantEntries,
  resolveGuardianSeat,
  resolveSchoolAccessContext,
  type AccessibleLearnerGrant,
  type LearnerReadPolicy,
  type PolicyDenyReason,
} from "@aivo/db";
import { verifyJWT, type RelationshipKind, matchesLegacyInternalSecret } from "@aivo/security";
import {
  CARE_TEAM_ROLES,
  CARE_TEAM_V1_ALWAYS_OMITTED_GROUPS,
  OMITTED_GROUPS,
  type CareTeamRole,
  type OmittedGroup,
} from "@aivo/aivo-intelligence-contracts";
import { emitAssessmentAudit } from "./audit.js";
import { BEARER_AUDIENCE } from "./bearer-audience.js";

/* ------------------------------ Vocabulary ----------------------------- */

export const PROFILE_READ_SURFACES = ["family_view", "care_team_view", "raw_revision"] as const;
export type ProfileReadSurface = (typeof PROFILE_READ_SURFACES)[number];

/** Who a profile read is served to. Care-team audiences are the contracts CareTeamRole. */
export type ProfileAudience = "guardian" | "platform_support" | "service" | "reviewer" | CareTeamRole;

/** What decided the allow (audit + fingerprint input; never sent to clients). */
export type ProfileReadVia =
  | "owner"
  | "guardian_seat"
  | "grant"
  | "legacy"
  | "caseload"
  | "school_assignment"
  | "platform_support"
  | "service";

/** Every response on these surfaces is per-caller and per-grant: never cached by a shared cache. */
export const PROFILE_READ_CACHE_CONTROL = "private, no-store";

/**
 * The 503 body for a decision the policy engine could not make (contract §7:
 * the designed "service unavailable + retry" state) — one shape on every
 * learner-scoped surface of this service, reads and writes alike.
 */
export const AUTHORIZATION_UNAVAILABLE_BODY = Object.freeze({
  error: "authorization_unavailable",
  code: "authorization_unavailable",
  retryable: true,
} as const);

/**
 * Thrown where a boolean access seam (lib/learner-access.ts `canAccessLearner`)
 * could not DECIDE: a policy lookup failed. Never an allow, and never a
 * policy 403 a client would read as "access removed" — the service error
 * handler answers it as a 503 `AUTHORIZATION_UNAVAILABLE_BODY`.
 */
export class AuthorizationUnavailableError extends Error {
  readonly statusCode = 503;
  readonly code = "authorization_unavailable";
  constructor() {
    super("authorization_unavailable");
    this.name = "AuthorizationUnavailableError";
  }
}

/** Roles whose only profile authority is school-scoped review (contract §7). */
export const SCHOOL_REVIEWER_ROLES: readonly string[] = ["SCHOOL_ADMIN", "DISTRICT_ADMIN", "SPED_LEAD"];

/** The learner facts a decision reads — always the learners row, never request input. */
export interface ProfileLearner {
  id: string;
  tenantId: string;
  parentId: string | null;
  userId: string | null;
  schoolId: string | null;
}

/* ------------------------------ Tier policy ---------------------------- */

/**
 * Versioned identity of the care-team tier allowlists below. PROVISIONAL
 * pending product + privacy sign-off (contract §9 Q7, Q13): every key is an
 * existing @aivo/security learner-permission catalogue key or an existing
 * @aivo/db read policy — nothing here invents a permission.
 */
export const CARE_TEAM_PROFILE_TIERS_VERSION = "care-team-profile-tiers/1";

/**
 * Base read — the caller may see the care-team summary at all: a caregiver or
 * therapist grant carrying the learner's profile, progress or assessment-
 * results key, an active district caseload, or a live teacher relationship.
 * A schedule-and-transport-only caregiver or a zero-permission grant holds
 * none of these and is denied.
 */
export const CARE_TEAM_PROFILE_BASE_READ: LearnerReadPolicy = {
  actions: [
    "caregiver.profile.view",
    "caregiver.progress.view",
    "caregiver.assessments.view",
    "therapist.profile.view",
    "therapist.progress.view",
    "therapist.assessments.view",
  ],
  allowTeacher: true,
};

/** The grant-decided groups; every other OmittedGroup is withheld from every care-team role in v1. */
export type CareTeamTierGroup = "academic_levels" | "communication_dimensions" | "sel_skills" | "clinical_supports";

/**
 * Tier allowlists, decided per audience from that audience's own entries
 * (`decideFromGrants`):
 *   - academic_levels (class target, instructional start; reading demand
 *     once P04 resolves one that is not the independent level — Q17): the
 *     catalogue's assessment-results keys. A caregiver never holds it in
 *     v1 whatever the grant (supports-only, design 1j — forced below).
 *   - communication_dimensions / sel_skills (measured Speech dimensions, SEL
 *     strengths): the learner-profile keys.
 *   - clinical_supports (IEP / therapist-sourced accommodations): a FRESH
 *     copy of IEP_PROFILE_READ — the clinical category for grants; teachers
 *     keep the accommodations they implement in class.
 * Teachers have no field-level catalogue keys (read-policy KNOWN
 * LIMITATION), so a live teacher relationship holds every allowTeacher tier;
 * narrowing a teacher means revoking, suspending or expiring the grant.
 */
export const CARE_TEAM_TIER_POLICIES: Readonly<Record<CareTeamTierGroup, LearnerReadPolicy>> = {
  academic_levels: {
    actions: ["caregiver.assessments.view", "therapist.assessments.view"],
    allowTeacher: true,
  },
  communication_dimensions: {
    actions: ["caregiver.profile.view", "therapist.profile.view"],
    allowTeacher: true,
  },
  sel_skills: {
    actions: ["caregiver.profile.view", "therapist.profile.view"],
    allowTeacher: true,
  },
  clinical_supports: {
    actions: [...IEP_PROFILE_READ.actions],
    sensitiveCategories: [...(IEP_PROFILE_READ.sensitiveCategories ?? [])],
    allowTeacher: true,
  },
};

/** The relationship family each care-team audience is proven from. */
const AUDIENCE_RELATIONSHIPS: Readonly<Record<CareTeamRole, readonly RelationshipKind[]>> = {
  teacher: ["parent_invited_teacher", "district_teacher"],
  therapist: ["parent_invited_therapist", "district_therapist"],
  caregiver: ["caregiver"],
};

/** Default audience for a role claim when `?role=` is absent (only ever among PROVEN audiences). */
const AUDIENCE_FOR_ROLE: Readonly<Record<string, CareTeamRole>> = {
  TEACHER: "teacher",
  THERAPIST: "therapist",
  CAREGIVER: "caregiver",
};

/* ------------------------------ Decisions ------------------------------ */

export type ProfileTiers = Record<OmittedGroup, boolean>;

export interface ProfileReadAllow {
  allow: true;
  surface: ProfileReadSurface;
  audience: ProfileAudience;
  via: ProfileReadVia;
  relationship: RelationshipKind | null;
  /** ACCEPTED authorities the decision rests on (grant, legacy link, caseload or seat ids). */
  grantIds: string[];
  permissionKeys: string[];
  tiers: ProfileTiers;
  /** 16 hex chars of sha256 over {audience, relationship, grantIds, permissionKeys, tiers}. */
  fingerprint: string;
  /** Platform support only: the audited need-to-know reason. */
  supportReason?: string;
}

export type ProfileReadDenyCode =
  | PolicyDenyReason
  | "learner_token_refused"
  | "admin_requires_reason"
  | "authorization_unavailable";

export interface ProfileReadDeny {
  allow: false;
  code: ProfileReadDenyCode;
  status: 403 | 503;
}

export type ProfileReadDecision = ProfileReadAllow | ProfileReadDeny;

export interface AuthorizeProfileReadOptions {
  surface: ProfileReadSurface;
  /** care_team_view only: selects among the caller's proven audiences; never widens. */
  requestedRole?: string;
  /** The `x-support-reason` header (platform support). */
  supportReason?: string;
  now?: Date;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

function deny(code: ProfileReadDenyCode): ProfileReadDeny {
  return { allow: false, code, status: code === "authorization_unavailable" ? 503 : 403 };
}

function tiersOf(granted: (group: OmittedGroup) => boolean): ProfileTiers {
  return Object.fromEntries(OMITTED_GROUPS.map((g) => [g, granted(g)])) as ProfileTiers;
}

/** Every group — the guardian, platform support, service and reviewer read the whole revision. */
const WHOLE_REVISION: ProfileTiers = tiersOf(() => true);

/**
 * The cache fingerprint: sha256 of the canonical JSON of the facts the
 * decision rests on, first 16 hex chars. Sorted ids and keys, tiers in
 * OMITTED_GROUPS order — so the same grant state always yields the same
 * fingerprint, and ANY change to it (a narrowed permission, a new grant, a
 * different audience) yields a different one.
 */
export function profileAuthorizationFingerprint(parts: {
  audience: ProfileAudience;
  relationship: string | null;
  grantIds: readonly string[];
  permissionKeys: readonly string[];
  tiers: ProfileTiers;
}): string {
  const canonical = JSON.stringify({
    audience: parts.audience,
    relationship: parts.relationship,
    grantIds: [...new Set(parts.grantIds)].sort(),
    permissionKeys: [...new Set(parts.permissionKeys)].sort(),
    tiers: OMITTED_GROUPS.map((g) => [g, parts.tiers[g] === true]),
  });
  return createHash("sha256").update(canonical).digest("hex").slice(0, 16);
}

function allow(
  args: Omit<ProfileReadAllow, "allow" | "fingerprint">,
): ProfileReadAllow {
  return { allow: true, ...args, fingerprint: profileAuthorizationFingerprint(args) };
}

/**
 * True for a learner session decided from the claims ALONE — role LEARNER or
 * a learner-row claim — so a route can refuse it before it looks any learner
 * up (the refusal then never depends on whether the id names a learner).
 */
export function isLearnerSessionClaim(claims: any): boolean {
  if (String(claims?.role ?? "").toUpperCase() === "LEARNER") return true;
  return typeof claims?.learnerId === "string" && claims.learnerId.length > 0;
}

/** True for a learner's own session — role LEARNER, a learner-row claim, or the learner's own identity. */
function isLearnerSession(claims: any, learner: ProfileLearner | null): boolean {
  if (isLearnerSessionClaim(claims)) return true;
  if (!learner || typeof claims?.sub !== "string") return false;
  return claims.sub === learner.id || (learner.userId !== null && claims.sub === learner.userId);
}

function normalizeSupportReason(reason: string | undefined): string | undefined {
  const value = typeof reason === "string" ? reason.trim() : "";
  return value.length > 0 ? value.slice(0, 500) : undefined;
}

/**
 * THE profile-read decision. Never throws: a lookup failure is
 * `authorization_unavailable`. `learner` is null when the requested id names
 * no learner — every non-support caller then gets the SAME denial an
 * unauthorized caller gets on a real learner (no existence oracle).
 */
export async function authorizeProfileRead(
  db: any,
  claims: any,
  learner: ProfileLearner | null,
  opts: AuthorizeProfileReadOptions,
): Promise<ProfileReadDecision> {
  const role = String(claims?.role ?? "").toUpperCase();
  const now = opts.now ?? new Date();

  if (isLearnerSession(claims, learner)) return deny("learner_token_refused");

  if (role === "SERVICE") {
    if (opts.surface !== "raw_revision") return deny("policy.denied_not_in_scope");
    return allow({
      surface: opts.surface,
      audience: "service",
      via: "service",
      relationship: null,
      grantIds: [],
      permissionKeys: [],
      tiers: WHOLE_REVISION,
    });
  }

  if (role === "PLATFORM_ADMIN") {
    if (opts.surface === "care_team_view") return deny("policy.denied_not_in_scope");
    const supportReason = normalizeSupportReason(opts.supportReason);
    if (!supportReason) return deny("admin_requires_reason");
    return allow({
      surface: opts.surface,
      audience: "platform_support",
      via: "platform_support",
      relationship: null,
      grantIds: [],
      permissionKeys: [],
      tiers: WHOLE_REVISION,
      supportReason,
    });
  }

  if (!learner || !isUuid(learner.id)) return deny("policy.denied_no_grant");

  try {
    switch (opts.surface) {
      case "family_view":
        return await decideFamilyView(db, claims, role, learner, now);
      case "care_team_view":
        return await decideCareTeamView(db, claims, role, learner, opts.requestedRole, now);
      case "raw_revision":
        return await decideRawRevision(db, claims, role, learner, now);
      default:
        return deny("policy.denied_not_in_scope");
    }
  } catch {
    // Connection loss, schema drift, a refused relationship read: never an
    // allow, never a 500 a client could mistake for "retry without the gate".
    return deny("authorization_unavailable");
  }
}

/* ----------------------------- Guardian path --------------------------- */

type GuardianOutcome =
  | { allow: true; via: "owner" | "guardian_seat"; grantIds: string[] }
  | { allow: false; reason: PolicyDenyReason };

/** Owner (learners.parent_id) or a canonical guardian seat. Throws on a lookup failure. */
async function guardianAuthority(db: any, claims: any, learner: ProfileLearner, now: Date): Promise<GuardianOutcome> {
  if (isUuid(claims?.sub) && learner.parentId !== null && learner.parentId === claims.sub) {
    return { allow: true, via: "owner", grantIds: [] };
  }
  const seat = await resolveGuardianSeat(db, { sub: claims?.sub, tenantId: claims?.tenantId }, learner.id, now);
  if (seat.allow) return { allow: true, via: "guardian_seat", grantIds: seat.grantId ? [seat.grantId] : [] };
  return { allow: false, reason: seat.reason };
}

function guardianAllow(surface: ProfileReadSurface, outcome: Extract<GuardianOutcome, { allow: true }>): ProfileReadAllow {
  return allow({
    surface,
    audience: "guardian",
    via: outcome.via,
    relationship: "guardian",
    grantIds: outcome.grantIds,
    permissionKeys: [],
    tiers: WHOLE_REVISION,
  });
}

/** The caller's live care-team entries for this learner, per audience relationship family. */
function entriesFor(entries: readonly AccessibleLearnerGrant[], audience: CareTeamRole): AccessibleLearnerGrant[] {
  const family = AUDIENCE_RELATIONSHIPS[audience];
  return entries.filter((e) => family.includes(e.relationship));
}

/**
 * True when the caller holds a care-team audience the care-team view would
 * ADMIT — proven exactly as `decideCareTeamView` proves one (that audience's
 * entries carry a base read) — so a denial pointing there never dead-ends. A
 * live relationship with no base read (a schedule-and-transport caregiver, a
 * grant narrowed to schedule-only) reads no profile surface at all.
 */
async function holdsCareTeamAuthority(db: any, claims: any, learner: ProfileLearner, now: Date): Promise<boolean> {
  const entries = await loadLearnerGrantEntries(db, { sub: claims?.sub, tenantId: claims?.tenantId }, learner.id, now);
  return CARE_TEAM_ROLES.some((audience) =>
    decideFromGrants(entriesFor(entries, audience), CARE_TEAM_PROFILE_BASE_READ),
  );
}

/**
 * Why a caller with no authority on THIS surface is denied — never revealing
 * more than they can already see. `policy.denied_not_in_scope` ("you hold a
 * different profile surface") is answered ONLY when a live authority over
 * this learner proves the caller already knows it: the learner's guardian
 * (on the care-team view), a school-scoped reviewer assigned to the learner's
 * campus, or a care-team member. Everyone else gets the guardian decision's
 * own reason — the uniform `policy.denied_no_grant` for a stranger, whatever
 * their role or tenant, exactly what a learner id that names nothing answers
 * (a role claim alone must never confirm that a learner exists).
 */
async function otherSurfaceDenial(
  db: any,
  claims: any,
  role: string,
  learner: ProfileLearner,
  guardian: GuardianOutcome,
  now: Date,
): Promise<ProfileReadDenyCode> {
  if (guardian.allow) return "policy.denied_not_in_scope";
  if (SCHOOL_REVIEWER_ROLES.includes(role) && (await hasReviewerSchoolScope(db, claims, learner))) {
    return "policy.denied_not_in_scope";
  }
  // A care-team member holds a different surface (the care-team view): say so
  // instead of "no grant", so the client can switch rather than dead-end.
  if (guardian.reason === "policy.denied_no_grant" && (await holdsCareTeamAuthority(db, claims, learner, now))) {
    return "policy.denied_not_in_scope";
  }
  return guardian.reason;
}

async function decideFamilyView(
  db: any,
  claims: any,
  role: string,
  learner: ProfileLearner,
  now: Date,
): Promise<ProfileReadDecision> {
  // Ownership and guardian seats are personal relationships: they decide
  // first, whatever the role claim — a school admin who is the learner's own
  // parent reads their child's family view. The reviewer ROLE never grants
  // this surface (contract §7).
  const guardian = await guardianAuthority(db, claims, learner, now);
  if (guardian.allow) return guardianAllow("family_view", guardian);
  return deny(await otherSurfaceDenial(db, claims, role, learner, guardian, now));
}

/* ---------------------------- Care-team path --------------------------- */

/**
 * The tiers one proven audience holds, decided ONLY from that audience's
 * entries. The v1 always-withheld groups are never granted, and a caregiver
 * never holds academic_levels (contract §7 / design 1j).
 */
export function careTeamTiers(audience: CareTeamRole, audienceEntries: readonly AccessibleLearnerGrant[]): ProfileTiers {
  return tiersOf((group) => {
    if ((CARE_TEAM_V1_ALWAYS_OMITTED_GROUPS as readonly string[]).includes(group)) return false;
    if (group === "academic_levels" && audience === "caregiver") return false;
    const policy = CARE_TEAM_TIER_POLICIES[group as CareTeamTierGroup];
    return policy ? decideFromGrants(audienceEntries, policy) : false;
  });
}

/** The most specific reason a caller with no proven care-team audience is denied. */
async function careTeamDenialCode(db: any, claims: any, role: string, learner: ProfileLearner): Promise<ProfileReadDenyCode> {
  // `learnerId` is deliberately not forwarded: learner sessions were refused
  // above, and the engine's `self` path must never decide an adult surface.
  const decision = await authorizeLearnerRead(
    db,
    { sub: claims?.sub, tenantId: claims?.tenantId, role },
    learner.id,
    CARE_TEAM_PROFILE_BASE_READ,
  );
  // A guardian (or any authority the care-team audiences do not cover) reads
  // a different surface.
  if (decision.allow) return "policy.denied_not_in_scope";
  if (decision.reason === "authorization_unavailable") return "authorization_unavailable";
  if (decision.reason === "no_relationship") return "policy.denied_no_grant";
  return decision.reason;
}

async function decideCareTeamView(
  db: any,
  claims: any,
  role: string,
  learner: ProfileLearner,
  requestedRole: string | undefined,
  now: Date,
): Promise<ProfileReadDecision> {
  if (SCHOOL_REVIEWER_ROLES.includes(role)) {
    // School / district reviewers hold no care-team audience (contract §7).
    const guardian = await guardianAuthority(db, claims, learner, now);
    return deny(await otherSurfaceDenial(db, claims, role, learner, guardian, now));
  }
  if (requestedRole !== undefined && !(CARE_TEAM_ROLES as readonly string[]).includes(requestedRole)) {
    return deny("policy.denied_not_in_scope");
  }

  const entries = await loadLearnerGrantEntries(db, { sub: claims?.sub, tenantId: claims?.tenantId }, learner.id, now);
  const proven = CARE_TEAM_ROLES.filter((audience) =>
    decideFromGrants(entriesFor(entries, audience), CARE_TEAM_PROFILE_BASE_READ),
  );
  if (proven.length === 0) return deny(await careTeamDenialCode(db, claims, role, learner));

  let audience: CareTeamRole | null;
  if (requestedRole !== undefined) {
    // `?role=` disambiguates; it can never select an audience the caller has not proven.
    audience = proven.includes(requestedRole as CareTeamRole) ? (requestedRole as CareTeamRole) : null;
  } else {
    const mapped = AUDIENCE_FOR_ROLE[role];
    audience = mapped && proven.includes(mapped) ? mapped : proven.length === 1 ? proven[0] : null;
  }
  if (!audience) return deny("policy.denied_not_in_scope");

  const scoped = entriesFor(entries, audience);
  const accepted = scoped.filter((e) => e.status === "ACCEPTED");
  return allow({
    surface: "care_team_view",
    audience,
    via: accepted[0]?.via ?? "grant",
    relationship: accepted[0]?.relationship ?? null,
    grantIds: accepted.map((e) => e.id),
    permissionKeys: accepted.flatMap((e) => e.permissions),
    tiers: careTeamTiers(audience, scoped),
  });
}

/* ---------------------------- Raw review path -------------------------- */

/**
 * A school-scoped reviewer's authority over ONE learner: the learner is in
 * the reviewer's own tenant and the canonical school-scope resolver admits
 * the reviewer to the learner's campus (SCHOOL_ADMIN / SPED_LEAD: an active
 * assignment; DISTRICT_ADMIN: a campus of their tenant). A learner with no
 * campus resolves only through a single-campus (legacy school-tenant)
 * mapping; otherwise there is no campus to be assigned to and the answer is
 * no. The resolver fails closed on its own lookup errors.
 */
export async function hasReviewerSchoolScope(db: any, claims: any, learner: ProfileLearner): Promise<boolean> {
  const role = String(claims?.role ?? "").toUpperCase();
  if (!SCHOOL_REVIEWER_ROLES.includes(role)) return false;
  if (!isUuid(claims?.sub) || !isUuid(claims?.tenantId) || claims.tenantId !== learner.tenantId) return false;
  const resolution = await resolveSchoolAccessContext(
    db,
    { sub: claims.sub, role, tenantId: claims.tenantId, schoolId: claims.schoolId },
    learner.schoolId ?? learner.tenantId,
    { allowedRoles: SCHOOL_REVIEWER_ROLES },
  );
  if (!resolution.ok) return false;
  if (learner.schoolId === null) return resolution.ctx.singleCampusTenant;
  return resolution.ctx.schoolId === learner.schoolId || resolution.ctx.campusKeys.includes(learner.schoolId);
}

async function decideRawRevision(
  db: any,
  claims: any,
  role: string,
  learner: ProfileLearner,
  now: Date,
): Promise<ProfileReadDecision> {
  const guardian = await guardianAuthority(db, claims, learner, now);
  if (guardian.allow) return guardianAllow("raw_revision", guardian);
  if (SCHOOL_REVIEWER_ROLES.includes(role)) {
    if (!(await hasReviewerSchoolScope(db, claims, learner))) return deny("policy.denied_no_grant");
    return allow({
      surface: "raw_revision",
      audience: "reviewer",
      via: "school_assignment",
      relationship: null,
      grantIds: [],
      permissionKeys: [],
      tiers: WHOLE_REVISION,
    });
  }
  // Raw revisions carry guardian notes, contributor provenance and
  // parent-reported context: a care-team professional reads the care-team
  // projection instead.
  if (guardian.reason === "policy.denied_no_grant" && (await holdsCareTeamAuthority(db, claims, learner, now))) {
    return deny("policy.denied_not_in_scope");
  }
  return deny(guardian.reason);
}

/* ------------------------------ HTTP helpers --------------------------- */

/**
 * Bearer JWT, or the internal SERVICE principal when the request carries the
 * configured x-service-token (tenantId "*": it never matches a tenant and
 * holds no guardian, care-team or reviewer authority). Sends 401 and returns
 * null otherwise.
 */
export async function authenticateProfileCaller(req: FastifyRequest, reply: FastifyReply): Promise<any | null> {
  const serviceToken = req.headers["x-service-token"];
  const expected = process.env.INTERNAL_SERVICE_TOKEN;
  if (matchesLegacyInternalSecret(serviceToken, expected)) {
    return { sub: `service:${req.headers["x-internal-service"] || "unknown"}`, role: "SERVICE", tenantId: "*" };
  }
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.code(401).send({ error: "Authentication required" });
    return null;
  }
  try {
    return await verifyJWT(auth.slice(7), { audience: BEARER_AUDIENCE });
  } catch {
    reply.code(401).send({ error: "Invalid token" });
    return null;
  }
}

/**
 * The audited need-to-know reason for platform-support reads (same header
 * iep/tutor/recommendation-svc read). HTTP header values are ByteStrings, so
 * a browser client sends the reason percent-encoded (UTF-8,
 * `encodeURIComponent` — web ProfileReviewClient) and it is decoded here
 * before it is audited. A value that is not valid percent-encoding (a plain
 * reason from another client) is kept as sent.
 */
export function supportReasonFrom(req: FastifyRequest): string | undefined {
  const header = req.headers["x-support-reason"];
  const raw = Array.isArray(header) ? header[0] : header;
  if (typeof raw !== "string") return undefined;
  let value = raw;
  try {
    value = decodeURIComponent(raw);
  } catch {
    // Not percent-encoded: the reason as sent.
  }
  return value.trim().length > 0 ? value.trim() : undefined;
}

/**
 * The learners row by learners.id, else by learners.user_id (the historic
 * dual addressing of these routes). A non-uuid id names no learner.
 */
export async function loadProfileLearner(db: any, learnerId: string): Promise<any | null> {
  if (!isUuid(learnerId)) return null;
  const [row] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
  if (row) return row;
  const [byUser] = await db.select().from(learners).where(eq(learners.userId, learnerId)).limit(1);
  return byUser ?? null;
}

export function profileLearnerOf(row: any | null): ProfileLearner | null {
  if (!row) return null;
  return {
    id: String(row.id),
    tenantId: String(row.tenantId),
    parentId: row.parentId ?? null,
    userId: row.userId ?? null,
    schoolId: row.schoolId ?? null,
  };
}

/**
 * The learner_parents seat id backing a (non-owner) guardian, when one is
 * live — the acknowledgement's `relationship_id`. A guardian authorized by a
 * canonical `guardian` grant alone has no seat row (null).
 */
export async function guardianSeatId(db: any, userId: string, learnerId: string): Promise<string | null> {
  const [seat] = await db
    .select({ id: learnerParents.id })
    .from(learnerParents)
    .where(
      and(
        eq(learnerParents.learnerId, learnerId),
        eq(learnerParents.userId, userId),
        inArray(learnerParents.status, ["ACCEPTED", "ACTIVE"]),
      ),
    )
    .limit(1);
  return seat?.id ?? null;
}

/**
 * Audit + answer a denial. The audit row names the surface and the code —
 * never profile content. 503 for `authorization_unavailable`, else the
 * uniform 403 `{ error: "Access denied", code }` (identical for a missing
 * learner and an unauthorized one).
 */
export async function sendProfileReadDenial(
  req: FastifyRequest,
  reply: FastifyReply,
  db: any,
  args: {
    decision: ProfileReadDeny;
    surface: ProfileReadSurface;
    learner: ProfileLearner | null;
    requestedLearnerId: string;
    claims: any;
    requestedRole?: string;
    /** Set when the refused act is the professional review of a revision, not a read. */
    operation?: "review";
  },
) {
  const tenantId = args.learner?.tenantId ?? (isUuid(args.claims?.tenantId) ? args.claims.tenantId : null);
  await emitAssessmentAudit({
    db,
    request: req,
    eventType: "PROFILE_READ_DENIED",
    tenantId,
    learnerId: args.learner?.id ?? args.requestedLearnerId,
    resourceType: "learner_adaptive_profile",
    details: {
      surface: args.surface,
      code: args.decision.code,
      ...(args.requestedRole ? { requestedRole: args.requestedRole } : {}),
      ...(args.operation ? { operation: args.operation } : {}),
    },
  });
  if (args.decision.status === 503) {
    return reply.status(503).send(AUTHORIZATION_UNAVAILABLE_BODY);
  }
  return reply.status(403).send({ error: "Access denied", code: args.decision.code });
}

/** Durable audit row for a platform-support read (the reason is the audited need-to-know). */
export async function auditPlatformSupportRead(
  req: FastifyRequest,
  db: any,
  decision: ProfileReadAllow,
  learner: ProfileLearner,
) {
  if (decision.audience !== "platform_support") return;
  await emitAssessmentAudit({
    db,
    request: req,
    eventType: "PROFILE_SUPPORT_ACCESS_READ",
    tenantId: learner.tenantId,
    learnerId: learner.id,
    resourceType: "learner_adaptive_profile",
    details: {
      surface: decision.surface,
      route: (req as any).routeOptions?.url ?? null,
      supportReason: decision.supportReason ?? null,
    },
  });
}

/**
 * The raw-surface gate the sibling routes share: authenticate is the
 * caller's; this loads the learner, decides `raw_revision`, audits and
 * answers a denial, and returns the learners row on allow (null when a
 * response was already sent). Only support/service allows can reach a
 * missing learner (404); everyone else got the uniform 403.
 */
export async function authorizeRawProfileRead(
  req: FastifyRequest,
  reply: FastifyReply,
  db: any,
  claims: any,
  learnerId: string,
): Promise<{ row: any; decision: ProfileReadAllow } | null> {
  let row: any | null = null;
  let lookupFailed = false;
  try {
    row = await loadProfileLearner(db, learnerId);
  } catch {
    lookupFailed = true;
  }
  const learner = profileLearnerOf(row);
  const decision: ProfileReadDecision = lookupFailed
    ? deny("authorization_unavailable")
    : await authorizeProfileRead(db, claims, learner, { surface: "raw_revision", supportReason: supportReasonFrom(req) });
  if (!decision.allow) {
    await sendProfileReadDenial(req, reply, db, {
      decision,
      surface: "raw_revision",
      learner,
      requestedLearnerId: learnerId,
      claims,
    });
    return null;
  }
  if (!row || !learner) {
    reply.status(404).send({ error: "Learner not found" });
    return null;
  }
  await auditPlatformSupportRead(req, db, decision, learner);
  return { row, decision };
}

/**
 * The professional-review gate (POST …/revisions/:id/review) for the
 * school-scoped reviewer roles (SCHOOL_ADMIN / DISTRICT_ADMIN / SPED_LEAD):
 * school assignment ALONE decides (`hasReviewerSchoolScope`, contract §7 —
 * "raw review surfaces only with school assignment"). Ownership and guardian
 * seats, which decide first on the READ surfaces (§9 Q18), never satisfy it:
 * a parent holding a reviewer role on another campus must not approve their
 * own child's synthesized revision as the professional reviewer — the
 * revision would then govern instruction. A learner session is refused; a
 * missing learner and an unscoped reviewer answer the same uniform 403 (no
 * existence oracle); a lookup failure is the 503. Denials are audited
 * (`operation: "review"`). Returns the learners row, or null when a response
 * was already sent.
 */
export async function authorizeSchoolReview(
  req: FastifyRequest,
  reply: FastifyReply,
  db: any,
  claims: any,
  learnerId: string,
): Promise<any | null> {
  let row: any | null = null;
  let decision: ProfileReadDeny | null = null;
  if (isLearnerSessionClaim(claims)) {
    decision = deny("learner_token_refused");
  } else {
    try {
      row = await loadProfileLearner(db, learnerId);
      const learner = profileLearnerOf(row);
      if (!learner) decision = deny("policy.denied_no_grant");
      else if (isLearnerSession(claims, learner)) decision = deny("learner_token_refused");
      else if (!(await hasReviewerSchoolScope(db, claims, learner))) decision = deny("policy.denied_no_grant");
    } catch {
      decision = deny("authorization_unavailable");
    }
  }
  if (decision) {
    await sendProfileReadDenial(req, reply, db, {
      decision,
      surface: "raw_revision",
      learner: profileLearnerOf(row),
      requestedLearnerId: learnerId,
      claims,
      operation: "review",
    });
    return null;
  }
  return row;
}

/** `authorization_unavailable` as a decision (for a failed learner lookup before the policy runs). */
export function authorizationUnavailable(): ProfileReadDeny {
  return deny("authorization_unavailable");
}
