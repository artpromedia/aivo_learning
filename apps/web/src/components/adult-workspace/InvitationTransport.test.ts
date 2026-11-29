// @vitest-environment jsdom
import { createJourneyPort, resolveAuthorityInvitationEntry, type AdultRole, type Route } from '@aivo/adult-journeys';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { workspaceRequest } from './requests';

const learnerId = 'synthetic-learner';
const recordId = 'synthetic-record';
const operationId = 'synthetic-operation';
const learnerPath = `/api/bff/family/api/family/adult-journeys/learners/${learnerId}`;
const inviteRoute: Route = { screen: 'INV1', learnerId, source: 'family' };
const membershipRoute: Route = { screen: 'AC2', learnerId, source: 'family', recordId, revision: '7' };
const fetchMock = vi.fn<typeof fetch>();

function openPort(role: AdultRole = 'parent') {
  return createJourneyPort({
    t: (key) => key,
    getSession: async () => ({ principalId: 'synthetic-adult', role, displayName: 'Synthetic Adult', emailVerified: true }),
    workspaceRequest,
  });
}

function expectRequest(path: string, method: 'POST' | 'PATCH', body: Record<string, unknown>) {
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, init] = fetchMock.mock.calls[0]!;
  expect(url).toBe(path);
  expect(init?.method).toBe(method);
  expect(JSON.parse(String(init?.body))).toEqual(body);
}

beforeEach(() => {
  fetchMock.mockReset().mockImplementation(async () => Response.json({ recordId, revision: '8' }));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('adult-workspace invitation transport', () => {
  it('sends the selected email, scopes and duration in a caregiver invitation', async () => {
    const result = await openPort().execute(inviteRoute, {
      kind: 'command',
      name: 'invitations.issue',
      params: {
        flow: 'parent-caregiver',
        recipientEmail: ' caregiver@example.test ',
        scopeIds: '["progress","schedule"]',
        duration: ' 90-days ',
        operationId,
      },
    }, {
      recipientEmail: 'draft@example.test',
      'scope.goals': 'true',
      duration: '30-days',
    });

    expect(result.ok).toBe(true);
    expectRequest(`${learnerPath}/invitations`, 'POST', {
      source: 'family',
      flow: 'parent-caregiver',
      recipientEmail: 'caregiver@example.test',
      scopes: ['progress', 'schedule'],
      duration: '90-days',
      operationId,
    });
  });

  it('sends the selected email in a guardian contact request', async () => {
    const result = await openPort('teacher').execute({ ...inviteRoute, source: 'district' }, {
      kind: 'command',
      name: 'invitations.requestGuardian',
      params: { recipientEmail: ' guardian@example.test ', operationId },
    }, {
      recipientEmail: 'draft@example.test',
      'scope.progress': 'true',
      duration: 'school-year',
    });

    expect(result.ok).toBe(true);
    expectRequest(`${learnerPath}/guardian-requests`, 'POST', {
      recipientEmail: 'guardian@example.test',
      operationId,
    });
  });

  it('sends the selected scopes and duration when saving a membership', async () => {
    const result = await openPort().execute(membershipRoute, {
      kind: 'command',
      name: 'invitations.saveMembership',
      params: { recordId, revision: '7', scopeIds: '["observations","progress"]', duration: ' 30-days ' },
    }, { 'scope.goals': 'true', duration: 'ongoing' });

    expect(result.ok).toBe(true);
    expectRequest(`${learnerPath}/memberships/${recordId}`, 'PATCH', {
      source: 'family',
      scopes: ['observations', 'progress'],
      duration: '30-days',
      revision: '7',
    });
  });

  it('falls back to invitation form fields when the command scope list is malformed', async () => {
    const result = await openPort().execute(inviteRoute, {
      kind: 'command',
      name: 'invitations.issue',
      params: { scopeIds: 'invalid JSON', operationId },
    }, {
      flow: 'parent-caregiver',
      recipientEmail: ' caregiver@example.test ',
      'scope.progress': 'true',
      'scope:schedule': 'true',
      'scope.goals': 'false',
      duration: ' school-year ',
    });

    expect(result.ok).toBe(true);
    expectRequest(`${learnerPath}/invitations`, 'POST', {
      source: 'family',
      flow: 'parent-caregiver',
      recipientEmail: 'caregiver@example.test',
      scopes: ['progress', 'schedule'],
      duration: 'school-year',
      operationId,
    });
  });
});

describe('workspaceRequest error code propagation', () => {
  it('copies only a top-level string code on non-OK responses', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json(
        { error: 'Verify email', message: 'secret detail', code: 'policy.denied_email_unverified', extra: 'nope' },
        { status: 403 },
      ),
    );
    await expect(
      workspaceRequest('/api/bff/family/api/family/adult-journeys/invitations/resolve', {
        method: 'POST',
        body: { token: 'example' },
      }),
    ).rejects.toSatisfy((err: unknown) => {
      const record = err as Error & Record<string, unknown>;
      expect(record.status).toBe(403);
      expect(record.code).toBe('policy.denied_email_unverified');
      expect(record.message).toBe('The workspace service could not complete the request.');
      expect('error' in record).toBe(false);
      expect('extra' in record).toBe(false);
      return true;
    });
  });

  it('copies a nested error.code string without leaking error.message', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json(
        { error: { code: 'account_unavailable', message: 'internal detail' } },
        { status: 403 },
      ),
    );
    await expect(
      workspaceRequest('/api/bff/family/api/family/adult-journeys/invitations/resolve', {
        method: 'POST',
        body: { token: 'example' },
      }),
    ).rejects.toSatisfy((err: unknown) => {
      const record = err as Error & Record<string, unknown>;
      expect(record.status).toBe(403);
      expect(record.code).toBe('account_unavailable');
      expect(record.message).toBe('The workspace service could not complete the request.');
      expect('error' in record).toBe(false);
      return true;
    });
  });

  it('handles non-JSON error responses without attaching a code', async () => {
    fetchMock.mockResolvedValueOnce(new Response('Bad Gateway', { status: 502 }));
    await expect(
      workspaceRequest('/api/bff/family/api/family/adult-journeys/invitations/resolve', {
        method: 'POST',
        body: { token: 'example' },
      }),
    ).rejects.toSatisfy((err: unknown) => {
      const record = err as Error & Record<string, unknown>;
      expect(record.status).toBe(502);
      expect('code' in record).toBe(false);
      return true;
    });
  });
});

