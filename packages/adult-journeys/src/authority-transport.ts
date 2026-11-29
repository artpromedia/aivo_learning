import type { AccountData } from './accounts';
import type { InvitationData, InvitationFlow, LinkResult } from './invitations';
import type { Action, AdultRole, JourneyContext, Outcome, Route, Snapshot, Source, Translate, Values } from './ui';
import type { WorkspaceRequest } from './workspace-bindings';

const base = '/api/bff/family/api/family/adult-journeys';
const enc = (value: string) => encodeURIComponent(value);
type Json = Record<string, unknown>;
type Command = Extract<Action, { kind: 'command' }>;
type CommandResult = { route?: Route; message?: string };

const ok = <T>(value: T): Outcome<T> => ({ ok: true, value });
const obj = (v: unknown): Json | undefined =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Json) : undefined;
const str = (v: unknown): string | undefined =>
  typeof v === 'string' && v.trim().length > 0 ? v : undefined;
const list = (v: unknown): Json[] | undefined =>
  Array.isArray(v) && v.every((item) => obj(item)) ? (v as Json[]) : undefined;

function mapError(t: Translate, cause: unknown, dependency: string): Outcome<never> {
  const status = obj(cause)?.status ?? obj(cause)?.statusCode;
  if (status === 401) return { ok: false, reason: 'signedOut', message: t('authority.signInToContinue') };
  if (status === 403 || status === 404) {
    return { ok: false, reason: 'denied', message: t('authority.cannotPerform') };
  }
  if (status === 409) {
    return {
      ok: false,
      reason: 'conflict',
      message: t('authority.recordChanged'),
    };
  }
  if (status === 400) {
    return { ok: false, reason: 'invalid', message: t('authority.reviewFields') };
  }
  return {
    ok: false,
    reason: 'unavailable',
    dependency,
    message: t('authority.couldNotComplete'),
  };
}

export interface AuthorityContextRow {
  membershipId: string;
  learnerId: string;
  learnerName: string;
  source: Source;
  sourceName: string;
  role: AdultRole;
  relationship: string;
  verifiedParent: boolean;
  permissions: string[];
  active: boolean;
  revision: string;
}

export interface AuthorityContextsResult {
  contexts: AuthorityContextRow[];
  hasEndedRelationships: boolean;
  retainedMessageHistory: boolean;
}

export async function fetchAuthorityContexts(
  req: WorkspaceRequest,
  t: Translate,
  principalId: string,
  signal?: AbortSignal,
): Promise<AuthorityContextsResult | null> {
  try {
    const raw = obj(await req(`${base}/contexts`, { method: 'GET', signal }));
    if (!raw || raw.principalId !== principalId) return null;
    const rows = list(raw.contexts);
    if (!rows) return null;
    const contexts: AuthorityContextRow[] = [];
    for (const r of rows) {
      const learnerId = str(r.learnerId),
        learnerName = str(r.learnerName),
        membershipId = str(r.membershipId),
        relationship = str(r.relationship),
        revision = str(r.revision);
      const source = r.source === 'family' || r.source === 'district' ? r.source : undefined;
      const role = ['parent', 'second', 'teacher', 'therapist', 'caregiver'].includes(String(r.role))
        ? (r.role as AdultRole)
        : undefined;
      if (!learnerId || !learnerName || !membershipId || !source || !role || !relationship || !revision) continue;
      contexts.push({
        membershipId,
        learnerId,
        learnerName,
        source,
        sourceName: str(r.sourceName) || (source === 'district' ? t('transport.districtWorkspace') : t('transport.familyWorkspace')),
        role,
        relationship,
        verifiedParent: r.verifiedParent === true,
        permissions: Array.isArray(r.permissions)
          ? r.permissions.filter((p): p is string => typeof p === 'string')
          : [],
        active: r.active === true,
        revision,
      });
    }
    return {
      contexts,
      hasEndedRelationships: raw.hasEndedRelationships === true,
      retainedMessageHistory: raw.retainedMessageHistory === true,
    };
  } catch {
    return null;
  }
}

