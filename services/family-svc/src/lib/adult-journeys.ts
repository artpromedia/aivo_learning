import crypto from 'node:crypto';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import {
  adultGuardianContactRequests,
  adultJourneyAudit,
  adultJourneyInvitations,
  adultJourneyMemberships,
  adultPersonalSettings,
  classroomEnrollments,
  classrooms,
  districtGuardianRosterContacts,
  familyOnboardingRequests,
  householdOwnershipCases,
  learners,
  schools,
  users,
  verifiedParentMemberships,
  withTenantContext,
  type Database,
  type TenantTransaction,
} from '@aivo/db';
import { isUuid, type AuthUser } from '../auth.js';
import { isMembershipEffective, isMembershipExpired, membershipExpiresAt } from './adult-journey-term.js';
import { collaborationRoleForAdultJourneyFlow, resolveEntitlementForLearner } from './collaboration-seats.js';
import type { CollaborationAction } from '@aivo/billing-entitlements';

export type JourneySource = 'family' | 'district';
export type InvitationFlowKind =
  | 'parent-teacher'
  | 'parent-second'
  | 'parent-caregiver'
  | 'parent-therapist';
export type MemberRoleKind = 'second' | 'teacher' | 'caregiver' | 'therapist';
export type AuthorityError = {
  ok: false;
  status: 400 | 403 | 404 | 409;
  code: string;
  error: string;
};
export type AuthorityResult<T> = { ok: true; value: T } | AuthorityError;

const ok = <T>(value: T): AuthorityResult<T> => ({ ok: true, value });
const fail = (
  status: AuthorityError['status'],
  code: string,
  error: string,
): AuthorityError => ({ ok: false, status, code, error });

const FLOW_ROLE: Record<InvitationFlowKind, MemberRoleKind> = {
  'parent-teacher': 'teacher',
  'parent-second': 'second',
  'parent-caregiver': 'caregiver',
  'parent-therapist': 'therapist',
};

const ROLE_LABELS: Record<MemberRoleKind, string> = {
  second: 'Co-parent',
  teacher: 'Teacher',
  caregiver: 'Caregiver',
  therapist: 'Therapist',
};

const SOURCE_LABELS: Record<JourneySource, string> = {
  family: 'Family workspace',
  district: 'District workspace',
};

const SCOPE_CATALOG: Record<InvitationFlowKind, ReadonlyArray<{ id: string; label: string; defaultSelected: boolean }>> = {
  'parent-teacher': [
    { id: 'progress', label: 'Progress', defaultSelected: true },
    { id: 'lesson-work', label: 'Lesson work', defaultSelected: true },
    { id: 'homework', label: 'Homework summary', defaultSelected: false },
    { id: 'messages', label: 'Messages', defaultSelected: true },
  ],
  'parent-second': [
    { id: 'progress', label: 'Progress', defaultSelected: true },
    { id: 'lesson-work', label: 'Lesson work', defaultSelected: true },
    { id: 'homework', label: 'Homework summary', defaultSelected: true },
    { id: 'messages', label: 'Messages', defaultSelected: true },
  ],
  'parent-caregiver': [
    { id: 'progress', label: 'Progress', defaultSelected: true },
    { id: 'assignments', label: 'Shared assignments', defaultSelected: true },
    { id: 'schedule', label: 'Session schedule', defaultSelected: true },
    { id: 'goals', label: 'Shared goals', defaultSelected: false },
    { id: 'observations', label: 'Observations', defaultSelected: true },
  ],
  'parent-therapist': [
    { id: 'progress', label: 'Progress', defaultSelected: true },
    { id: 'goals', label: 'Shared goals', defaultSelected: true },
    { id: 'schedule', label: 'Session schedule', defaultSelected: true },
    { id: 'session-notes', label: 'Session notes', defaultSelected: true },
    { id: 'messages', label: 'Messages', defaultSelected: false },
  ],
};

const SCOPE_LABELS = new Map<string, string>(
  Object.values(SCOPE_CATALOG)
    .flat()
    .map((entry) => [entry.id, entry.label]),
);

const DURATION_CHOICES = [
  { id: 'ongoing', label: 'Ongoing' },
  { id: 'school-year', label: 'School year' },
  { id: '90-days', label: '90 days' },
  { id: '30-days', label: '30 days' },
] as const;

const ALLOWED_DURATIONS = new Set<string>(DURATION_CHOICES.map((d) => d.id));
const DEFAULT_INVITE_TTL_MS = 14 * 24 * 60 * 60 * 1000;
/** BE-06: delivery entry state before the mail path has reported an outcome. */
const AWAITING_DISPATCH = { status: 'failed', outcome: 'awaiting_dispatch', retryable: true } as const;

function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

function hashSecret(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function mintSecret(): { raw: string; hash: string } {
  const raw = crypto.randomBytes(24).toString('base64url');
  return { raw, hash: hashSecret(raw) };
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const head = local.length <= 2 ? local[0] : local.slice(0, 2);
  return `${head}***@${domain}`;
}

function parseRevision(raw: string | number | undefined): number | null {
  if (typeof raw === 'number' && Number.isInteger(raw) && raw > 0) return raw;
  if (typeof raw === 'string' && /^[0-9]{1,10}$/.test(raw)) {
    const n = Number(raw);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
  }
  return null;
}

function validActorIds(actor: AuthUser): boolean {
  return isUuid(actor.sub) && isUuid(actor.tenantId);
}

type VerifiedAccount = { id: string; email: string; name: string; role: string; tenantId: string };

/**
 * Why an account cannot act in an adult journey. Each reason has its own
 * code so a client can show the right next step:
 *   email_unverified     the account has an email that is not verified yet
 *                        (403 policy.denied_email_unverified, "verify first");
 *   account_unavailable  no visible account row, no email or no tenant, or an
 *                        actor whose ids are not UUIDs (403
 *                        account_unavailable). Verifying an email cannot fix
 *                        these, so they must not share the verification code.
 */
type AccountRefusal = { refused: 'email_unverified' | 'account_unavailable' };

function isAccountRefusal(account: VerifiedAccount | AccountRefusal): account is AccountRefusal {
  return 'refused' in account;
}

function refuseAccount(refusal: AccountRefusal): AuthorityError {
  return refusal.refused === 'email_unverified'
    ? fail(403, 'policy.denied_email_unverified', 'Verify your email address first.')
    : fail(403, 'account_unavailable', 'This account cannot use this workspace. Sign in again or contact support.');
}

async function loadVerifiedAccount(
  tx: TenantTransaction,
  userId: string,
): Promise<VerifiedAccount | AccountRefusal> {
  const [row] = await tx
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      tenantId: users.tenantId,
      emailVerified: users.emailVerified,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!row || !row.email || !row.tenantId) return { refused: 'account_unavailable' };
  if (row.emailVerified !== true) return { refused: 'email_unverified' };
  return {
    id: row.id,
    email: normalizeEmail(row.email),
    name: row.name?.trim() || 'Account holder',
    role: row.role,
    tenantId: row.tenantId,
  };
}

async function loadVerifiedAccountDirect(
  db: Database,
  actor: AuthUser,
): Promise<VerifiedAccount | AccountRefusal> {
  if (!validActorIds(actor)) return { refused: 'account_unavailable' };
  return withTenantContext(db, actor.tenantId, (tx) => loadVerifiedAccount(tx, actor.sub), {
    userId: actor.sub,
  });
}

async function audit(
  tx: TenantTransaction,
  tenantId: string,
  actorId: string,
  targetType: string,
  targetId: string,
  operation: string,
  learnerId?: string | null,
  metadata: Record<string, unknown> = {},
) {
  await tx.insert(adultJourneyAudit).values({
    tenantId,
    learnerId: learnerId ?? null,
    actorId,
    targetType,
    targetId,
    operation,
    metadata,
  });
}

async function requireActiveVerifiedParent(
  tx: TenantTransaction,
  tenantId: string,
  userId: string,
  learnerId: string,
  source: JourneySource,
): Promise<{ learnerName: string; membershipId: string } | null> {
  const [row] = await tx
    .select({
      membershipId: verifiedParentMemberships.id,
      learnerName: learners.name,
    })
    .from(verifiedParentMemberships)
    .innerJoin(learners, eq(verifiedParentMemberships.learnerId, learners.id))
    .where(
      and(
        eq(verifiedParentMemberships.tenantId, tenantId),
        eq(verifiedParentMemberships.learnerId, learnerId),
        eq(verifiedParentMemberships.userId, userId),
        eq(verifiedParentMemberships.source, source),
        eq(verifiedParentMemberships.status, 'active'),
      ),
    )
    .limit(1);
  return row ?? null;
}

function effectiveInviteStatus(
  status: string,
  expiresAt: Date,
): 'pending' | 'accepted' | 'declined' | 'withdrawn' | 'expired' {
  if (status === 'pending' && expiresAt.getTime() <= Date.now()) return 'expired';
  if (
    status === 'pending' ||
    status === 'accepted' ||
    status === 'declined' ||
    status === 'withdrawn' ||
    status === 'expired'
  ) {
    return status;
  }
  return 'expired';
}

function offerTemplatesFor(source: JourneySource) {
  const flows: InvitationFlowKind[] = [
    'parent-teacher',
    'parent-second',
    'parent-caregiver',
    'parent-therapist',
  ];
  return flows.map((flow) => ({
    flow,
    source,
    scopes: SCOPE_CATALOG[flow].map((s) => ({
      id: s.id,
      label: s.label,
      selected: s.defaultSelected,
    })),
    durations: DURATION_CHOICES.map((d) => ({ id: d.id, label: d.label })),
    defaultDuration: 'ongoing',
  }));
}

/**
 * BE-07: the adult-journey workspace reserves care-team seats through the
 * SAME contract as every other family invitation path: the per-(learner,
 * role) advisory lock and `resolveEntitlementForLearner`, whose counts now
 * include adult-journey memberships and pending invitations. Concurrent
 * requests for the last seat serialize on the lock; the loser sees the
 * winner's pending row and is refused. District-sourced relationships are
 * school-provided and never consume a family seat.
 *
 * Returns a refusal, or null when the seat is available. Must run inside the
 * transaction that writes the reserving row.
 */
