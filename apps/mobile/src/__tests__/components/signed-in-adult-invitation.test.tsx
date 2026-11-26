import { render, waitFor } from '@testing-library/react-native';
import { resolveInvitationByToken, type ResolvedInvitation } from '@/lib/api/wire/access';
import { previewInvite } from '../../auth';
import { AdultJourneyWorkspace } from '../../adultJourney/AdultJourneyWorkspace';
import { SignedInAdultInvitation } from '../../adultJourney/SignedInAdultInvitation';
import { guardianStatus } from '../../adultJourney/wire';

jest.mock('@/lib/api/wire/access', () => ({ resolveInvitationByToken: jest.fn() }));
jest.mock('../../auth', () => ({ previewInvite: jest.fn() }));
jest.mock('../../adultJourney/wire', () => ({ guardianStatus: jest.fn() }));
jest.mock('../../adultJourney/AdultJourneyWorkspace', () => ({ AdultJourneyWorkspace: jest.fn(() => null) }));
jest.mock('../../AppContext', () => ({ useApp: () => ({ logout: jest.fn(), setPendingInviteToken: jest.fn() }) }));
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

const show = () => render(<SignedInAdultInvitation token="link-token" webHref="https://example.test" onClose={jest.fn()} />);

beforeEach(() => {
  jest.resetAllMocks();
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
