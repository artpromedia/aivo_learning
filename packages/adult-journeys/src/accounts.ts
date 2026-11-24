import { command, navigate, unavailableView } from './ui';
import type { Control, Item, Panel, PresenterInput, Route, ScreenModel, Source } from './ui';

/** Membership, legal decision authority and household payment authority are independent server decisions. */
export interface AccountData {
  contexts?: readonly {
    learnerId: string;
    learnerName: string;
    source: Source;
    sourceName: string;
    relationship: string;
    active: boolean;
  }[];
  onboarding?: {
    state: 'new' | 'verification-pending' | 'correction-needed' | 'ready';
    learnerName?: string;
    learnerId?: string;
    message?: string;
  };
  personalSettings?: { email: boolean; push: boolean; canUpdate: boolean };
  household?: {
    kind: 'owner' | 'learner-plan' | 'sponsored';
    label: string;
    description: string;
    canManage: boolean;
    canRequestOwnershipChange: boolean;
    successors?: readonly { id: string; label: string; verifiedForAllLearners: boolean }[];
  };
  ownershipRequests?: readonly {
    id: string;
    kind: 'transfer' | 'closure';
    status: 'pending' | 'approved' | 'declined' | 'canceled';
    canCancel: boolean;
  }[];
  profile?: { mayStopOwnAccess: boolean; mayReviewPrivacy: boolean; privacySummary?: string };
  ended?: { retainedMessageHistory: boolean };
}
const control = (
  label: string,
  action: Control['action'],
  tone: Control['tone'] = 'secondary',
  disabled = false,
): Control => ({ label, action, tone, disabled });
const actions = (...controls: Control[]): Item => ({ kind: 'controls', controls });
const paragraph = (text: string): Item => ({ kind: 'text', text });
const row = (label: string, value: string): Item => ({ kind: 'row', label, value });
const panel = (title: string, ...items: Item[]): Panel => ({ title, items });
const routeFor = (r: Route, subview?: string): Route => ({ ...r, subview });
const jump = (label: string, r: Route, subview?: string) =>
  control(label, { kind: 'navigate', route: routeFor(r, subview) });
