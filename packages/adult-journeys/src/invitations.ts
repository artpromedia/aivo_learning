import { command, navigate, unavailableView } from './ui';
import type {
  AdultRole,
  Control,
  Item,
  JourneyContext,
  Panel,
  PresenterInput,
  Route,
  ScreenId,
  ScreenModel,
} from './ui';

/** Server-issued invitation identifiers and display data are scoped to the current request.
 * Member administration, invitations, and school contact requests are separate resources.
 * Secret invitation tokens belong to the host's auth return flow; never display them.
 */
export type InvitationFlow =
  | 'parent-teacher'
  | 'teacher-guardian'
  | 'parent-second'
  | 'parent-caregiver'
  | 'parent-therapist';

export type InvitationStatus = 'pending' | 'accepted' | 'declined' | 'withdrawn' | 'expired';
export type InvitationSource = 'family' | 'district';
export type InvitationScope = { id: string; label: string };
export type InvitationSubject = {
  learnerId: string;
  learnerName: string;
  source: InvitationSource;
  sourceLabel: string;
};
export type InvitationChoice = { id: string; label: string };
export type DeliveryStatus = 'queued' | 'sent' | 'failed';
export type LinkResult =
  | 'active'
  | 'missing'
  | 'replaced'
  | 'expired'
  | 'withdrawn'
  | 'declined'
  | 'consumed';
export type GuardianRoster =
  | 'matching-verified-contact'
  | 'no-match'
  | 'correction-pending'
  | 'unavailable';
export type ParentConfirmation =
  | 'first-parent'
  | 'returning-parent'
  | 'awaiting-current-parent'
  | 'offered-by-current-parent'
  | 'declined-by-current-parent';

export const invitationFlowLabels: Record<InvitationFlow, string> = {
  'parent-teacher': 'Teacher',
  'teacher-guardian': 'District guardian contact request',
  'parent-second': 'Second parent',
  'parent-caregiver': 'Caregiver',
  'parent-therapist': 'Therapist',
};

/** Input to the recipient decision only. The adapter must derive all flags from
 * verified, fresh service responses; do not construct them from an email, a URL or local storage. */
export interface RecipientCheckpoint {
  flow: InvitationFlow;
  link: LinkResult;
  session: 'signed-out' | 'wrong-account' | 'email-unverified' | 'verified-for-invitation';
  roster: GuardianRoster | null;
  parentDecision: ParentConfirmation | null;
  /** Match between verified roster guardian identity and the currently signed-in named parent. */
  sameRosterGuardian: boolean;
}

export type RecipientStep =
  | 'terminal'
  | 'authenticate'
  | 'roster-wait'
  | 'parent-wait'
  | 'parent-declined'
  | 'guardian-confirm'
  | 'review-offer';

export function recipientStep(checkpoint: RecipientCheckpoint): RecipientStep {
  if (checkpoint.link !== 'active') return 'terminal';
  if (checkpoint.session !== 'verified-for-invitation') return 'authenticate';
  if (checkpoint.flow !== 'teacher-guardian') return 'review-offer';
  if (checkpoint.roster !== 'matching-verified-contact' || !checkpoint.sameRosterGuardian)
    return 'roster-wait';
  switch (checkpoint.parentDecision) {
    case 'first-parent':
    case 'returning-parent':
    case 'offered-by-current-parent':
      return 'guardian-confirm';
    case 'declined-by-current-parent':
      return 'parent-declined';
    default:
      return 'parent-wait';
  }
}

export interface InvitationRef {
  recordId: string;
  revision: string;
}
export interface PrivateBinding {
  principalId: string;
  subject: InvitationSubject;
}
export interface InvitationScopeOption extends InvitationScope {
  selected: boolean;
}
export interface MemberSummary extends InvitationRef {
  label: string;
  relationshipLabel: string;
  originLabel: string;
  kind: 'profile' | 'school-assignment';
}
export interface InvitationSummary extends InvitationRef {
  flow: InvitationFlow;
  recipientLabel: string;
  issuerId: string;
  status: InvitationStatus;
}
export interface InvitationDelivery {
  revision: string;
  versionLabel: string;
  status: DeliveryStatus;
  current: boolean;
}
export interface OfferTemplate {
  flow: InvitationFlow;
  scopes: readonly InvitationScopeOption[];
  durations: readonly InvitationChoice[];
  defaultDuration?: string;
}
/** Independently authorized district support records. Eligible directory choices and
 * school permissions come from the school service, never from a family invitation. */
