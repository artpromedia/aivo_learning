// @vitest-environment jsdom
import * as React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AcceptInvitePage from '../page';
import InviteTokenPage from '../../invite/[token]/page';

const state = vi.hoisted(() => ({ signedIn: false, enabled: true, preview: vi.fn() }));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next/navigation', () => ({ redirect: (url: string) => { throw new Error(url); } }));
vi.mock('next-intl/server', () => ({ getTranslations: async () => (key: string) => key }));
vi.mock('@/lib/auth/access-entry', () => ({ accessEntryEnabled: () => state.enabled }));
vi.mock('@/lib/auth/provider-mode', () => ({ clerkWebEnabled: () => true, serverAuthCapabilities: () => ({}) }));
vi.mock('@/lib/auth/session', () => ({
  getSession: async () => state.signedIn ? { userId: 'recipient', provider: 'clerk' } : null,
  getCurrentUser: async () => state.signedIn ? { id: 'recipient', role: 'parent', email: 'recipient@example.test' } : null,
}));
vi.mock('@/components/adult-workspace/session', () => ({ webAdultSession: async () => ({ principalId: 'recipient' }) }));
vi.mock('@/lib/auth/identity', () => ({ previewIdentityInvite: state.preview }));
vi.mock('@/components/adult-workspace/ColdInvitation', () => ({
  ColdInvitation: ({
    token,
    revision,
    allowTeamFallback,
    inviteEmailHint,
  }: {
    token: string;
    revision: string;
    allowTeamFallback: boolean;
    inviteEmailHint?: string | null;
  }) => (
    <p data-testid="mock-cold" data-hint={inviteEmailHint ?? ''}>
      Recipient review {token} {revision} {String(allowTeamFallback)}
    </p>
  ),
}));
vi.mock('@/components/auth/clerk/AccessInvitation', () => ({ AccessInvitation: ({ token, revision }: { token: string; revision: string }) => <p>Public entry {token} {revision}</p> }));
vi.mock('@/components/auth/AuthLanguageControl', () => ({
  AuthLanguageControl: ({ authenticated = false }: { authenticated?: boolean }) => (
    <div data-testid="mock-lang" data-authenticated={String(authenticated)} />
  ),
}));
vi.mock('@/components/auth/AuthAppPrompt', () => ({ AuthAppPrompt: () => null }));
vi.mock('@/components/auth/clerk/InviteAccept', () => ({ InviteAccept: () => <p>Identity invitation review</p> }));
vi.mock('@/components/auth/InnerAuthShell', () => ({ InnerAuthScreenShell: ({ children }: {children: React.ReactNode}) => children }));
vi.mock('@/components/adult-workspace/AdultWorkspace', () => ({ AdultWorkspace: () => null }));
vi.mock('@/components/district-launch/DistrictInvitationEntry', () => ({ DistrictInvitationEntry: () => null }));
vi.mock('@/components/invite/AcceptInviteClient', () => ({ AcceptInviteClient: () => null }));
vi.mock('@/components/invite/WelcomeAcceptForm', () => ({ WelcomeAcceptForm: () => null }));
vi.mock('@/components/invite/InviteUnavailable', () => ({
  InviteUnavailable: ({ reason }: { reason: string }) => <div data-testid={`invite-unavailable-${reason}`} />,
}));

const address = { token: 'recipient-token', revision: '7' };
const recipient = { ...address, review: 'recipient' };
beforeEach(() => {
  state.signedIn = false; state.enabled = true; state.preview.mockReset();
  vi.stubEnv('IDENTITY_SVC_URL', 'https://identity.example.test');
});
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