describe('resolveAuthorityInvitationEntry', () => {
  it('returns deferred on 403 with policy.denied_email_unverified', async () => {
    const req = vi.fn().mockRejectedValue(
      Object.assign(new Error('forbidden'), { status: 403, code: 'policy.denied_email_unverified' }),
    );
    await expect(resolveAuthorityInvitationEntry(req, 'tok', 'recipient')).resolves.toEqual({
      kind: 'deferred',
      code: 'policy.denied_email_unverified',
    });
  });

  it('returns unavailable with the server code on any other 403', async () => {
    const req = vi.fn().mockRejectedValue(
      Object.assign(new Error('forbidden'), { status: 403, code: 'account_unavailable' }),
    );
    await expect(resolveAuthorityInvitationEntry(req, 'tok', 'recipient')).resolves.toEqual({
      kind: 'unavailable',
      reason: 'unresolved',
      code: 'account_unavailable',
    });
  });

  it('returns unavailable without code on a bare 403', async () => {
    const req = vi.fn().mockRejectedValue(Object.assign(new Error('forbidden'), { status: 403 }));
    await expect(resolveAuthorityInvitationEntry(req, 'tok', 'recipient')).resolves.toEqual({
      kind: 'unavailable',
      reason: 'unresolved',
    });
  });

  it('returns null on 404', async () => {
    const req = vi.fn().mockRejectedValue(Object.assign(new Error('not found'), { status: 404 }));
    await expect(resolveAuthorityInvitationEntry(req, 'tok', 'recipient')).resolves.toBeNull();
  });
});