export interface SchoolSupportMember extends InvitationRef {
  instruction?: string;
  staffUserId: string;
  label: string;
  roleId: string;
  roleLabel: string;
  scopes: readonly InvitationScope[];
}
export interface SchoolSupportTeam {
  canManage: boolean;
  operationId: string;
  roles: readonly InvitationChoice[];
  eligibleStaff: readonly { staffUserId: string; label: string; roleIds: readonly string[] }[];
  members: readonly SchoolSupportMember[];
}
interface SchoolMemberData extends PrivateBinding {
  kind: 'school-support';
  teacherRosterRequestAllowed: boolean;
  canManage: boolean;
  member: SchoolSupportMember;
}
interface TeamData extends PrivateBinding {
  kind: 'team';
  schoolSupport?: SchoolSupportTeam;
  /** Positive server decision for this exact teacher, roster learner and district. */
  teacherRosterRequestAllowed: boolean;
  members: readonly MemberSummary[];
  invitations: readonly InvitationSummary[];
  removalRequests: readonly (InvitationRef & { personLabel: string })[];
}
interface ComposeData extends PrivateBinding {
  kind: 'compose';
  schoolSupport?: SchoolSupportTeam;
  teacherRosterRequestAllowed: boolean;
  offers: readonly OfferTemplate[];
  /** Optional server-checked opaque key for deduplicating issuance retries. */
  operationId: string;
}
interface ActivityData extends PrivateBinding, InvitationRef {
  kind: 'activity';
  flow: InvitationFlow;
  issuerId: string;
  teacherRosterRequestAllowed: boolean;
  recipientLabel: string;
  status: InvitationStatus;
  scopes: readonly InvitationScope[];
  deliveries: readonly InvitationDelivery[];
  activity: readonly string[];
  replacementRequested: boolean;
  claimReviewed: boolean;
  /** Both flags refer to the specific request, guardian and active verified parent. */
  needsParentDecision: boolean;
  verifiedRosterGuardianMatches: boolean;
  membership?: InvitationRef;
  receipt?: 'created' | 'existing-pending';
}
interface NoticeData extends InvitationRef {
  kind: 'notice';
  /** Host supplies only the destination mask, without inviter, learner or school. */
  maskedAddress?: string;
  link: LinkResult;
}
interface IdentityData extends InvitationRef {
  kind: 'identity';
  link?: LinkResult;
  maskedAddress?: string;
  session: RecipientCheckpoint['session'];
  roleConflict: boolean;
  allowSignup: boolean;
}
interface RecipientData extends InvitationRef, RecipientCheckpoint {
  kind: 'review';
  verifiedRecipientId?: string;
  /** Omit all of these fields from unverified and pending-claim server responses. */
  subject?: InvitationSubject;
  issuerLabel?: string;
  scopes?: readonly InvitationScope[];
  durationLabel?: string;
  coParentProof?: 'ordinary-offer' | 'proof-requested' | 'independently-verified';
}
interface ResultData extends InvitationRef {
  kind: 'result';
  result: Exclude<LinkResult, 'active'> | 'active-membership' | 'no-active-membership' | 'current-offer';
  maskedAddress?: string;
  replacementRequested?: boolean;
  /** Present only after an independent live relationship read for this principal. */
  active?: PrivateBinding & { role: AdultRole; membershipId: string; verifiedParent: boolean };
  coParentProof?: 'ordinary-offer' | 'proof-requested' | 'independently-verified';
}
interface MemberData extends PrivateBinding, InvitationRef {
  kind: 'membership';
  memberPrincipalId: string;
  memberLabel: string;
  roleLabel: string;
  originLabel: string;
  kindOfRecord: 'profile' | 'school-assignment';
  scopes: readonly InvitationScopeOption[];
  durations: readonly InvitationChoice[];
  duration?: string;
  canChangeScope: boolean;
  canRemove: boolean;
  isVerifiedParent: boolean;
  anotherVerifiedParentRemains: boolean;
  controlsOwnership: boolean;
  /** Only sources already visible to this viewer for this exact child and subject. */
  otherProfileSources: readonly string[];
}
export type InvitationData =
  | SchoolMemberData
  | TeamData
  | ComposeData
  | ActivityData
  | NoticeData
  | IdentityData
  | RecipientData
  | ResultData
  | MemberData;