const call = (
  label: string,
  name: string,
  params?: Record<string, string>,
  tone: Control['tone'] = 'primary',
) => control(label, command(name, params), tone);
function canManage(input: PresenterInput) {
  const c = input.snapshot.context;
  return (
    !!c?.verifiedParent &&
    (c.role === 'second' || c.role === 'parent') &&
    !!c.learnerId &&
    c.learnerId === input.route.learnerId &&
    c.source === input.route.source
  );
}
export function homeRoute(input: PresenterInput): Route {
  const c = input.snapshot.context;
  if (!c) return { screen: 'A1' };
  if (!c.learnerId || !c.source) return { screen: 'AC1' };
  return {
    screen:
      c.role === 'parent'
        ? c.source === 'family'
          ? 'P1'
          : 'P2'
        : ({ second: 'P2', caregiver: 'C1', teacher: 'T1', therapist: 'TH1' } as const)[c.role],
    learnerId: c.learnerId,
    source: c.source,
  };
}
function welcome(i: PresenterInput): ScreenModel {
  const c = i.snapshot.context;
  return {
    id: 'A1',
    title: 'Welcome to AIVO',
    description: 'Use the account connected to your family or school.',
    panels: [
      panel(
        'Your account',
        ...(c
          ? [
              row('Signed in as', c.displayName),
              actions(
                control('Open my workspace', { kind: 'navigate', route: homeRoute(i) }, 'primary'),
                call('Sign out', 'auth.signOut', undefined, 'link'),
              ),
            ]
          : [
              actions(
                call('Sign in', 'auth.signIn'),
                call('Create a family account', 'auth.signUpFamily', undefined, 'secondary'),
              ),
            ]),
        paragraph('To review an invitation, open the private link from the message sent to your address.'),
      ),
    ],
  };
}
function linkLearner(i: PresenterInput): ScreenModel {
  const a = i.snapshot.account?.onboarding,
    c = i.snapshot.context;
  if (!c)
    return {
      id: 'A2',
      title: 'Connect your learner',
      panels: [
        panel('Sign in to continue', actions(control('Go to account access', navigate('A1'), 'primary'))),
      ],
    };
  if (!a)
    return unavailableView(
      'A2',
      'Connect your learner',
      'Family setup is unavailable. An existing learner can only be linked after the relationship has been verified.',
    );
  if (a.state === 'ready')
    return {
      id: 'A2',
      title: 'Family profile verified',
      panels: [
        panel(
          'Your learner',
          paragraph(a.learnerName || 'Your family learner'),
          actions(
            control(
              'Open verified family profile',
              a.learnerId ? navigate('P1', { learnerId: a.learnerId, source: 'family' }) : navigate('AC1'),
              'primary',
            ),
          ),
        ),
      ],
    };
  if (a.state === 'verification-pending')
    return {
      id: 'A2',
      title: 'Family verification pending',
      panels: [
        panel(
          'Your requested profile',
          paragraph(a.message || 'We will show the result here when verification is complete.'),
          actions(control('Check status', { kind: 'retry' }, 'primary')),
        ),
      ],
    };
  return {
    id: 'A2',
    title: a.state === 'correction-needed' ? 'Family setup needs a correction' : 'Add a new family learner',
    description: a.message || 'Create a new family profile for a learner you are authorized to support.',
    panels: [
      panel(
        'New learner',
        {
          kind: 'input',
          key: 'learnerName',
          label: 'Learner display name',
          value: a.learnerName,
          required: true,
        },
        { kind: 'check', key: 'declared', label: 'I am authorized to request this family profile.' },
        paragraph('Creating a family profile is separate from claiming an existing school record.'),
        actions(
          control(
            'Continue with family setup',
            command('family.requestVerification'),
            'primary',
            !(i.values.learnerName ?? a.learnerName ?? '').trim() || i.values.declared !== 'true',
          ),
        ),
      ),
    ],
  };
}
function ownershipPanels(i: PresenterInput): Panel[] {
  const a = i.snapshot.account,
    h = a?.household,
    c = i.snapshot.context;
  if (!c?.householdOwner || h?.kind !== 'owner' || !h.canRequestOwnershipChange) return [];
  const pending = a?.ownershipRequests?.filter((r) => r.status === 'pending') || [];
  if (pending.length)
    return [
      panel(
        'Ownership requests',
        ...pending.flatMap((r) => [
          row(r.kind === 'closure' ? 'Closure request' : 'Transfer request', r.id + ' · pending review'),
          paragraph('Learner access, billing and membership continue during review.'),
          ...(r.canCancel
            ? [actions(call('Cancel pending request', 'ownership.cancel', { requestId: r.id }, 'danger'))]
            : []),
        ]),
      ),
    ];
  if (i.route.subview === 'transfer' || i.route.subview === 'closure') {
    const transfer = i.route.subview === 'transfer';
    return [
      panel(
        transfer ? 'Request an ownership transfer' : 'Request account closure',
        ...(transfer
          ? [
              {
                kind: 'select',
                key: 'successorId',
                label: 'Proposed successor',
                required: true,
                options: [
                  { value: '', label: 'Select a successor' },
                  ...(h.successors || []).map((s) => ({
                    value: s.id,
                    label:
                      s.label +
                      (s.verifiedForAllLearners
                        ? ' · verified for all family learners'
                        : ' · verification required'),
                  })),
                ],
              } as Item,
            ]
          : []),
        paragraph(
          'A reviewer must resolve this request. Submitting it keeps the current owner, payment agreement and learner access in place.',
        ),
        { kind: 'check', key: 'confirmed', label: 'I have reviewed this request.' },
        actions(
          control(
            'Submit for review',
            command('ownership.request', { kind: transfer ? 'transfer' : 'closure' }),
            'primary',
            i.values.confirmed !== 'true' ||
              (transfer && !h.successors?.some((s) => s.id === i.values.successorId)),
          ),
          jump('Keep current ownership', i.route),
        ),
      ),
    ];
  }
  return [
    panel(
      'Leaving or changing the account',
      paragraph('A transfer or closure goes through review before ownership or access changes.'),
      actions(
        jump('Start a transfer request', i.route, 'transfer'),
        jump('Start a closure request', i.route, 'closure'),
      ),
    ),
  ];
}
function settings(i: PresenterInput): ScreenModel {
  const c = i.snapshot.context,
    a = i.snapshot.account;
  if (!c) return unavailableView('S1', 'Settings and access', 'Sign in to open personal settings.');
  const prefs = a?.personalSettings;
  const p = [
    panel(
      'Your account',
      row('Account holder', c.displayName),
      actions(call('Sign out', 'auth.signOut', undefined, 'link')),
    ),
  ];
  if (prefs)
    p.push(
      panel(
        'Personal notifications',
        { kind: 'check', key: 'email', label: 'Email alerts', checked: prefs.email },
        { kind: 'check', key: 'push', label: 'Push alerts on this device', checked: prefs.push },
        actions(
          control('Save preferences', command('settings.savePreferences'), 'primary', !prefs.canUpdate),
        ),
      ),
    );
  if (c.learnerId && c.source) {
    p.push(
      panel(
        'Learner access',
        row('Learner', c.learnerName || c.learnerId),
        row('Source', c.sourceName || c.source),
        row('Relationship', c.role),
        actions(
          control('Switch learner or account', navigate('AC1')),
          ...(canManage(i)
            ? [
                control(
                  'Manage learner team',
                  navigate('TM1', { learnerId: c.learnerId, source: c.source }),
                  'primary',
                ),
              ]
            : []),
          ...(['parent', 'second'].includes(c.role)
            ? [control('View plan information', navigate('B1', { learnerId: c.learnerId, source: c.source }))]
            : []),
        ),
      ),
    );
    if (a?.profile?.mayStopOwnAccess && !canManage(i))
      p.push(
        panel(
          'Stop my access',
          paragraph(
            'You can stop using this learner’s workspace and ask a verified parent to remove your profile membership.',
          ),
          i.route.subview === 'stop'
            ? actions(
                call('Confirm and request removal', 'profile.stopOwnAccess', undefined, 'danger'),
                jump('Keep access', i.route),
              )
            : actions(jump('Review this action', i.route, 'stop')),
        ),
      );
    if (a?.profile?.mayReviewPrivacy)
      p.push(
        panel(
          'Learner privacy decisions',
          paragraph(a.profile.privacySummary || 'Review the current decisions for this learner.'),
          actions(call('Review privacy decisions', 'privacy.open', undefined, 'secondary')),
        ),
      );
  }
  return {
    id: 'S1',
    title: 'Settings and access',
    description: 'Manage your personal account and this learner relationship.',
    panels: [...p, ...ownershipPanels(i)],
  };
}
function billing(i: PresenterInput): ScreenModel {
  const c = i.snapshot.context,
    h = i.snapshot.account?.household;
  if (!c || !['parent', 'second'].includes(c.role) || !h)
    return unavailableView(
      'B1',
      'Plan information',
      'A current billing or sponsorship summary is required for this account.',
    );
  if (h.kind === 'owner' && (!c.householdOwner || c.source === 'district'))
    return unavailableView('B1', 'Plan information', 'Household billing is unavailable in this context.');
  return {
    id: 'B1',
    title:
      h.kind === 'owner'
        ? 'Household billing'
        : h.kind === 'sponsored'
          ? 'School sponsorship'
          : 'Learner plan',
    description: c.learnerName,
    panels: [
      panel(
        h.label,
        paragraph(h.description),
        ...(h.kind === 'owner' && h.canManage
          ? [actions(call('Manage household billing', 'billing.open', undefined, 'primary'))]
          : []),
      ),
      ...ownershipPanels(i),
    ],
  };
}
function contexts(i: PresenterInput): ScreenModel {
  const list = i.snapshot.account?.contexts;
  if (!list)
    return unavailableView(
      'AC1',
      'Choose a learner and account',
      'The service could not verify your current learner relationships.',
    );
  return {
    id: 'AC1',
    title: 'Choose a learner and account',
    description: 'Each row opens one authorized source of records and permissions.',
    panels: [
      panel(
        'Available workspaces',
        ...list
          .filter((r) => r.active)
          .map((r) => ({
            kind: 'row' as const,
            label: r.learnerName,
            value: r.sourceName + ' · ' + r.relationship,
            control: call('Open ' + r.sourceName, 'context.select', {
              learnerId: r.learnerId,
              source: r.source,
              relationship: r.relationship,
            }),
          })),
        ...(!list.some((r) => r.active) ? [paragraph('No active learner relationships.')] : []),
        actions(control('Personal settings', navigate('S1'))),
      ),
    ],
  };
}
export function accountScreen(i: PresenterInput): ScreenModel {
  switch (i.route.screen) {
    case 'A1':
      return welcome(i);
    case 'A2':
      return linkLearner(i);
    case 'S1':
      return settings(i);
    case 'B1':
      return billing(i);
    case 'AC1':
      return contexts(i);
    case 'AC3':
      return {
        id: 'AC3',
        title: 'Access has ended',
        description:
          'This workspace is closed. Your personal account and other authorized relationships remain available.',
        panels: [
          panel(
            'Where would you like to go?',
            actions(
              control('Choose another workspace', navigate('AC1'), 'primary'),
              control('Personal settings', navigate('S1')),
            ),
          ),
        ],
      };
    case 'SYS1':
      return unavailableView(
        'SYS1',
        'Workspace unavailable',
        'Check your connection and try again, or return to your previous workspace.',
      );
    default:
      throw new Error('Unsupported account screen');
  }
}
