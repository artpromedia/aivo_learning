import { readWorkspaceRecords, executeWorkspaceCommand } from './workspace-bindings';
import {
  executeAuthorityCommand,
  fetchAuthorityContexts,
  fetchOnboarding,
  fetchOwnershipState,
  fetchPersonalSettings,
  loadFamilyTeamScreen,
  resolveAuthorityReceipt,
} from './authority-transport';
import {
  mySchoolSeats,
  fetchSchoolTeam,
  projectSchoolTeam,
  changeSchoolTeam,
  schoolWorkSummary,
  readSchoolWork,
  saveSchoolWork,
} from './school-transport';
import type { SchoolSeat } from './school-transport';
import type { AccountData } from './accounts';
import type { LinkResult } from './invitations';
import type {
  Action,
  AdultRole,
  JourneyContext,
  JourneyPort,
  Outcome,
  Route,
  Snapshot,
  Source,
  Translate,
  Values,
} from './ui';
import type { ProgressEntry, RosterEntry } from './workspaces';

export interface AdultSession {
  principalId: string;
  role: AdultRole;
  displayName: string;
  emailVerified: boolean;
  tenantId?: string;
  schoolRoleOnly?: boolean;
  schoolMembershipId?: string;
}
export type HostAction =
  | 'auth.signIn'
  | 'auth.signUpFamily'
  | 'auth.signOut'
  | 'billing.open'
  | 'privacy.open'
  | 'workspace.openOriginal'
  | 'invitations.startSignIn'
  | 'invitations.startSignup'
  | 'invitations.switchAccount'
  | 'invitations.verifyEmail';
