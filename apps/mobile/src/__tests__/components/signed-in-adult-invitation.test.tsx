import { render, waitFor } from '@testing-library/react-native';
import { resolveInvitationByToken, type ResolvedInvitation } from '@/lib/api/wire/access';
import { previewInvite } from '../../auth';
import { AdultJourneyWorkspace } from '../../adultJourney/AdultJourneyWorkspace';
import { SignedInAdultInvitation } from '../../screens/SignedInAdultInvitation';
import { guardianStatus, readWorkspaceWire } from '../../adultJourney/wire';

jest.mock('@/lib/api/wire/access', () => ({ resolveInvitationByToken: jest.fn() }));
jest.mock('../../auth', () => ({ previewInvite: jest.fn() }));
jest.mock('../../adultJourney/wire', () => ({ guardianStatus: jest.fn(), readWorkspaceWire: jest.fn() }));
jest.mock('../../adultJourney/AdultJourneyWorkspace', () => ({ AdultJourneyWorkspace: jest.fn(() => null) }));
jest.mock('../../AppContext', () => ({ useApp: () => ({ currentUser: { userId: 'recipient' }, logout: jest.fn(), setPendingInviteToken: jest.fn() }) }));
jest.mock('../../i18n', () => ({ useTranslations: () => (key: string) => key }));
jest.mock('../../components/AivoWordmark', () => ({ AivoWordmark: () => null }));
jest.mock('../../components/mobile-foundation', () => ({ MobileButton: () => null }));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));

const pending: ResolvedInvitation = {
  invitation: {
    id: 'invitation-1', learnerId: 'learner-1', relationship: 'caregiver', invitationSource: 'parent_invited',
    recipientEmail: 'recipient@example.test', recipientPhone: null, status: 'PENDING', preset: null,
    permissions: [], expiresAt: null, publicRef: null, acceptedAt: null, matchedBy: 'token',
  },
  grant: null,
};

const show = (revision?: string) => render(<SignedInAdultInvitation revision={revision} token="link-token" webHref="https://example.test" onClose={jest.fn()} />);

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(readWorkspaceWire).mockRejectedValue({ status: 404 });
  jest.mocked(previewInvite).mockResolvedValue({ ok: false, reason: 'collaboration', status: 400, message: '' });
});

test.each([
  ['consumed', { status: 'ACCEPTED', matchedBy: 'consumed_token' }],
  ['expired', { status: 'EXPIRED' }],
] as const)('shows the %s state for a closed invitation resolved for this account', async (reason, overrides) => {
  jest.mocked(resolveInvitationByToken).mockResolvedValue({ ...pending, invitation: { ...pending.invitation, ...overrides } });
  const ui = show();
  expect(await ui.findByTestId('auth-invite-unavailable-' + reason)).toBeTruthy();
  expect(AdultJourneyWorkspace).not.toHaveBeenCalled();
  expect(guardianStatus).not.toHaveBeenCalled();
});

test('review receives the pending invitation authorized for the signed-in recipient', async () => {
  jest.mocked(resolveInvitationByToken).mockResolvedValue(pending);
  show();
  await waitFor(() => expect(AdultJourneyWorkspace).toHaveBeenCalled());
  const props = jest.mocked(AdultJourneyWorkspace).mock.calls[0]![0];
  expect(props.initial).toMatchObject({ screen: 'INV5', recordId: pending.invitation.id });
  expect(props.resolvedInvitation).toBe(pending);
  expect(guardianStatus).not.toHaveBeenCalled();
});

test('a token that does not belong to this account reveals no family invitation details', async () => {
  jest.mocked(resolveInvitationByToken).mockResolvedValue(null);
  jest.mocked(guardianStatus).mockRejectedValue({ status: 404 });
  const ui = show();
  expect(await ui.findByTestId('auth-invite-unavailable-unresolved')).toBeTruthy();
  expect(ui.queryByText(pending.invitation.recipientEmail!)).toBeNull();
  expect(ui.queryByTestId('auth-invite-unavailable-consumed')).toBeNull();
  expect(AdultJourneyWorkspace).not.toHaveBeenCalled();
});

const receipt = {
  kind: 'family-invitation', link: 'active', verifiedRecipientId: 'recipient',
  recordId: 'f05de4b7-01f4-45ed-b161-78d57142ff87', revision: '2',
};

test.each(['family-invitation', 'guardian-contact-request'])('opens a current %s receipt for the verified recipient', async kind => {
  jest.mocked(readWorkspaceWire).mockResolvedValue({ ...receipt, kind });
  show();
  await waitFor(() => expect(AdultJourneyWorkspace).toHaveBeenCalled());
  expect(readWorkspaceWire).toHaveBeenCalledWith('/api/bff/family/api/family/adult-journeys/invitations/resolve', {
    method: 'POST', body: { token: 'link-token' }, signal: expect.anything(),
  });
  const props = jest.mocked(AdultJourneyWorkspace).mock.calls[0]![0];
  expect(props.initial).toEqual({ screen: 'INV5', recordId: receipt.recordId, revision: '2' });
  expect(props.secret).toEqual({ recordId: receipt.recordId, token: 'link-token' });
  expect(resolveInvitationByToken).not.toHaveBeenCalled();
});

