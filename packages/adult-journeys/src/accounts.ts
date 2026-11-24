import { command, navigate, unavailableView } from './ui';
import type { Control, Item, Panel, PresenterInput, Route, ScreenModel, Source, Translate } from './ui';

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
/** Localized display name for an adult relationship value. */
const roleName = (t: Translate, role: string) => t('roles.' + role);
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
  const c = i.snapshot.context,
    t = i.t;
  return {
    id: 'A1',
    title: t('account.welcome.title'),
    description: t('account.welcome.description'),
    panels: [
      panel(
        t('account.welcome.yourAccount'),
        ...(c
          ? [
              row(t('account.welcome.signedInAs'), c.displayName),
              actions(
                control(t('common.openMyWorkspace'), { kind: 'navigate', route: homeRoute(i) }, 'primary'),
                call(t('common.signOut'), 'auth.signOut', undefined, 'link'),
              ),
            ]
          : [
              actions(
                call(t('account.welcome.signIn'), 'auth.signIn'),
                call(t('account.welcome.createFamilyAccount'), 'auth.signUpFamily', undefined, 'secondary'),
              ),
            ]),
        paragraph(t('account.welcome.invitationHint')),
      ),
    ],
  };
}
function linkLearner(i: PresenterInput): ScreenModel {
  const a = i.snapshot.account?.onboarding,
    c = i.snapshot.context,
    t = i.t;
  if (!c)
    return {
      id: 'A2',
      title: t('account.linkLearner.title'),
      panels: [
        panel(
          t('account.linkLearner.signInPanel'),
          actions(control(t('shell.goToAccountAccess'), navigate('A1'), 'primary')),
        ),
      ],
    };
  if (!a)
    return unavailableView(t, 'A2', t('account.linkLearner.title'), t('account.linkLearner.unavailable'));
  if (a.state === 'ready')
    return {
      id: 'A2',
      title: t('account.linkLearner.verifiedTitle'),
      panels: [
        panel(
          t('account.linkLearner.yourLearner'),
          paragraph(a.learnerName || t('account.linkLearner.familyLearnerFallback')),
          actions(
            control(
              t('account.linkLearner.openVerifiedProfile'),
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
      title: t('account.linkLearner.pendingTitle'),
      panels: [
        panel(
          t('account.linkLearner.requestedProfile'),
          paragraph(a.message || t('account.linkLearner.pendingMessage')),
          actions(control(t('account.linkLearner.checkStatus'), { kind: 'retry' }, 'primary')),
        ),
      ],
    };
  return {
    id: 'A2',
    title:
      a.state === 'correction-needed'
        ? t('account.linkLearner.correctionTitle')
        : t('account.linkLearner.addTitle'),
    description: a.message || t('account.linkLearner.addDescription'),
    panels: [
      panel(
        t('account.linkLearner.newLearner'),
        {
          kind: 'input',
          key: 'learnerName',
          label: t('account.linkLearner.learnerDisplayName'),
          value: a.learnerName,
          required: true,
        },
        { kind: 'check', key: 'declared', label: t('account.linkLearner.authorizedDeclaration') },
        paragraph(t('account.linkLearner.separateNote')),
        actions(
          control(
            t('account.linkLearner.continueSetup'),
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
    c = i.snapshot.context,
    t = i.t;
  if (!c?.householdOwner || h?.kind !== 'owner' || !h.canRequestOwnershipChange) return [];
  const pending = a?.ownershipRequests?.filter((r) => r.status === 'pending') || [];
  if (pending.length)
    return [
      panel(
        t('account.ownership.requestsPanel'),
        ...pending.flatMap((r) => [
          row(
            r.kind === 'closure'
              ? t('account.ownership.closureRequest')
              : t('account.ownership.transferRequest'),
            t('account.ownership.pendingReview', { id: r.id }),
          ),
          paragraph(t('account.ownership.continueDuringReview')),
          ...(r.canCancel
            ? [
                actions(
                  call(t('account.ownership.cancelPending'), 'ownership.cancel', { requestId: r.id }, 'danger'),
                ),
              ]
            : []),
        ]),
      ),
    ];
  if (i.route.subview === 'transfer' || i.route.subview === 'closure') {
    const transfer = i.route.subview === 'transfer';
    return [
      panel(
        transfer ? t('account.ownership.transferTitle') : t('account.ownership.closureTitle'),
        ...(transfer
          ? [
              {
                kind: 'select',
                key: 'successorId',
                label: t('account.ownership.proposedSuccessor'),
                required: true,
                options: [
                  { value: '', label: t('account.ownership.selectSuccessor') },
                  ...(h.successors || []).map((s) => ({
                    value: s.id,
                    label: s.verifiedForAllLearners
                      ? t('account.ownership.successorVerified', { name: s.label })
                      : t('account.ownership.successorVerificationRequired', { name: s.label }),
                  })),
                ],
              } as Item,
            ]
          : []),
        paragraph(t('account.ownership.reviewerNote')),
        { kind: 'check', key: 'confirmed', label: t('account.ownership.reviewedDeclaration') },
        actions(
          control(
            t('common.submitForReview'),
            command('ownership.request', { kind: transfer ? 'transfer' : 'closure' }),
            'primary',
            i.values.confirmed !== 'true' ||
              (transfer && !h.successors?.some((s) => s.id === i.values.successorId)),
          ),
          jump(t('account.ownership.keepCurrent'), i.route),
        ),
      ),
    ];
  }
  return [
    panel(
      t('account.ownership.changePanel'),
      paragraph(t('account.ownership.changeNote')),
      actions(
        jump(t('account.ownership.startTransfer'), i.route, 'transfer'),
        jump(t('account.ownership.startClosure'), i.route, 'closure'),
      ),
    ),
  ];
}
function settings(i: PresenterInput): ScreenModel {
  const c = i.snapshot.context,
    a = i.snapshot.account,
    t = i.t;
  if (!c) return unavailableView(t, 'S1', t('account.settings.title'), t('account.settings.signInPrompt'));
  const prefs = a?.personalSettings;
  const p = [
    panel(
      t('account.settings.yourAccount'),
      row(t('account.settings.accountHolder'), c.displayName),
      actions(call(t('common.signOut'), 'auth.signOut', undefined, 'link')),
    ),
  ];
  if (prefs)
    p.push(
      panel(
        t('account.settings.notificationsPanel'),
        { kind: 'check', key: 'email', label: t('account.settings.emailAlerts'), checked: prefs.email },
        { kind: 'check', key: 'push', label: t('account.settings.pushAlerts'), checked: prefs.push },
        actions(
          control(t('account.settings.savePreferences'), command('settings.savePreferences'), 'primary', !prefs.canUpdate),
        ),
      ),
    );
  if (c.learnerId && c.source) {
    p.push(
      panel(
        t('account.settings.learnerAccess'),
        row(t('common.learner'), c.learnerName || c.learnerId),
        row(t('common.source'), c.sourceName || c.source),
        row(t('common.relationship'), roleName(t, c.role)),
        actions(
          control(t('account.settings.switchLearner'), navigate('AC1')),
          ...(canManage(i)
            ? [
                control(
                  t('account.settings.manageLearnerTeam'),
                  navigate('TM1', { learnerId: c.learnerId, source: c.source }),
                  'primary',
                ),
              ]
            : []),
          ...(['parent', 'second'].includes(c.role)
            ? [
                control(
                  t('account.settings.viewPlanInformation'),
                  navigate('B1', { learnerId: c.learnerId, source: c.source }),
                ),
              ]
            : []),
        ),
      ),
    );
    if (a?.profile?.mayStopOwnAccess && !canManage(i))
      p.push(
        panel(
          t('account.settings.stopAccessPanel'),
          paragraph(t('account.settings.stopAccessNote')),
          i.route.subview === 'stop'
            ? actions(
                call(t('account.settings.confirmRemoval'), 'profile.stopOwnAccess', undefined, 'danger'),
                jump(t('common.keepAccess'), i.route),
              )
            : actions(jump(t('account.settings.reviewThisAction'), i.route, 'stop')),
        ),
      );
    if (a?.profile?.mayReviewPrivacy)
      p.push(
        panel(
          t('account.settings.privacyPanel'),
          paragraph(a.profile.privacySummary || t('account.settings.privacyFallback')),
          actions(call(t('account.settings.reviewPrivacy'), 'privacy.open', undefined, 'secondary')),
        ),
      );
  }
  return {
    id: 'S1',
    title: t('account.settings.title'),
    description: t('account.settings.description'),
    panels: [...p, ...ownershipPanels(i)],
  };
}
function billing(i: PresenterInput): ScreenModel {
  const c = i.snapshot.context,
    h = i.snapshot.account?.household,
    t = i.t;
  if (!c || !['parent', 'second'].includes(c.role) || !h)
    return unavailableView(t, 'B1', t('account.billing.title'), t('account.billing.summaryRequired'));
  if (h.kind === 'owner' && (!c.householdOwner || c.source === 'district'))
    return unavailableView(t, 'B1', t('account.billing.title'), t('account.billing.householdUnavailable'));
  return {
    id: 'B1',
    title:
      h.kind === 'owner'
        ? t('account.billing.householdBilling')
        : h.kind === 'sponsored'
          ? t('account.billing.schoolSponsorship')
          : t('account.billing.learnerPlan'),
    description: c.learnerName,
    panels: [
      panel(
        h.label,
        paragraph(h.description),
        ...(h.kind === 'owner' && h.canManage
          ? [actions(call(t('account.billing.manageHousehold'), 'billing.open', undefined, 'primary'))]
          : []),
      ),
      ...ownershipPanels(i),
    ],
  };
}
function contexts(i: PresenterInput): ScreenModel {
  const list = i.snapshot.account?.contexts,
    t = i.t;
  if (!list)
    return unavailableView(t, 'AC1', t('account.contexts.title'), t('account.contexts.verifyFailed'));
  return {
    id: 'AC1',
    title: t('account.contexts.title'),
    description: t('account.contexts.description'),
    panels: [
      panel(
        t('account.contexts.availableWorkspaces'),
        ...list
          .filter((r) => r.active)
          .map((r) => ({
            kind: 'row' as const,
            label: r.learnerName,
            value: r.sourceName + ' · ' + r.relationship,
            control: call(t('account.contexts.open', { source: r.sourceName }), 'context.select', {
              learnerId: r.learnerId,
              source: r.source,
              relationship: r.relationship,
            }),
          })),
        ...(!list.some((r) => r.active) ? [paragraph(t('account.contexts.noActive'))] : []),
        actions(control(t('shell.personalSettings'), navigate('S1'))),
      ),
    ],
  };
}
export function accountScreen(i: PresenterInput): ScreenModel {
  const t = i.t;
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
        title: t('shell.accessEnded'),
        description: t('account.ended.description'),
        panels: [
          panel(
            t('account.ended.whereTo'),
            actions(
              control(t('shell.chooseAnotherWorkspace'), navigate('AC1'), 'primary'),
              control(t('shell.personalSettings'), navigate('S1')),
            ),
          ),
        ],
      };
    case 'SYS1':
      return unavailableView(t, 'SYS1', t('shell.workspaceUnavailable'), t('account.sys.message'));
    default:
      throw new Error('Unsupported account screen');
  }
}