const invitationCommands = {
  addSchoolSupport: 'invitations.addSchoolSupport',
  removeSchoolSupport: 'invitations.removeSchoolSupport',
  issue: 'invitations.issue',
  requestGuardian: 'invitations.requestGuardian',
  resend: 'invitations.resend',
  withdraw: 'invitations.withdraw',
  resendRequest: 'invitations.resendRequest',
  withdrawRequest: 'invitations.withdrawRequest',
  approveNominee: 'invitations.approveNominee',
  declineNominee: 'invitations.declineNominee',
  requestReplacement: 'invitations.requestReplacement',
  startSignIn: 'invitations.startSignIn',
  startSignup: 'invitations.startSignup',
  switchAccount: 'invitations.switchAccount',
  verifyEmail: 'invitations.verifyEmail',
  accept: 'invitations.accept',
  confirmGuardian: 'invitations.confirmGuardian',
  decline: 'invitations.decline',
  requestParentProof: 'invitations.requestParentProof',
  confirmParentAuthority: 'invitations.confirmParentAuthority',
  lookupExisting: 'invitations.lookupExisting',
  saveMembership: 'invitations.saveMembership',
  removeMembership: 'invitations.removeMembership',
  confirmStop: 'invitations.confirmStop',
  requestOwnerReview: 'invitations.requestOwnerReview',
} as const;
export { invitationCommands };
const text = (value: string): Item => ({ kind: 'text', text: value });
const row = (label: string, value: string, control?: Control): Item => ({
  kind: 'row',
  label,
  value,
  ...(control ? { control } : {}),
});
const actions = (...controls: Control[]): Item => ({ kind: 'controls', controls });
const panel = (title: string, items: Item[]): Panel => ({ title, items });
const link = (
  label: string,
  screen: ScreenId,
  params: Omit<Route, 'screen'> = {},
  tone: Control['tone'] = 'secondary',
): Control => ({ label, action: navigate(screen, params), tone });
function boundCommand(
  name: keyof typeof invitationCommands,
  label: string,
  ref: InvitationRef,
  tone: Control['tone'] = 'primary',
  extra: Record<string, string> = {},
): Control {
  return {
    label,
    tone,
    action: command(invitationCommands[name], { ...extra, recordId: ref.recordId, revision: ref.revision }),
  };
}
const again = (label: string): Control => ({ label, action: { kind: 'retry' }, tone: 'secondary' });
function resource(ref: InvitationRef, subject?: InvitationSubject): Omit<Route, 'screen'> {
  return {
    recordId: ref.recordId,
    revision: ref.revision,
    ...(subject ? { learnerId: subject.learnerId, source: subject.source } : {}),
  };
}
const subjectRoute = (s: InvitationSubject): Omit<Route, 'screen'> => ({
  learnerId: s.learnerId,
  source: s.source,
});
function currentRecord(route: Route, ref: InvitationRef): boolean {
  return Boolean(
    ref.recordId &&
      ref.revision &&
      route.recordId === ref.recordId &&
      (!route.revision || ref.revision === route.revision),
  );
}
function currentScope(route: Route, context: JourneyContext | null, b: PrivateBinding): boolean {
  return (
    !!context &&
    !!b.subject?.learnerId &&
    !!context.principalId &&
    context.principalId === b.principalId &&
    context.learnerId === b.subject.learnerId &&
    context.source === b.subject.source &&
    (!route.learnerId || route.learnerId === b.subject.learnerId) &&
    (!route.source || route.source === b.subject.source)
  );
}
function managingParent(c: JourneyContext | null): boolean {
  return !!c && c.verifiedParent === true && (c.role === 'parent' || c.role === 'second');
}
function rosterTeacher(c: JourneyContext | null, allowed: boolean): boolean {
  return !!c && c.role === 'teacher' && c.source === 'district' && allowed === true;
}
function unavailable(id: ScreenId): ScreenModel {
  return unavailableView(
    id,
    'This information is unavailable',
    'Return to your current workspace or retry to check your access.',
  );
}
function decisionRoute(route: Route, subview: string): Omit<Route, 'screen'> {
  const { screen: _, ...rest } = route;
  return { ...rest, subview };
}
const approvedSchoolRoles = new Set(['therapist', 'aide', 'intervention']);
function schoolTeamPanel(data: SchoolSupportTeam, subject: InvitationSubject, canonical = false): Panel {
  return panel('In-school support team', [
    text(
      'School support applies to this learner in ' +
        subject.sourceLabel +
        '. Household, parent and guardian permissions are separate.',
    ),
    ...(data.members.length
      ? data.members.map((m) =>
          row(
            m.label,
            m.roleLabel,
            link('Review school access', canonical ? 'ST1' : 'AC2', {
              ...resource(m, subject),
              subview: canonical ? 'member' : 'school-support',
            }),
          ),
        )
      : [text('There are no active school support members for this learner.')]),
    ...(data.canManage
      ? [
          actions(
            link(
              'Add school support staff',
              canonical ? 'ST1' : 'INV1',
              { ...subjectRoute(subject), subview: canonical ? 'add' : 'school-support' },
              'primary',
            ),
          ),
        ]
      : []),
  ]);
}
function addSchoolSupport(input: PresenterInput, d: ComposeData, team: SchoolSupportTeam): ScreenModel {
  const id = input.route.screen === 'ST1' ? 'ST1' : 'INV1';
  if (
    !currentScope(input.route, input.snapshot.context, d) ||
    !rosterTeacher(input.snapshot.context, d.teacherRosterRequestAllowed) ||
    d.subject.source !== 'district' ||
    team.canManage !== true ||
    !team.operationId
  )
    return unavailable(id);
  const selected = team.eligibleStaff.find((p) => p.staffUserId === input.values.staffUserId);
  const roles = selected
    ? team.roles.filter((r) => approvedSchoolRoles.has(r.id) && selected.roleIds.includes(r.id))
    : [];
  const role = roles.find((r) => r.id === input.values.roleId);
  const draftInstruction = input.values.instruction || '';
  const instruction = draftInstruction.trim();
  const instructionTooLong = draftInstruction.length > 500;
  const already = selected && team.members.find((m) => m.staffUserId === selected.staffUserId);
  const fields: Item[] = [
    row('School learner', d.subject.learnerName),
    row('School', d.subject.sourceLabel),
    text(
      'Choose a verified staff member eligible for this learner’s school. Adding them activates their assigned school access immediately. It does not create a household relationship.',
    ),
  ];
  if (!team.eligibleStaff.length)
    fields.push(text('The school directory has no eligible staff for this learner.'));
  else {
    fields.push({
      kind: 'select',
      key: 'staffUserId',
      label: 'Verified school staff member',
      value: selected?.staffUserId || '',
      options: [
        { value: '', label: 'Choose staff' },
        ...team.eligibleStaff.map((p) => ({ value: p.staffUserId, label: p.label })),
      ],
      required: true,
    });
    if (selected)
      fields.push({
        kind: 'select',
        key: 'roleId',
        label: 'School support role',
        value: role?.id || '',
        options: [
          { value: '', label: 'Choose a school role' },
          ...roles.map((r) => ({ value: r.id, label: r.label })),
        ],
        required: true,
      });
    if (already)
      fields.push(
        text(
          'This person already holds an active school assignment for this learner: ' +
            already.roleLabel +
            '.',
        ),
      );
    if (selected && role && !already) {
      fields.push(
        {
          kind: 'input',
          key: 'instruction',
          label: 'Instructions for this school assignment (optional)',
          inputType: 'multiline',
          value: draftInstruction,
          maxLength: 500,
          hint: 'Describe the school task this staff member should help with. Up to 500 characters.',
        },
        ...(instructionTooLong
          ? [text('Shorten the instructions to 500 characters before adding this staff member.')]
          : []),
        ...(instruction && !instructionTooLong
          ? [row('Instructions this staff member will receive', instruction)]
          : []),

        row(
          'Confirm school assignment',
          selected.label + ' · ' + role.label + ' · ' + d.subject.learnerName,
        ),
        actions({
          label: 'Add to school support team',
          tone: 'primary',
          disabled: instructionTooLong,
          action: command(invitationCommands.addSchoolSupport, {
            source: 'district',
            learnerId: d.subject.learnerId,
            operationId: team.operationId,
            staffUserId: selected.staffUserId,
            roleId: role.id,
            ...(instruction && !instructionTooLong ? { instruction } : {}),
          }),
        }),
      );
    }
  }
  fields.push(actions(link('Back to school team', id === 'ST1' ? 'ST1' : 'TM1', subjectRoute(d.subject))));
  return { id, title: 'Add school support staff', panels: [panel('School assignment', fields)] };
}
function schoolMember(input: PresenterInput, d: SchoolMemberData): ScreenModel {
  const id = input.route.screen,
    c = input.snapshot.context,
    m = d.member;
  const teacher = rosterTeacher(c, d.teacherRosterRequestAllowed) && d.canManage === true;
  const self = !!c && m.staffUserId === c.principalId;
  if (
    !['INV2', 'INV6', 'AC2', 'ST1'].includes(id) ||
    !currentScope(input.route, c, d) ||
    d.subject.source !== 'district' ||
    !approvedSchoolRoles.has(m.roleId) ||
    !currentRecord(input.route, m) ||
    (!teacher && !self)
  )
    return unavailable(id);
  const fields: Item[] = [
    row('Staff', m.label),
    row('School role', m.roleLabel),
    row('Learner', d.subject.learnerName),
    row('School', d.subject.sourceLabel),
    row('Assignment status', 'Active'),
    ...(typeof m.instruction === 'string' && m.instruction.trim() && m.instruction.length <= 500
      ? [row('Assignment instructions', m.instruction)]
      : []),
    row(
      'School permissions',
      m.scopes.map((s) => s.label).join(' · ') || 'No additional school permissions',
    ),
    text(
      'This active school assignment does not include family records, guardian verification, payer access or clinical notes outside its assigned permissions.',
    ),
  ];
  if (teacher) {
    if (
      (id === 'AC2' && input.route.subview === 'remove-school-support') ||
      (id === 'ST1' && input.route.subview === 'remove')
    )
      fields.push(
        text(
          'Remove ' +
            m.label +
            ' as ' +
            m.roleLabel +
            ' for ' +
            d.subject.learnerName +
            ' at ' +
            d.subject.sourceLabel +
            '? Other independently authorized sources and roles stay separate.',
        ),
        actions(
          boundCommand('removeSchoolSupport', 'Confirm removal of school assignment', m, 'danger', {
            source: 'district',
            learnerId: d.subject.learnerId,
          }),
          link('Keep school assignment', id === 'ST1' ? 'ST1' : 'AC2', {
            ...resource(m, d.subject),
            subview: id === 'ST1' ? 'member' : 'school-support',
          }),
        ),
      );
    else
      fields.push(
        actions(
          link(
            'Remove this school assignment',
            id === 'ST1' ? 'ST1' : 'AC2',
            { ...resource(m, d.subject), subview: id === 'ST1' ? 'remove' : 'remove-school-support' },
            'danger',
          ),
        ),
      );
    fields.push(
      actions(link('Back to school team', id === 'ST1' ? 'ST1' : 'TM1', subjectRoute(d.subject))),
    );
  }
  return {
    id,
    title:
      id === 'INV6' || (id === 'ST1' && input.route.subview === 'receipt')
        ? 'School support is active'
        : 'School support assignment',
    panels: [panel('School-only access', fields)],
  };
}
function team(input: PresenterInput, d: TeamData): ScreenModel {
  const c = input.snapshot.context,
    manager = managingParent(c),
    teacher = rosterTeacher(c, d.teacherRosterRequestAllowed);
  if (!currentScope(input.route, c, d) || (!manager && !teacher)) return unavailable('TM1');
  const subject = d.subject,
    items: Panel[] = [];
  if (teacher && subject.source === 'district' && d.schoolSupport?.canManage === true)
    items.push(schoolTeamPanel(d.schoolSupport, subject));
  if (manager) {
    const members = d.members.filter((m) => m.kind === 'profile');
    items.push(
      panel(
        'People on this profile',
        members.length
          ? members.map((m) =>
              row(
                m.label,
                m.relationshipLabel + ' · ' + m.originLabel,
                link('View access', 'AC2', resource(m, subject)),
              ),
            )
          : [text('This profile has no additional people.')],
      ),
    );
    const school = d.members.filter((m) => m.kind === 'school-assignment');
    if (school.length)
      items.push(
        panel(
          'School assignments',
          school.map((m) => row(m.label, m.originLabel)),
        ),
      );
    if (d.removalRequests.length) {
      const selected = d.removalRequests.find(
        (r) =>
          r.recordId === input.route.recordId &&
          r.revision === input.route.revision &&
          input.route.subview === 'confirm-stop',
      );
      items.push(
        panel(
          'Requests to end access',
          d.removalRequests.map((r) =>
            row(
              r.personLabel,
              'Asked to end profile access',
              link('Review request', 'TM1', { ...resource(r, subject), subview: 'confirm-stop' }),
            ),
          ),
        ),
      );
      if (selected)
        items.push(
          panel('Confirm requested removal', [
            text(
              'End ' +
                selected.personLabel +
                '’s profile access to ' +
                subject.learnerName +
                ' in ' +
                subject.sourceLabel +
                '? Independent school assignments stay with the school.',
            ),
            actions(
              boundCommand('confirmStop', 'Confirm requested removal', selected, 'danger'),
              link('Keep pending', 'TM1', subjectRoute(subject)),
            ),
          ]),
        );
    }
  }
  const invitations = d.invitations.filter(
    (i) => manager || (i.flow === 'teacher-guardian' && i.issuerId === c?.principalId),
  );
  items.push(
    panel(teacher ? 'My guardian contact requests' : 'Invitations and contact requests', [
      ...(invitations.length
        ? invitations.map((i) =>
            row(
              i.recipientLabel,
              invitationFlowLabels[i.flow] + ' · ' + i.status,
              link('View activity', 'INV2', resource(i, subject)),
            ),
          )
        : [
            text(
              teacher
                ? 'You have no contact requests for this roster learner.'
                : 'There are no invitations for this learner.',
            ),
          ]),
      actions(
        link(
          teacher ? 'Request guardian confirmation' : 'Invite someone',
          'INV1',
          subjectRoute(subject),
          'primary',
        ),
        link('Change learner or source', 'AC1'),
      ),
    ]),
  );
  return {
    id: 'TM1',
    title: teacher
      ? d.schoolSupport
        ? 'School learner team'
        : 'Guardian contact requests'
      : 'Learner team',
    description: subject.learnerName + ' · ' + subject.sourceLabel,
    panels: items,
  };
}
function compose(input: PresenterInput, d: ComposeData): ScreenModel {
  const c = input.snapshot.context,
    manager = managingParent(c),
    teacher = rosterTeacher(c, d.teacherRosterRequestAllowed),
    s = d.subject,
    values = input.values;
  if (input.route.subview === 'school-support')
    return d.schoolSupport ? addSchoolSupport(input, d, d.schoolSupport) : unavailable('INV1');
  if (!currentScope(input.route, c, d) || (!manager && !teacher) || !d.operationId)
    return unavailable('INV1');
  const offers = d.offers.filter((o) =>
    teacher ? o.flow === 'teacher-guardian' : o.flow !== 'teacher-guardian',
  );
  const selected = offers.find((x) => x.flow === values.flow) || (!values.flow ? offers[0] : undefined);
  if (!selected) return unavailable('INV1');
  const checked = selected.scopes.filter((x) =>
    values['scope.' + x.id] === undefined ? x.selected : values['scope.' + x.id] === 'true',
  );
  const email = (values.recipientEmail || '').trim();
  const duration = values.duration || selected.defaultDuration || '';
  const validDuration = !selected.durations.length || selected.durations.some((x) => x.id === duration);
  const validEmail = email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const submit: Control = {
    label: teacher ? 'Send contact request' : 'Send invitation',
    tone: 'primary',
    disabled: !validEmail || (!teacher && (!checked.length || !validDuration)),
    action: command(teacher ? invitationCommands.requestGuardian : invitationCommands.issue, {
      source: s.source,
      learnerId: s.learnerId,
      operationId: d.operationId,
      flow: selected.flow,
      recipientEmail: email,
      ...(!teacher ? { scopeIds: JSON.stringify(checked.map((x) => x.id)), duration } : {}),
    }),
  };
  const fields: Item[] = [
    row('Learner', s.learnerName, link('Choose another learner', 'AC1')),
    row('Source', s.sourceLabel),
  ];
  if (!teacher)
    fields.push({
      kind: 'select',
      key: 'flow',
      label: 'Relationship',
      value: selected.flow,
      options: offers.map((x) => ({ value: x.flow, label: invitationFlowLabels[x.flow] })),
      required: true,
    });
  fields.push({
    kind: 'input',
    key: 'recipientEmail',
    label: teacher ? 'Parent or guardian email' : 'Recipient email',
    inputType: 'email',
    required: true,
    value: email,
  });
  if (!teacher) {
    for (const option of selected.scopes)
      fields.push({
        kind: 'check',
        key: 'scope.' + option.id,
        label: option.label,
        checked: checked.includes(option),
      });
    if (selected.durations.length)
      fields.push({
        kind: 'select',
        key: 'duration',
        label: 'Access duration',
        options: selected.durations.map((x) => ({ value: x.id, label: x.label })),
        value: duration,
        required: true,
      });
  }
  fields.push(
    text(
      teacher
        ? 'This sends a notice for the selected learner. A matching verified district roster record and the parent’s own confirmation are required.'
        : 'The recipient must verify the invited account and accept the offer.',
    ),
    actions(submit, link('Cancel', 'TM1', subjectRoute(s))),
  );
  return {
    id: 'INV1',
    title: teacher ? 'Request guardian confirmation' : 'Invite someone to the learner team',
    panels: [panel('Details', fields)],
  };
}