test.each([
  ['consumed', { link: 'consumed' }],
  ['expired', { link: 'expired' }],
  ['withdrawn', { link: 'withdrawn' }],
  ['declined', { link: 'declined' }],
  ['unresolved', { verifiedRecipientId: 'another-account' }],
  ['unresolved', { verifiedRecipientId: undefined }],
  ['unresolved', { recordId: 'invalid' }],
  ['unresolved', { link: 'unknown' }],
  ['superseded', { link: 'active' }],
] as const)('%s authority link never opens an offer or falls back to another store', async (reason, fields) => {
  jest.mocked(readWorkspaceWire).mockResolvedValue({ ...receipt, ...fields });
  const ui = show('1');
  expect(await ui.findByTestId('auth-invite-unavailable-' + reason)).toBeTruthy();
  expect(AdultJourneyWorkspace).not.toHaveBeenCalled();
  expect(resolveInvitationByToken).not.toHaveBeenCalled();
});

test.each([[403, 'auth-invite-unavailable-unresolved'], [503, 'auth-invite-signed-in-retry']] as const)(
  'an authority %i response never reinterprets the token in another store', async (status, screen) => {
    jest.mocked(readWorkspaceWire).mockRejectedValue({ status });
    const ui = show();
    expect(await ui.findByTestId(screen)).toBeTruthy();
    expect(resolveInvitationByToken).not.toHaveBeenCalled();
    expect(AdultJourneyWorkspace).not.toHaveBeenCalled();
  },
);

test('reopening the same URL in a warm app rechecks a now-consumed invitation', async () => {
  jest.mocked(readWorkspaceWire).mockResolvedValueOnce(receipt).mockResolvedValueOnce({ ...receipt, link: 'consumed', revision: '3' });
  const token = 'link-token';
  const link = { kind: 'token', value: token, webHref: 'https://example.test/accept-invite?token=link-token' } as const;
  const onClose = jest.fn();
  const ui = render(<SignedInAdultInvitation token={token} webHref={link.webHref} delivery={link} onClose={onClose} />);
  await waitFor(() => expect(AdultJourneyWorkspace).toHaveBeenCalled());
  ui.rerender(<SignedInAdultInvitation token={token} webHref={link.webHref} delivery={{ ...link }} onClose={onClose} />);
  expect(await ui.findByTestId('auth-invite-unavailable-consumed')).toBeTruthy();
  expect(readWorkspaceWire).toHaveBeenCalledTimes(2);
});

test('(a) falls through after an email-unverified deferral and opens the workspace for a pending legacy match', async () => {
  jest.mocked(readWorkspaceWire).mockRejectedValue({ status: 403, code: 'policy.denied_email_unverified' });
  jest.mocked(resolveInvitationByToken).mockResolvedValue(pending);
  show();
  await waitFor(() => expect(AdultJourneyWorkspace).toHaveBeenCalled());
  const props = jest.mocked(AdultJourneyWorkspace).mock.calls[0]![0];
  expect(props.initial).toMatchObject({ screen: 'INV5', recordId: pending.invitation.id });
  expect(props.resolvedInvitation).toBe(pending);
  expect(guardianStatus).not.toHaveBeenCalled();
});

test.each([
  ['404 from guardianStatus', { status: 404 }],
  ['403 email-unverified from guardianStatus', { status: 403, code: 'policy.denied_email_unverified' }],
])('(b) shows auth-invite-unavailable-verification_required when nothing resolves after deferral (%s)', async (_label, guardianError) => {
  jest.mocked(readWorkspaceWire).mockRejectedValue({ status: 403, code: 'policy.denied_email_unverified' });
  jest.mocked(resolveInvitationByToken).mockResolvedValue(null);
  jest.mocked(guardianStatus).mockRejectedValue(guardianError);
  const ui = show();
  expect(await ui.findByTestId('auth-invite-unavailable-verification_required')).toBeTruthy();
  expect(ui.getByText('verificationTitle')).toBeTruthy();
  expect(ui.getByText('verificationBody')).toBeTruthy();
  expect(ui.queryByTestId('auth-invite-unavailable-unresolved')).toBeNull();
  expect(AdultJourneyWorkspace).not.toHaveBeenCalled();
});

test('(c) shows auth-invite-unavailable-consumed for a consumed legacy token after an email-unverified deferral', async () => {
  jest.mocked(readWorkspaceWire).mockRejectedValue({ status: 403, code: 'policy.denied_email_unverified' });
  jest.mocked(resolveInvitationByToken).mockResolvedValue({
    ...pending,
    invitation: { ...pending.invitation, status: 'ACCEPTED', matchedBy: 'consumed_token' },
  });
  const ui = show();
  expect(await ui.findByTestId('auth-invite-unavailable-consumed')).toBeTruthy();
  expect(AdultJourneyWorkspace).not.toHaveBeenCalled();
  expect(guardianStatus).not.toHaveBeenCalled();
});

test('a non-unverified 403 code stays unavailable without falling through to legacy stores', async () => {
  jest.mocked(readWorkspaceWire).mockRejectedValue({ status: 403, code: 'account_unavailable' });
  const ui = show();
  expect(await ui.findByTestId('auth-invite-unavailable-unresolved')).toBeTruthy();
  expect(resolveInvitationByToken).not.toHaveBeenCalled();
  expect(AdultJourneyWorkspace).not.toHaveBeenCalled();
});