type CommandResult = { route?: Route; message?: string };
export interface JourneyBindings {
  /** Message resolver for the host's `adultJourneys` catalog namespace. Every
   * user-visible message this port produces goes through it, so the same port
   * serves localized web and mobile hosts. */
  t: Translate;
  getSession?: () => Promise<AdultSession | null>;
  listAccessibleLearners?: (signal?: AbortSignal) => Promise<unknown>;
  getEffectivePermissions?: (learnerId: string, signal?: AbortSignal) => Promise<unknown>;
  getHouseholdSummary?: (signal?: AbortSignal) => Promise<unknown>;
  getParentActivityFeed?: (parentId: string, signal?: AbortSignal) => Promise<unknown>;
  listTeacherRoster?: (signal?: AbortSignal) => Promise<unknown>;
  /** `id` names one invitation; the listing is bounded, so a lookup passes it. */
  listMyInvitations?: (options?: { status?: 'all'; id?: string }) => Promise<unknown>;
  resolveInvitationByToken?: (token: string) => Promise<unknown>;
  getGuardianRequestStatus?: (token: string, signal?: AbortSignal) => Promise<unknown>;
  createOperationId?: () => string;
  workspaceRequest?: (
    path: string,
    init: { method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'; body?: unknown; signal?: AbortSignal },
  ) => Promise<unknown>;
  /** A host-managed memory handle for this invitation only. Never pass tokens as route IDs/revisions. */
  getInvitationToken?: (route: Route) => string | undefined;
  /** This extension must call authenticated services. Never construct rights from UI fields.
   * Returning undefined leaves this route to the built-in adapters. An explicit denial is final.
   */
  loadAuthorizedSnapshot?: (
    route: Route,
    signal?: AbortSignal,
  ) => Promise<Outcome<Snapshot> | undefined>;
  hostAction?: (
    action: HostAction,
    route: Route,
    signal?: AbortSignal,
    context?: JourneyContext,
  ) => Promise<Outcome<CommandResult>>;
}
export const journeyDependencies = {
  context: 'source-bound-learner-context',
  roster: 'district-guardian-roster-confirmation',
  membership: 'verified-parent-profile-membership',
  ownership: 'reviewed-household-ownership',
  invitations: 'parent-authorized-invitation-lifecycle',
  contact: 'teacher-nongranting-contact-request',
  recipient: 'recipient-bound-invitation-resolution',
  dueWork: 'authorized-workspace-records',
  settings: 'account-scoped-settings',
  personal: 'authenticated-account-session',
  host: 'platform-account-navigation',
  source: 'verified-invitation-workspace-source',
} as const;

function ok<T>(value: T): Outcome<T> {
  return { ok: true, value };
}
function missing<T>(t: Translate, dependency: string, message?: string): Outcome<T> {
  return { ok: false, reason: 'unavailable', dependency, message: message ?? t('transport.cannotSupply') };
}
function deny<T>(t: Translate): Outcome<T> {
  return { ok: false, reason: 'denied', message: t('transport.cannotOpen') };
}
function conflict<T>(t: Translate): Outcome<T> {
  return {
    ok: false,
    reason: 'conflict',
    message: t('transport.recordChanged'),
  };
}
function signedOut<T>(t: Translate): Outcome<T> {
  return { ok: false, reason: 'signedOut', message: t('transport.signInToCheck') };
}
function mappedError<T>(t: Translate, cause: unknown): Outcome<T> {
  const status = object(cause)?.status;
  if (status === 401) return signedOut(t);
  if (status === 403 || status === 404) return deny(t);
  if (status === 409) return conflict(t);
  if (status === 410) return { ok: false, reason: 'expired', message: t('transport.linkExpired') };
  return missing(
    t,
    'authenticated-service-read',
    t('transport.couldNotConfirm'),
  );
}
type Json = Record<string, unknown>;
function object(value: unknown): Json | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Json)
    : undefined;
}
function valueText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value : undefined;
}
function list(value: unknown): Json[] | undefined {
  if (!Array.isArray(value) || value.some((v) => !object(v))) return undefined;
  return value as Json[];
}
function sameSession(a: AdultSession | null, b: AdultSession | null): boolean {
  return a === null
    ? b === null
    : b !== null &&
        a.principalId === b.principalId &&
        a.role === b.role &&
        a.emailVerified === b.emailVerified &&
        a.tenantId === b.tenantId &&
        a.schoolRoleOnly === b.schoolRoleOnly &&
        a.schoolMembershipId === b.schoolMembershipId;
}
function accountContext(s: AdultSession): JourneyContext {
  return {
    principalId: s.principalId,
    role: s.role,
    displayName: s.displayName,
    householdOwner: false,
    verifiedParent: false,
    permissions: [],
  };
}
type ContextItem = NonNullable<AccountData['contexts']>[number];
type Scope = {
  item: ContextItem;
  permissions: string[];
  grants: string[];
  verifiedParent?: boolean;
  household?: AccountData['household'];
  progress?: ProgressEntry[];
  schoolSeats?: SchoolSeat[];
};
const roles = new Set(['parent', 'second', 'caregiver', 'therapist', 'teacher']);
const permissions: Readonly<Record<string, string>> = {
  'caregiver.progress.view': 'Progress',
  'caregiver.assignments.view': 'Shared assignments',
  'caregiver.goals.view': 'Shared goals',
  'caregiver.schedule.view': 'Session schedule',
  'therapist.progress.view': 'Progress',
  'therapist.goals.view': 'Shared goals',
  'therapist.assignments.view': 'Shared assignments',
  'therapist.schedule.view': 'Session schedule',
};
function currentGrant(row: Json, session: AdultSession, learnerId: string): boolean {
  if (
    row.userId !== session.principalId ||
    row.learnerId !== learnerId ||
    row.status !== 'ACCEPTED' ||
    !valueText(row.id)
  )
    return false;
  if (row.expiresAt != null && !(Date.parse(String(row.expiresAt)) > Date.now())) return false;
  return row.effectiveAt == null || Date.parse(String(row.effectiveAt)) <= Date.now();
}
/** Issuer provenance ('parent_invited') does not disclose whether a parent manages a family or a district profile. */
function explicitDistrictGrant(row: Json, role: AdultRole): boolean {
  return (
    ((role === 'therapist' && row.relationship === 'district_therapist') ||
      (role === 'teacher' && row.relationship === 'district_teacher')) &&
    (row.invitationSource === 'district' || row.invitationSource === 'sso_rostered')
  );
}
async function currentScopes(
  b: JourneyBindings,
  session: AdultSession,
  route: Route,
  signal?: AbortSignal,
): Promise<Outcome<{ scopes: Scope[]; roster?: RosterEntry[]; ambiguous: boolean }>> {
  const t = b.t;
  const scopes: Scope[] = [],
    roster: RosterEntry[] = [];
  let available = false,
    ambiguous = false;
  function obtain(learnerId: string, source: Source, learnerName: string, relationship: string) {
    let scope = scopes.find((s) => s.item.learnerId === learnerId && s.item.source === source);
    if (!scope) {
      scope = {
        item: {
          learnerId,
          source,
          learnerName,
          sourceName: source === 'district' ? t('transport.districtWorkspace') : t('transport.familyWorkspace'),
          relationship,
          active: true,
        },
        permissions: [],
        grants: [],
      };
      scopes.push(scope);
    }
    return scope;
  }
  if (b.workspaceRequest && !session.schoolRoleOnly && session.emailVerified) {
    const authContexts = await fetchAuthorityContexts(b.workspaceRequest, t, session.principalId, signal);
    if (authContexts) {
      available = true;
      for (const row of authContexts.contexts) {
        if (!row.active) continue;
        if (route.learnerId && row.learnerId !== route.learnerId) continue;
        const current = obtain(row.learnerId, row.source, row.learnerName, row.relationship);
        current.item.sourceName = row.sourceName;
        if (row.verifiedParent) current.verifiedParent = true;
        for (const perm of row.permissions) {
          if (!current.permissions.includes(perm)) current.permissions.push(perm);
        }
      }
    }
  }
  if (b.workspaceRequest && ['teacher', 'therapist', 'caregiver'].includes(session.role)) {
    // A separately installed or unavailable school module must not take down
    // established family/classroom reads. A school-only session has no fallback.
    let mine: Outcome<SchoolSeat[]>;
    try {
      mine = await mySchoolSeats(b.workspaceRequest, t, session, signal);
    } catch (cause) {
      mine = mappedError(t, cause);
    }
    if (mine.ok) {
      available = true;
      for (const seat of mine.value) {
        if (session.schoolMembershipId && session.schoolMembershipId !== seat.id) continue;
        const current = obtain(seat.learnerId, 'district', seat.learnerName, seat.roleLabel);
        current.schoolSeats = [...(current.schoolSeats || []), seat];
        for (const perm of seat.permissions.filter(
          (p) => p === 'School support work' || p === 'School support notes',
        ))
          if (!current.permissions.includes(perm)) current.permissions.push(perm);
      }
    } else if (session.schoolRoleOnly) return mine;
  }
  if (session.schoolRoleOnly)
    return available ? ok({ scopes, ambiguous: false }) : missing(t, 'school-support-service');
  if (session.role === 'parent' && session.emailVerified && b.getParentActivityFeed) {
    const feed = object(await b.getParentActivityFeed(session.principalId, signal)),
      children = list(feed?.learners);
    if (!children) return missing(t, journeyDependencies.context);
    available = true;
    const owners = children.filter(
      (c) =>
        c.relationship === 'owner' &&
        valueText(c.id) &&
        valueText(c.name) &&
        (!route.learnerId || c.id === route.learnerId),
    );
    if (children.some((c) => c.relationship === 'co_parent') || owners.length) ambiguous = true;
    // This particular service lazily ensures an account for its signed-in owner.
    // Never call it to discover a stranger's, an invitee's, or a new guardian's identity.
    if (owners.length && b.getHouseholdSummary) {
      const summary = object(await b.getHouseholdSummary(signal)),
        subscriptions = list(summary?.subscriptions);
      if (!valueText(summary?.householdId) || !subscriptions)
        return missing(t, journeyDependencies.ownership);
      for (const owner of owners) {
        const rows = subscriptions.filter(
          (r) =>
            r.learnerId === owner.id && ['active', 'trialing', 'past_due'].includes(String(r.status)),
        );
        const family = rows.some(
          (r) =>
            r.fundingSource === 'consumer' &&
            ['aivo:household', 'apple', 'google'].includes(String(r.providerOwnership)),
        );
        const district = rows.some(
          (r) =>
            ['district', 'school'].includes(String(r.fundingSource)) &&
            r.providerOwnership === 'sponsor:' + r.fundingSource,
        );
        if (family === district) continue;
        const source = family ? 'family' : 'district',
          s = obtain(String(owner.id), source, String(owner.name), t('transport.relationships.parentOfRecord'));
        s.permissions = ['Progress'];
        s.household = family
          ? {
              kind: 'owner',
              label: t('transport.household.familySubscription'),
              description: t('transport.household.familySubscriptionDescription'),
              canManage:
                summary?.status === 'active' &&
                rows.some(
                  (r) => r.fundingSource === 'consumer' && r.providerOwnership === 'aivo:household',
                ),
              canRequestOwnershipChange: false,
            }
          : {
              kind: 'sponsored',
              label: t('transport.household.schoolSponsorship'),
              description: t('transport.household.schoolSponsorshipDescription'),
              canManage: false,
              canRequestOwnershipChange: false,
            };
        // The source feed can return [] on a milestone-only read failure. Treat
        // that shape as unavailable; only render actual matching observations.
        const events = list(feed?.activities)?.filter(
          (r) => r.learnerId === owner.id && valueText(r.id) && valueText(r.title),
        );
        if (events?.length)
          s.progress = events.map((r) => ({
            id: String(r.id),
            learnerId: String(owner.id),
            source,
            title: String(r.title),
            observation: valueText(r.description) || String(r.title),
            ...(valueText(r.createdAt) ? { dateLabel: String(r.createdAt) } : {}),
          }));
      }
    }
  }
  if (session.role === 'teacher' && b.listTeacherRoster) {
    const rows = list(await b.listTeacherRoster(signal));
    if (!rows) return missing(t, journeyDependencies.context);
    available = true;
    for (const r of rows) {
      const id = valueText(r.learnerId),
        name = valueText(r.learnerName);
      if (!id || !name || !['classroom', 'parent_invite', 'both'].includes(String(r.source)))
        return missing(t, journeyDependencies.context);
      if (r.source === 'classroom' || r.source === 'both') {
        const s = obtain(id, 'district', name, t('transport.relationships.classroomTeacher'));
        if (!s.permissions.includes('Roster')) s.permissions.push('Roster');
        roster.push({
          learnerId: id,
          learnerName: name,
          source: 'district',
          sourceName: t('transport.districtWorkspace'),
          ...(valueText(r.classroomId) ? { classId: String(r.classroomId) } : {}),
          ...(valueText(r.classroomName) ? { className: String(r.classroomName) } : {}),
        });
      }
      if (r.source === 'parent_invite' || r.source === 'both') ambiguous = true;
    }
  }
  if (
    b.listAccessibleLearners &&
    b.getEffectivePermissions &&
    ['teacher', 'therapist', 'caregiver', 'second'].includes(session.role)
  ) {
    const rows = list(object(await b.listAccessibleLearners(signal))?.learners);
    if (!rows) return missing(t, journeyDependencies.context);
    available = true;
    const ids = [
      ...new Set(
        rows
          .filter(
            (r) =>
              r.status === 'ACCEPTED' &&
              valueText(r.learnerId) &&
              (!route.learnerId || route.learnerId === r.learnerId),
          )
          .map((r) => String(r.learnerId)),
      ),
    ];
    const results = await Promise.all(ids.map((id) => b.getEffectivePermissions!(id, signal)));
    for (let i = 0; i < ids.length; i++) {
      const grants = list(object(results[i])?.grants);
      if (!grants) return missing(t, journeyDependencies.context);
      for (const r of grants.filter((r) => currentGrant(r, session, ids[i]))) {
        if (!explicitDistrictGrant(r, session.role)) {
          ambiguous = true;
          continue;
        }
        const existing = scopes.find((s) => s.item.source === 'district' && s.item.learnerId === ids[i]);
        const s =
          existing ||
          obtain(
            ids[i],
            'district',
            t('transport.learnerFallback', { id: ids[i] }),
            session.role === 'therapist' ? t('transport.relationships.districtTherapist') : t('transport.relationships.districtTeacher'),
          );
        s.grants.push(String(r.id));
        for (const p of Array.isArray(r.permissions) ? r.permissions : []) {
          const label =
            typeof p === 'string' && p.startsWith(session.role + '.') ? permissions[p] : undefined;
          if (label && !s.permissions.includes(label)) s.permissions.push(label);
        }
      }
    }
  }
  if (!available) return missing(t, journeyDependencies.context);
  // The generic grant listing does not enumerate a direct parent, classroom-only
  // teacher, or independent clinical caseload comprehensively.
  if (!scopes.length && (!b.listTeacherRoster || session.role !== 'teacher')) ambiguous = true;
  return ok({
    scopes,
    ...(session.role === 'teacher' && b.listTeacherRoster ? { roster } : {}),
    ambiguous,
  });
}
function projectedHome(role: AdultRole, source: Source): Route['screen'] {
  return role === 'parent'
    ? source === 'family'
      ? 'P1'
      : 'P2'
    : ({ second: 'P2', teacher: 'T1', therapist: 'TH1', caregiver: 'C1' } as const)[role];
}
const emailEntry = new Set<Route['screen']>(['INV3', 'INV4', 'INV5', 'INV6']);
function linkResult(row: Json): LinkResult {
  if (row.status === 'PENDING') {
    if (row.matchedBy === 'consumed_token') return 'missing';
    if (row.expiresAt != null && !(Date.parse(String(row.expiresAt)) > Date.now())) return 'expired';
    return 'active';
  }
  if (row.status === 'ACCEPTED') return 'consumed';
  if (row.status === 'EXPIRED') return 'expired';
  if (row.status === 'DECLINED') return 'declined';
  if (row.status === 'CANCELLED' || row.status === 'REVOKED') return 'withdrawn';
  return 'missing';
}
// Actual service IDs are UUIDs. Non-UUID handles must be privately bound to
// exactly one token by the host. A valid token for another of the caller's
// invitations cannot change the addressed record on a UUID entry route.
function mismatchedRecord(handle: string, actual: string): boolean {
  return (
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(handle) &&
    handle.toLowerCase() !== actual.toLowerCase()
  );
}
function guardianReceipt(
  t: Translate,
  raw: unknown,
  route: Route,
  s: AdultSession,
  handle: string,
): Outcome<Snapshot> {
  const row = object(raw);
  if (
    !row ||
    !valueText(row.requestId) ||
    mismatchedRecord(handle, String(row.requestId)) ||
    !valueText(row.revision) ||
    row.recipientVerified !== true ||
    row.roster !== 'unavailable' ||
    route.learnerId ||
    route.source
  )
    return deny(t);
  if (route.revision && route.revision !== 'entry' && row.revision !== route.revision) return conflict(t);
  const statuses: Record<string, LinkResult> = {
    pending: 'active',
    withdrawn: 'withdrawn',
    declined: 'declined',
    expired: 'expired',
    consumed: 'consumed',
  };
  const link = statuses[String(row.requestStatus)];
  if (!link) return deny(t);
  const ref = { recordId: handle, revision: String(row.revision) },
    context = accountContext(s);
  if (route.screen === 'INV3') return ok({ context, invitations: { kind: 'notice', ...ref, link } });
  if (route.screen === 'INV4')
    return ok({
      context,
      invitations: {
        kind: 'identity',
        ...ref,
        link,
        session: 'verified-for-invitation',
        roleConflict: false,
        allowSignup: false,
      },
    });
  if (route.screen === 'INV5')
    return ok({
      context,
      invitations: {
        kind: 'review',
        ...ref,
        link,
        flow: 'teacher-guardian',
        session: 'verified-for-invitation',
        roster: 'unavailable',
        parentDecision: null,
        sameRosterGuardian: false,
        verifiedRecipientId: s.principalId,
      },
    });
  return ok({
    context,
    invitations: { kind: 'result', ...ref, result: link === 'active' ? 'current-offer' : link },
  });
}
async function loadReceipt(
  b: JourneyBindings,
  route: Route,
  s: AdultSession | null,
  signal?: AbortSignal,
): Promise<Outcome<Snapshot>> {
  const t = b.t;
  const context = s ? accountContext(s) : null;
  const handle = valueText(route.recordId);
  if (!handle)
    return missing(t, journeyDependencies.recipient, t('transport.openOriginalInvitation'));
  const remembered = b.getInvitationToken?.(route);
  if (remembered && remembered === handle) return deny(t);
  const neutral = { recordId: handle, revision: route.revision || 'entry' };
  if (!s || !s.emailVerified) {
    if (route.screen === 'INV3')
      return ok({ context, invitations: { ...neutral, kind: 'notice', link: 'active' } });
    if (route.screen === 'INV4')
      return ok({
        context,
        invitations: {
          ...neutral,
          kind: 'identity',
          session: s ? 'email-unverified' : 'signed-out',
          roleConflict: false,
          allowSignup: false,
        },
      });
    return signedOut(t);
  }
  if (b.workspaceRequest && context) {
    const authority = await resolveAuthorityReceipt(
      b.workspaceRequest,
      t,
      route,
      context,
      handle,
      remembered,
      signal,
    );
    if (authority) return authority;
  }
  let invitation: Json | undefined, linked: Json | undefined;
  if (remembered && (b.resolveInvitationByToken || b.getGuardianRequestStatus)) {
    let found: Json | undefined;
    if (b.resolveInvitationByToken) {
      try {
        found = object(await b.resolveInvitationByToken(remembered));
      } catch (cause) {
        if (object(cause)?.status !== 404) throw cause;
      }
    }
    invitation = object(found?.invitation);
    linked = object(found?.grant);
    if (!invitation && b.getGuardianRequestStatus)
      return guardianReceipt(t, await b.getGuardianRequestStatus(remembered, signal), route, s, handle);
    if (invitation && !['token', 'consumed_token'].includes(String(invitation.matchedBy))) return deny(t);
  } else if (!remembered && b.listMyInvitations) {
    // By id: the recipient's history is bounded to its newest rows, and the
    // record a link names can be older than that.
    const rows = list(object(await b.listMyInvitations({ status: 'all', id: handle }))?.invitations);
    if (!rows) return missing(t, journeyDependencies.recipient);
    invitation = rows.find((r) => r.id === handle);
  } else return missing(t, journeyDependencies.recipient);
  if (!invitation) return deny(t);
  const version = valueText(invitation.publicRef),
    actualId = valueText(invitation.id),
    lid = valueText(invitation.learnerId);
  if (!version || !actualId || !lid) return missing(t, journeyDependencies.recipient);
  if (mismatchedRecord(handle, actualId)) return deny(t);
  if (route.learnerId && route.learnerId !== lid) return deny(t);
  if (route.revision && route.revision !== 'entry' && route.revision !== version) return conflict(t);
  const ref = { recordId: handle, revision: version },
    link = linkResult(invitation);
  if (route.screen === 'INV3') return ok({ context, invitations: { kind: 'notice', ...ref, link } });
  if (route.screen === 'INV4')
    return ok({
      context,
      invitations: {
        kind: 'identity',
        ...ref,
        link,
        session: 'verified-for-invitation',
        roleConflict: false,
        allowSignup: false,
      },
    });
  if (link !== 'active') {
    if (
      route.screen === 'INV6' &&
      link === 'consumed' &&
      linked &&
      linked.status === 'ACCEPTED' &&
      linked.id === invitation.grantId &&
      linked.learnerId === lid &&
      linked.relationship === invitation.relationship &&
      b.getEffectivePermissions
    ) {
      const effective = list(object(await b.getEffectivePermissions(lid, signal))?.grants);
      const live = effective?.find(
        (r) => r.id === linked.id && r.relationship === linked.relationship && currentGrant(r, s, lid),
      );
      if (
        live &&
        explicitDistrictGrant(live, s.role) &&
        (!route.source || route.source === 'district')
      ) {
        const subject = {
          learnerId: lid,
          learnerName: t('transport.learnerFallback', { id: lid }),
          source: 'district' as const,
          sourceLabel: t('transport.districtWorkspace'),
        };
        return ok({
          context,
          invitations: {
            kind: 'result',
            ...ref,
            result: 'active-membership',
            active: {
              principalId: s.principalId,
              subject,
              role: s.role,
              membershipId: String(live.id),
              verifiedParent: false,
            },
          },
        });
      }
      if (effective && !live)
        return ok({ context, invitations: { kind: 'result', ...ref, result: 'no-active-membership' } });
    }
    if (route.screen === 'INV5') {
      const flow =
        invitation.relationship === 'caregiver'
          ? 'parent-caregiver'
          : String(invitation.relationship).includes('therapist')
            ? 'parent-therapist'
            : String(invitation.relationship).includes('teacher')
              ? 'parent-teacher'
              : invitation.relationship === 'guardian'
                ? 'parent-second'
                : undefined;
      if (!flow) return deny(t);
      return ok({
        context,
        invitations: {
          kind: 'review',
          ...ref,
          flow,
          link,
          session: 'verified-for-invitation',
          roster: null,
          parentDecision: null,
          sameRosterGuardian: false,
        },
      });
    }
    return ok({ context, invitations: { kind: 'result', ...ref, result: link } });
  }
  if (route.screen === 'INV6')
    return ok({ context, invitations: { kind: 'result', ...ref, result: 'current-offer' } });
  // The wire identifies the recipient but has neither an authoritative workspace
  // sponsorship label nor fresh verification of the issuing parent's authority.
  return missing(
    t,
    journeyDependencies.source,
    t('transport.sourceVerificationNeeded'),
  );
}
function dependencyFor(name: string): string {
  if (name === 'invitations.confirmGuardian') return journeyDependencies.roster;
  if (name.includes('wnership') || name === 'invitations.requestOwnerReview')
    return journeyDependencies.ownership;
  if (
    name.includes('Membership') ||
    name.includes('ParentAuthority') ||
    name.includes('ParentProof') ||
    name === 'invitations.confirmStop'
  )
    return journeyDependencies.membership;
  if (
    name.includes('Guardian') ||
    (name.includes('Request') &&
      name.startsWith('invitations.') &&
      name !== 'invitations.requestReplacement')
  )
    return journeyDependencies.contact;
  if (name.startsWith('invitations.')) return journeyDependencies.invitations;
  if (
    name.startsWith('accounts.') ||
    name.startsWith('settings.') ||
    name.startsWith('family.') ||
    name.startsWith('onboarding.')
  )
    return journeyDependencies.settings;
  return journeyDependencies.dueWork;
}
const hostCommands = new Set<HostAction>([
  'auth.signIn',
  'auth.signUpFamily',
  'auth.signOut',
  'billing.open',
  'privacy.open',
  'workspace.openOriginal',
  'invitations.startSignIn',
  'invitations.startSignup',
  'invitations.switchAccount',
  'invitations.verifyEmail',
]);
const workScreens = new Set<Route['screen']>([
  'P1',
  'P2',
  'T1',
  'T2',
  'TH1',
  'TH2',
  'C1',
  'W1',
  'W2',
  'M1',
  'N1',
]);
function matchProjection(p: Snapshot, s: AdultSession | null, r: Route): boolean {
  if (!p.context) return !s && (r.screen === 'A1' || emailEntry.has(r.screen));
  const c = p.context;
  return (
    !!s &&
    !!valueText(c.principalId) &&
    c.principalId === s.principalId &&
    c.role === s.role &&
    (!r.learnerId || r.learnerId === c.learnerId) &&
    (!r.source || r.source === c.source) &&
    (!c.verifiedParent || ((s.role === 'parent' || s.role === 'second') && s.emailVerified))
  );
}
export function createJourneyPort(b: JourneyBindings): JourneyPort {
  const t = b.t;
  const pendingNotes = new Map<string, { body: string; operationId: string }>();
  async function readSession(): Promise<AdultSession | null> {
    const s = await b.getSession?.();
    if (!s) return null;
    if (
      !valueText(s.principalId) ||
      !roles.has(s.role) ||
      !valueText(s.displayName) ||
      typeof s.emailVerified !== 'boolean'
    )
      throw new Error('Session shape');
    return s;
  }
  async function read(
    route: Route,
    s: AdultSession | null,
    signal?: AbortSignal,
  ): Promise<Outcome<Snapshot>> {
    if (b.loadAuthorizedSnapshot && !s?.schoolRoleOnly) {
      const host = await b.loadAuthorizedSnapshot(route, signal);
      if (host) {
        if (!host.ok) return host;
        return matchProjection(host.value, s, route) ? host : deny(t);
      }
    }
    const schoolItem =
      route.screen === 'ST1' ||
      ['school-support', 'remove-school-support'].includes(route.subview || '');
    if (emailEntry.has(route.screen) && !schoolItem) return loadReceipt(b, route, s, signal);
    if (route.screen === 'A1') return ok({ context: s ? accountContext(s) : null });
    if (!s) return signedOut(t);
    const context = accountContext(s);
    if (route.screen === 'S1' && !route.learnerId && !route.source) {
      if (b.workspaceRequest && !s.schoolRoleOnly) {
        const [personalSettings, ownership] = await Promise.all([
          fetchPersonalSettings(b.workspaceRequest, signal),
          fetchOwnershipState(b.workspaceRequest, signal),
        ]);
        const account: AccountData = {
          ...(personalSettings ? { personalSettings } : {}),
          ...(ownership?.requests.length ? { ownershipRequests: ownership.requests } : {}),
          ...(ownership?.canRequestOwnershipChange
            ? {
                household: {
                  kind: 'owner',
                  label: t('transport.household.familyHousehold'),
                  description: t('transport.household.reviewOwnershipOptions'),
                  canManage: false,
                  canRequestOwnershipChange: true,
                  successors: ownership.successors,
                },
              }
            : {}),
        };
        if (ownership?.canRequestOwnershipChange) context.householdOwner = true;
        return ok({ context, ...(Object.keys(account).length ? { account } : {}) });
      }
      return ok({ context });
    }
    if (route.screen === 'A2') {
      if (b.workspaceRequest && !s.schoolRoleOnly) {
        const onboarding = await fetchOnboarding(b.workspaceRequest, signal);
        if (onboarding) return ok({ context, account: { onboarding } });
      }
      return missing(t, 'verified-family-onboarding');
    }
    if (
      ['TM1', 'AC2', 'INV1', 'INV2'].includes(route.screen) &&
      !b.workspaceRequest &&
      !(
        s.role === 'teacher' &&
        !s.schoolRoleOnly &&
        route.source === 'district' &&
        (route.screen === 'TM1' || schoolItem)
      )
    )
      return missing(t, journeyDependencies.membership);
    if (route.screen === 'AC3') {
      if (b.workspaceRequest && !s.schoolRoleOnly && s.emailVerified) {
        const ctxs = await fetchAuthorityContexts(b.workspaceRequest, t, s.principalId, signal);
        if (ctxs) {
          return ok({ context, account: { ended: { retainedMessageHistory: ctxs.retainedMessageHistory } } });
        }
      }
      return missing(t, 'account-scoped-ended-relationship');
    }
    if (route.screen === 'SYS1') return ok({ context });
    const access = await currentScopes(b, s, route, signal);
    if (!access.ok) return access;
    const { scopes, roster, ambiguous } = access.value;
    const account: AccountData = { contexts: scopes.map((x) => x.item) };
    if (route.screen === 'AC1' && !scopes.length && ambiguous)
      return missing(
        t,
        journeyDependencies.context,
        t('transport.cannotVerifySources'),
      );
    if (route.screen === 'AC1') return ok({ context, account });
    if (Boolean(route.learnerId) !== Boolean(route.source)) return deny(t);
    const current = route.learnerId
      ? scopes.find((x) => x.item.learnerId === route.learnerId && x.item.source === route.source)
      : scopes.length === 1
        ? scopes[0]
        : undefined;
    if (!current) return ambiguous ? missing(t, journeyDependencies.context) : deny(t);
    Object.assign(context, {
      learnerId: current.item.learnerId,
      learnerName: current.item.learnerName,
      source: current.item.source,
      sourceName: current.item.sourceName,
      permissions: current.permissions,
      verifiedParent: current.verifiedParent === true && s.emailVerified,
      householdOwner: current.household?.kind === 'owner',
    });
    if (current.household) account.household = current.household;
    if ((route.screen === 'B1' || route.screen === 'S1') && b.workspaceRequest && !s.schoolRoleOnly) {
      const [personalSettings, ownership] = await Promise.all([
        route.screen === 'S1' ? fetchPersonalSettings(b.workspaceRequest, signal) : Promise.resolve(null),
        current.item.source === 'family' && (context.householdOwner || context.verifiedParent)
          ? fetchOwnershipState(b.workspaceRequest, signal)
          : Promise.resolve(null),
      ]);
      if (personalSettings) account.personalSettings = personalSettings;
      if (ownership) {
        if (ownership.requests.length) account.ownershipRequests = ownership.requests;
        if (ownership.canRequestOwnershipChange) {
          context.householdOwner = true;
          account.household = account.household
            ? {
                ...account.household,
                canRequestOwnershipChange: true,
                successors: ownership.successors,
              }
            : {
                kind: 'owner',
                label: t('transport.household.familyHousehold'),
                description: t('transport.household.learnerBelongs'),
                canManage: false,
                canRequestOwnershipChange: true,
                successors: ownership.successors,
              };
        }
      }
      if (route.screen === 'S1') {
        account.profile = {
          mayStopOwnAccess: !context.verifiedParent,
          mayReviewPrivacy: context.verifiedParent === true,
        };
      }
    }
    if (route.screen === 'B1')
      return account.household ? ok({ context, account }) : missing(t, journeyDependencies.ownership);
    if (route.screen === 'S1') return ok({ context, account });
    const bound = { ...route, learnerId: current.item.learnerId, source: current.item.source };
    if (
      b.workspaceRequest &&
      !s.schoolRoleOnly &&
      s.role === 'teacher' &&
      current.item.source === 'district' &&
      current.permissions.includes('Roster') &&
      (route.screen === 'TM1' || schoolItem || route.screen === 'T1' || route.screen === 'T2')
    ) {
      const isTeam = route.screen === 'TM1' || schoolItem;
      try {
        const team = await fetchSchoolTeam(b.workspaceRequest, t, context, signal);
        if (team.ok) {
          context.permissions = [...context.permissions, 'School support team'];
          if (isTeam) {
            const d = projectSchoolTeam(t, bound, context, team.value);
            return d.ok ? ok({ context, account, invitations: d.value }) : d;
          }
        } else if (isTeam) return team;
      } catch (cause) {
        if (isTeam) return mappedError(t, cause);
      }
    }
    if (
      b.workspaceRequest &&
      !s.schoolRoleOnly &&
      !schoolItem &&
      ['TM1', 'AC2', 'INV1', 'INV2'].includes(route.screen)
    ) {
      if (
        route.screen === 'INV1' &&
        s.role === 'teacher' &&
        current.item.source === 'district' &&
        current.permissions.includes('Roster')
      ) {
        return ok({
          context,
          account,
          invitations: {
            kind: 'compose',
            principalId: context.principalId,
            subject: {
              learnerId: current.item.learnerId,
              learnerName: current.item.learnerName,
              source: 'district',
              sourceLabel: current.item.sourceName,
            },
            teacherRosterRequestAllowed: true,
            offers: [{ flow: 'teacher-guardian', scopes: [], durations: [] }],
            operationId: globalThis.crypto?.randomUUID?.() || 'op-guardian',
          },
        });
      }
      const teamView = await loadFamilyTeamScreen(b.workspaceRequest, t, bound, context, signal);
      if (teamView) return teamView.ok ? ok({ context, account, invitations: teamView.value }) : teamView;
      return missing(t, journeyDependencies.membership);
    }
    if (schoolItem || route.screen === 'TM1') return missing(t, 'school-support-service');
    if (workScreens.has(route.screen)) {
      const seats = current.schoolSeats || [];
      const selectedSeat =
        route.subview === 'school-support-work' ? seats.find((x) => x.id === route.recordId) : seats[0];
      const work = {
        principalId: s.principalId,
        role: s.role,
        learnerId: current.item.learnerId,
        source: current.item.source,
        ...(current.progress ? { progress: current.progress } : {}),
        ...(roster && current.item.source === 'district' ? { roster } : {}),
        ...(selectedSeat ? { schoolSupport: schoolWorkSummary(selectedSeat) } : {}),
      };
      if (route.subview === 'school-support-work') {
        if (!selectedSeat || !b.workspaceRequest) return deny(t);
        const rows = await readSchoolWork(b.workspaceRequest, t, bound, context, selectedSeat, signal);
        return rows.ok ? ok({ context, account, work: { ...work, ...rows.value } }) : rows;
      }
      const assignmentOnly =
        seats.length > 0 &&
        context.permissions.every((p) => p === 'School support work' || p === 'School support notes');
      if (s.schoolRoleOnly || assignmentOnly) {
        if (route.screen !== projectedHome(s.role, 'district') || route.subview) return deny(t);
        return ok({ context, account, work });
      }
      if (b.workspaceRequest) {
        const rows = await readWorkspaceRecords(b.workspaceRequest, t, bound, context, signal);
        if (!rows.ok) return rows;
        return ok({ context, account, work: { ...work, ...rows.value } });
      }
      return ok({ context, account, work });
    }
    return missing(t, journeyDependencies.dueWork);
  }
  async function load(route: Route, signal?: AbortSignal): Promise<Outcome<Snapshot>> {
    try {
      if (signal?.aborted) return conflict(t);
      const s = await readSession(),
        result = await read(route, s, signal);
      if (signal?.aborted || !sameSession(s, await readSession())) return conflict(t);
      return result;
    } catch (e) {
      return mappedError(t, e);
    }
  }
  async function execute(
    route: Route,
    action: Extract<Action, { kind: 'command' }>,
    values: Values,
    signal?: AbortSignal,
  ): Promise<Outcome<CommandResult>> {
    try {
      if (signal?.aborted) return conflict(t);
      if (action.name === 'context.select') {
        const { learnerId, source, relationship } = action.params || {};
        const fresh = await load({ screen: 'AC1' }, signal);
        if (!fresh.ok) return fresh;
        const x = fresh.value.account?.contexts?.find(
          (x) =>
            x.active &&
            x.learnerId === learnerId &&
            x.source === source &&
            x.relationship === relationship,
        );
        const c = fresh.value.context;
        if (!x || !c) return deny(t);
        return ok({
          route: { screen: projectedHome(c.role, x.source), learnerId: x.learnerId, source: x.source },
        });
      }
      if (action.name === 'invitations.lookupExisting') {
        if (
          !emailEntry.has(route.screen) ||
          !route.recordId ||
          action.params?.recordId !== route.recordId
        )
          return deny(t);
        const dest: Route = { ...route, screen: 'INV6' },
          state = await load(dest, signal);
        return state.ok ? ok({ route: dest }) : state;
      }
      const teamWrite = ['invitations.addSchoolSupport', 'invitations.removeSchoolSupport'].includes(
        action.name,
      );
      const noteWrite = action.name === 'schoolSupport.saveNote';
      const domainWrite = /^(teacher|therapist|caregiver|messages)\./.test(action.name);
      if (teamWrite || noteWrite || domainWrite) {
        if (!b.workspaceRequest)
          return missing(
            t,
            teamWrite || noteWrite ? 'school-support-service' : journeyDependencies.dueWork,
          );
        const s = await readSession();
        if (!s) return signedOut(t);
        const latest = await load(route, signal);
        if (!latest.ok) return latest;
        const c = latest.value.context;
        if (
          !c ||
          !c.learnerId ||
          c.principalId !== s.principalId ||
          c.role !== s.role ||
          c.learnerId !== route.learnerId ||
          c.source !== route.source ||
          signal?.aborted
        )
          return deny(t);
        if (!sameSession(s, await readSession())) return conflict(t);
        if (teamWrite)
          return s.schoolRoleOnly
            ? deny(t)
            : changeSchoolTeam(b.workspaceRequest, t, route, c, action, signal);
        if (noteWrite) {
          const mine = await mySchoolSeats(b.workspaceRequest, t, s, signal);
          if (!mine.ok) return mine;
          const seat = mine.value.find(
            (x) =>
              x.id === route.recordId &&
              (!s.schoolMembershipId || s.schoolMembershipId === x.id) &&
              x.learnerId === c.learnerId,
          );
          if (!seat) return deny(t);
          const key = JSON.stringify([c.principalId, seat.id, seat.revision]),
            body = values.body || '';
          let op = pendingNotes.get(key);
          if (!op || op.body !== body) {
            const uuid = b.createOperationId?.() || globalThis.crypto?.randomUUID?.();
            if (!uuid) return missing(t, 'secure-operation-reference');
            op = { body, operationId: uuid };
            pendingNotes.set(key, op);
          }
          const result = await saveSchoolWork(
            b.workspaceRequest,
            t,
            route,
            c,
            action,
            values,
            seat,
            op.operationId,
            signal,
          );
          if (result.ok) pendingNotes.delete(key);
          return result;
        }
        return s.schoolRoleOnly ||
          c.permissions.every((p) => p === 'School support work' || p === 'School support notes')
          ? deny(t)
          : executeWorkspaceCommand(b.workspaceRequest, t, route, c, action, values, signal);
      }
      if (!hostCommands.has(action.name as HostAction) && b.workspaceRequest) {
        const s = await readSession();
        if (!s) return signedOut(t);
        if (s.schoolRoleOnly) return deny(t);
        const res = await executeAuthorityCommand(
          b.workspaceRequest,
          t,
          route,
          action,
          values,
          b.getInvitationToken?.(route),
          signal,
        );
        if (!sameSession(s, await readSession())) return conflict(t);
        if (res) return res;
      }
      if (!hostCommands.has(action.name as HostAction)) return missing(t, dependencyFor(action.name));
      const name = action.name as HostAction;
      let handoffContext: JourneyContext | undefined;
      if (name === 'billing.open' || name === 'privacy.open' || name === 'workspace.openOriginal') {
        const x = await load(route, signal);
        if (!x.ok) return x;
        const { context: c, account } = x.value;
        if (
          !c ||
          !c.learnerId ||
          c.learnerId !== route.learnerId ||
          !c.source ||
          c.source !== route.source
        )
          return deny(t);
        if (
          name === 'billing.open' &&
          (route.screen !== 'B1' ||
            c.source !== 'family' ||
            !c.householdOwner ||
            account?.household?.kind !== 'owner' ||
            account.household.canManage !== true)
        )
          return deny(t);
        if (
          name === 'privacy.open' &&
          (route.screen !== 'S1' || account?.profile?.mayReviewPrivacy !== true)
        )
          return deny(t);
        if (
          name === 'workspace.openOriginal' &&
          (!workScreens.has(route.screen) ||
            c.permissions.every((p) => p === 'School support work' || p === 'School support notes'))
        )
          return deny(t);
        handoffContext = c;
      } else if (
        name.startsWith('invitations.') &&
        (!emailEntry.has(route.screen) || !route.recordId || action.params?.recordId !== route.recordId)
      )
        return deny(t);
      return b.hostAction
        ? await b.hostAction(name, route, signal, handoffContext)
        : missing(t, journeyDependencies.host);
    } catch (e) {
      return mappedError(t, e);
    }
  }
  return { load, execute };
}