export async function fetchOnboarding(
  req: WorkspaceRequest,
  signal?: AbortSignal,
): Promise<AccountData['onboarding'] | null> {
  try {
    const raw = obj(await req(`${base}/onboarding`, { method: 'GET', signal }));
    const state = raw?.state;
    if (!['new', 'verification-pending', 'correction-needed', 'ready'].includes(String(state))) return null;
    return {
      state: state as NonNullable<AccountData['onboarding']>['state'],
      ...(str(raw?.learnerName) ? { learnerName: str(raw?.learnerName) } : {}),
      ...(str(raw?.learnerId) ? { learnerId: str(raw?.learnerId) } : {}),
      ...(str(raw?.message) ? { message: str(raw?.message) } : {}),
    };
  } catch {
    return null;
  }
}

export async function fetchPersonalSettings(
  req: WorkspaceRequest,
  signal?: AbortSignal,
): Promise<AccountData['personalSettings'] | null> {
  try {
    const raw = obj(await req(`${base}/settings`, { method: 'GET', signal }));
    if (!raw || typeof raw.email !== 'boolean' || typeof raw.push !== 'boolean') return null;
    return { email: raw.email, push: raw.push, canUpdate: raw.canUpdate === true };
  } catch {
    return null;
  }
}

export async function fetchOwnershipState(
  req: WorkspaceRequest,
  signal?: AbortSignal,
): Promise<{
  canRequestOwnershipChange: boolean;
  successors: NonNullable<AccountData['household']>['successors'];
  requests: NonNullable<AccountData['ownershipRequests']>;
} | null> {
  try {
    const raw = obj(await req(`${base}/ownership`, { method: 'GET', signal }));
    if (!raw || typeof raw.canRequestOwnershipChange !== 'boolean') return null;
    const successors = (list(raw.successors) || [])
      .map((s) => {
        const id = str(s.id),
          label = str(s.label);
        return id && label
          ? { id, label, verifiedForAllLearners: s.verifiedForAllLearners === true }
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    const requests = (list(raw.requests) || [])
      .map((r) => {
        const id = str(r.id);
        const kind: 'transfer' | 'closure' | undefined =
          r.kind === 'transfer' ? 'transfer' : r.kind === 'closure' ? 'closure' : undefined;
        const status = ['pending', 'approved', 'declined', 'canceled'].includes(String(r.status))
          ? (r.status as 'pending' | 'approved' | 'declined' | 'canceled')
          : undefined;
        return id && kind && status ? { id, kind, status, canCancel: r.canCancel === true } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    return {
      canRequestOwnershipChange: raw.canRequestOwnershipChange,
      successors,
      requests,
    };
  } catch {
    return null;
  }
}

export async function loadFamilyTeamScreen(
  req: WorkspaceRequest,
  t: Translate,
  route: Route,
  context: JourneyContext,
  signal?: AbortSignal,
): Promise<Outcome<InvitationData> | null> {
  if (!context.learnerId || !context.source) return null;
  if (route.screen === 'INV2' && route.recordId) {
    try {
      const raw = obj(await req(`${base}/invitations/${enc(route.recordId)}`, { method: 'GET', signal }));
      if (!raw || raw.kind !== 'activity') return null;
      return ok(raw as unknown as InvitationData);
    } catch (cause) {
      const status = obj(cause)?.status ?? obj(cause)?.statusCode;
      if (status === 404) return null;
      return mapError(t, cause, 'parent-authorized-invitation-lifecycle');
    }
  }
  try {
    const raw = obj(
      await req(
        `${base}/learners/${enc(context.learnerId)}/team?source=${enc(context.source)}`,
        { method: 'GET', signal },
      ),
    );
    if (!raw || raw.principalId !== context.principalId || !obj(raw.subject)) return null;
    const subject = obj(raw.subject)!;
    const binding = {
      principalId: context.principalId,
      subject: {
        learnerId: String(subject.learnerId),
        learnerName: String(subject.learnerName),
        source: subject.source as Source,
        sourceLabel: String(subject.sourceLabel),
      },
    };
    const membersRaw = list(raw.members) || [];
    if (route.screen === 'AC2' && route.recordId) {
      const target = membersRaw.find((m) => m.recordId === route.recordId);
      if (!target) {
        return { ok: false, reason: 'denied', message: t('authority.membershipUnavailable') };
      }
      return ok({
        ...binding,
        kind: 'membership',
        recordId: String(target.recordId),
        revision: String(target.revision),
        memberPrincipalId: String(target.memberPrincipalId),
        memberLabel: String(target.label),
        roleLabel: String(target.relationshipLabel),
        originLabel: String(target.originLabel),
        kindOfRecord: 'profile',
        scopes: (list(target.scopes) || []).map((s) => ({
          id: String(s.id),
          label: String(s.label),
          selected: s.selected === true,
        })),
        durations: (list(target.durations) || []).map((d) => ({
          id: String(d.id),
          label: String(d.label),
        })),
        ...(str(target.duration) ? { duration: str(target.duration) } : {}),
        canChangeScope: target.canChangeScope === true,
        canRemove: target.canRemove === true,
        isVerifiedParent: target.isVerifiedParent === true,
        anotherVerifiedParentRemains: target.anotherVerifiedParentRemains === true,
        controlsOwnership: target.controlsOwnership === true,
        otherProfileSources: Array.isArray(target.otherProfileSources)
          ? target.otherProfileSources.filter((x): x is string => typeof x === 'string')
          : [],
      });
    }
    if (route.screen === 'INV1') {
      return ok({
        ...binding,
        kind: 'compose',
        teacherRosterRequestAllowed: raw.teacherRosterRequestAllowed === true,
        operationId: str(raw.operationId) || 'op',
        offers: (list(raw.offers) || []) as unknown as Extract<InvitationData, { kind: 'compose' }>['offers'],
      });
    }
    return ok({
      ...binding,
      kind: 'team',
      teacherRosterRequestAllowed: raw.teacherRosterRequestAllowed === true,
      members: membersRaw.map((m) => ({
        recordId: String(m.recordId),
        revision: String(m.revision),
        label: String(m.label),
        relationshipLabel: String(m.relationshipLabel),
        originLabel: String(m.originLabel),
        kind: 'profile' as const,
      })),
      invitations: (list(raw.invitations) || []).map((inv) => ({
        recordId: String(inv.recordId),
        revision: String(inv.revision),
        flow: inv.flow as InvitationFlow,
        recipientLabel: String(inv.recipientLabel),
        issuerId: String(inv.issuerId),
        status: inv.status as 'pending' | 'accepted' | 'declined' | 'withdrawn' | 'expired',
      })),
      removalRequests: (list(raw.removalRequests) || []).map((r) => ({
        recordId: String(r.recordId),
        revision: String(r.revision),
        personLabel: String(r.personLabel),
      })),
    });
  } catch (cause) {
    const status = obj(cause)?.status ?? obj(cause)?.statusCode;
    if (status === 404) return null;
    return mapError(t, cause, 'verified-parent-profile-membership');
  }
}

const invitationIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readAuthorityInvitation(
  req: WorkspaceRequest,
  coordinate: { token?: string; recordId?: string },
  signal?: AbortSignal,
) {
  const { token, recordId } = coordinate;
  return req(`${base}/invitations/resolve`, {
    method: 'POST', body: { ...(token ? { token } : {}), ...(recordId ? { recordId } : {}) }, signal,
  });
}

export type InvitationEntry =
  | { kind: 'workspace'; id: string; revision: string }
  | { kind: 'deferred'; code: string }
  | {
      kind: 'unavailable';
      reason: 'unresolved' | 'superseded' | 'consumed' | 'expired' | 'declined' | 'withdrawn';
      code?: string;
    };

/** Bind a private link to the signed-in recipient before mounting its workspace. */
export async function resolveAuthorityInvitationEntry(
  req: WorkspaceRequest,
  token: string,
  principalId: string,
  revision?: string,
  signal?: AbortSignal,
): Promise<InvitationEntry | null> {
  let receipt: Json | undefined;
  try {
    receipt = obj(await readAuthorityInvitation(req, { token }, signal));
  } catch (cause) {
    const status = obj(cause)?.status;
    if (status === 404) return null;
    if (status === 403) {
      const code = str(obj(cause)?.code);
      if (code === 'policy.denied_email_unverified') {
        return { kind: 'deferred', code };
      }
      return { kind: 'unavailable', reason: 'unresolved', ...(code ? { code } : {}) };
    }
    throw cause;
  }
  if (
    !receipt || !principalId || receipt.verifiedRecipientId !== principalId ||
    (receipt.kind !== 'family-invitation' && receipt.kind !== 'guardian-contact-request') ||
    typeof receipt.recordId !== 'string' || !invitationIdPattern.test(receipt.recordId) ||
    typeof receipt.revision !== 'string' || !/^[0-9]{1,10}$/.test(receipt.revision)
  ) return { kind: 'unavailable', reason: 'unresolved' };
  const { link } = receipt;
  if (link === 'consumed' || link === 'expired' || link === 'declined' || link === 'withdrawn') {
    return { kind: 'unavailable', reason: link };
  }
  if (link !== 'active') return { kind: 'unavailable', reason: 'unresolved' };
  if (revision && revision !== receipt.revision) return { kind: 'unavailable', reason: 'superseded' };
  return { kind: 'workspace', id: receipt.recordId, revision: receipt.revision };
}

export async function resolveAuthorityReceipt(
  req: WorkspaceRequest,
  t: Translate,
  route: Route,
  context: JourneyContext,
  handle: string,
  token: string | undefined,
  signal?: AbortSignal,
): Promise<Outcome<Snapshot> | null> {
  try {
    const recordId = invitationIdPattern.test(handle) ? handle : undefined;
    const raw = obj(await readAuthorityInvitation(req, { token, recordId }, signal));
    if (!raw || !str(raw.recordId) || !str(raw.revision)) return null;
    const actualRevision = String(raw.revision);
    if (route.revision && route.revision !== 'entry' && route.revision !== actualRevision) {
      return {
        ok: false,
        reason: 'conflict',
        message: t('authority.invitationChanged'),
      };
    }
    const ref = { recordId: String(raw.recordId), revision: actualRevision };
    const link = raw.link as LinkResult;
    const maskedAddress = str(raw.maskedAddress);

    if (route.screen === 'INV3') {
      return ok({ context, invitations: { kind: 'notice', ...ref, link, ...(maskedAddress ? { maskedAddress } : {}) } });
    }
    if (route.screen === 'INV4') {
      return ok({
        context,
        invitations: {
          kind: 'identity',
          ...ref,
          link,
          ...(maskedAddress ? { maskedAddress } : {}),
          session: 'verified-for-invitation',
          roleConflict: false,
          allowSignup: false,
        },
      });
    }
    if (route.screen === 'INV6') {
      const active = obj(raw.activeMembership);
      const subject = obj(raw.subject);
      if (link === 'consumed' && active && subject) {
        return ok({
          context,
          invitations: {
            kind: 'result',
            ...ref,
            result: 'active-membership',
            active: {
              principalId: String(active.principalId),
              role: active.role as AdultRole,
              membershipId: String(active.membershipId),
              verifiedParent: active.verifiedParent === true,
              subject: {
                learnerId: String(subject.learnerId),
                learnerName: String(subject.learnerName),
                source: subject.source as Source,
                sourceLabel: String(subject.sourceLabel),
              },
            },
          },
        });
      }
      return ok({
        context,
        invitations: {
          kind: 'result',
          ...ref,
          result: link === 'active' ? 'current-offer' : link === 'consumed' ? 'no-active-membership' : link,
          ...(maskedAddress ? { maskedAddress } : {}),
          replacementRequested: raw.replacementRequested === true,
        },
      });
    }
    // INV5 review
    const subject = obj(raw.subject);
    return ok({
      context,
      invitations: {
        kind: 'review',
        ...ref,
        flow: raw.flow as InvitationFlow,
        link,
        session: 'verified-for-invitation',
        roster:
          raw.kind === 'guardian-contact-request'
            ? (raw.roster as 'matching-verified-contact' | 'no-match' | 'correction-pending' | 'unavailable')
            : null,
        parentDecision:
          raw.kind === 'guardian-contact-request'
            ? (raw.parentDecision as
                | 'first-parent'
                | 'returning-parent'
                | 'awaiting-current-parent'
                | 'offered-by-current-parent'
                | 'declined-by-current-parent'
                | null)
            : null,
        sameRosterGuardian: raw.sameRosterGuardian === true,
        verifiedRecipientId: context.principalId,
        ...(subject
          ? {
              subject: {
                learnerId: String(subject.learnerId),
                learnerName: String(subject.learnerName),
                source: subject.source as Source,
                sourceLabel: String(subject.sourceLabel),
              },
            }
          : {}),
        ...(str(raw.issuerLabel) ? { issuerLabel: str(raw.issuerLabel) } : {}),
        ...(list(raw.scopes)
          ? { scopes: list(raw.scopes)!.map((s) => ({ id: String(s.id), label: String(s.label) })) }
          : {}),
        ...(str(raw.durationLabel) ? { durationLabel: str(raw.durationLabel) } : {}),
        ...(raw.coParentProof
          ? { coParentProof: raw.coParentProof as 'ordinary-offer' | 'proof-requested' | 'independently-verified' }
          : {}),
      },
    });
  } catch {
    return null;
  }
}

export async function executeAuthorityCommand(
  req: WorkspaceRequest,
  t: Translate,
  route: Route,
  action: Command,
  values: Values,
  token: string | undefined,
  signal?: AbortSignal,
): Promise<Outcome<CommandResult> | null> {
  const params = action.params || {};
  try {
    if (action.name === 'family.requestVerification') {
      const res = obj(
        await req(`${base}/onboarding`, {
          method: 'POST',
          body: { learnerName: (values.learnerName || '').trim(), declared: values.declared === 'true' },
          signal,
        }),
      );
      if (!res || !str(res.learnerId)) {
        return { ok: false, reason: 'unavailable', dependency: 'verified-family-onboarding', message: t('authority.couldNotVerifyProfile') };
      }
      return ok({
        route: { screen: 'P1', learnerId: String(res.learnerId), source: 'family' },
        message: t('authority.profileCreated'),
      });
    }

    if (action.name === 'settings.savePreferences') {
      await req(`${base}/settings`, {
        method: 'PUT',
        body: { email: values.email === 'true', push: values.push === 'true' },
        signal,
      });
      return ok({ route, message: t('authority.preferencesSaved') });
    }

    if (action.name === 'profile.stopOwnAccess') {
      if (!route.learnerId || !route.source) return null;
      await req(`${base}/learners/${enc(route.learnerId)}/stop-own-access`, {
        method: 'POST',
        body: { source: route.source },
        signal,
      });
      return ok({ route: { screen: 'AC3' }, message: t('authority.removalRecorded') });
    }

    if (action.name === 'ownership.request') {
      const kind = params.kind === 'closure' ? 'closure' : 'transfer';
      const res = obj(
        await req(`${base}/ownership/cases`, {
          method: 'POST',
          body: {
            kind,
            ...(kind === 'transfer' && values.successorId ? { successorId: values.successorId } : {}),
            confirmed: values.confirmed === 'true',
          },
          signal,
        }),
      );
      if (!res || !str(res.id)) return mapError(t, undefined, 'reviewed-household-ownership');
      return ok({
        route: { ...route, subview: undefined },
        message: t('authority.ownershipSubmitted'),
      });
    }

    if (action.name === 'ownership.cancel') {
      const caseId = params.requestId;
      if (!caseId) return null;
      await req(`${base}/ownership/cases/${enc(caseId)}/cancel`, { method: 'POST', body: {}, signal });
      return ok({ route: { ...route, subview: undefined }, message: t('authority.ownershipCanceled') });
    }

    const resolveInvitationScopes = (): string[] => {
      if (typeof params.scopeIds === 'string' && params.scopeIds.trim()) {
        try {
          const parsed = JSON.parse(params.scopeIds);
          if (Array.isArray(parsed)) {
            const list = parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
            if (list.length > 0) return list;
          }
        } catch {
          // Fall through to form values when scopeIds is not valid JSON.
        }
      }
      return Object.entries(values)
        .filter(([k, v]) => (k.startsWith('scope.') || k.startsWith('scope:')) && v === 'true')
        .map(([k]) => k.slice(6));
    };

    const resolveRecipientEmail = (): string =>
      (params.recipientEmail || values.recipientEmail || values.recipient || values.email || '').trim();

    const resolveDuration = (): string => (params.duration || values.duration || '').trim();

    if (action.name === 'invitations.issue') {
      if (!route.learnerId || !route.source) return null;
      const scopes = resolveInvitationScopes();
      const duration = resolveDuration();
      const res = obj(
        await req(`${base}/learners/${enc(route.learnerId)}/invitations`, {
          method: 'POST',
          body: {
            source: route.source,
            flow: params.flow || values.flow,
            recipientEmail: resolveRecipientEmail(),
            scopes,
            ...(duration ? { duration } : {}),
            ...(params.operationId ? { operationId: params.operationId } : {}),
          },
          signal,
        }),
      );
      if (!res || !str(res.recordId) || !str(res.revision)) {
        return mapError(t, undefined, 'parent-authorized-invitation-lifecycle');
      }
      return ok({
        route: {
          screen: 'INV2',
          learnerId: route.learnerId,
          source: route.source,
          recordId: String(res.recordId),
          revision: String(res.revision),
        },
        message: t('authority.invitationIssued'),
      });
    }

    if (action.name === 'invitations.requestGuardian') {
      if (!route.learnerId) return null;
      const res = obj(
        await req(`${base}/learners/${enc(route.learnerId)}/guardian-requests`, {
          method: 'POST',
          body: {
            recipientEmail: resolveRecipientEmail(),
            ...(params.operationId ? { operationId: params.operationId } : {}),
          },
          signal,
        }),
      );
      if (!res || !str(res.recordId) || !str(res.revision)) {
        return mapError(t, undefined, 'teacher-nongranting-contact-request');
      }
      return ok({
        route: {
          screen: 'INV2',
          learnerId: route.learnerId,
          source: 'district',
          recordId: String(res.recordId),
          revision: String(res.revision),
        },
        message: t('authority.guardianRequestSent'),
      });
    }

    if (action.name === 'invitations.resend' || action.name === 'invitations.withdraw') {
      const recordId = params.recordId || route.recordId;
      const revision = params.revision || route.revision;
      if (!recordId || !revision) return null;
      const verb = action.name === 'invitations.resend' ? 'resend' : 'withdraw';
      const res = obj(
        await req(`${base}/invitations/${enc(recordId)}/${verb}`, {
          method: 'POST',
          body: { revision },
          signal,
        }),
      );
      return ok({
        route: { ...route, revision: str(res?.revision) || revision },
        message: verb === 'resend' ? t('authority.invitationResent') : t('authority.invitationWithdrawn'),
      });
    }

    if (action.name === 'invitations.resendRequest' || action.name === 'invitations.withdrawRequest') {
      const recordId = params.recordId || route.recordId;
      const revision = params.revision || route.revision;
      if (!recordId || !revision) return null;
      const verb = action.name === 'invitations.resendRequest' ? 'resend' : 'withdraw';
      const res = obj(
        await req(`${base}/guardian-requests/${enc(recordId)}/${verb}`, {
          method: 'POST',
          body: { revision },
          signal,
        }),
      );
      return ok({
        route: { ...route, revision: str(res?.revision) || revision },
        message: verb === 'resend' ? t('authority.guardianRequestResent') : t('authority.guardianRequestWithdrawn'),
      });
    }

    if (action.name === 'invitations.approveNominee' || action.name === 'invitations.declineNominee') {
      const recordId = params.recordId || route.recordId;
      const revision = params.revision || route.revision;
      if (!route.learnerId || !recordId || !revision) return null;
      const decision = action.name === 'invitations.approveNominee' ? 'approve' : 'decline';
      const res = obj(
        await req(`${base}/learners/${enc(route.learnerId)}/guardian-requests/${enc(recordId)}/decision`, {
          method: 'POST',
          body: { decision, revision },
          signal,
        }),
      );
      return ok({
        route: { ...route, revision: str(res?.revision) || revision },
        message: decision === 'approve' ? t('authority.nomineeApproved') : t('authority.nomineeDeclined'),
      });
    }

    if (action.name === 'invitations.saveMembership') {
      const recordId = params.recordId || route.recordId;
      const revision = params.revision || route.revision;
      if (!route.learnerId || !route.source || !recordId || !revision) return null;
      const scopes = resolveInvitationScopes();
      const duration = resolveDuration();
      const res = obj(
        await req(`${base}/learners/${enc(route.learnerId)}/memberships/${enc(recordId)}`, {
          method: 'PATCH',
          body: {
            source: route.source,
            scopes,
            ...(duration ? { duration } : {}),
            revision,
          },
          signal,
        }),
      );
      return ok({
        route: { ...route, revision: str(res?.revision) || revision },
        message: t('authority.membershipUpdated'),
      });
    }

    if (action.name === 'invitations.removeMembership' || action.name === 'invitations.confirmStop') {
      const recordId = params.recordId || route.recordId;
      const revision = params.revision || route.revision;
      if (!route.learnerId || !route.source || !recordId || !revision) return null;
      await req(`${base}/learners/${enc(route.learnerId)}/memberships/${enc(recordId)}`, {
        method: 'DELETE',
        body: { source: route.source, revision },
        signal,
      });
      return ok({
        route: { screen: 'TM1', learnerId: route.learnerId, source: route.source },
        message: t('authority.membershipRemoved'),
      });
    }

    if (
      action.name === 'invitations.requestParentProof' ||
      action.name === 'invitations.confirmParentAuthority'
    ) {
      const recordId = params.recordId || route.recordId;
      const revision = params.revision || route.revision;
      if (!route.learnerId || !route.source || !recordId || !revision) return null;
      const step = action.name === 'invitations.requestParentProof' ? 'request' : 'confirm';
      const res = obj(
        await req(`${base}/learners/${enc(route.learnerId)}/memberships/${enc(recordId)}/parent-authority`, {
          method: 'POST',
          body: { source: route.source, revision, step },
          signal,
        }),
      );
      return ok({
        route: { ...route, recordId: str(res?.recordId) || recordId, revision: str(res?.revision) || revision },
        message: step === 'request' ? t('authority.parentProofRequested') : t('authority.parentAuthorityConfirmed'),
      });
    }

    if (action.name === 'invitations.accept') {
      const recordId = params.recordId || route.recordId;
      const revision = params.revision || route.revision;
      if (!recordId || !revision) return null;
      const res = obj(
        await req(`${base}/invitations/${enc(recordId)}/accept`, {
          method: 'POST',
          body: { revision, ...(token ? { token } : {}) },
          signal,
        }),
      );
      return ok({
        route: { screen: 'INV6', recordId, revision: str(res?.revision) || revision },
        message: t('authority.invitationAccepted'),
      });
    }

    if (action.name === 'invitations.decline') {
      const recordId = params.recordId || route.recordId;
      const revision = params.revision || route.revision;
      if (!recordId || !revision) return null;
      const res = obj(
        await req(`${base}/invitations/${enc(recordId)}/decline`, {
          method: 'POST',
          body: { revision, ...(token ? { token } : {}) },
          signal,
        }),
      );
      return ok({
        route: { screen: 'INV6', recordId, revision: str(res?.revision) || revision },
        message: t('authority.invitationDeclined'),
      });
    }

    if (action.name === 'invitations.confirmGuardian') {
      const recordId = params.recordId || route.recordId;
      const revision = params.revision || route.revision;
      if (!recordId || !revision) return null;
      const res = obj(
        await req(`${base}/guardian-requests/${enc(recordId)}/confirm`, {
          method: 'POST',
          body: { revision, ...(token ? { token } : {}) },
          signal,
        }),
      );
      return ok({
        route: { screen: 'INV6', recordId, revision: str(res?.revision) || revision },
        message: t('authority.guardianMembershipConfirmed'),
      });
    }

    if (action.name === 'invitations.requestReplacement') {
      const recordId = params.recordId || route.recordId;
      const revision = params.revision || route.revision;
      if (!recordId || !revision) return null;
      await req(`${base}/invitations/${enc(recordId)}/request-replacement`, {
        method: 'POST',
        body: { revision },
        signal,
      });
      return ok({ route, message: t('authority.replacementRequested') });
    }

    return null;
  } catch (cause) {
    return mapError(t, cause, 'parent-authorized-invitation-lifecycle');
  }
}
