// @vitest-environment jsdom
import * as React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ColdInvitation } from './ColdInvitation';
import type { WebAdultSession } from './AdultWorkspace';

const wire = vi.hoisted(() => ({ authority: vi.fn(), access: vi.fn(), guardian: vi.fn() }));
vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('./requests', () => ({ workspaceRequest: wire.authority, getGuardianRequestStatus: wire.guardian }));
vi.mock('@/lib/api/wire/access', () => ({ resolveInvitationByToken: wire.access }));
vi.mock('./AdultWorkspace', () => ({
  AdultWorkspace: ({ initial, session }: { initial: { screen: string; recordId: string; revision: string }; session: WebAdultSession }) =>
    <p>{[initial.screen, initial.recordId, initial.revision, String(session.emailVerified)].join(' ')}</p>,
}));
vi.mock('@/components/invite/AcceptInviteClient', () => ({
  AcceptInviteClient: ({ token, inviteEmail }: { token: string; inviteEmail: string | null }) =>
    <p data-invite-email={inviteEmail ?? ''}>Access review {token}</p>,
}));
vi.mock('@/components/invite/InviteUnavailable', () => ({
  InviteUnavailable: ({ reason }: { reason: string }) => <p role="alert">{reason}</p>,
}));

const id = '481784d6-5304-4709-a195-6d116dd24b58';
const session: WebAdultSession = { principalId: 'recipient', emailVerified: false, role: 'caregiver', displayName: 'Recipient' };
const props = { session, token: 'recipient-token', homeHref: '/caregiver', currentEmail: 'recipient@example.test' };
const receipt = { kind: 'family-invitation', recordId: id, revision: '7', link: 'active', verifiedRecipientId: 'recipient' };
const fail = (status: number) => Object.assign(new Error('request failed'), { status });
afterEach(cleanup);
beforeEach(() => { vi.resetAllMocks(); });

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
    expect((await screen.findByRole('alert')).textContent).toBe(reason);
    expect(wire.access).not.toHaveBeenCalled();
  });

  it('opens the existing access-grant review after an authoritative 404', async () => {
    wire.authority.mockRejectedValue(fail(404));
    wire.access.mockResolvedValue({ invitation: { id } });
    render(<ColdInvitation {...props}/>);
    expect(await screen.findByText('Access review ' + props.token)).toBeTruthy();
    expect(wire.access).toHaveBeenCalledWith(props.token);
    expect(wire.guardian).not.toHaveBeenCalled();
  });

  // Deploy — Staging #1265: the access review was always given a null
  // address, so an account the link was not sent to saw a plain invitation
  // with an enabled Accept button instead of the wrong-account notice.
  it('hands the address the link names to the access review', async () => {
    wire.authority.mockRejectedValue(fail(404));
    wire.access.mockResolvedValue(null);
    wire.guardian.mockRejectedValue(fail(404));
    render(<ColdInvitation {...props} inviteEmail="invited@example.test"/>);
    expect((await screen.findByText('Access review ' + props.token)).getAttribute('data-invite-email')).toBe('invited@example.test');
    cleanup();
    render(<ColdInvitation {...props}/>);
    expect((await screen.findByText('Access review ' + props.token)).getAttribute('data-invite-email')).toBe('');
  });

  it('leaves an unknown private token unavailable, even to a signed-in account', async () => {
    wire.authority.mockRejectedValue(fail(404));
    wire.access.mockResolvedValue(null);
    wire.guardian.mockRejectedValue(fail(404));
    render(<ColdInvitation {...props} allowTeamFallback={false}/>);
    expect((await screen.findByRole('alert')).textContent).toBe('unknown');
    expect(screen.queryByText('Access review ' + props.token)).toBeNull();
  });

  it('keeps server failures retryable without consulting legacy endpoints', async () => {
    wire.authority.mockRejectedValueOnce(fail(503)).mockResolvedValueOnce(receipt);
    render(<ColdInvitation {...props}/>);
    fireEvent.click(await screen.findByRole('button', { name: 'tryAgain' }));
    expect(await screen.findByText('INV5 ' + id + ' 7 true')).toBeTruthy();
    expect(wire.access).not.toHaveBeenCalled();
  });
});