/** Server adoption contract for a future authenticated SIS/district contact provider.
 * The caller supplies signed-in identity and current canonical revisions, the
 * provider supplies independently verified school data. Never accept either
 * object from learner, parent or teacher form fields or browser storage.
 * This comparator does not add anyone to a profile.
 */
export interface DistrictGuardianClaimSubject {
  tenantId: string;
  learnerId: string;
  principalId: string;
  verifiedEmail?: string;
  requestId: string;
  requestRevision: string;
  currentRosterRevision: string;
}
export interface VerifiedDistrictContact {
  tenantId: string;
  learnerId: string;
  requestId: string;
  requestRevision: string;
  rosterRevision: string;
  standing: 'verified' | 'pending' | 'withdrawn' | 'declined' | 'expired';
  principalId?: string;
  verifiedEmail?: string;
  issuedAt: string;
  validUntil: string;
}
export function checkDistrictGuardianContact(
  subject: DistrictGuardianClaimSubject,
  proof: VerifiedDistrictContact | undefined,
  now = Date.now(),
): Outcome<'match'> {
  // Server adoption contract: callers run without a UI catalog, so these
  // outcomes stay in English rather than going through Translate.
  const serverDeny = (): Outcome<'match'> => ({
    ok: false,
    reason: 'denied',
    message: 'This account cannot open the requested information.',
  });
  if (!proof)
    return {
      ok: false,
      reason: 'unavailable',
      dependency: journeyDependencies.roster,
      message: 'A current verified district guardian contact is required.',
    };
  const tuple = [
    subject.tenantId,
    subject.learnerId,
    subject.principalId,
    subject.requestId,
    subject.requestRevision,
    subject.currentRosterRevision,
  ];
  if (
    !tuple.every((x) => typeof x === 'string' && x.trim().length > 0) ||
    !Number.isFinite(now) ||
    proof.standing !== 'verified' ||
    proof.tenantId !== subject.tenantId ||
    proof.learnerId !== subject.learnerId ||
    proof.requestId !== subject.requestId ||
    proof.requestRevision !== subject.requestRevision ||
    proof.rosterRevision !== subject.currentRosterRevision
  )
    return serverDeny();
  const from = Date.parse(proof.issuedAt),
    until = Date.parse(proof.validUntil);
  if (!Number.isFinite(from) || !Number.isFinite(until) || from > now || until <= now) return serverDeny();
  if (proof.principalId) return proof.principalId === subject.principalId ? ok('match') : serverDeny();
  const verified = valueText(subject.verifiedEmail)?.trim().toLowerCase(),
    listed = valueText(proof.verifiedEmail)?.trim().toLowerCase();
  return verified && listed && listed === verified ? ok('match') : serverDeny();
}