async function reserveAdultJourneySeat(
  tx: TenantTransaction,
  learnerId: string,
  source: JourneySource,
  flow: string,
  action: CollaborationAction,
  exclude: { id?: string | null; userId?: string | null; email?: string | null } = {},
): Promise<AuthorityError | null> {
  if (source !== 'family') return null;
  const role = collaborationRoleForAdultJourneyFlow(flow);
  if (!role) return fail(400, 'invalid_flow', 'Unsupported invitation flow.');
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${learnerId}), hashtext(${role}))`);
  const { entitlement } = await resolveEntitlementForLearner(tx, learnerId, {
    role,
    source: 'family_invitation',
    action,
    excludeId: exclude.id ?? null,
    excludeIdentity: exclude.userId || exclude.email ? { userId: exclude.userId ?? null, email: exclude.email ?? null } : null,
  });
  if (!entitlement.allowed) {
    return fail(
      409,
      'policy.denied_seat_limit',
      entitlement.denialReason === 'role_not_included'
        ? "This learner's plan does not include this team role."
        : "This learner's plan has no open seat for this team role.",
    );
  }
  return null;
}

function scopeEntries(ids: readonly string[]) {
  return ids.map((id) => ({ id, label: SCOPE_LABELS.get(id) || id }));
}

function durationLabel(id: string): string {
  return DURATION_CHOICES.find((d) => d.id === id)?.label || 'Ongoing';
}

// ============================================================================
// 1. Source-bound contexts (AC1, AC3)
// ============================================================================

export async function listAdultJourneyContexts(db: Database, actor: AuthUser) {
  if (!validActorIds(actor)) return fail(403, 'invalid_principal', 'Invalid principal.');
  return withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      const account = await loadVerifiedAccount(tx, actor.sub);
      if (isAccountRefusal(account)) {
        return refuseAccount(account);
      }

      const parentRows = await tx
        .select({
          id: verifiedParentMemberships.id,
          learnerId: verifiedParentMemberships.learnerId,
          learnerName: learners.name,
          source: verifiedParentMemberships.source,
          status: verifiedParentMemberships.status,
          authorityBasis: verifiedParentMemberships.authorityBasis,
          revision: verifiedParentMemberships.revision,
        })
        .from(verifiedParentMemberships)
        .innerJoin(learners, eq(verifiedParentMemberships.learnerId, learners.id))
        .where(
          and(
            eq(verifiedParentMemberships.tenantId, actor.tenantId),
            eq(verifiedParentMemberships.userId, actor.sub),
          ),
        );

      const memberRows = await tx
        .select({
          id: adultJourneyMemberships.id,
          learnerId: adultJourneyMemberships.learnerId,
          learnerName: learners.name,
          source: adultJourneyMemberships.source,
          role: adultJourneyMemberships.role,
          scopes: adultJourneyMemberships.scopes,
          status: adultJourneyMemberships.status,
          revision: adultJourneyMemberships.revision,
          coParentProof: adultJourneyMemberships.coParentProof,
          durationId: adultJourneyMemberships.durationId,
          createdAt: adultJourneyMemberships.createdAt,
        })
        .from(adultJourneyMemberships)
        .innerJoin(learners, eq(adultJourneyMemberships.learnerId, learners.id))
        .where(
          and(
            eq(adultJourneyMemberships.tenantId, actor.tenantId),
            eq(adultJourneyMemberships.userId, actor.sub),
          ),
        );

      const activeContexts: Array<{
        membershipId: string;
        learnerId: string;
        learnerName: string;
        source: JourneySource;
        sourceName: string;
        role: 'parent' | MemberRoleKind;
        relationship: string;
        verifiedParent: boolean;
        permissions: string[];
        active: boolean;
        revision: string;
      }> = [];

      const activeKeys = new Set<string>();
      for (const row of parentRows) {
        if (row.status !== 'active') continue;
        const src = row.source as JourneySource;
        activeKeys.add(`${row.learnerId}:${src}:parent`);
        activeContexts.push({
          membershipId: row.id,
          learnerId: row.learnerId,
          learnerName: row.learnerName,
          source: src,
          sourceName: SOURCE_LABELS[src],
          role: 'parent',
          relationship: 'Verified parent',
          verifiedParent: true,
          permissions: ['Progress', 'Lesson work', 'Homework summary', 'Messages', 'Manage team'],
          active: true,
          revision: String(row.revision),
        });
      }

      // BE-04: one clock for the whole read, so a term ending mid-request
      // cannot surface a learner in one list and hide it in another.
      const now = new Date();
      for (const row of memberRows) {
        // A finite term that has ended grants nothing: no learner name, no
        // permission context, even for a session opened before it ended.
        if (!isMembershipEffective(row, now)) continue;
        const src = row.source as JourneySource;
        const role = row.role as MemberRoleKind;
        // If already a verified parent in this exact (learner, source), keep the verified parent row authoritative.
        if (role === 'second' && activeKeys.has(`${row.learnerId}:${src}:parent`)) continue;
        activeContexts.push({
          membershipId: row.id,
          learnerId: row.learnerId,
          learnerName: row.learnerName,
          source: src,
          sourceName: SOURCE_LABELS[src],
          role,
          relationship: ROLE_LABELS[role],
          verifiedParent: false,
          permissions: (row.scopes || []).map((s) => SCOPE_LABELS.get(s) || s),
          active: true,
          revision: String(row.revision),
        });
      }

      const endedCount =
        parentRows.filter((r) => r.status === 'removed').length +
        memberRows.filter((r) => r.status === 'removed' || (r.status === 'active' && isMembershipExpired(r, now))).length;

      return ok({
        principalId: actor.sub,
        contexts: activeContexts,
        hasEndedRelationships: endedCount > 0,
        retainedMessageHistory: endedCount > 0,
      });
    },
    { userId: actor.sub },
  );
}

// ============================================================================
// 2. Source-bound family onboarding (A2)
// ============================================================================

export async function getFamilyOnboarding(db: Database, actor: AuthUser) {
  if (!validActorIds(actor)) return fail(403, 'invalid_principal', 'Invalid principal.');
  return withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      const account = await loadVerifiedAccount(tx, actor.sub);
      // Read-only status view: both refusals keep today's 200
      // verification-pending answer; writes below refuse with distinct codes.
      if (isAccountRefusal(account)) {
        return ok({
          state: 'verification-pending' as const,
          message: 'Verify your email address before creating a family learner profile.',
        });
      }
      const [latest] = await tx
        .select()
        .from(familyOnboardingRequests)
        .where(
          and(
            eq(familyOnboardingRequests.tenantId, actor.tenantId),
            eq(familyOnboardingRequests.userId, actor.sub),
          ),
        )
        .orderBy(desc(familyOnboardingRequests.createdAt))
        .limit(1);

      if (!latest) {
        return ok({
          state: 'new' as const,
          message: 'Create a new family profile for a learner you are authorized to support.',
        });
      }
      return ok({
        state: latest.status as 'verification-pending' | 'correction-needed' | 'ready',
        learnerName: latest.learnerName,
        ...(latest.learnerId ? { learnerId: latest.learnerId } : {}),
        ...(latest.message ? { message: latest.message } : {}),
      });
    },
    { userId: actor.sub },
  );
}

export async function requestFamilyOnboarding(
  db: Database,
  actor: AuthUser,
  input: { learnerName: string; declared: boolean },
) {
  if (!validActorIds(actor)) return fail(403, 'invalid_principal', 'Invalid principal.');
  const trimmedName = input.learnerName.trim();
  if (!trimmedName || trimmedName.length > 120) {
    return fail(400, 'invalid_learner_name', 'Enter a learner display name (1–120 characters).');
  }
  if (input.declared !== true) {
    return fail(400, 'declaration_required', 'Confirm you are authorized to create this family profile.');
  }

  return withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      const account = await loadVerifiedAccount(tx, actor.sub);
      if (isAccountRefusal(account)) {
        return refuseAccount(account);
      }

      // Create an independent family learner user + learner profile + verified_parent_memberships row.
      // Never touches or reveals any school/district learner record.
      const learnerUserEmail = `learner-${crypto.randomUUID()}@family.aivo.local`;
      const [learnerUser] = await tx
        .insert(users)
        .values({
          tenantId: actor.tenantId,
          email: learnerUserEmail,
          name: trimmedName,
          role: 'LEARNER',
          emailVerified: false,
        })
        .returning({ id: users.id });

      const [learner] = await tx
        .insert(learners)
        .values({
          tenantId: actor.tenantId,
          userId: learnerUser.id,
          parentId: actor.sub,
          name: trimmedName,
          schoolingMode: 'not_in_school',
        })
        .returning({ id: learners.id, name: learners.name });

      const [membership] = await tx
        .insert(verifiedParentMemberships)
        .values({
          tenantId: actor.tenantId,
          learnerId: learner.id,
          userId: actor.sub,
          source: 'family',
          authorityBasis: 'family_onboarding',
          status: 'active',
          grantedBy: actor.sub,
        })
        .returning({ id: verifiedParentMemberships.id });

      const [requestRow] = await tx
        .insert(familyOnboardingRequests)
        .values({
          tenantId: actor.tenantId,
          userId: actor.sub,
          learnerName: learner.name,
          learnerId: learner.id,
          declaredAuthorized: true,
          status: 'ready',
          message: 'Family learner profile verified and created.',
        })
        .returning();

      await audit(tx, actor.tenantId, actor.sub, 'verified_parent_membership', membership.id, 'family_onboarding_create', learner.id, {
        source: 'family',
        onboardingRequestId: requestRow.id,
      });

      return ok({
        state: 'ready' as const,
        learnerId: learner.id,
        learnerName: learner.name,
        source: 'family' as const,
        membershipId: membership.id,
      });
    },
    { userId: actor.sub },
  );
}

// ============================================================================
// 3. Account-scoped personal settings (S1)
// ============================================================================

export async function getAdultPersonalSettings(db: Database, actor: AuthUser) {
  if (!validActorIds(actor)) return fail(403, 'invalid_principal', 'Invalid principal.');
  return withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      const [row] = await tx
        .select()
        .from(adultPersonalSettings)
        .where(
          and(
            eq(adultPersonalSettings.tenantId, actor.tenantId),
            eq(adultPersonalSettings.userId, actor.sub),
          ),
        )
        .limit(1);
      return ok({
        email: row?.emailAlerts ?? true,
        push: row?.pushAlerts ?? false,
        canUpdate: true,
        revision: String(row?.revision ?? 1),
      });
    },
    { userId: actor.sub },
  );
}

export async function saveAdultPersonalSettings(
  db: Database,
  actor: AuthUser,
  input: { email: boolean; push: boolean; revision?: string },
) {
  if (!validActorIds(actor)) return fail(403, 'invalid_principal', 'Invalid principal.');
  return withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      const [existing] = await tx
        .select()
        .from(adultPersonalSettings)
        .where(
          and(
            eq(adultPersonalSettings.tenantId, actor.tenantId),
            eq(adultPersonalSettings.userId, actor.sub),
          ),
        )
        .limit(1);

      if (input.revision !== undefined) {
        const expected = parseRevision(input.revision);
        if (!expected || expected !== (existing?.revision ?? 1)) {
          return fail(409, 'stale_revision', 'Settings changed in another session. Reload and retry.');
        }
      }

      if (!existing) {
        const [inserted] = await tx
          .insert(adultPersonalSettings)
          .values({
            userId: actor.sub,
            tenantId: actor.tenantId,
            emailAlerts: input.email,
            pushAlerts: input.push,
            revision: 1,
          })
          .returning();
        await audit(tx, actor.tenantId, actor.sub, 'personal_settings', actor.sub, 'save_preferences');
        return ok({
          email: inserted.emailAlerts,
          push: inserted.pushAlerts,
          canUpdate: true,
          revision: String(inserted.revision),
        });
      }

      const [updated] = await tx
        .update(adultPersonalSettings)
        .set({
          emailAlerts: input.email,
          pushAlerts: input.push,
          revision: existing.revision + 1,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(adultPersonalSettings.userId, actor.sub),
            eq(adultPersonalSettings.tenantId, actor.tenantId),
            eq(adultPersonalSettings.revision, existing.revision),
          ),
        )
        .returning();

      if (!updated) {
        return fail(409, 'stale_revision', 'Settings changed concurrently. Reload and retry.');
      }

      await audit(tx, actor.tenantId, actor.sub, 'personal_settings', actor.sub, 'save_preferences');
      return ok({
        email: updated.emailAlerts,
        push: updated.pushAlerts,
        canUpdate: true,
        revision: String(updated.revision),
      });
    },
    { userId: actor.sub },
  );
}

// ============================================================================
// 4. Verified-parent learner team & invitation lifecycle (TM1, INV1-2, AC2)
// ============================================================================

export async function readLearnerFamilyTeam(
  db: Database,
  actor: AuthUser,
  learnerId: string,
  source: JourneySource,
) {
  if (!validActorIds(actor) || !isUuid(learnerId)) {
    return fail(400, 'invalid_parameters', 'Valid principal, tenant, and learner IDs are required.');
  }
  return withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      const account = await loadVerifiedAccount(tx, actor.sub);
      if (isAccountRefusal(account)) {
        return refuseAccount(account);
      }
      const parentAuth = await requireActiveVerifiedParent(tx, actor.tenantId, actor.sub, learnerId, source);
      if (!parentAuth) {
        return fail(
          403,
          'verified_parent_required',
          'An independently verified parent membership for this learner and source is required.',
        );
      }

      const activeParents = await tx
        .select({
          id: verifiedParentMemberships.id,
          userId: verifiedParentMemberships.userId,
          authorityBasis: verifiedParentMemberships.authorityBasis,
          revision: verifiedParentMemberships.revision,
          name: users.name,
        })
        .from(verifiedParentMemberships)
        .innerJoin(users, eq(verifiedParentMemberships.userId, users.id))
        .where(
          and(
            eq(verifiedParentMemberships.tenantId, actor.tenantId),
            eq(verifiedParentMemberships.learnerId, learnerId),
            eq(verifiedParentMemberships.source, source),
            eq(verifiedParentMemberships.status, 'active'),
          ),
        );

      const activeMemberRows = await tx
        .select({
          id: adultJourneyMemberships.id,
          userId: adultJourneyMemberships.userId,
          role: adultJourneyMemberships.role,
          originLabel: adultJourneyMemberships.originLabel,
          scopes: adultJourneyMemberships.scopes,
          durationId: adultJourneyMemberships.durationId,
          createdAt: adultJourneyMemberships.createdAt,
          status: adultJourneyMemberships.status,
          revision: adultJourneyMemberships.revision,
          coParentProof: adultJourneyMemberships.coParentProof,
          stopRequestedAt: adultJourneyMemberships.stopRequestedAt,
          name: users.name,
        })
        .from(adultJourneyMemberships)
        .innerJoin(users, eq(adultJourneyMemberships.userId, users.id))
        .where(
          and(
            eq(adultJourneyMemberships.tenantId, actor.tenantId),
            eq(adultJourneyMemberships.learnerId, learnerId),
            eq(adultJourneyMemberships.source, source),
            eq(adultJourneyMemberships.status, 'active'),
          ),
        );
      // BE-04: a member whose finite term has ended is no longer on the team.
      const teamNow = new Date();
      const activeMembers = activeMemberRows.filter((m) => isMembershipEffective(m, teamNow));

      const inviteRows = await tx
        .select()
        .from(adultJourneyInvitations)
        .where(
          and(
            eq(adultJourneyInvitations.tenantId, actor.tenantId),
            eq(adultJourneyInvitations.learnerId, learnerId),
            eq(adultJourneyInvitations.source, source),
          ),
        )
        .orderBy(desc(adultJourneyInvitations.createdAt));

      const guardianReqRows =
        source === 'district'
          ? await tx
              .select()
              .from(adultGuardianContactRequests)
              .where(
                and(
                  eq(adultGuardianContactRequests.tenantId, actor.tenantId),
                  eq(adultGuardianContactRequests.learnerId, learnerId),
                ),
              )
              .orderBy(desc(adultGuardianContactRequests.createdAt))
          : [];

      const otherSource: JourneySource = source === 'family' ? 'district' : 'family';
      const viewerOtherSource = await requireActiveVerifiedParent(
        tx,
        actor.tenantId,
        actor.sub,
        learnerId,
        otherSource,
      );
      const otherSourceParents = viewerOtherSource
        ? new Set(
            (
              await tx
                .select({ userId: verifiedParentMemberships.userId })
                .from(verifiedParentMemberships)
                .where(
                  and(
                    eq(verifiedParentMemberships.tenantId, actor.tenantId),
                    eq(verifiedParentMemberships.learnerId, learnerId),
                    eq(verifiedParentMemberships.source, otherSource),
                    eq(verifiedParentMemberships.status, 'active'),
                  ),
                )
            ).map((r) => r.userId),
          )
        : new Set<string>();

      const [learnerRow] = await tx
        .select({ parentId: learners.parentId })
        .from(learners)
        .where(eq(learners.id, learnerId))
        .limit(1);

      const members = [
        ...activeParents.map((p) => ({
          recordId: p.id,
          revision: String(p.revision),
          memberPrincipalId: p.userId,
          label: p.name?.trim() || 'Verified parent',
          relationshipLabel: 'Verified parent',
          originLabel:
            p.authorityBasis === 'district_roster_confirmation'
              ? 'Confirmed from school guardian roster'
              : p.authorityBasis === 'verified_parent_promotion'
                ? 'Confirmed verified parent'
                : 'Verified family parent',
          kind: 'profile' as const,
          isVerifiedParent: true,
          anotherVerifiedParentRemains: activeParents.length > 1,
          controlsOwnership: source === 'family' && learnerRow?.parentId === p.userId,
          canChangeScope: false,
          canRemove: activeParents.length > 1,
          scopes: [],
          durations: [],
          otherProfileSources: otherSourceParents.has(p.userId) ? [SOURCE_LABELS[otherSource]] : [],
        })),
        ...activeMembers.map((m) => {
          const flow = (`parent-${m.role}`) as InvitationFlowKind;
          const catalog = SCOPE_CATALOG[flow] || [];
          const selected = new Set(m.scopes || []);
          return {
            recordId: m.id,
            revision: String(m.revision),
            memberPrincipalId: m.userId,
            label: m.name?.trim() || 'Team member',
            relationshipLabel: ROLE_LABELS[m.role as MemberRoleKind] || m.role,
            originLabel: m.originLabel,
            kind: 'profile' as const,
            isVerifiedParent: false,
            anotherVerifiedParentRemains: activeParents.length > 1,
            controlsOwnership: false,
            canChangeScope: true,
            canRemove: true,
            scopes: catalog.map((s) => ({
              id: s.id,
              label: s.label,
              selected: selected.has(s.id),
            })),
            durations: DURATION_CHOICES.map((d) => ({ id: d.id, label: d.label })),
            duration: m.durationId,
            expiresAt: membershipExpiresAt(m)?.toISOString() ?? null,
            coParentProof: m.coParentProof ?? undefined,
            otherProfileSources: [],
          };
        }),
      ];

      const invitations = [
        ...inviteRows.map((inv) => ({
          recordId: inv.id,
          revision: String(inv.revision),
          flow: inv.flow as InvitationFlowKind,
          recipientLabel: inv.recipientLabel,
          issuerId: inv.issuerUserId,
          status: effectiveInviteStatus(inv.status, inv.expiresAt),
        })),
        ...guardianReqRows.map((req) => ({
          recordId: req.id,
          revision: String(req.revision),
          flow: 'teacher-guardian' as const,
          recipientLabel: req.recipientLabel,
          issuerId: req.requestedBy,
          status: effectiveInviteStatus(req.status, req.expiresAt),
        })),
      ];

      const removalRequests = activeMembers
        .filter((m) => m.stopRequestedAt !== null)
        .map((m) => ({
          recordId: m.id,
          revision: String(m.revision),
          personLabel: m.name?.trim() || 'Team member',
        }));

      return ok({
        principalId: actor.sub,
        subject: {
          learnerId,
          learnerName: parentAuth.learnerName,
          source,
          sourceLabel: SOURCE_LABELS[source],
        },
        teacherRosterRequestAllowed: false,
        operationId: crypto.randomUUID(),
        offers: offerTemplatesFor(source),
        members,
        invitations,
        removalRequests,
      });
    },
    { userId: actor.sub },
  );
}

export async function issueFamilyInvitation(
  db: Database,
  actor: AuthUser,
  learnerId: string,
  source: JourneySource,
  input: {
    flow: InvitationFlowKind;
    recipientEmail: string;
    recipientLabel?: string;
    scopes: string[];
    duration?: string;
    operationId?: string;
  },
) {
  if (!validActorIds(actor) || !isUuid(learnerId)) {
    return fail(400, 'invalid_parameters', 'Valid IDs are required.');
  }
  const email = normalizeEmail(input.recipientEmail || '');
  if (!email || !email.includes('@') || email.length > 320) {
    return fail(400, 'invalid_recipient', 'Provide a valid recipient email address.');
  }
  const catalog = SCOPE_CATALOG[input.flow];
  if (!catalog) {
    return fail(400, 'invalid_flow', 'Unsupported invitation flow.');
  }
  const allowedScopeIds = new Set(catalog.map((s) => s.id));
  const scopes = [...new Set((input.scopes || []).filter((s) => allowedScopeIds.has(s)))];
  if (scopes.length === 0) {
    return fail(400, 'scopes_required', 'Select at least one permission scope.');
  }
  const durationId = input.duration && ALLOWED_DURATIONS.has(input.duration) ? input.duration : 'ongoing';
  const operationId = (input.operationId || crypto.randomUUID()).slice(0, 96);

  return withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      const account = await loadVerifiedAccount(tx, actor.sub);
      if (isAccountRefusal(account)) {
        return refuseAccount(account);
      }
      const parentAuth = await requireActiveVerifiedParent(tx, actor.tenantId, actor.sub, learnerId, source);
      if (!parentAuth) {
        return fail(403, 'verified_parent_required', 'A verified parent in this source must issue invitations.');
      }
      if (account.email === email) {
        return fail(400, 'self_invitation_not_allowed', 'You cannot invite your own account.');
      }

      const [existingOp] = await tx
        .select()
        .from(adultJourneyInvitations)
        .where(
          and(
            eq(adultJourneyInvitations.tenantId, actor.tenantId),
            eq(adultJourneyInvitations.learnerId, learnerId),
            eq(adultJourneyInvitations.source, source),
            eq(adultJourneyInvitations.operationId, operationId),
          ),
        )
        .limit(1);
      if (existingOp) {
        return ok({
          recordId: existingOp.id,
          revision: String(existingOp.revision),
          receipt: 'existing-pending' as const,
        });
      }

      const seatRefusal = await reserveAdultJourneySeat(tx, learnerId, source, input.flow, 'invite', { email });
      if (seatRefusal) return seatRefusal;

      const secret = mintSecret();
      const label = input.recipientLabel?.trim().slice(0, 160) || maskEmail(email);
      const [created] = await tx
        .insert(adultJourneyInvitations)
        .values({
          tenantId: actor.tenantId,
          learnerId,
          source,
          flow: input.flow,
          issuerUserId: actor.sub,
          recipientEmail: email,
          recipientLabel: label,
          tokenHash: secret.hash,
          scopes,
          durationId,
          status: 'pending',
          revision: 1,
          operationId,
          // BE-06: never a presumptive 'queued'. Until the delivery layer
          // reports what the messaging service did with the link, this entry
          // reads as not delivered and retryable, so an issue that never
          // reached the mail path is visible to the parent as such.
          deliveries: [
            {
              revision: '1',
              versionLabel: 'Version 1',
              ...AWAITING_DISPATCH,
              current: true,
            },
          ],
          expiresAt: new Date(Date.now() + DEFAULT_INVITE_TTL_MS),
        })
        .returning();

      await audit(tx, actor.tenantId, actor.sub, 'adult_journey_invitation', created.id, 'issue', learnerId, {
        source,
        flow: input.flow,
        scopes,
        durationId,
      });

      return ok({
        recordId: created.id,
        revision: String(created.revision),
        receipt: 'created' as const,
        // Returned solely on issuance so the host mail/delivery layer can dispatch the private link.
        token: secret.raw,
      });
    },
    { userId: actor.sub },
  );
}

export async function readInvitationActivity(
  db: Database,
  actor: AuthUser,
  invitationId: string,
) {
  if (!validActorIds(actor) || !isUuid(invitationId)) {
    return fail(400, 'invalid_parameters', 'Valid IDs are required.');
  }
  return withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      const account = await loadVerifiedAccount(tx, actor.sub);
      if (isAccountRefusal(account)) return refuseAccount(account);

      const [inv] = await tx
        .select()
        .from(adultJourneyInvitations)
        .where(
          and(
            eq(adultJourneyInvitations.tenantId, actor.tenantId),
            eq(adultJourneyInvitations.id, invitationId),
          ),
        )
        .limit(1);

      if (inv) {
        const src = inv.source as JourneySource;
        const parentAuth = await requireActiveVerifiedParent(tx, actor.tenantId, actor.sub, inv.learnerId, src);
        if (!parentAuth) return fail(403, 'verified_parent_required', 'Verified parent access is required.');

        return ok({
          kind: 'activity' as const,
          principalId: actor.sub,
          subject: {
            learnerId: inv.learnerId,
            learnerName: parentAuth.learnerName,
            source: src,
            sourceLabel: SOURCE_LABELS[src],
          },
          recordId: inv.id,
          revision: String(inv.revision),
          flow: inv.flow as InvitationFlowKind,
          issuerId: inv.issuerUserId,
          teacherRosterRequestAllowed: false,
          recipientLabel: inv.recipientLabel,
          status: effectiveInviteStatus(inv.status, inv.expiresAt),
          scopes: scopeEntries(inv.scopes || []),
          deliveries: Array.isArray(inv.deliveries) ? inv.deliveries : [],
          activity: [`Invitation created (v${inv.revision})`, `Duration: ${durationLabel(inv.durationId)}`],
          replacementRequested: inv.replacementRequested,
          claimReviewed: false,
          needsParentDecision: false,
          verifiedRosterGuardianMatches: false,
          ...(inv.membershipId ? { membership: { recordId: inv.membershipId, revision: '1' } } : {}),
        });
      }

      // Check guardian contact request (viewable by authorized district classroom teacher OR active verified district parent)
      const [gReq] = await tx
        .select()
        .from(adultGuardianContactRequests)
        .where(
          and(
            eq(adultGuardianContactRequests.tenantId, actor.tenantId),
            eq(adultGuardianContactRequests.id, invitationId),
          ),
        )
        .limit(1);
      if (!gReq) return fail(404, 'not_found', 'Invitation record not found.');

      const parentAuth = await requireActiveVerifiedParent(tx, actor.tenantId, actor.sub, gReq.learnerId, 'district');
      const teacherAuth = await verifyActiveRosterTeacher(tx, actor.tenantId, actor.sub, gReq.learnerId);
      if (!parentAuth && !teacherAuth) {
        return fail(403, 'forbidden', 'You cannot view this guardian contact request.');
      }

      const [learner] = await tx
        .select({ name: learners.name })
        .from(learners)
        .where(eq(learners.id, gReq.learnerId))
        .limit(1);

      const now = new Date();
      const [rosterMatch] = await tx
        .select({ id: districtGuardianRosterContacts.id })
        .from(districtGuardianRosterContacts)
        .where(
          and(
            eq(districtGuardianRosterContacts.tenantId, gReq.tenantId),
            eq(districtGuardianRosterContacts.schoolId, gReq.schoolId),
            eq(districtGuardianRosterContacts.learnerId, gReq.learnerId),
            eq(districtGuardianRosterContacts.guardianEmail, gReq.recipientEmail),
            eq(districtGuardianRosterContacts.standing, 'verified'),
            sql`${districtGuardianRosterContacts.issuedAt} <= ${now}`,
            sql`${districtGuardianRosterContacts.validUntil} > ${now}`,
          ),
        )
        .limit(1);

      const activeParents = await tx
        .select({ id: verifiedParentMemberships.id })
        .from(verifiedParentMemberships)
        .where(
          and(
            eq(verifiedParentMemberships.tenantId, gReq.tenantId),
            eq(verifiedParentMemberships.learnerId, gReq.learnerId),
            eq(verifiedParentMemberships.source, 'district'),
            eq(verifiedParentMemberships.status, 'active'),
          ),
        );

      const status = effectiveInviteStatus(gReq.status, gReq.expiresAt);
      const needsParentDecision =
        status === 'pending' &&
        activeParents.length > 0 &&
        gReq.parentDecision === null &&
        Boolean(rosterMatch);

      return ok({
        kind: 'activity' as const,
        principalId: actor.sub,
        subject: {
          learnerId: gReq.learnerId,
          learnerName: learner?.name || 'Learner',
          source: 'district' as const,
          sourceLabel: SOURCE_LABELS.district,
        },
        recordId: gReq.id,
        revision: String(gReq.revision),
        flow: 'teacher-guardian' as const,
        issuerId: gReq.requestedBy,
        teacherRosterRequestAllowed: Boolean(teacherAuth),
        recipientLabel: gReq.recipientLabel,
        status,
        scopes: [],
        deliveries: Array.isArray(gReq.deliveries) ? gReq.deliveries : [],
        activity: [
          `Guardian contact request created (v${gReq.revision})`,
          ...(gReq.parentDecision ? [`Parent decision: ${gReq.parentDecision}`] : []),
        ],
        replacementRequested: gReq.replacementRequested,
        claimReviewed: gReq.parentDecision !== null,
        needsParentDecision,
        verifiedRosterGuardianMatches: Boolean(rosterMatch),
        ...(gReq.membershipId ? { membership: { recordId: gReq.membershipId, revision: '1' } } : {}),
      });
    },
    { userId: actor.sub },
  );
}

export async function resendFamilyInvitation(
  db: Database,
  actor: AuthUser,
  invitationId: string,
  expectedRevisionRaw: string,
) {
  const expectedRevision = parseRevision(expectedRevisionRaw);
  if (!validActorIds(actor) || !isUuid(invitationId) || !expectedRevision) {
    return fail(400, 'invalid_parameters', 'Valid invitation ID and revision are required.');
  }
  return withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      const account = await loadVerifiedAccount(tx, actor.sub);
      if (isAccountRefusal(account)) return refuseAccount(account);

      const [inv] = await tx
        .select()
        .from(adultJourneyInvitations)
        .where(
          and(
            eq(adultJourneyInvitations.tenantId, actor.tenantId),
            eq(adultJourneyInvitations.id, invitationId),
          ),
        )
        .for('update');
      if (!inv) return fail(404, 'not_found', 'Invitation not found.');

      const parentAuth = await requireActiveVerifiedParent(
        tx,
        actor.tenantId,
        actor.sub,
        inv.learnerId,
        inv.source as JourneySource,
      );
      if (!parentAuth) return fail(403, 'verified_parent_required', 'Verified parent access is required.');

      if (inv.revision !== expectedRevision) {
        return fail(409, 'stale_revision', 'Invitation changed. Reload to check current status.');
      }
      if (inv.status !== 'pending') {
        return fail(409, 'invitation_not_pending', 'Only pending invitations can be resent.');
      }
      // BE-07: a resend extends the reservation. A lapsed invitation released
      // its seat, so the seat is re-checked (excluding this invitation).
      const seatRefusal = await reserveAdultJourneySeat(
        tx,
        inv.learnerId,
        inv.source as JourneySource,
        inv.flow,
        'invite',
        { id: inv.id, email: inv.recipientEmail },
      );
      if (seatRefusal) return seatRefusal;

      const nextRevision = inv.revision + 1;
      const secret = mintSecret();
      const prevDeliveries = Array.isArray(inv.deliveries)
        ? (inv.deliveries as Array<Record<string, unknown>>).map((d) => ({ ...d, current: false }))
        : [];
      const deliveries = [
        ...prevDeliveries,
        {
          revision: String(nextRevision),
          versionLabel: `Version ${nextRevision}`,
          ...AWAITING_DISPATCH,
          current: true,
        },
      ];

      await tx
        .update(adultJourneyInvitations)
        .set({
          tokenHash: secret.hash,
          revision: nextRevision,
          deliveries,
          replacementRequested: false,
          expiresAt: new Date(Date.now() + DEFAULT_INVITE_TTL_MS),
          updatedAt: new Date(),
        })
        .where(eq(adultJourneyInvitations.id, inv.id));

      await audit(tx, actor.tenantId, actor.sub, 'adult_journey_invitation', inv.id, 'resend', inv.learnerId, {
        revision: nextRevision,
      });

      return ok({
        recordId: inv.id,
        revision: String(nextRevision),
        token: secret.raw,
      });
    },
    { userId: actor.sub },
  );
}

// ============================================================================
// BE-06: invitation link delivery bookkeeping
// ============================================================================

const DELIVERY_ROLE_LABEL: Record<MemberRoleKind, string> = {
  second: 'co-parent',
  teacher: 'teacher',
  caregiver: 'caregiver',
  therapist: 'therapist',
};

export type AdultInvitationDeliveryStatus = 'sent' | 'queued' | 'pending' | 'not_sent' | 'failed';

/**
 * The parent UI renders delivery entries with the queued | sent | failed
 * vocabulary. `pending` (durably held in email_outbox for the comms drain)
 * is queued; `not_sent` (messaging service has no provider) is a failure.
 * The detailed outcome is kept alongside in `outcome`.
 */
export function deliveryDisplayStatus(status: AdultInvitationDeliveryStatus): 'queued' | 'sent' | 'failed' {
  if (status === 'sent') return 'sent';
  if (status === 'queued' || status === 'pending') return 'queued';
  return 'failed';
}

/** What the delivery layer needs to address the invitation email. Never returned to clients. */
export async function loadAdultInvitationDelivery(db: Database, actor: AuthUser, invitationId: string) {
  if (!validActorIds(actor) || !isUuid(invitationId)) return null;
  return withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      const [inv] = await tx
        .select({
          id: adultJourneyInvitations.id,
          tenantId: adultJourneyInvitations.tenantId,
          learnerId: adultJourneyInvitations.learnerId,
          flow: adultJourneyInvitations.flow,
          recipientEmail: adultJourneyInvitations.recipientEmail,
          issuerUserId: adultJourneyInvitations.issuerUserId,
          revision: adultJourneyInvitations.revision,
          status: adultJourneyInvitations.status,
        })
        .from(adultJourneyInvitations)
        .where(and(eq(adultJourneyInvitations.tenantId, actor.tenantId), eq(adultJourneyInvitations.id, invitationId)))
        .limit(1);
      if (!inv) return null;
      const [learnerRow] = await tx.select({ name: learners.name }).from(learners).where(eq(learners.id, inv.learnerId)).limit(1);
      const [issuer] = await tx.select({ name: users.name }).from(users).where(eq(users.id, inv.issuerUserId)).limit(1);
      const role = FLOW_ROLE[inv.flow as InvitationFlowKind];
      return {
        invitationId: inv.id,
        tenantId: inv.tenantId,
        learnerId: inv.learnerId,
        revision: inv.revision,
        status: inv.status,
        to: inv.recipientEmail,
        role: (role && DELIVERY_ROLE_LABEL[role]) || 'team member',
        learnerName: learnerRow?.name?.trim() || 'your learner',
        inviterName: issuer?.name?.trim() || 'A parent',
      };
    },
    { userId: actor.sub },
  );
}

/**
 * Record the delivery outcome on the invitation's delivery entry for one
 * revision. `retryable` tells the parent UI to offer a resend; a failed or
 * unsent link is never presented as on its way.
 */
export async function recordAdultInvitationDelivery(
  db: Database,
  actor: AuthUser,
  invitationId: string,
  revision: number,
  outcome: { status: AdultInvitationDeliveryStatus; reason?: string },
) {
  if (!validActorIds(actor) || !isUuid(invitationId)) return;
  const retryable = outcome.status === 'failed' || outcome.status === 'not_sent';
  await withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      const [inv] = await tx
        .select({ id: adultJourneyInvitations.id, learnerId: adultJourneyInvitations.learnerId, deliveries: adultJourneyInvitations.deliveries })
        .from(adultJourneyInvitations)
        .where(and(eq(adultJourneyInvitations.tenantId, actor.tenantId), eq(adultJourneyInvitations.id, invitationId)))
        .for('update');
      if (!inv) return;
      const entries = Array.isArray(inv.deliveries) ? (inv.deliveries as Array<Record<string, unknown>>) : [];
      const deliveries = entries.map((d) =>
        String(d.revision) === String(revision)
          ? {
              ...d,
              status: deliveryDisplayStatus(outcome.status),
              outcome: outcome.status,
              retryable,
              attemptedAt: new Date().toISOString(),
              ...(outcome.reason ? { reason: outcome.reason.slice(0, 300) } : {}),
            }
          : d,
      );
      await tx.update(adultJourneyInvitations).set({ deliveries }).where(eq(adultJourneyInvitations.id, inv.id));
      await audit(tx, actor.tenantId, actor.sub, 'adult_journey_invitation', inv.id, 'delivery', inv.learnerId, {
        revision,
        status: outcome.status,
        retryable,
      });
    },
    { userId: actor.sub },
  );
}

export async function withdrawFamilyInvitation(
  db: Database,
  actor: AuthUser,
  invitationId: string,
  expectedRevisionRaw: string,
) {
  const expectedRevision = parseRevision(expectedRevisionRaw);
  if (!validActorIds(actor) || !isUuid(invitationId) || !expectedRevision) {
    return fail(400, 'invalid_parameters', 'Valid invitation ID and revision are required.');
  }
  return withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      const account = await loadVerifiedAccount(tx, actor.sub);
      if (isAccountRefusal(account)) return refuseAccount(account);

      const [inv] = await tx
        .select()
        .from(adultJourneyInvitations)
        .where(
          and(
            eq(adultJourneyInvitations.tenantId, actor.tenantId),
            eq(adultJourneyInvitations.id, invitationId),
          ),
        )
        .for('update');
      if (!inv) return fail(404, 'not_found', 'Invitation not found.');

      const parentAuth = await requireActiveVerifiedParent(
        tx,
        actor.tenantId,
        actor.sub,
        inv.learnerId,
        inv.source as JourneySource,
      );
      if (!parentAuth) return fail(403, 'verified_parent_required', 'Verified parent access is required.');

      if (inv.revision !== expectedRevision) {
        return fail(409, 'stale_revision', 'Invitation changed. Reload to check current status.');
      }
      if (inv.status !== 'pending') {
        return fail(409, 'invitation_not_pending', 'Only pending invitations can be withdrawn.');
      }

      const nextRevision = inv.revision + 1;
      await tx
        .update(adultJourneyInvitations)
        .set({ status: 'withdrawn', revision: nextRevision, updatedAt: new Date() })
        .where(eq(adultJourneyInvitations.id, inv.id));

      await audit(tx, actor.tenantId, actor.sub, 'adult_journey_invitation', inv.id, 'withdraw', inv.learnerId, {
        revision: nextRevision,
      });

      return ok({ recordId: inv.id, revision: String(nextRevision), status: 'withdrawn' as const });
    },
    { userId: actor.sub },
  );
}

export async function updateTeamMembership(
  db: Database,
  actor: AuthUser,
  learnerId: string,
  source: JourneySource,
  memberId: string,
  input: { scopes: string[]; duration?: string; revision: string },
) {
  const expectedRevision = parseRevision(input.revision);
  if (!validActorIds(actor) || !isUuid(learnerId) || !isUuid(memberId) || !expectedRevision) {
    return fail(400, 'invalid_parameters', 'Valid IDs and revision are required.');
  }
  return withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      const account = await loadVerifiedAccount(tx, actor.sub);
      if (isAccountRefusal(account)) return refuseAccount(account);
      const parentAuth = await requireActiveVerifiedParent(tx, actor.tenantId, actor.sub, learnerId, source);
      if (!parentAuth) return fail(403, 'verified_parent_required', 'Verified parent access is required.');

      const [member] = await tx
        .select()
        .from(adultJourneyMemberships)
        .where(
          and(
            eq(adultJourneyMemberships.tenantId, actor.tenantId),
            eq(adultJourneyMemberships.learnerId, learnerId),
            eq(adultJourneyMemberships.source, source),
            eq(adultJourneyMemberships.id, memberId),
          ),
        )
        .for('update');
      if (!member || member.status !== 'active') {
        return fail(404, 'membership_not_found', 'Active membership not found in this source.');
      }
      // BE-04: an ended term is not silently renewed by a scope or duration
      // edit; the parent issues a fresh invitation instead.
      if (isMembershipExpired(member)) {
        return fail(409, 'membership_expired', 'This access ended at the end of its term. Send a new invitation to restore it.');
      }
      if (member.revision !== expectedRevision) {
        return fail(409, 'stale_revision', 'Membership changed. Reload before saving.');
      }

      const flow = (`parent-${member.role}`) as InvitationFlowKind;
      const allowed = new Set((SCOPE_CATALOG[flow] || []).map((s) => s.id));
      const scopes = [...new Set((input.scopes || []).filter((s) => allowed.has(s)))];
      if (scopes.length === 0) return fail(400, 'scopes_required', 'Select at least one permission.');
      const durationId =
        input.duration && ALLOWED_DURATIONS.has(input.duration) ? input.duration : member.durationId;
      const nextRevision = member.revision + 1;

      await tx
        .update(adultJourneyMemberships)
        .set({ scopes, durationId, revision: nextRevision, updatedAt: new Date() })
        .where(eq(adultJourneyMemberships.id, member.id));

      await audit(tx, actor.tenantId, actor.sub, 'adult_journey_membership', member.id, 'update_scopes', learnerId, {
        source,
        scopes,
        durationId,
        revision: nextRevision,
      });

      return ok({ recordId: member.id, revision: String(nextRevision), scopes, duration: durationId });
    },
    { userId: actor.sub },
  );
}

export async function removeTeamMembership(
  db: Database,
  actor: AuthUser,
  learnerId: string,
  source: JourneySource,
  memberId: string,
  expectedRevisionRaw: string,
) {
  const expectedRevision = parseRevision(expectedRevisionRaw);
  if (!validActorIds(actor) || !isUuid(learnerId) || !isUuid(memberId) || !expectedRevision) {
    return fail(400, 'invalid_parameters', 'Valid IDs and revision are required.');
  }
  return withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      const account = await loadVerifiedAccount(tx, actor.sub);
      if (isAccountRefusal(account)) return refuseAccount(account);
      const parentAuth = await requireActiveVerifiedParent(tx, actor.tenantId, actor.sub, learnerId, source);
      if (!parentAuth) return fail(403, 'verified_parent_required', 'Verified parent access is required.');

      // Lock all active verified parents for this (learnerId, source) first to prevent concurrent removal of both parents!
      const lockedParents = await tx
        .select()
        .from(verifiedParentMemberships)
        .where(
          and(
            eq(verifiedParentMemberships.tenantId, actor.tenantId),
            eq(verifiedParentMemberships.learnerId, learnerId),
            eq(verifiedParentMemberships.source, source),
            eq(verifiedParentMemberships.status, 'active'),
          ),
        )
        .for('update');

      const targetParent = lockedParents.find((p) => p.id === memberId);
      if (targetParent) {
        if (targetParent.revision !== expectedRevision) {
          return fail(409, 'stale_revision', 'Parent membership changed. Reload and retry.');
        }
        if (lockedParents.length <= 1) {
          return fail(
            409,
            'sole_verified_parent_requires_review',
            'The sole surviving verified parent cannot be removed directly. Submit an ownership review case.',
          );
        }
        const nextRevision = targetParent.revision + 1;
        await tx
          .update(verifiedParentMemberships)
          .set({
            status: 'removed',
            revision: nextRevision,
            removedAt: new Date(),
            removedBy: actor.sub,
            updatedAt: new Date(),
          })
          .where(eq(verifiedParentMemberships.id, targetParent.id));

        await audit(
          tx,
          actor.tenantId,
          actor.sub,
          'verified_parent_membership',
          targetParent.id,
          'remove_verified_parent',
          learnerId,
          { source, removedUserId: targetParent.userId, revision: nextRevision },
        );

        return ok({
          recordId: targetParent.id,
          revision: String(nextRevision),
          removedKind: 'verified-parent' as const,
          source,
        });
      }

      // Otherwise check ordinary adult_journey_memberships in this exact (learnerId, source).
      const [member] = await tx
        .select()
        .from(adultJourneyMemberships)
        .where(
          and(
            eq(adultJourneyMemberships.tenantId, actor.tenantId),
            eq(adultJourneyMemberships.learnerId, learnerId),
            eq(adultJourneyMemberships.source, source),
            eq(adultJourneyMemberships.id, memberId),
          ),
        )
        .for('update');
      if (!member || member.status !== 'active') {
        return fail(404, 'membership_not_found', 'Active membership not found.');
      }
      if (member.revision !== expectedRevision) {
        return fail(409, 'stale_revision', 'Membership changed. Reload and retry.');
      }

      const nextRevision = member.revision + 1;
      await tx
        .update(adultJourneyMemberships)
        .set({
          status: 'removed',
          revision: nextRevision,
          removedAt: new Date(),
          removedBy: actor.sub,
          updatedAt: new Date(),
        })
        .where(eq(adultJourneyMemberships.id, member.id));

      await audit(
        tx,
        actor.tenantId,
        actor.sub,
        'adult_journey_membership',
        member.id,
        'remove_member',
        learnerId,
        { source, role: member.role, removedUserId: member.userId, revision: nextRevision },
      );

      return ok({
        recordId: member.id,
        revision: String(nextRevision),
        removedKind: 'member' as const,
        source,
      });
    },
    { userId: actor.sub },
  );
}

export async function requestStopOwnAccess(
  db: Database,
  actor: AuthUser,
  learnerId: string,
  source: JourneySource,
) {
  if (!validActorIds(actor) || !isUuid(learnerId)) {
    return fail(400, 'invalid_parameters', 'Valid IDs are required.');
  }
  return withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      const [member] = await tx
        .select()
        .from(adultJourneyMemberships)
        .where(
          and(
            eq(adultJourneyMemberships.tenantId, actor.tenantId),
            eq(adultJourneyMemberships.learnerId, learnerId),
            eq(adultJourneyMemberships.source, source),
            eq(adultJourneyMemberships.userId, actor.sub),
            eq(adultJourneyMemberships.status, 'active'),
          ),
        )
        .for('update');
      if (!member || isMembershipExpired(member)) {
        return fail(404, 'membership_not_found', 'No active non-managing membership found.');
      }
      const nextRevision = member.revision + 1;
      await tx
        .update(adultJourneyMemberships)
        .set({
          stopRequestedAt: new Date(),
          stopRequestedBy: actor.sub,
          revision: nextRevision,
          updatedAt: new Date(),
        })
        .where(eq(adultJourneyMemberships.id, member.id));
      await audit(tx, actor.tenantId, actor.sub, 'adult_journey_membership', member.id, 'request_stop_own_access', learnerId, {
        source,
      });
      return ok({ recordId: member.id, revision: String(nextRevision), requested: true });
    },
    { userId: actor.sub },
  );
}

export async function promoteSecondParentAuthority(
  db: Database,
  actor: AuthUser,
  learnerId: string,
  source: JourneySource,
  memberId: string,
  expectedRevisionRaw: string,
  step: 'request' | 'confirm',
) {
  const expectedRevision = parseRevision(expectedRevisionRaw);
  if (!validActorIds(actor) || !isUuid(learnerId) || !isUuid(memberId) || !expectedRevision) {
    return fail(400, 'invalid_parameters', 'Valid IDs and revision are required.');
  }
  return withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      const account = await loadVerifiedAccount(tx, actor.sub);
      if (isAccountRefusal(account)) return refuseAccount(account);
      const parentAuth = await requireActiveVerifiedParent(tx, actor.tenantId, actor.sub, learnerId, source);
      if (!parentAuth) return fail(403, 'verified_parent_required', 'An active verified parent is required.');

      const [member] = await tx
        .select()
        .from(adultJourneyMemberships)
        .where(
          and(
            eq(adultJourneyMemberships.tenantId, actor.tenantId),
            eq(adultJourneyMemberships.learnerId, learnerId),
            eq(adultJourneyMemberships.source, source),
            eq(adultJourneyMemberships.id, memberId),
            eq(adultJourneyMemberships.role, 'second'),
            eq(adultJourneyMemberships.status, 'active'),
          ),
        )
        .for('update');
      if (!member || isMembershipExpired(member)) {
        return fail(404, 'membership_not_found', 'Active co-parent membership not found.');
      }
      if (member.revision !== expectedRevision) {
        return fail(409, 'stale_revision', 'Membership changed. Reload and retry.');
      }

      if (step === 'request') {
        const nextRevision = member.revision + 1;
        await tx
          .update(adultJourneyMemberships)
          .set({ coParentProof: 'proof-requested', revision: nextRevision, updatedAt: new Date() })
          .where(eq(adultJourneyMemberships.id, member.id));
        await audit(tx, actor.tenantId, actor.sub, 'adult_journey_membership', member.id, 'request_parent_proof', learnerId, {
          source,
        });
        return ok({ recordId: member.id, revision: String(nextRevision), coParentProof: 'proof-requested' as const });
      }

      // Confirm independent verified parent authority — recipient account must also have verified email!
      const nomineeAccount = await loadVerifiedAccount(tx, member.userId);
      if (isAccountRefusal(nomineeAccount)) {
        return nomineeAccount.refused === 'email_unverified'
          ? fail(409, 'nominee_email_unverified', 'The second parent must verify their email address first.')
          : fail(409, 'nominee_account_unavailable', "The second parent's account cannot be used for this step.");
      }

      const [existingVerified] = await tx
        .select()
        .from(verifiedParentMemberships)
        .where(
          and(
            eq(verifiedParentMemberships.tenantId, actor.tenantId),
            eq(verifiedParentMemberships.learnerId, learnerId),
            eq(verifiedParentMemberships.userId, member.userId),
            eq(verifiedParentMemberships.source, source),
            eq(verifiedParentMemberships.status, 'active'),
          ),
        )
        .limit(1);

      const verifiedRow =
        existingVerified ??
        (
          await tx
            .insert(verifiedParentMemberships)
            .values({
              tenantId: actor.tenantId,
              learnerId,
              userId: member.userId,
              source,
              authorityBasis: 'verified_parent_promotion',
              status: 'active',
              grantedBy: actor.sub,
            })
            .returning()
        )[0];

      const nextRevision = member.revision + 1;
      await tx
        .update(adultJourneyMemberships)
        .set({
          coParentProof: 'independently-verified',
          status: 'removed',
          removedAt: new Date(),
          removedBy: actor.sub,
          revision: nextRevision,
          updatedAt: new Date(),
        })
        .where(eq(adultJourneyMemberships.id, member.id));

      await audit(
        tx,
        actor.tenantId,
        actor.sub,
        'verified_parent_membership',
        verifiedRow.id,
        'confirm_parent_authority',
        learnerId,
        { source, promotedUserId: member.userId },
      );

      return ok({
        recordId: verifiedRow.id,
        revision: String(verifiedRow.revision),
        coParentProof: 'independently-verified' as const,
      });
    },
    { userId: actor.sub },
  );
}

// ============================================================================
// 5. Recipient invitation resolution, accept, decline, replacement (INV3-INV6)
// ============================================================================

export async function resolveAdultInvitation(
  db: Database,
  actor: AuthUser,
  input: { token?: string; recordId?: string },
) {
  const account = await loadVerifiedAccountDirect(db, actor);
  if (isAccountRefusal(account)) return refuseAccount(account);

  const token = input.token?.trim();
  const recordId = input.recordId?.trim();
  if (!token && (!recordId || !isUuid(recordId))) {
    return fail(404, 'invitation_unavailable', 'Invitation unavailable.');
  }

  const tokenHash = token ? hashSecret(token) : null;

  // 1) Look up parent-issued source-bound invitation
  const [inv] = await db
    .select()
    .from(adultJourneyInvitations)
    .where(
      and(
        eq(adultJourneyInvitations.recipientEmail, account.email),
        ...(tokenHash ? [eq(adultJourneyInvitations.tokenHash, tokenHash)] : []),
        ...(recordId && isUuid(recordId) ? [eq(adultJourneyInvitations.id, recordId)] : []),
      ),
    )
    .limit(1);

  if (inv) {
    if (inv.acceptedUserId && inv.acceptedUserId !== actor.sub) {
      return fail(404, 'invitation_unavailable', 'Invitation unavailable.');
    }
    const status = effectiveInviteStatus(inv.status, inv.expiresAt);
    const link =
      status === 'pending'
        ? ('active' as const)
        : status === 'accepted'
          ? ('consumed' as const)
          : status;

    const src = inv.source as JourneySource;
    const [learnerRow] = await db
      .select({ name: learners.name })
      .from(learners)
      .where(eq(learners.id, inv.learnerId))
      .limit(1);
    const [issuerRow] = await db
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, inv.issuerUserId))
      .limit(1);

    let activeMembership: {
      principalId: string;
      role: MemberRoleKind;
      membershipId: string;
      verifiedParent: boolean;
    } | null = null;
    if (link === 'consumed' && inv.membershipId) {
      const [live] = await db
        .select()
        .from(adultJourneyMemberships)
        .where(
          and(
            eq(adultJourneyMemberships.id, inv.membershipId),
            eq(adultJourneyMemberships.userId, actor.sub),
            eq(adultJourneyMemberships.status, 'active'),
          ),
        )
        .limit(1);
      if (live && isMembershipEffective(live)) {
        activeMembership = {
          principalId: actor.sub,
          role: live.role as MemberRoleKind,
          membershipId: live.id,
          verifiedParent: false,
        };
      }
    }

    return ok({
      kind: 'family-invitation' as const,
      recordId: inv.id,
      revision: String(inv.revision),
      flow: inv.flow as InvitationFlowKind,
      link,
      maskedAddress: maskEmail(inv.recipientEmail),
      subject: {
        learnerId: inv.learnerId,
        learnerName: learnerRow?.name || 'Learner',
        source: src,
        sourceLabel: SOURCE_LABELS[src],
      },
      issuerLabel: issuerRow?.name?.trim() || 'Verified parent',
      scopes: scopeEntries(inv.scopes || []),
      durationLabel: durationLabel(inv.durationId),
      replacementRequested: inv.replacementRequested,
      verifiedRecipientId: actor.sub,
      coParentProof: inv.flow === 'parent-second' ? ('ordinary-offer' as const) : undefined,
      activeMembership,
    });
  }

  // 2) Look up teacher-initiated district guardian contact request
  const [gReq] = await db
    .select()
    .from(adultGuardianContactRequests)
    .where(
      and(
        eq(adultGuardianContactRequests.recipientEmail, account.email),
        ...(tokenHash ? [eq(adultGuardianContactRequests.tokenHash, tokenHash)] : []),
        ...(recordId && isUuid(recordId) ? [eq(adultGuardianContactRequests.id, recordId)] : []),
      ),
    )
    .limit(1);

  if (!gReq) return fail(404, 'invitation_unavailable', 'Invitation unavailable.');
  if (gReq.acceptedUserId && gReq.acceptedUserId !== actor.sub) {
    return fail(404, 'invitation_unavailable', 'Invitation unavailable.');
  }

  const status = effectiveInviteStatus(gReq.status, gReq.expiresAt);
  const link =
    status === 'pending'
      ? ('active' as const)
      : status === 'accepted'
        ? ('consumed' as const)
        : status;

  const rosterEval = await evaluateDistrictGuardianRoster(db, gReq, actor.sub, account.email);

  let activeMembership: {
    principalId: string;
    role: 'parent';
    membershipId: string;
    verifiedParent: true;
  } | null = null;
  if (link === 'consumed' && gReq.membershipId) {
    const [liveParent] = await db
      .select()
      .from(verifiedParentMemberships)
      .where(
        and(
          eq(verifiedParentMemberships.id, gReq.membershipId),
          eq(verifiedParentMemberships.userId, actor.sub),
          eq(verifiedParentMemberships.status, 'active'),
        ),
      )
      .limit(1);
    if (liveParent) {
      activeMembership = {
        principalId: actor.sub,
        role: 'parent',
        membershipId: liveParent.id,
        verifiedParent: true,
      };
    }
  }

  // Privacy invariant: wrong, stale, uncertain and missing roster records stay strictly redacted!
  const canDiscloseSubject = rosterEval.roster === 'matching-verified-contact' && rosterEval.sameRosterGuardian;
  let subject: { learnerId: string; learnerName: string; source: 'district'; sourceLabel: string } | undefined;
  if (canDiscloseSubject) {
    const [learnerRow] = await db
      .select({ name: learners.name })
      .from(learners)
      .where(eq(learners.id, gReq.learnerId))
      .limit(1);
    subject = {
      learnerId: gReq.learnerId,
      learnerName: learnerRow?.name || 'Learner',
      source: 'district',
      sourceLabel: SOURCE_LABELS.district,
    };
  }

  return ok({
    kind: 'guardian-contact-request' as const,
    recordId: gReq.id,
    revision: String(gReq.revision),
    flow: 'teacher-guardian' as const,
    link,
    maskedAddress: maskEmail(gReq.recipientEmail),
    roster: rosterEval.roster,
    rosterRevision: rosterEval.rosterRevision,
    parentDecision: rosterEval.parentDecision,
    sameRosterGuardian: rosterEval.sameRosterGuardian,
    verifiedRecipientId: actor.sub,
    ...(subject ? { subject } : {}),
    replacementRequested: gReq.replacementRequested,
    activeMembership,
  });
}

export async function acceptAdultInvitation(
  db: Database,
  actor: AuthUser,
  invitationId: string,
  input: { revision: string; token?: string },
) {
  const expectedRevision = parseRevision(input.revision);
  if (!validActorIds(actor) || !isUuid(invitationId) || !expectedRevision) {
    return fail(400, 'invalid_parameters', 'Valid invitation ID and revision are required.');
  }
  const account = await loadVerifiedAccountDirect(db, actor);
  if (isAccountRefusal(account)) return refuseAccount(account);

  // Lookup invitation tenant first, then execute commit inside that tenant's locked transaction.
  const [probe] = await db
    .select({ id: adultJourneyInvitations.id, tenantId: adultJourneyInvitations.tenantId })
    .from(adultJourneyInvitations)
    .where(eq(adultJourneyInvitations.id, invitationId))
    .limit(1);
  if (!probe) return fail(404, 'invitation_unavailable', 'Invitation unavailable.');

  return withTenantContext(
    db,
    probe.tenantId,
    async (tx) => {
      const [inv] = await tx
        .select()
        .from(adultJourneyInvitations)
        .where(eq(adultJourneyInvitations.id, invitationId))
        .for('update');
      if (!inv || inv.recipientEmail !== account.email) {
        return fail(404, 'invitation_unavailable', 'Invitation unavailable.');
      }
      if (input.token && hashSecret(input.token.trim()) !== inv.tokenHash) {
        return fail(409, 'rotated_token', 'This invitation link has been replaced.');
      }
      if (inv.revision !== expectedRevision) {
        return fail(409, 'stale_revision', 'Invitation changed. Reload to check current status.');
      }
      if (inv.status !== 'pending') {
        return fail(409, 'invitation_not_pending', 'This invitation is no longer pending.');
      }
      if (inv.expiresAt.getTime() <= Date.now()) {
        await tx
          .update(adultJourneyInvitations)
          .set({ status: 'expired', updatedAt: new Date() })
          .where(eq(adultJourneyInvitations.id, inv.id));
        return fail(409, 'invitation_expired', 'This invitation has expired.');
      }

      // Re-verify issuer still holds an active verified parent membership in this exact source at commit time!
      const issuerAuth = await requireActiveVerifiedParent(
        tx,
        inv.tenantId,
        inv.issuerUserId,
        inv.learnerId,
        inv.source as JourneySource,
      );
      if (!issuerAuth) {
        return fail(
          409,
          'issuer_authority_revoked',
          'The inviting parent no longer holds verified authority for this learner and source.',
        );
      }

      // BE-07: acceptance converts this invitation's own reservation (and any
      // other row of the same person), so it needs no second seat, but a plan
      // that lost the seat since the invitation was issued refuses.
      const seatRefusal = await reserveAdultJourneySeat(
        tx,
        inv.learnerId,
        inv.source as JourneySource,
        inv.flow,
        'accept',
        { id: inv.id, userId: actor.sub, email: inv.recipientEmail },
      );
      if (seatRefusal) return seatRefusal;

      const role = FLOW_ROLE[inv.flow as InvitationFlowKind];
      const [activeRow] = await tx
        .select()
        .from(adultJourneyMemberships)
        .where(
          and(
            eq(adultJourneyMemberships.tenantId, inv.tenantId),
            eq(adultJourneyMemberships.learnerId, inv.learnerId),
            eq(adultJourneyMemberships.source, inv.source),
            eq(adultJourneyMemberships.userId, actor.sub),
            eq(adultJourneyMemberships.role, role),
            eq(adultJourneyMemberships.status, 'active'),
          ),
        )
        .limit(1)
        .for('update');

      // BE-04: an active row whose finite term has ended is not reused (that
      // would hand the new invitation an already-expired grant). Retire it as
      // ended at its term boundary so the fresh grant starts its own term.
      let existingActive: typeof activeRow | undefined = activeRow;
      if (activeRow && isMembershipExpired(activeRow)) {
        await tx
          .update(adultJourneyMemberships)
          .set({
            status: 'removed',
            removedAt: membershipExpiresAt(activeRow) ?? new Date(),
            revision: activeRow.revision + 1,
            updatedAt: new Date(),
          })
          .where(eq(adultJourneyMemberships.id, activeRow.id));
        await audit(tx, inv.tenantId, actor.sub, 'adult_journey_membership', activeRow.id, 'term_expired', inv.learnerId, {
          source: inv.source,
          role,
          durationId: activeRow.durationId,
        });
        existingActive = undefined;
      }

      const membership =
        existingActive ??
        (
          await tx
            .insert(adultJourneyMemberships)
            .values({
              tenantId: inv.tenantId,
              learnerId: inv.learnerId,
              source: inv.source,
              userId: actor.sub,
              role,
              originLabel: `Invited by verified parent (${SOURCE_LABELS[inv.source as JourneySource]})`,
              scopes: inv.scopes,
              durationId: inv.durationId,
              status: 'active',
              grantedBy: inv.issuerUserId,
              coParentProof: role === 'second' ? 'ordinary-offer' : null,
            })
            .returning()
        )[0];

      const nextRevision = inv.revision + 1;
      await tx
        .update(adultJourneyInvitations)
        .set({
          status: 'accepted',
          acceptedUserId: actor.sub,
          membershipId: membership.id,
          revision: nextRevision,
          updatedAt: new Date(),
        })
        .where(eq(adultJourneyInvitations.id, inv.id));

      await audit(tx, inv.tenantId, actor.sub, 'adult_journey_invitation', inv.id, 'accept', inv.learnerId, {
        source: inv.source,
        role,
        membershipId: membership.id,
      });

      return ok({
        recordId: inv.id,
        revision: String(nextRevision),
        membershipId: membership.id,
        learnerId: inv.learnerId,
        source: inv.source as JourneySource,
        role,
      });
    },
    { userId: actor.sub },
  );
}

export async function declineAdultInvitation(
  db: Database,
  actor: AuthUser,
  invitationId: string,
  input: { revision: string; token?: string },
) {
  const expectedRevision = parseRevision(input.revision);
  if (!validActorIds(actor) || !isUuid(invitationId) || !expectedRevision) {
    return fail(400, 'invalid_parameters', 'Valid invitation ID and revision are required.');
  }
  const account = await loadVerifiedAccountDirect(db, actor);
  if (isAccountRefusal(account)) return refuseAccount(account);

  const [invProbe] = await db
    .select({ id: adultJourneyInvitations.id, tenantId: adultJourneyInvitations.tenantId })
    .from(adultJourneyInvitations)
    .where(eq(adultJourneyInvitations.id, invitationId))
    .limit(1);

  if (invProbe) {
    return withTenantContext(
      db,
      invProbe.tenantId,
      async (tx) => {
        const [inv] = await tx
          .select()
          .from(adultJourneyInvitations)
          .where(eq(adultJourneyInvitations.id, invitationId))
          .for('update');
        if (!inv || inv.recipientEmail !== account.email) {
          return fail(404, 'invitation_unavailable', 'Invitation unavailable.');
        }
        if (input.token && hashSecret(input.token.trim()) !== inv.tokenHash) {
          return fail(409, 'rotated_token', 'This invitation link has been replaced.');
        }
        if (inv.revision !== expectedRevision) {
          return fail(409, 'stale_revision', 'Invitation changed. Reload to check current status.');
        }
        if (inv.status !== 'pending') {
          return fail(409, 'invitation_not_pending', 'This invitation is no longer pending.');
        }
        const nextRevision = inv.revision + 1;
        await tx
          .update(adultJourneyInvitations)
          .set({ status: 'declined', revision: nextRevision, updatedAt: new Date() })
          .where(eq(adultJourneyInvitations.id, inv.id));
        await audit(tx, inv.tenantId, actor.sub, 'adult_journey_invitation', inv.id, 'decline', inv.learnerId);
        return ok({ recordId: inv.id, revision: String(nextRevision), status: 'declined' as const });
      },
      { userId: actor.sub },
    );
  }

  const [gProbe] = await db
    .select({ id: adultGuardianContactRequests.id, tenantId: adultGuardianContactRequests.tenantId })
    .from(adultGuardianContactRequests)
    .where(eq(adultGuardianContactRequests.id, invitationId))
    .limit(1);
  if (!gProbe) return fail(404, 'invitation_unavailable', 'Invitation unavailable.');

  return withTenantContext(
    db,
    gProbe.tenantId,
    async (tx) => {
      const [gReq] = await tx
        .select()
        .from(adultGuardianContactRequests)
        .where(eq(adultGuardianContactRequests.id, invitationId))
        .for('update');
      if (!gReq || gReq.recipientEmail !== account.email) {
        return fail(404, 'invitation_unavailable', 'Invitation unavailable.');
      }
      if (input.token && hashSecret(input.token.trim()) !== gReq.tokenHash) {
        return fail(409, 'rotated_token', 'This invitation link has been replaced.');
      }
      if (gReq.revision !== expectedRevision) {
        return fail(409, 'stale_revision', 'Request changed. Reload to check current status.');
      }
      if (gReq.status !== 'pending') {
        return fail(409, 'request_not_pending', 'This request is no longer pending.');
      }
      const nextRevision = gReq.revision + 1;
      await tx
        .update(adultGuardianContactRequests)
        .set({ status: 'declined', revision: nextRevision, updatedAt: new Date() })
        .where(eq(adultGuardianContactRequests.id, gReq.id));
      await audit(tx, gReq.tenantId, actor.sub, 'guardian_contact_request', gReq.id, 'decline', gReq.learnerId);
      return ok({ recordId: gReq.id, revision: String(nextRevision), status: 'declined' as const });
    },
    { userId: actor.sub },
  );
}

export async function requestInvitationReplacement(
  db: Database,
  actor: AuthUser,
  invitationId: string,
  expectedRevisionRaw: string,
) {
  const expectedRevision = parseRevision(expectedRevisionRaw);
  if (!validActorIds(actor) || !isUuid(invitationId) || !expectedRevision) {
    return fail(400, 'invalid_parameters', 'Valid invitation ID and revision are required.');
  }
  const account = await loadVerifiedAccountDirect(db, actor);
  if (isAccountRefusal(account)) return refuseAccount(account);

  const [invProbe] = await db
    .select({ id: adultJourneyInvitations.id, tenantId: adultJourneyInvitations.tenantId })
    .from(adultJourneyInvitations)
    .where(eq(adultJourneyInvitations.id, invitationId))
    .limit(1);
  if (invProbe) {
    return withTenantContext(
      db,
      invProbe.tenantId,
      async (tx) => {
        const [inv] = await tx
          .select()
          .from(adultJourneyInvitations)
          .where(eq(adultJourneyInvitations.id, invitationId))
          .for('update');
        if (!inv || inv.recipientEmail !== account.email) {
          return fail(404, 'invitation_unavailable', 'Invitation unavailable.');
        }
        if (inv.revision !== expectedRevision) return fail(409, 'stale_revision', 'Invitation changed.');
        await tx
          .update(adultJourneyInvitations)
          .set({ replacementRequested: true, updatedAt: new Date() })
          .where(eq(adultJourneyInvitations.id, inv.id));
        await audit(tx, inv.tenantId, actor.sub, 'adult_journey_invitation', inv.id, 'request_replacement', inv.learnerId);
        return ok({ recordId: inv.id, revision: String(inv.revision), replacementRequested: true });
      },
      { userId: actor.sub },
    );
  }
  return fail(404, 'invitation_unavailable', 'Invitation unavailable.');
}

// ============================================================================
// 6. District guardian roster import, non-granting teacher request & confirmation
// ============================================================================

async function verifyActiveRosterTeacher(
  tx: TenantTransaction,
  tenantId: string,
  teacherId: string,
  learnerId: string,
): Promise<{ schoolId: string; enrollmentId: string; learnerName: string } | null> {
  const [row] = await tx
    .select({
      schoolId: classrooms.schoolId,
      enrollmentId: classroomEnrollments.id,
      learnerName: learners.name,
    })
    .from(classroomEnrollments)
    .innerJoin(classrooms, eq(classroomEnrollments.classroomId, classrooms.id))
    .innerJoin(schools, eq(classrooms.schoolId, schools.id))
    .innerJoin(learners, eq(classroomEnrollments.learnerId, learners.id))
    .where(
      and(
        eq(classrooms.tenantId, tenantId),
        eq(classrooms.teacherId, teacherId),
        eq(classroomEnrollments.learnerId, learnerId),
        isNull(classroomEnrollments.removedAt),
        eq(schools.status, 'active'),
      ),
    )
    .limit(1);
  if (!row || !row.schoolId) return null;
  return { schoolId: row.schoolId, enrollmentId: row.enrollmentId, learnerName: row.learnerName };
}

export async function importDistrictGuardianRosterContact(
  db: Database,
  actor: AuthUser,
  input: {
    schoolId: string;
    learnerId: string;
    guardianEmail: string;
    guardianUserId?: string;
    standing?: 'verified' | 'pending' | 'withdrawn' | 'declined' | 'expired';
    rosterRevision: string;
    sourceSystem?: string;
    issuedAt?: string;
    validUntil: string;
  },
) {
  if (!validActorIds(actor) || !isUuid(input.schoolId) || !isUuid(input.learnerId)) {
    return fail(400, 'invalid_parameters', 'Valid tenant, school, and learner IDs are required.');
  }
  // Authoritative school/SIS import only — never writable by teachers or parents.
  if (!['DISTRICT_ADMIN', 'SCHOOL_ADMIN', 'PLATFORM_ADMIN'].includes(actor.role)) {
    return fail(403, 'roster_authority_required', 'Only authorized district/school roster services may import guardian evidence.');
  }
  const email = normalizeEmail(input.guardianEmail || '');
  if (!email || !email.includes('@')) {
    return fail(400, 'invalid_email', 'Provide a valid guardian email.');
  }
  const issuedAt = input.issuedAt ? new Date(input.issuedAt) : new Date();
  const validUntil = new Date(input.validUntil);
  if (Number.isNaN(issuedAt.getTime()) || Number.isNaN(validUntil.getTime()) || validUntil <= issuedAt) {
    return fail(400, 'invalid_validity_window', 'validUntil must be later than issuedAt.');
  }
  const standing = input.standing ?? 'verified';
  const rosterRevision = input.rosterRevision.trim();
  if (!rosterRevision || rosterRevision.length > 64) {
    return fail(400, 'invalid_roster_revision', 'Provide a non-empty rosterRevision.');
  }

  return withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      const [inserted] = await tx
        .insert(districtGuardianRosterContacts)
        .values({
          tenantId: actor.tenantId,
          schoolId: input.schoolId,
          learnerId: input.learnerId,
          guardianEmail: email,
          guardianUserId: input.guardianUserId && isUuid(input.guardianUserId) ? input.guardianUserId : null,
          standing,
          rosterRevision,
          sourceSystem: input.sourceSystem?.trim().slice(0, 64) || 'sis_roster',
          issuedAt,
          validUntil,
          importedBy: actor.sub,
        })
        .returning();

      await audit(
        tx,
        actor.tenantId,
        actor.sub,
        'district_guardian_roster_contact',
        inserted.id,
        'import_roster_contact',
        input.learnerId,
        { schoolId: input.schoolId, standing, rosterRevision },
      );

      return ok({
        id: inserted.id,
        schoolId: inserted.schoolId,
        learnerId: inserted.learnerId,
        standing: inserted.standing,
        rosterRevision: inserted.rosterRevision,
      });
    },
    { userId: actor.sub },
  );
}

export async function createTeacherGuardianContactRequest(
  db: Database,
  actor: AuthUser,
  learnerId: string,
  input: { recipientEmail: string; recipientLabel?: string; operationId?: string },
) {
  if (!validActorIds(actor) || !isUuid(learnerId)) {
    return fail(400, 'invalid_parameters', 'Valid IDs are required.');
  }
  const email = normalizeEmail(input.recipientEmail || '');
  if (!email || !email.includes('@') || email.length > 320) {
    return fail(400, 'invalid_recipient', 'Provide a valid guardian email address.');
  }
  const operationId = (input.operationId || crypto.randomUUID()).slice(0, 96);

  return withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      // Strictly requires a current district classroom roster assignment — never parent-invited teacher track!
      const rosterAuth = await verifyActiveRosterTeacher(tx, actor.tenantId, actor.sub, learnerId);
      if (!rosterAuth) {
        return fail(
          403,
          'district_roster_teacher_required',
          'A current district classroom roster assignment is required to send a guardian contact request.',
        );
      }

      const [existing] = await tx
        .select()
        .from(adultGuardianContactRequests)
        .where(
          and(
            eq(adultGuardianContactRequests.tenantId, actor.tenantId),
            eq(adultGuardianContactRequests.learnerId, learnerId),
            eq(adultGuardianContactRequests.requestedBy, actor.sub),
            eq(adultGuardianContactRequests.operationId, operationId),
          ),
        )
        .limit(1);
      if (existing) {
        return ok({
          recordId: existing.id,
          revision: String(existing.revision),
          receipt: 'existing-pending' as const,
        });
      }

      const secret = mintSecret();
      const label = input.recipientLabel?.trim().slice(0, 160) || maskEmail(email);

      // Non-granting contract: creates ONLY the contact request & delivery record.
      // Never writes a parent membership, learner owner, or inverse teacher seat.
      const [created] = await tx
        .insert(adultGuardianContactRequests)
        .values({
          tenantId: actor.tenantId,
          schoolId: rosterAuth.schoolId,
          learnerId,
          enrollmentId: rosterAuth.enrollmentId,
          requestedBy: actor.sub,
          recipientEmail: email,
          recipientLabel: label,
          tokenHash: secret.hash,
          status: 'pending',
          revision: 1,
          operationId,
          deliveries: [
            {
              revision: '1',
              versionLabel: 'Version 1',
              status: 'queued',
              current: true,
            },
          ],
          expiresAt: new Date(Date.now() + DEFAULT_INVITE_TTL_MS),
        })
        .returning();

      await audit(
        tx,
        actor.tenantId,
        actor.sub,
        'guardian_contact_request',
        created.id,
        'create_contact_request',
        learnerId,
        { schoolId: rosterAuth.schoolId },
      );

      return ok({
        recordId: created.id,
        revision: String(created.revision),
        receipt: 'created' as const,
        token: secret.raw,
      });
    },
    { userId: actor.sub },
  );
}

export async function updateTeacherGuardianContactRequest(
  db: Database,
  actor: AuthUser,
  requestId: string,
  action: 'resend' | 'withdraw',
  expectedRevisionRaw: string,
) {
  const expectedRevision = parseRevision(expectedRevisionRaw);
  if (!validActorIds(actor) || !isUuid(requestId) || !expectedRevision) {
    return fail(400, 'invalid_parameters', 'Valid request ID and revision are required.');
  }
  return withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      const [gReq] = await tx
        .select()
        .from(adultGuardianContactRequests)
        .where(
          and(
            eq(adultGuardianContactRequests.tenantId, actor.tenantId),
            eq(adultGuardianContactRequests.id, requestId),
          ),
        )
        .for('update');
      if (!gReq) return fail(404, 'not_found', 'Guardian contact request not found.');

      const rosterAuth = await verifyActiveRosterTeacher(tx, actor.tenantId, actor.sub, gReq.learnerId);
      if (!rosterAuth) {
        return fail(403, 'district_roster_teacher_required', 'Active district classroom assignment required.');
      }
      if (gReq.revision !== expectedRevision) {
        return fail(409, 'stale_revision', 'Request changed. Reload and retry.');
      }
      if (gReq.status !== 'pending') {
        return fail(409, 'request_not_pending', 'Only pending requests can be updated.');
      }

      const nextRevision = gReq.revision + 1;
      if (action === 'withdraw') {
        await tx
          .update(adultGuardianContactRequests)
          .set({ status: 'withdrawn', revision: nextRevision, updatedAt: new Date() })
          .where(eq(adultGuardianContactRequests.id, gReq.id));
        await audit(tx, actor.tenantId, actor.sub, 'guardian_contact_request', gReq.id, 'withdraw', gReq.learnerId);
        return ok({ recordId: gReq.id, revision: String(nextRevision), status: 'withdrawn' as const });
      }

      const secret = mintSecret();
      const prevDeliveries = Array.isArray(gReq.deliveries)
        ? (gReq.deliveries as Array<Record<string, unknown>>).map((d) => ({ ...d, current: false }))
        : [];
      const deliveries = [
        ...prevDeliveries,
        {
          revision: String(nextRevision),
          versionLabel: `Version ${nextRevision}`,
          status: 'queued',
          current: true,
        },
      ];
      await tx
        .update(adultGuardianContactRequests)
        .set({
          tokenHash: secret.hash,
          revision: nextRevision,
          deliveries,
          expiresAt: new Date(Date.now() + DEFAULT_INVITE_TTL_MS),
          updatedAt: new Date(),
        })
        .where(eq(adultGuardianContactRequests.id, gReq.id));
      await audit(tx, actor.tenantId, actor.sub, 'guardian_contact_request', gReq.id, 'resend', gReq.learnerId);
      return ok({ recordId: gReq.id, revision: String(nextRevision), token: secret.raw });
    },
    { userId: actor.sub },
  );
}

export async function decideGuardianNominee(
  db: Database,
  actor: AuthUser,
  learnerId: string,
  requestId: string,
  input: { decision: 'approve' | 'decline'; revision: string },
) {
  const expectedRevision = parseRevision(input.revision);
  if (!validActorIds(actor) || !isUuid(learnerId) || !isUuid(requestId) || !expectedRevision) {
    return fail(400, 'invalid_parameters', 'Valid IDs and revision are required.');
  }
  return withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      const account = await loadVerifiedAccount(tx, actor.sub);
      if (isAccountRefusal(account)) return refuseAccount(account);
      const parentAuth = await requireActiveVerifiedParent(tx, actor.tenantId, actor.sub, learnerId, 'district');
      if (!parentAuth) {
        return fail(403, 'verified_parent_required', 'An active verified district parent must approve additional guardians.');
      }

      const [gReq] = await tx
        .select()
        .from(adultGuardianContactRequests)
        .where(
          and(
            eq(adultGuardianContactRequests.tenantId, actor.tenantId),
            eq(adultGuardianContactRequests.learnerId, learnerId),
            eq(adultGuardianContactRequests.id, requestId),
          ),
        )
        .for('update');
      if (!gReq) return fail(404, 'not_found', 'Guardian request not found.');
      if (gReq.revision !== expectedRevision) {
        return fail(409, 'stale_revision', 'Request changed. Reload and retry.');
      }
      if (gReq.status !== 'pending' || gReq.expiresAt.getTime() <= Date.now()) {
        return fail(409, 'request_not_pending', 'Only active pending requests can be decided.');
      }

      const nextDecision =
        input.decision === 'approve' ? 'offered_by_current_parent' : 'declined_by_current_parent';
      const nextRevision = gReq.revision + 1;
      await tx
        .update(adultGuardianContactRequests)
        .set({
          parentDecision: nextDecision,
          decidedBy: actor.sub,
          decidedAt: new Date(),
          revision: nextRevision,
          updatedAt: new Date(),
        })
        .where(eq(adultGuardianContactRequests.id, gReq.id));

      await audit(
        tx,
        actor.tenantId,
        actor.sub,
        'guardian_contact_request',
        gReq.id,
        input.decision === 'approve' ? 'approve_nominee' : 'decline_nominee',
        learnerId,
      );

      return ok({ recordId: gReq.id, revision: String(nextRevision), parentDecision: nextDecision });
    },
    { userId: actor.sub },
  );
}

async function evaluateDistrictGuardianRoster(
  db: Database | TenantTransaction,
  gReq: typeof adultGuardianContactRequests.$inferSelect,
  principalId: string,
  verifiedEmail: string,
): Promise<{
  roster: 'matching-verified-contact' | 'no-match' | 'correction-pending' | 'unavailable';
  rosterRevision?: string;
  sameRosterGuardian: boolean;
  parentDecision:
    | 'first-parent'
    | 'returning-parent'
    | 'awaiting-current-parent'
    | 'offered-by-current-parent'
    | 'declined-by-current-parent'
    | null;
}> {
  const now = new Date();
  const contacts = await db
    .select()
    .from(districtGuardianRosterContacts)
    .where(
      and(
        eq(districtGuardianRosterContacts.tenantId, gReq.tenantId),
        eq(districtGuardianRosterContacts.schoolId, gReq.schoolId),
        eq(districtGuardianRosterContacts.learnerId, gReq.learnerId),
      ),
    )
    .orderBy(desc(districtGuardianRosterContacts.updatedAt));

  if (contacts.length === 0) {
    return { roster: 'unavailable', sameRosterGuardian: false, parentDecision: null };
  }

  const matched = contacts.find((c) => {
    if (c.guardianUserId) return c.guardianUserId === principalId;
    return normalizeEmail(c.guardianEmail) === verifiedEmail;
  });

  if (!matched) {
    return { roster: 'no-match', sameRosterGuardian: false, parentDecision: null };
  }
  if (matched.standing === 'pending') {
    return { roster: 'correction-pending', sameRosterGuardian: false, parentDecision: null };
  }
  if (matched.standing !== 'verified' || matched.issuedAt > now || matched.validUntil <= now) {
    return { roster: 'no-match', sameRosterGuardian: false, parentDecision: null };
  }

  const parentRows = await db
    .select({
      userId: verifiedParentMemberships.userId,
      status: verifiedParentMemberships.status,
    })
    .from(verifiedParentMemberships)
    .where(
      and(
        eq(verifiedParentMemberships.tenantId, gReq.tenantId),
        eq(verifiedParentMemberships.learnerId, gReq.learnerId),
        eq(verifiedParentMemberships.source, 'district'),
      ),
    );

  const activeOthers = parentRows.filter((p) => p.status === 'active' && p.userId !== principalId);
  const wasReturning = parentRows.some((p) => p.userId === principalId && p.status === 'removed');

  let parentDecision:
    | 'first-parent'
    | 'returning-parent'
    | 'awaiting-current-parent'
    | 'offered-by-current-parent'
    | 'declined-by-current-parent';

  if (activeOthers.length === 0) {
    parentDecision = wasReturning ? 'returning-parent' : 'first-parent';
  } else if (gReq.parentDecision === 'offered_by_current_parent') {
    parentDecision = 'offered-by-current-parent';
  } else if (gReq.parentDecision === 'declined_by_current_parent') {
    parentDecision = 'declined-by-current-parent';
  } else {
    parentDecision = 'awaiting-current-parent';
  }

  return {
    roster: 'matching-verified-contact',
    rosterRevision: matched.rosterRevision,
    sameRosterGuardian: true,
    parentDecision,
  };
}

export async function confirmDistrictGuardianRequest(
  db: Database,
  actor: AuthUser,
  requestId: string,
  input: { revision: string; rosterRevision?: string; token?: string },
) {
  const expectedRevision = parseRevision(input.revision);
  if (!validActorIds(actor) || !isUuid(requestId) || !expectedRevision) {
    return fail(400, 'invalid_parameters', 'Valid request ID and revision are required.');
  }
  const account = await loadVerifiedAccountDirect(db, actor);
  if (isAccountRefusal(account)) return refuseAccount(account);

  const [probe] = await db
    .select({ id: adultGuardianContactRequests.id, tenantId: adultGuardianContactRequests.tenantId })
    .from(adultGuardianContactRequests)
    .where(eq(adultGuardianContactRequests.id, requestId))
    .limit(1);
  if (!probe) return fail(404, 'invitation_unavailable', 'Guardian request unavailable.');

  return withTenantContext(
    db,
    probe.tenantId,
    async (tx) => {
      const [gReq] = await tx
        .select()
        .from(adultGuardianContactRequests)
        .where(eq(adultGuardianContactRequests.id, requestId))
        .for('update');
      if (!gReq || gReq.recipientEmail !== account.email) {
        return fail(404, 'invitation_unavailable', 'Guardian request unavailable.');
      }
      if (input.token && hashSecret(input.token.trim()) !== gReq.tokenHash) {
        return fail(409, 'rotated_token', 'This guardian request link was replaced.');
      }
      if (gReq.revision !== expectedRevision) {
        return fail(409, 'stale_revision', 'Guardian request changed. Reload to check current status.');
      }
      if (gReq.status !== 'pending') {
        return fail(409, 'request_not_pending', 'This guardian request is no longer pending.');
      }
      if (gReq.expiresAt.getTime() <= Date.now()) {
        await tx
          .update(adultGuardianContactRequests)
          .set({ status: 'expired', updatedAt: new Date() })
          .where(eq(adultGuardianContactRequests.id, gReq.id));
        return fail(409, 'request_expired', 'This guardian request has expired.');
      }

      // Lock existing district verified parents for this learner so concurrent first-guardian claims serialize!
      await tx
        .select({ id: verifiedParentMemberships.id })
        .from(verifiedParentMemberships)
        .where(
          and(
            eq(verifiedParentMemberships.tenantId, gReq.tenantId),
            eq(verifiedParentMemberships.learnerId, gReq.learnerId),
            eq(verifiedParentMemberships.source, 'district'),
            eq(verifiedParentMemberships.status, 'active'),
          ),
        )
        .for('update');

      const rosterEval = await evaluateDistrictGuardianRoster(tx, gReq, actor.sub, account.email);
      if (rosterEval.roster !== 'matching-verified-contact' || !rosterEval.sameRosterGuardian) {
        return fail(
          409,
          'guardian_roster_source_required',
          'A current verified school guardian contact match is required before confirmation.',
        );
      }
      if (input.rosterRevision && rosterEval.rosterRevision !== input.rosterRevision) {
        return fail(409, 'stale_roster_revision', 'The school guardian roster changed. Reload and recheck.');
      }
      if (
        rosterEval.parentDecision !== 'first-parent' &&
        rosterEval.parentDecision !== 'returning-parent' &&
        rosterEval.parentDecision !== 'offered-by-current-parent'
      ) {
        return fail(
          403,
          'current_parent_approval_required',
          'An active verified parent must approve an additional district guardian before confirmation.',
        );
      }

      const [existingActive] = await tx
        .select()
        .from(verifiedParentMemberships)
        .where(
          and(
            eq(verifiedParentMemberships.tenantId, gReq.tenantId),
            eq(verifiedParentMemberships.learnerId, gReq.learnerId),
            eq(verifiedParentMemberships.userId, actor.sub),
            eq(verifiedParentMemberships.source, 'district'),
            eq(verifiedParentMemberships.status, 'active'),
          ),
        )
        .limit(1);

      const membership =
        existingActive ??
        (
          await tx
            .insert(verifiedParentMemberships)
            .values({
              tenantId: gReq.tenantId,
              learnerId: gReq.learnerId,
              userId: actor.sub,
              source: 'district',
              authorityBasis: 'district_roster_confirmation',
              status: 'active',
              grantedBy: gReq.decidedBy ?? actor.sub,
            })
            .returning()
        )[0];

      const nextRevision = gReq.revision + 1;
      await tx
        .update(adultGuardianContactRequests)
        .set({
          status: 'accepted',
          acceptedUserId: actor.sub,
          membershipId: membership.id,
          revision: nextRevision,
          updatedAt: new Date(),
        })
        .where(eq(adultGuardianContactRequests.id, gReq.id));

      await audit(
        tx,
        gReq.tenantId,
        actor.sub,
        'verified_parent_membership',
        membership.id,
        'confirm_district_guardian',
        gReq.learnerId,
        {
          requestId: gReq.id,
          rosterRevision: rosterEval.rosterRevision,
          parentDecision: rosterEval.parentDecision,
        },
      );

      return ok({
        recordId: gReq.id,
        revision: String(nextRevision),
        membershipId: membership.id,
        learnerId: gReq.learnerId,
        source: 'district' as const,
        verifiedParent: true as const,
      });
    },
    { userId: actor.sub },
  );
}

// ============================================================================
// 7. Reviewed household ownership transfer & closure cases (S1, B1)
// ============================================================================

async function computeFamilyLearnersAndSuccessors(
  tx: TenantTransaction,
  tenantId: string,
  ownerId: string,
) {
  // Active family learners owned/managed by this caller
  const ownedLearners = await tx
    .select({ id: learners.id, name: learners.name })
    .from(learners)
    .where(and(eq(learners.tenantId, tenantId), eq(learners.parentId, ownerId)));

  const ownerVerified = await tx
    .select({ learnerId: verifiedParentMemberships.learnerId, status: verifiedParentMemberships.status })
    .from(verifiedParentMemberships)
    .where(
      and(
        eq(verifiedParentMemberships.tenantId, tenantId),
        eq(verifiedParentMemberships.userId, ownerId),
        eq(verifiedParentMemberships.source, 'family'),
      ),
    );

  const activeSet = new Set(ownerVerified.filter((r) => r.status === 'active').map((r) => r.learnerId));
  const anySet = new Set(ownerVerified.map((r) => r.learnerId));
  const affectedLearnerIds = [
    ...new Set([
      ...ownedLearners.filter((l) => !anySet.has(l.id) || activeSet.has(l.id)).map((l) => l.id),
      ...activeSet,
    ]),
  ];

  if (affectedLearnerIds.length === 0) {
    return { affectedLearnerIds: [], successors: [] as Array<{ id: string; label: string; verifiedForAllLearners: boolean }> };
  }

  const peerParents = await tx
    .select({
      userId: verifiedParentMemberships.userId,
      learnerId: verifiedParentMemberships.learnerId,
      name: users.name,
    })
    .from(verifiedParentMemberships)
    .innerJoin(users, eq(verifiedParentMemberships.userId, users.id))
    .where(
      and(
        eq(verifiedParentMemberships.tenantId, tenantId),
        eq(verifiedParentMemberships.source, 'family'),
        eq(verifiedParentMemberships.status, 'active'),
        inArray(verifiedParentMemberships.learnerId, affectedLearnerIds),
      ),
    );

  const byUser = new Map<string, { label: string; learners: Set<string> }>();
  for (const row of peerParents) {
    if (row.userId === ownerId) continue;
    const entry = byUser.get(row.userId) ?? {
      label: row.name?.trim() || 'Verified parent',
      learners: new Set<string>(),
    };
    entry.learners.add(row.learnerId);
    byUser.set(row.userId, entry);
  }

  const successors = Array.from(byUser, ([id, info]) => ({
    id,
    label: info.label,
    verifiedForAllLearners: affectedLearnerIds.every((lid) => info.learners.has(lid)),
  }));

  return { affectedLearnerIds, successors };
}

export async function readHouseholdOwnershipState(db: Database, actor: AuthUser) {
  if (!validActorIds(actor)) return fail(403, 'invalid_principal', 'Invalid principal.');
  return withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      const account = await loadVerifiedAccount(tx, actor.sub);
      if (isAccountRefusal(account)) return refuseAccount(account);

      const { affectedLearnerIds, successors } = await computeFamilyLearnersAndSuccessors(
        tx,
        actor.tenantId,
        actor.sub,
      );

      const cases = await tx
        .select()
        .from(householdOwnershipCases)
        .where(
          and(
            eq(householdOwnershipCases.tenantId, actor.tenantId),
            eq(householdOwnershipCases.householdOwnerId, actor.sub),
          ),
        )
        .orderBy(desc(householdOwnershipCases.createdAt));

      return ok({
        canRequestOwnershipChange: affectedLearnerIds.length > 0,
        affectedLearnerCount: affectedLearnerIds.length,
        successors,
        requests: cases.map((c) => ({
          id: c.id,
          kind: c.kind as 'transfer' | 'closure',
          status: c.status as 'pending' | 'approved' | 'declined' | 'canceled',
          revision: String(c.revision),
          proposedSuccessorId: c.proposedSuccessorId ?? undefined,
          successorVerifiedAllLearners: c.successorVerifiedAllLearners,
          canCancel: c.status === 'pending',
        })),
      });
    },
    { userId: actor.sub },
  );
}

export async function createHouseholdOwnershipCase(
  db: Database,
  actor: AuthUser,
  input: { kind: 'transfer' | 'closure'; successorId?: string; confirmed: boolean },
) {
  if (!validActorIds(actor)) return fail(403, 'invalid_principal', 'Invalid principal.');
  if (input.confirmed !== true) {
    return fail(400, 'confirmation_required', 'Review and confirm the ownership request before submitting.');
  }
  if (input.kind === 'transfer' && (!input.successorId || !isUuid(input.successorId))) {
    return fail(400, 'successor_required', 'Select a proposed successor for an ownership transfer.');
  }
  if (input.kind === 'closure' && input.successorId) {
    return fail(400, 'unexpected_successor', 'Closure requests do not take a proposed successor.');
  }

  return withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      const account = await loadVerifiedAccount(tx, actor.sub);
      if (isAccountRefusal(account)) return refuseAccount(account);

      const { affectedLearnerIds, successors } = await computeFamilyLearnersAndSuccessors(
        tx,
        actor.tenantId,
        actor.sub,
      );
      if (affectedLearnerIds.length === 0) {
        return fail(403, 'household_owner_required', 'Only an active family household owner can submit this review request.');
      }

      const [existingPending] = await tx
        .select({ id: householdOwnershipCases.id })
        .from(householdOwnershipCases)
        .where(
          and(
            eq(householdOwnershipCases.tenantId, actor.tenantId),
            eq(householdOwnershipCases.householdOwnerId, actor.sub),
            eq(householdOwnershipCases.status, 'pending'),
          ),
        )
        .limit(1);
      if (existingPending) {
        return fail(409, 'pending_case_exists', 'A pending ownership review case already exists.');
      }

      let successorVerifiedAll = false;
      if (input.kind === 'transfer') {
        const match = successors.find((s) => s.id === input.successorId);
        if (!match) {
          return fail(400, 'invalid_successor', 'Proposed successor must be an active verified parent on your family learners.');
        }
        successorVerifiedAll = match.verifiedForAllLearners;
      }

      // Submitting a case NEVER changes billing, ownership, or child access!
      const [created] = await tx
        .insert(householdOwnershipCases)
        .values({
          tenantId: actor.tenantId,
          householdOwnerId: actor.sub,
          kind: input.kind,
          proposedSuccessorId: input.kind === 'transfer' ? input.successorId! : null,
          affectedLearnerIds,
          successorVerifiedAllLearners: successorVerifiedAll,
          status: 'pending',
          revision: 1,
        })
        .returning();

      await audit(tx, actor.tenantId, actor.sub, 'household_ownership_case', created.id, 'submit_case', null, {
        kind: input.kind,
        affectedLearnerCount: affectedLearnerIds.length,
        successorVerifiedAll,
      });

      return ok({
        id: created.id,
        kind: created.kind as 'transfer' | 'closure',
        status: 'pending' as const,
        revision: String(created.revision),
        successorVerifiedAllLearners: created.successorVerifiedAllLearners,
      });
    },
    { userId: actor.sub },
  );
}

export async function cancelHouseholdOwnershipCase(
  db: Database,
  actor: AuthUser,
  caseId: string,
  expectedRevisionRaw?: string,
) {
  if (!validActorIds(actor) || !isUuid(caseId)) {
    return fail(400, 'invalid_parameters', 'Valid case ID is required.');
  }
  return withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      const [row] = await tx
        .select()
        .from(householdOwnershipCases)
        .where(
          and(
            eq(householdOwnershipCases.tenantId, actor.tenantId),
            eq(householdOwnershipCases.id, caseId),
            eq(householdOwnershipCases.householdOwnerId, actor.sub),
          ),
        )
        .for('update');
      if (!row) return fail(404, 'case_not_found', 'Ownership review case not found.');
      if (expectedRevisionRaw !== undefined) {
        const expected = parseRevision(expectedRevisionRaw);
        if (!expected || expected !== row.revision) {
          return fail(409, 'stale_revision', 'Ownership case changed. Reload and retry.');
        }
      }
      if (row.status !== 'pending') {
        return fail(409, 'case_not_pending', 'Only pending ownership review cases can be canceled.');
      }

      const nextRevision = row.revision + 1;
      await tx
        .update(householdOwnershipCases)
        .set({ status: 'canceled', revision: nextRevision, updatedAt: new Date() })
        .where(eq(householdOwnershipCases.id, row.id));
      await audit(tx, actor.tenantId, actor.sub, 'household_ownership_case', row.id, 'cancel_case');
      return ok({ id: row.id, status: 'canceled' as const, revision: String(nextRevision) });
    },
    { userId: actor.sub },
  );
}

export async function decideHouseholdOwnershipCase(
  db: Database,
  actor: AuthUser,
  caseId: string,
  input: { decision: 'approve' | 'decline'; revision: string; note?: string },
) {
  const expectedRevision = parseRevision(input.revision);
  if (!validActorIds(actor) || !isUuid(caseId) || !expectedRevision) {
    return fail(400, 'invalid_parameters', 'Valid case ID and revision are required.');
  }
  if (!['PLATFORM_ADMIN', 'DISTRICT_ADMIN'].includes(actor.role)) {
    return fail(403, 'reviewer_authority_required', 'Authorized reviewer permissions are required.');
  }

  return withTenantContext(
    db,
    actor.tenantId,
    async (tx) => {
      const [row] = await tx
        .select()
        .from(householdOwnershipCases)
        .where(
          and(
            eq(householdOwnershipCases.tenantId, actor.tenantId),
            eq(householdOwnershipCases.id, caseId),
          ),
        )
        .for('update');
      if (!row) return fail(404, 'case_not_found', 'Ownership review case not found.');
      if (row.householdOwnerId === actor.sub) {
        return fail(403, 'self_review_forbidden', 'A household owner cannot review their own ownership case.');
      }
      if (row.revision !== expectedRevision) {
        return fail(409, 'stale_revision', 'Ownership case changed. Reload before deciding.');
      }
      if (row.status !== 'pending') {
        return fail(409, 'case_not_pending', 'This case has already been decided.');
      }

      if (input.decision === 'approve' && row.kind === 'transfer') {
        if (!row.proposedSuccessorId) {
          return fail(409, 'successor_missing', 'Transfer case has no proposed successor.');
        }
        // Re-verify successor is STILL an active verified parent across EVERY affected learner!
        const verifiedRows = await tx
          .select({ learnerId: verifiedParentMemberships.learnerId })
          .from(verifiedParentMemberships)
          .where(
            and(
              eq(verifiedParentMemberships.tenantId, actor.tenantId),
              eq(verifiedParentMemberships.userId, row.proposedSuccessorId),
              eq(verifiedParentMemberships.source, 'family'),
              eq(verifiedParentMemberships.status, 'active'),
              inArray(verifiedParentMemberships.learnerId, row.affectedLearnerIds),
            ),
          );
        const verifiedSet = new Set(verifiedRows.map((r) => r.learnerId));
        const allCovered = row.affectedLearnerIds.every((lid) => verifiedSet.has(lid));
        if (!allCovered) {
          return fail(
            409,
            'successor_not_verified_for_all_learners',
            'Proposed successor must be independently verified for every affected family learner before transfer approval.',
          );
        }

        // Transfer primary ownership on affected family learners atomically!
        await tx
          .update(learners)
          .set({ parentId: row.proposedSuccessorId })
          .where(
            and(
              eq(learners.tenantId, actor.tenantId),
              eq(learners.parentId, row.householdOwnerId),
              inArray(learners.id, row.affectedLearnerIds),
            ),
          );
      }

      const nextStatus = input.decision === 'approve' ? 'approved' : 'declined';
      const nextRevision = row.revision + 1;
      await tx
        .update(householdOwnershipCases)
        .set({
          status: nextStatus,
          revision: nextRevision,
          reviewerUserId: actor.sub,
          decisionNote: input.note?.trim().slice(0, 1000) || null,
          decidedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(householdOwnershipCases.id, row.id));

      await audit(
        tx,
        actor.tenantId,
        actor.sub,
        'household_ownership_case',
        row.id,
        input.decision === 'approve' ? 'approve_case' : 'decline_case',
        null,
        {
          kind: row.kind,
          householdOwnerId: row.householdOwnerId,
          proposedSuccessorId: row.proposedSuccessorId,
          affectedLearnerCount: row.affectedLearnerIds.length,
        },
      );

      return ok({
        id: row.id,
        kind: row.kind as 'transfer' | 'closure',
        status: nextStatus,
        revision: String(nextRevision),
        reviewerUserId: actor.sub,
      });
    },
    { userId: actor.sub },
  );
}