describe('email invitation routing', () => {
  it('preserves an email link revision when entering the enabled public invitation flow', async () => {
    await expect(AcceptInvitePage({ searchParams: Promise.resolve(address) })).rejects.toThrow('/invite/recipient-token?revision=7');
    render(await InviteTokenPage({ params: Promise.resolve({ token: address.token }), searchParams: Promise.resolve({ revision: '7' }) }));
    expect(screen.getByText('Public entry recipient-token 7')).toBeTruthy();
  });

  it('resumes recipient review after sign-in without re-entering public invitation lookup', async () => {
    const back = '/accept-invite?token=recipient-token&revision=7&review=recipient';
    state.preview.mockResolvedValue({ ok: false, status: 404, code: 'NOT_IDENTITY_INVITE' });
    await expect(AcceptInvitePage({ searchParams: Promise.resolve(recipient) }))
      .rejects.toThrow('/signin?returnTo=' + encodeURIComponent(back));
    state.signedIn = true;
    render(await AcceptInvitePage({ searchParams: Promise.resolve(recipient) }));
    expect(screen.getByText('Recipient review recipient-token 7 false')).toBeTruthy();
  });

  it('fails closed for review=recipient when no store holds the token (public entry on, signed out and signed in)', async () => {
    // AccessInvitation sends every invite_invalid here with review=recipient;
    // a garbage token must not reach sign-in or the collaboration surface.
    state.preview.mockResolvedValue({ ok: false, status: 404, code: null });
    render(await AcceptInvitePage({ searchParams: Promise.resolve(recipient) }));
    expect(screen.getByTestId('invite-unavailable-unknown')).toBeTruthy();
    cleanup();

    state.signedIn = true;
    render(await AcceptInvitePage({ searchParams: Promise.resolve(recipient) }));
    expect(screen.getByTestId('invite-unavailable-unknown')).toBeTruthy();
    expect(screen.queryByTestId('mock-cold')).toBeNull();
  });

  it('distinguishes recognised collaboration, unknown, invalid and identity links on the original Clerk path', async () => {
    state.signedIn = true; state.enabled = false;
    const entry = { params: Promise.resolve({ token: address.token }), searchParams: Promise.resolve({ revision: '7' }) };
    state.preview.mockResolvedValueOnce({ ok: false, status: 404, code: 'NOT_IDENTITY_INVITE' });
    await expect(InviteTokenPage(entry)).rejects.toThrow('/accept-invite?token=recipient-token&revision=7');

    state.preview.mockResolvedValueOnce({ ok: false, status: 404, code: null });
    render(await InviteTokenPage(entry));
    expect(screen.getByTestId('invite-unavailable-unknown')).toBeTruthy();
    cleanup();

    state.preview.mockResolvedValueOnce({ ok: false, status: 400, code: null });
    render(await InviteTokenPage(entry));
    expect(screen.getByTestId('invite-unavailable-invalid')).toBeTruthy();
    cleanup();

    state.preview.mockResolvedValueOnce({ ok: true, invite: { role: 'STAFF' } });
    render(await InviteTokenPage(entry));
    expect(screen.getByText('Identity invitation review')).toBeTruthy();
  });

  it('fails closed on /accept-invite with invite-unavailable-unknown for a code-less 404 (signed out and signed in)', async () => {
    state.signedIn = false; state.enabled = false;
    state.preview.mockResolvedValueOnce({ ok: false, status: 404, code: null });
    render(await AcceptInvitePage({ searchParams: Promise.resolve(address) }));
    expect(screen.getByTestId('invite-unavailable-unknown')).toBeTruthy();
    expect(screen.getByTestId('mock-lang').getAttribute('data-authenticated')).toBe('false');
    cleanup();

    state.signedIn = true;
    state.preview.mockResolvedValueOnce({ ok: false, status: 404, code: null });
    render(await AcceptInvitePage({ searchParams: Promise.resolve(address) }));
    expect(screen.getByTestId('invite-unavailable-unknown')).toBeTruthy();
    expect(screen.queryByTestId('mock-cold')).toBeNull();
  });

  it('redirects a signed-out visitor to /signin when identity-svc answers 404 + NOT_IDENTITY_INVITE', async () => {
    state.signedIn = false; state.enabled = false;
    state.preview.mockResolvedValueOnce({ ok: false, status: 404, code: 'NOT_IDENTITY_INVITE' });
    const back = '/accept-invite?token=recipient-token&revision=7';
    await expect(AcceptInvitePage({ searchParams: Promise.resolve(address) }))
      .rejects.toThrow('/signin?returnTo=' + encodeURIComponent(back));
  });

  it('fails closed on /accept-invite with invite-unavailable-invalid for a 400 shape error', async () => {
    state.signedIn = false; state.enabled = false;
    state.preview.mockResolvedValueOnce({ ok: false, status: 400, code: null });
    render(await AcceptInvitePage({ searchParams: Promise.resolve(address) }));
    expect(screen.getByTestId('invite-unavailable-invalid')).toBeTruthy();
    cleanup();

    state.signedIn = true;
    state.preview.mockResolvedValueOnce({ ok: false, status: 400, code: null });
    render(await AcceptInvitePage({ searchParams: Promise.resolve(address) }));
    expect(screen.getByTestId('invite-unavailable-invalid')).toBeTruthy();
  });

  it('keeps the original signed-in email route when the rollout is disabled', async () => {
    state.signedIn = true; state.enabled = false;
    vi.stubEnv('IDENTITY_SVC_URL', '');
    render(await AcceptInvitePage({ searchParams: Promise.resolve(address) }));
    expect(screen.getByText('Recipient review recipient-token 7 true')).toBeTruthy();
  });

  it('forwards the email search parameter to ColdInvitation as inviteEmailHint', async () => {
    state.signedIn = true; state.enabled = false;
    state.preview.mockResolvedValueOnce({ ok: false, status: 404, code: 'NOT_IDENTITY_INVITE' });
    render(await AcceptInvitePage({ searchParams: Promise.resolve({ ...address, email: 'collab@example.test' }) }));
    expect(screen.getByTestId('mock-cold').getAttribute('data-hint')).toBe('collab@example.test');
    expect(screen.getByTestId('mock-lang').getAttribute('data-authenticated')).toBe('true');
  });

  it('mounts AuthLanguageControl unauthenticated when signed out so no 401 preference call fires', async () => {
    state.signedIn = false; state.enabled = false;
    state.preview.mockResolvedValueOnce({ ok: false, status: 409, code: null });
    render(await AcceptInvitePage({ searchParams: Promise.resolve(address) }));
    expect(screen.getByTestId('mock-lang').getAttribute('data-authenticated')).toBe('false');
  });
});
