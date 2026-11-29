// @vitest-environment jsdom
import * as React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ColdInvitation } from './ColdInvitation';
import type { WebAdultSession } from './AdultWorkspace';

const wire = vi.hoisted(() => ({
  authority: vi.fn(),
  access: vi.fn(),
  listMyInvitations: vi.fn(),
  acceptInvitation: vi.fn(),
  declineInvitation: vi.fn(),
  guardian: vi.fn(),
  getInvite: vi.fn(),
  listPendingInvites: vi.fn(),
  acceptInvite: vi.fn(),
  declineInvite: vi.fn(),
  getOrCreateParentAssessment: vi.fn(),
}));
vi.mock('next-intl', () => ({
  useTranslations: () => {
    const t = (key: string) => key;
    t.rich = (key: string) => key;
    return t;
  },
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));
vi.mock('@/lib/invites/analytics', () => ({ trackInviteEvent: () => undefined }));
vi.mock('./requests', () => ({ workspaceRequest: wire.authority, getGuardianRequestStatus: wire.guardian }));
vi.mock('@/lib/api/wire/access', () => ({
  resolveInvitationByToken: wire.access,
  listMyInvitations: wire.listMyInvitations,
  acceptInvitation: wire.acceptInvitation,
  declineInvitation: wire.declineInvitation,
}));
vi.mock('@/lib/api', () => ({
  getInvite: wire.getInvite,
  listPendingInvites: wire.listPendingInvites,
  acceptInvite: wire.acceptInvite,
  declineInvite: wire.declineInvite,
  getOrCreateParentAssessment: wire.getOrCreateParentAssessment,
}));
vi.mock('./AdultWorkspace', () => ({
  AdultWorkspace: ({ initial, session }: { initial: { screen: string; recordId: string; revision: string }; session: WebAdultSession }) =>
    <p>{[initial.screen, initial.recordId, initial.revision, String(session.emailVerified)].join(' ')}</p>,
}));

const id = '481784d6-5304-4709-a195-6d116dd24b58';
const session: WebAdultSession = { principalId: 'recipient', emailVerified: false, role: 'caregiver', displayName: 'Recipient' };
const props = { session, token: 'recipient-token', homeHref: '/caregiver', currentEmail: 'recipient@example.test' };
const receipt = { kind: 'family-invitation', recordId: id, revision: '7', link: 'active', verifiedRecipientId: 'recipient' };
const fail = (status: number, code?: string) =>
  Object.assign(new Error('request failed'), { status, ...(code ? { code } : {}) });
const pendingLegacy = {
  invitation: {
    id,
    learnerId: 'learner-1',
    relationship: 'caregiver',
    invitationSource: 'parent_invite',
    recipientEmail: 'recipient@example.test',
    status: 'PENDING',
    preset: null,
    permissions: [],
    expiresAt: null,
    publicRef: null,
    matchedBy: 'token' as const,
  },
  grant: null,
};
const acceptedLegacy = {
  invitation: {
    ...pendingLegacy.invitation,
    status: 'ACCEPTED',
    matchedBy: 'consumed_token' as const,
  },
  grant: { id: 'grant-1', status: 'ACCEPTED' },
};

afterEach(cleanup);
beforeEach(() => {
  vi.resetAllMocks();
  wire.listMyInvitations.mockResolvedValue({ invitations: [] });
  wire.getInvite.mockResolvedValue({ status: 'error', error: { code: 'SVC_404', message: 'not found' } });
  wire.listPendingInvites.mockResolvedValue({ status: 'success', data: [] });
  wire.getOrCreateParentAssessment.mockResolvedValue({ status: 'error', error: { code: 'SERVICE_UNREACHABLE', message: 'down' } });
});

describe('signed-in recipient review', () => {
  it.each(['family-invitation', 'guardian-contact-request'])('opens the %s receipt for the verified account', async kind => {
    wire.authority.mockResolvedValue({ ...receipt, kind });
    render(<ColdInvitation {...props} revision="7"/>);
    expect(await screen.findByText('INV5 ' + id + ' 7 true')).toBeTruthy();
    expect(wire.authority.mock.calls[0]).toEqual([
      '/api/bff/family/api/family/adult-journeys/invitations/resolve',
      expect.objectContaining({ method: 'POST', body: { token: props.token } }),
    ]);
    expect(wire.access).not.toHaveBeenCalled();
  });

  it.each([
    [{ ...receipt, verifiedRecipientId: 'someone-else' }, 'unknown'],
    [{ ...receipt, revision: '8' }, 'unknown'],
    [{ ...receipt, link: 'consumed' }, 'consumed'],
    [{ ...receipt, link: 'expired' }, 'expired'],
  ])('stops on a mismatched or closed authority receipt', async (value, reason) => {
    wire.authority.mockResolvedValue(value);
    render(<ColdInvitation {...props} revision="7"/>);
    expect(await screen.findByTestId('invite-unavailable-' + reason)).toBeTruthy();
    expect(wire.access).not.toHaveBeenCalled();
  });

  it('opens the existing access-grant review after an authoritative 404', async () => {
    wire.authority.mockRejectedValue(fail(404));
    wire.access.mockResolvedValue(pendingLegacy);
    render(<ColdInvitation {...props}/>);
    expect(await screen.findByTestId('invite-preview')).toBeTruthy();
    expect(wire.access).toHaveBeenCalledWith(props.token);
    expect(wire.guardian).not.toHaveBeenCalled();
  });

  it('leaves an unknown private token unavailable, even to a signed-in account', async () => {
    wire.authority.mockRejectedValue(fail(404));
    wire.access.mockResolvedValue(null);
    wire.guardian.mockRejectedValue(fail(404));
    render(<ColdInvitation {...props} allowTeamFallback={false}/>);
    expect(await screen.findByTestId('invite-unavailable-unknown')).toBeTruthy();
    expect(screen.queryByTestId('invite-preview')).toBeNull();
  });

  it('keeps server failures retryable without consulting legacy endpoints', async () => {
    wire.authority.mockRejectedValueOnce(fail(503)).mockResolvedValueOnce(receipt);
    render(<ColdInvitation {...props}/>);
    fireEvent.click(await screen.findByRole('button', { name: 'tryAgain' }));
    expect(await screen.findByText('INV5 ' + id + ' 7 true')).toBeTruthy();
    expect(wire.access).not.toHaveBeenCalled();
  });

  it('(a) falls through after email-unverified deferral and renders invite-preview for a pending legacy match', async () => {
    wire.authority.mockRejectedValue(fail(403, 'policy.denied_email_unverified'));
    wire.access.mockResolvedValue(pendingLegacy);
    render(<ColdInvitation {...props} inviteEmailHint="recipient@example.test"/>);
    expect(await screen.findByTestId('invite-preview')).toBeTruthy();
    const acceptButton = screen.getByTestId('invite-accept-cta') as HTMLButtonElement;
    await waitFor(() => expect(acceptButton.disabled).toBe(false));
    expect(wire.access).toHaveBeenCalledWith(props.token);
    expect(wire.guardian).not.toHaveBeenCalled();
  });

  it.each([
    ['404 from guardian status', fail(404)],
    ['403 email-unverified from guardian status', fail(403, 'policy.denied_email_unverified')],
  ])('(b) renders invite-unavailable-verification_required when nothing resolves after deferral (%s)', async (_label, guardianError) => {
    wire.authority.mockRejectedValue(fail(403, 'policy.denied_email_unverified'));
    wire.access.mockResolvedValue(null);
    wire.guardian.mockRejectedValue(guardianError);
    render(<ColdInvitation {...props} allowTeamFallback={true}/>);
    expect(await screen.findByTestId('invite-unavailable-verification_required')).toBeTruthy();
    expect(screen.queryByTestId('invite-unavailable-unknown')).toBeNull();
    expect(screen.queryByTestId('invite-preview')).toBeNull();
  });

  it('(c) renders invite-accepted for a consumed legacy token after an email-unverified deferral', async () => {
    wire.authority.mockRejectedValue(fail(403, 'policy.denied_email_unverified'));
    wire.access.mockResolvedValue(acceptedLegacy);
    render(<ColdInvitation {...props} inviteEmailHint="recipient@example.test"/>);
    expect(await screen.findByTestId('invite-accepted')).toBeTruthy();
    expect(screen.queryByTestId('invite-accept-cta')).toBeNull();
  });

  it('(d) renders invite-wrong-account and disables accept when signed in as the wrong account with an email hint', async () => {
    wire.authority.mockRejectedValue(fail(404));
    wire.access.mockResolvedValue(null);
    wire.guardian.mockRejectedValue(fail(404));
    render(
      <ColdInvitation
        {...props}
        currentEmail="parent@example.test"
        inviteEmailHint="recipient@example.test"
      />,
    );
    expect(await screen.findByTestId('invite-wrong-account')).toBeTruthy();
    const acceptButton = screen.getByTestId('invite-accept-cta') as HTMLButtonElement;
    await waitFor(() => expect(acceptButton.getAttribute('aria-busy')).toBeNull());
    expect(acceptButton.disabled).toBe(true);
  });

  it.each([undefined, null, '', '   ', 'not-an-email'])(
    '(e) renders no wrong-account banner and leaves accept unchanged when email hint is absent or malformed (%j)',
    async (hint) => {
      wire.authority.mockRejectedValue(fail(404));
      wire.access.mockResolvedValue(pendingLegacy);
      render(
        <ColdInvitation
          {...props}
          currentEmail="parent@example.test"
          inviteEmailHint={hint}
        />,
      );
      expect(await screen.findByTestId('invite-preview')).toBeTruthy();
      expect(screen.queryByTestId('invite-wrong-account')).toBeNull();
      const acceptButton = screen.getByTestId('invite-accept-cta') as HTMLButtonElement;
      await waitFor(() => expect(acceptButton.disabled).toBe(false));
    },
  );
});
