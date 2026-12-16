// @vitest-environment jsdom
import * as React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AcceptInvitePage from '../page';
import InviteTokenPage from '../../invite/[token]/page';

const state = vi.hoisted(() => ({ signedIn: false, locale: 'en', frame: false, enabled: true, provider: 'clerk', preview: vi.fn() }));
vi.mock('@/lib/one-product/area-flags', () => ({ oneProductAccessEnabled: () => state.frame }));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('next/navigation', () => ({ redirect: (url: string) => { throw new Error(url); } }));
vi.mock('next-intl/server', () => ({ getLocale: async () => state.locale, getTranslations: async () => (key: string) => key }));
vi.mock('@/lib/auth/access-entry', () => ({ accessEntryEnabled: () => state.enabled }));
vi.mock('@/lib/auth/provider-mode', () => ({ clerkWebEnabled: () => true, serverAuthCapabilities: () => ({}) }));
vi.mock('@/lib/auth/session', () => ({
  getSession: async () => state.signedIn ? { userId: 'recipient', provider: state.provider } : null,
  getCurrentUser: async () => state.signedIn ? { id: 'recipient', role: 'parent', email: 'recipient@example.test' } : null,
}));
vi.mock('@/components/adult-workspace/session', () => ({ webAdultSession: async () => ({ principalId: 'recipient' }) }));
vi.mock('@/lib/auth/identity', () => ({ previewIdentityInvite: state.preview }));
vi.mock('@/components/adult-workspace/ColdInvitation', () => ({
  ColdInvitation: ({ token, revision, allowTeamFallback, inviteEmail, offlineTitle }: { offlineTitle?: string; token: string; revision: string; allowTeamFallback: boolean; inviteEmail: string | null }) =>
    <p data-offline-title={offlineTitle} data-invite-email={inviteEmail ?? ''}>Recipient review {token} {revision} {String(allowTeamFallback)}</p>,
}));
vi.mock('@/components/auth/clerk/AccessInvitation', () => ({ AccessInvitation: ({ token, revision }: { token: string; revision: string }) => <p>Public entry {token} {revision}</p> }));
vi.mock('@/components/auth/AuthLanguageControl', () => ({ AuthLanguageControl: () => null }));
vi.mock('@/components/auth/AuthAppPrompt', () => ({ AuthAppPrompt: () => null }));
vi.mock('@/components/auth/clerk/InviteAccept', () => ({ InviteAccept: () => <p>Identity invitation review</p> }));
vi.mock('@/components/auth/InnerAuthShell', () => ({ InnerAuthScreenShell: ({ children }: {children: React.ReactNode}) => children }));
vi.mock('@/components/adult-workspace/AdultWorkspace', () => ({ AdultWorkspace: () => null }));
vi.mock('@/components/district-launch/DistrictInvitationEntry', () => ({ DistrictInvitationEntry: () => null }));
vi.mock('@/components/invite/AcceptInviteClient', () => ({ AcceptInviteClient: () => null }));
vi.mock('@/components/invite/WelcomeAcceptForm', () => ({ WelcomeAcceptForm: () => null }));
vi.mock('@/components/invite/InviteUnavailable', () => ({ InviteUnavailable: () => null }));

const address = { token: 'recipient-token', revision: '7' };
const recipient = { ...address, review: 'recipient' };
beforeEach(() => {
  state.signedIn = false; state.locale = 'en'; state.frame = false; state.enabled = true; state.provider = 'clerk'; state.preview.mockReset();
  vi.stubEnv('IDENTITY_SVC_URL', 'https://identity.example.test');
});
afterEach(() => { cleanup(); vi.unstubAllEnvs(); });