function activity(input: PresenterInput, d: ActivityData): ScreenModel {
  const c = input.snapshot.context,
    manager = managingParent(c),
    request = d.flow === 'teacher-guardian';
  const ownRequest =
    request && rosterTeacher(c, d.teacherRosterRequestAllowed) && c?.principalId === d.issuerId;
  if (!currentScope(input.route, c, d) || !currentRecord(input.route, d) || (!manager && !ownRequest))
    return unavailable('INV2');
  const subject = d.subject,
    pending = d.status === 'pending',
    canReissue = pending || d.status === 'expired';
  const summary: Item[] = [
    row('Recipient', d.recipientLabel),
    row('Status', d.status),
    row('Relationship', invitationFlowLabels[d.flow]),
  ];
  if (!request && d.scopes.length)
    summary.push(row('Offered permissions', d.scopes.map((x) => x.label).join(' · ')));
  if (d.replacementRequested) summary.push(text('The recipient requested a fresh message.'));
  const controls: Control[] = [];
  if (canReissue && ((!request && manager) || ownRequest))
    controls.push(
      boundCommand(
        request ? 'resendRequest' : 'resend',
        request ? 'Send fresh contact request' : 'Send replacement link',
        d,
      ),
    );
  const canWithdraw = pending && ((!request && manager) || (ownRequest && !d.claimReviewed));
  if (canWithdraw) {
    if (input.route.subview === 'confirm-withdraw') {
      summary.push(
        text(
          request
            ? 'Withdraw this unprocessed contact request? No membership is affected.'
            : 'Withdraw this pending offer for ' + subject.learnerName + ' in ' + subject.sourceLabel + '?',
        ),
      );
      controls.push(
        boundCommand(request ? 'withdrawRequest' : 'withdraw', 'Confirm withdrawal', d, 'danger'),
        link('Keep pending', 'INV2', resource(d, subject)),
      );
    } else
      controls.push(
        link(
          request ? 'Withdraw unprocessed request' : 'Withdraw invitation',
          'INV2',
          decisionRoute(input.route, 'confirm-withdraw'),
          'danger',
        ),
      );
  }
  if (
    request &&
    manager &&
    pending &&
    d.claimReviewed &&
    d.needsParentDecision &&
    d.verifiedRosterGuardianMatches
  ) {
    summary.push(
      text(
        'The district verified the nominee against the guardian roster. Either verified parent can offer the nominee parental access for this learner. The nominee must personally confirm.',
      ),
    );
    controls.push(
      boundCommand('approveNominee', 'Offer verified parent access', d),
      boundCommand('declineNominee', 'Decline nominee', d, 'danger'),
    );
  }
  if (ownRequest)
    summary.push(
      text(
        'A teacher can contact the guardian on their roster. School actions cannot add anyone to this learner’s profile.',
      ),
    );
  if (manager && d.status === 'accepted' && d.membership)
    controls.push(link('Review profile membership', 'AC2', resource(d.membership, subject)));
  controls.push(link(ownRequest ? 'My guardian requests' : 'Learner team', 'TM1', subjectRoute(subject)));
  summary.push(actions(...controls));
  return {
    id: 'INV2',
    title: request ? 'Guardian request activity' : 'Invitation activity',
    description: subject.learnerName + ' · ' + subject.sourceLabel,
    ...(d.receipt === 'existing-pending'
      ? {
          notice:
            'An invitation already exists for this learner, source, address and relationship. Its original offer is shown.',
        }
      : {}),
    panels: [
      panel('Details', summary),
      panel(
        'Delivery history',
        d.deliveries.length
          ? d.deliveries.map((v) =>
              row(v.versionLabel, v.status + (v.current ? ' · current' : ' · retired')),
            )
          : [text('There is no delivery receipt yet.')],
      ),
      ...(d.activity.length && !ownRequest ? [panel('Activity', d.activity.map(text))] : []),
    ],
  };
}
function safeMask(value: string | undefined): string | undefined {
  // A clear recipient address must never accidentally be rendered by a public preflight.
  return value && value.length < 256 && /^[^\s@]{0,2}[•*…]+@[^\s@]+$/.test(value) ? value : undefined;
}
function terminal(
  linkResult: Exclude<LinkResult, 'active'>,
  ref: InvitationRef,
  replacementRequested = false,
): ScreenModel {
  const lines: Record<Exclude<LinkResult, 'active'>, [string, string]> = {
    missing: ['Invitation unavailable', 'Open the private message from the original sender.'],
    replaced: ['This link was replaced', 'Open the most recent message sent to the invited address.'],
    expired: ['This link expired', 'You can request a replacement from the sender.'],
    withdrawn: ['This invitation is closed', 'The sender withdrew this request.'],
    declined: ['Invitation declined', 'This invitation cannot add a relationship.'],
    consumed: [
      'This link has already been used',
      'Verify your account to check a previously accepted relationship.',
    ],
  };
  const [title, body] = lines[linkResult];
  const controls: Control[] = [];
  if (linkResult === 'expired' && !replacementRequested)
    controls.push(boundCommand('requestReplacement', 'Request a new link', ref));
  if (linkResult === 'consumed')
    controls.push(boundCommand('lookupExisting', 'Check my existing access', ref));
  return {
    id: 'INV6',
    title,
    panels: [
      panel('Invitation status', [
        text(body),
        ...(replacementRequested && linkResult === 'expired' ? [text('Replacement requested.')] : []),
        ...(controls.length ? [actions(...controls)] : []),
      ]),
    ],
  };
}
function notice(input: PresenterInput, d: NoticeData): ScreenModel {
  if (!currentRecord(input.route, d)) return unavailable('INV3');
  if (d.link !== 'active') return { ...terminal(d.link, d), id: 'INV3' };
  const mask = safeMask(d.maskedAddress);
  return {
    id: 'INV3',
    title: 'You have an AIVO invitation',
    panels: [
      panel('Private invitation', [
        ...(mask ? [row('Sent to', mask)] : []),
        text(
          'Continue with the account that received this message to review the offer. You can accept or decline after verifying your identity.',
        ),
        actions(link('Continue securely', 'INV4', resource(d), 'primary')),
      ]),
    ],
  };
}
function identity(input: PresenterInput, d: IdentityData): ScreenModel {
  if (!currentRecord(input.route, d)) return unavailable('INV4');
  if (d.link && d.link !== 'active') return { ...terminal(d.link, d), id: 'INV4' };
  const mask = safeMask(d.maskedAddress),
    items: Item[] = mask ? [row('Invited address', mask)] : [];
  if (d.session === 'wrong-account') {
    items.push(
      text(
        'This signed-in account does not match the invitation. Switch to the account that received the message.',
      ),
      actions(boundCommand('switchAccount', 'Switch account', d)),
    );
  } else if (d.session === 'email-unverified') {
    items.push(
      text('Verify the address on this account, then return to the same invitation.'),
      actions(boundCommand('verifyEmail', 'Verify my email', d), again('I have verified my email')),
    );
  } else if (d.session === 'verified-for-invitation' && input.snapshot.context?.principalId) {
    items.push(
      text(
        d.roleConflict
          ? 'Review an additional, learner-specific relationship. Your current role and other relationships stay separate.'
          : 'Continue to the review for this verified account.',
      ),
      actions(
        link('Review this invitation', 'INV5', resource(d), 'primary'),
        ...(d.roleConflict ? [link('Keep my current role', 'AC1')] : []),
        boundCommand('switchAccount', 'Switch account', d, 'secondary'),
      ),
    );
  } else {
    items.push(
      text(
        'Sign in with the invited address. If you need an account, use the same address when registering.',
      ),
      actions(
        boundCommand('startSignIn', 'Sign in', d),
        ...(d.allowSignup ? [boundCommand('startSignup', 'Create an account', d, 'secondary')] : []),
      ),
    );
  }
  return { id: 'INV4', title: 'Verify your account', panels: [panel('Account access', items)] };
}
function review(input: PresenterInput, d: RecipientData): ScreenModel {
  if (!currentRecord(input.route, d)) return unavailable('INV5');
  const step = recipientStep(d);
  if (step === 'terminal' && d.link !== 'active') return { ...terminal(d.link, d), id: 'INV5' };
  if (
    step === 'authenticate' ||
    !d.verifiedRecipientId ||
    input.snapshot.context?.principalId !== d.verifiedRecipientId
  ) {
    return {
      id: 'INV5',
      title: 'Verify the invited account',
      panels: [
        panel('Account access', [
          text('Your invitation details are private.'),
          actions(link('Verify my account', 'INV4', resource(d), 'primary')),
        ]),
      ],
    };
  }
  if (step === 'roster-wait' || step === 'parent-wait' || step === 'parent-declined') {
    const wording =
      step === 'roster-wait'
        ? [
            'Waiting for a verified guardian record',
            'Contact the school registrar to correct the guardian contact on the official district roster. Return to this same invitation and check again. A school confirmation or matching email alone cannot grant access.',
          ]
        : step === 'parent-wait'
          ? [
              'Waiting for a verified parent',
              'A parent who already manages this learner’s profile must decide whether to offer you access. You will then confirm personally.',
            ]
          : ['A verified parent declined this request', 'There is no active offer for this account.'];
    return {
      id: 'INV5',
      title: wording[0],
      panels: [
        panel('Guardian request', [
          text(wording[1]),
          actions(
            again('Check current status'),
            ...(step !== 'parent-declined'
              ? [boundCommand('decline', 'Decline this request', d, 'secondary')]
              : []),
          ),
        ]),
      ],
    };
  }
  const s = d.subject;
  if (
    !s?.learnerId ||
    !d.issuerLabel ||
    !d.scopes?.length ||
    (input.route.learnerId && input.route.learnerId !== s.learnerId) ||
    (input.route.source && input.route.source !== s.source)
  )
    return unavailable('INV5');
  const guardian = step === 'guardian-confirm',
    second = d.flow === 'parent-second',
    verifiedSecond = d.coParentProof === 'independently-verified';
  if (guardian && s.source !== 'district') return unavailable('INV5');
  const fields: Item[] = [
    row(guardian ? 'Request from' : 'Offered by', d.issuerLabel),
    row('Learner', s.learnerName),
    row('Source', s.sourceLabel),
    row('Relationship', invitationFlowLabels[d.flow]),
    row('Access offered', d.scopes.map((x) => x.label).join(' · ')),
  ];
  if (d.durationLabel) fields.push(row('Duration', d.durationLabel));
  if (guardian)
    fields.push(
      text(
        d.parentDecision === 'returning-parent'
          ? 'Your account already holds this verified parent relationship. Continuing opens the existing relationship.'
          : 'The district’s verified guardian record matches you. Confirm personally to activate parental access for this learner. Either verified parent may manage profile membership.',
      ),
    );
  if (second)
    fields.push(
      text(
        verifiedSecond
          ? 'Your parental relationship was independently verified. Accept to manage this learner’s profile alongside the other verified parent.'
          : 'The selected permissions can be accepted now. Adding or removing people requires independently verified parental authority.',
      ),
    );
  if (second && d.coParentProof === 'proof-requested') fields.push(text('Parent verification is pending.'));
  const acceptLabel = guardian
    ? 'Confirm my guardian connection'
    : second && verifiedSecond
      ? 'Accept verified parent role'
      : 'Accept offered access';
  fields.push(
    actions(
      boundCommand(guardian ? 'confirmGuardian' : 'accept', acceptLabel, d),
      ...(second && d.coParentProof === 'ordinary-offer'
        ? [boundCommand('requestParentProof', 'Request parent verification', d, 'secondary')]
        : []),
      boundCommand('decline', 'Decline', d, 'secondary'),
    ),
  );
  return {
    id: 'INV5',
    title: guardian ? 'Confirm your guardian connection' : 'Review your invitation',
    panels: [panel('Your decision', fields)],
  };
}
const roleHomes: Record<AdultRole, ScreenId> = {
  parent: 'P1',
  second: 'P2',
  teacher: 'T1',
  therapist: 'TH1',
  caregiver: 'C1',
};
function result(input: PresenterInput, d: ResultData): ScreenModel {
  if (!currentRecord(input.route, d)) return unavailable('INV6');
  if (d.result === 'no-active-membership')
    return {
      id: 'INV6',
      title: 'No active access for this account',
      panels: [
        panel('Current access', [
          text('Ask the sender if you expected a current relationship. This link cannot recreate one.'),
        ]),
      ],
    };
  if (d.result === 'current-offer')
    return {
      id: 'INV6',
      title: 'Your invitation is ready for review',
      panels: [panel('Continue', [actions(link('Review the invitation', 'INV4', resource(d), 'primary'))])],
    };
  if (d.result !== 'active-membership') return terminal(d.result, d, d.replacementRequested);
  const a = d.active,
    c = input.snapshot.context;
  if (
    !a?.membershipId ||
    !a.subject?.learnerId ||
    !c?.principalId ||
    c.principalId !== a.principalId ||
    (input.route.learnerId && input.route.learnerId !== a.subject.learnerId) ||
    (input.route.source && input.route.source !== a.subject.source)
  )
    return unavailable('INV6');
  const home = a.role === 'parent' && a.subject.source === 'district' ? 'P2' : roleHomes[a.role];
  const items: Item[] = [
    row('Learner', a.subject.learnerName),
    row('Source', a.subject.sourceLabel),
    actions(link('Open my workspace', home, subjectRoute(a.subject), 'primary')),
  ];
  if (a.role === 'second' && !a.verifiedParent) {
    if (d.coParentProof === 'independently-verified')
      items.push(actions(boundCommand('confirmParentAuthority', 'Confirm my verified parent role', d)));
    else if (d.coParentProof === 'ordinary-offer')
      items.push(
        actions(boundCommand('requestParentProof', 'Request parent verification', d, 'secondary')),
      );
    else if (d.coParentProof === 'proof-requested')
      items.push(
        text('Parent relationship verification is pending.'),
        actions(again('Check current status')),
      );
  }
  return { id: 'INV6', title: 'Your access is ready', panels: [panel('Active relationship', items)] };
}
function membership(input: PresenterInput, d: MemberData): ScreenModel {
  const c = input.snapshot.context,
    s = d.subject,
    route = input.route;
  if (!currentScope(route, c, d) || !managingParent(c) || !currentRecord(route, d))
    return unavailable('AC2');
  const fields: Item[] = [
    row('Person', d.memberLabel),
    row('Role', d.roleLabel),
    row('Learner', s.learnerName),
    row('Source', s.sourceLabel),
    row('Origin', d.originLabel),
  ];
  const close = link('Learner team', 'TM1', subjectRoute(s)),
    remove =
      d.kindOfRecord === 'profile' &&
      d.canRemove &&
      (!d.isVerifiedParent || d.anotherVerifiedParentRemains);
  const reviewOwner =
    d.kindOfRecord === 'profile' &&
    d.controlsOwnership &&
    d.memberPrincipalId === c?.principalId &&
    c.householdOwner;
  if (d.kindOfRecord === 'school-assignment') {
    fields.push(
      text(
        'Classroom enrollment and clinical caseload records are managed separately from child-profile membership.',
      ),
      actions(close),
    );
  } else {
    if (d.otherProfileSources.length)
      fields.push(row('Other authorized profile sources', d.otherProfileSources.join(' · ')));
    if (route.subview === 'remove' && remove) {
      fields.push(
        text(
          'Remove ' +
            d.memberLabel +
            ' from ' +
            s.learnerName +
            '’s profile in ' +
            s.sourceLabel +
            '? Their access through this specific membership will end. Other grants, school assignments, guardian records and payer responsibilities are separate.',
        ),
      );
      if (d.isVerifiedParent)
        fields.push(text('Another verified parent remains responsible for this learner’s profile.'));
      fields.push(
        actions(
          boundCommand('removeMembership', 'Confirm removal from this profile', d, 'danger'),
          link('Keep access', 'AC2', resource(d, s)),
        ),
      );
    } else if (route.subview === 'owner-review' && reviewOwner) {
      const kind = input.values.ownerRequest === 'closure' ? 'closure' : 'transfer';
      fields.push(
        {
          kind: 'select',
          key: 'ownerRequest',
          label: 'Request type',
          value: kind,
          options: [
            { value: 'transfer', label: 'Transfer account ownership' },
            { value: 'closure', label: 'Review account closure' },
          ],
        },
        text('Access and billing stay active while the ownership request is reviewed.'),
        actions(
          boundCommand('requestOwnerReview', 'Submit for review', d, 'primary', { requestType: kind }),
          link('Cancel', 'AC2', resource(d, s)),
        ),
      );
    } else {
      if (d.canChangeScope && !d.isVerifiedParent) {
        const enabled = d.scopes.filter((x) =>
          input.values['scope.' + x.id] === undefined
            ? x.selected
            : input.values['scope.' + x.id] === 'true',
        );
        d.scopes.forEach((x) =>
          fields.push({
            kind: 'check',
            key: 'scope.' + x.id,
            label: x.label,
            checked: enabled.includes(x),
          }),
        );
        const duration = input.values.duration || d.duration || '';
        if (d.durations.length)
          fields.push({
            kind: 'select',
            key: 'duration',
            label: 'Access duration',
            value: duration,
            options: d.durations.map((x) => ({ value: x.id, label: x.label })),
          });
        const save = boundCommand('saveMembership', 'Save permissions', d, 'primary', {
          scopeIds: JSON.stringify(enabled.map((x) => x.id)),
          duration,
        });
        fields.push(
          actions({
            ...save,
            disabled:
              !enabled.length || (d.durations.length > 0 && !d.durations.some((x) => x.id === duration)),
          }),
        );
      } else if (d.scopes.length)
        fields.push(
          row(
            'Active permissions',
            d.scopes
              .filter((x) => x.selected)
              .map((x) => x.label)
              .join(' · '),
          ),
        );
      if (d.isVerifiedParent && !d.anotherVerifiedParentRemains)
        fields.push(
          text('This is the last verified parent for this profile. A transfer or closure requires review.'),
        );
      fields.push(
        actions(
          ...(remove
            ? [
                link(
                  'Remove this profile membership',
                  'AC2',
                  { ...resource(d, s), subview: 'remove' },
                  'danger',
                ),
              ]
            : []),
          ...(reviewOwner
            ? [
                link('Request transfer or closure review', 'AC2', {
                  ...resource(d, s),
                  subview: 'owner-review',
                }),
              ]
            : []),
          close,
        ),
      );
    }
  }
  return { id: 'AC2', title: 'Manage profile membership', panels: [panel(d.memberLabel, fields)] };
}