describe('email invitation routing', () => {
  it('preserves an email link revision when entering the enabled public invitation flow', async () => {
    await expect(AcceptInvitePage({ searchParams: Promise.resolve(address) })).rejects.toThrow('/invite/recipient-token?revision=7');
    render(await InviteTokenPage({ params: Promise.resolve({ token: address.token }), searchParams: Promise.resolve({ revision: '7' }) }));
    expect(screen.getByText('Public entry recipient-token 7')).toBeTruthy();
  });

  // Run 1282 JE-2: under account entry v2 a collaboration link opens the
  // invitation card, never /signin?returnTo=, for a signed-out visitor and for
  // a legacy session alike; the emailed address is not carried into the URL.
  it.each([
    ['signed out', false, 'clerk'],
    ['holding a legacy session', true, 'legacy'],
  ])('sends a collaboration link to the invitation card under v2 when %s', async (_who, signedIn, provider) => {
    state.signedIn = signedIn as boolean; state.provider = provider as string;
    const link = { token: 'collaboration-token', email: 'invited@example.test' };
    await expect(AcceptInvitePage({ searchParams: Promise.resolve(link) })).rejects.toThrow(/^\/invite\/collaboration-token$/);
    expect(state.preview).not.toHaveBeenCalled();
    render(await InviteTokenPage({ params: Promise.resolve({ token: link.token }), searchParams: Promise.resolve({}) }));
    expect(screen.getByText('Public entry collaboration-token')).toBeTruthy();
  });

  it.each([false, true])('resumes private recipient review after sign-in with access frame %s', async (frame) => {
    state.frame = frame;
    const back = '/accept-invite?token=recipient-token&revision=7&review=recipient';
    await expect(AcceptInvitePage({ searchParams: Promise.resolve(recipient) }))
      .rejects.toThrow('/signin?returnTo=' + encodeURIComponent(back));
    state.signedIn = true;
    render(await AcceptInvitePage({ searchParams: Promise.resolve(recipient) }));
    expect(screen.getByText('Recipient review recipient-token 7 false')).toBeTruthy();
    expect(screen.getByTestId('invite-gate').getAttribute('data-access-step')).toBe(frame ? 'recipient' : null);
    expect(state.preview).not.toHaveBeenCalled();
  });

  it.each(['en', 'ar', 'de', 'es', 'fr', 'hi', 'ja', 'ko', 'pt', 'zh'])('names the product on the %s private offline offer', async (locale) => {
    state.signedIn = true;
    state.locale = locale;
    state.frame = true;
    render(await AcceptInvitePage({ searchParams: Promise.resolve(recipient) }));
    expect(screen.getByText('Recipient review recipient-token 7 false').getAttribute('data-offline-title')).toContain('Aivo Learning');
  });

  it('distinguishes private and identity links on the original Clerk path', async () => {
    state.signedIn = true; state.enabled = false;
    const entry = { params: Promise.resolve({ token: address.token }), searchParams: Promise.resolve({ revision: '7' }) };
    state.preview.mockResolvedValueOnce({ ok: false, status: 404, code: null });
    await expect(InviteTokenPage(entry)).rejects.toThrow('/accept-invite?token=recipient-token&revision=7&review=recipient');
    render(await AcceptInvitePage({ searchParams: Promise.resolve(recipient) }));
    expect(screen.getByText('Recipient review recipient-token 7 false')).toBeTruthy();
    state.preview.mockResolvedValueOnce({ ok: true, invite: { role: 'STAFF' } });
    render(await InviteTokenPage(entry));
    expect(screen.getByText('Identity invitation review')).toBeTruthy();
  });

  it('checks a public miss from the original emailed URL privately', async () => {
    state.signedIn = true; state.enabled = false;
    state.preview.mockResolvedValueOnce({ ok: false, status: 404, code: null });
    render(await AcceptInvitePage({ searchParams: Promise.resolve(address) }));
    expect(screen.getByText('Recipient review recipient-token 7 false')).toBeTruthy();
  });

  // Deploy — Staging #1265: the token branch dropped the link's `email`, so the
  // signed-in review could not tell the account that the invitation was sent
  // to another address.
  it('passes the address an emailed link names to the signed-in review', async () => {
    state.signedIn = true; state.enabled = false;
    vi.stubEnv('IDENTITY_SVC_URL', '');
    render(await AcceptInvitePage({ searchParams: Promise.resolve({ ...address, email: 'invited@example.test' }) }));
    expect(screen.getByText('Recipient review recipient-token 7 true').getAttribute('data-invite-email')).toBe('invited@example.test');
    cleanup();
    render(await AcceptInvitePage({ searchParams: Promise.resolve(address) }));
    expect(screen.getByText('Recipient review recipient-token 7 true').getAttribute('data-invite-email')).toBe('');
  });

  it('keeps the original signed-in email route when the rollout is disabled', async () => {
    state.signedIn = true; state.enabled = false;
    vi.stubEnv('IDENTITY_SVC_URL', '');
    render(await AcceptInvitePage({ searchParams: Promise.resolve(address) }));
    expect(screen.getByText('Recipient review recipient-token 7 true')).toBeTruthy();
  });
});