export function invitationScreen(input: PresenterInput): ScreenModel {
  const d = input.snapshot.invitations;
  if (!d) return unavailable(input.route.screen);
  if (input.route.screen === 'ST1') {
    if (input.route.source !== 'district' || !input.route.learnerId) return unavailable('ST1');
    if (
      !input.route.subview &&
      d.kind === 'team' &&
      d.schoolSupport?.canManage === true &&
      currentScope(input.route, input.snapshot.context, d) &&
      rosterTeacher(input.snapshot.context, d.teacherRosterRequestAllowed)
    )
      return {
        id: 'ST1',
        title: 'School support team',
        description: d.subject.learnerName + ' · ' + d.subject.sourceLabel,
        panels: [schoolTeamPanel(d.schoolSupport, d.subject, true)],
      };
    if (input.route.subview === 'add' && d.kind === 'compose' && d.schoolSupport)
      return addSchoolSupport(input, d, d.schoolSupport);
    if (['member', 'receipt', 'remove'].includes(input.route.subview || '') && d.kind === 'school-support')
      return schoolMember(input, d);
    return unavailable('ST1');
  }
  if (d.kind === 'school-support') return schoolMember(input, d);
  switch (input.route.screen) {
    case 'TM1':
      return d.kind === 'team' ? team(input, d) : unavailable('TM1');
    case 'INV1':
      return d.kind === 'compose' ? compose(input, d) : unavailable('INV1');
    case 'INV2':
      return d.kind === 'activity' ? activity(input, d) : unavailable('INV2');
    case 'INV3':
      return d.kind === 'notice' ? notice(input, d) : unavailable('INV3');
    case 'INV4':
      return d.kind === 'identity' ? identity(input, d) : unavailable('INV4');
    case 'INV5':
      return d.kind === 'review' ? review(input, d) : unavailable('INV5');
    case 'INV6':
      return d.kind === 'result' ? result(input, d) : unavailable('INV6');
    case 'AC2':
      return d.kind === 'membership' ? membership(input, d) : unavailable('AC2');
    default:
      return unavailable(input.route.screen);
  }
}
