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
  Translate,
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

/** Localized display name for an invitation flow. */
export const flowName = (t: Translate, flow: InvitationFlow): string => t('flows.' + flow);
/** Localized display name for an invitation status. */
const statusName = (t: Translate, status: InvitationStatus): string => t('status.' + status);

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
function unavailable(t: Translate, id: ScreenId): ScreenModel {
  return unavailableView(
    t,
    id,
    t('invitation.unavailable.title'),
    t('invitation.unavailable.body'),
  );
}
function decisionRoute(route: Route, subview: string): Omit<Route, 'screen'> {
  const { screen: _, ...rest } = route;
  return { ...rest, subview };
}
const approvedSchoolRoles = new Set(['therapist', 'aide', 'intervention']);
function schoolTeamPanel(t: Translate, data: SchoolSupportTeam, subject: InvitationSubject, canonical = false): Panel {
  return panel(t('invitation.schoolTeam.panel'), [
    text(t('invitation.schoolTeam.appliesTo', { school: subject.sourceLabel })),
    ...(data.members.length
      ? data.members.map((m) =>
          row(
            m.label,
            m.roleLabel,
            link(t('invitation.schoolTeam.reviewAccess'), canonical ? 'ST1' : 'AC2', {
              ...resource(m, subject),
              subview: canonical ? 'member' : 'school-support',
            }),
          ),
        )
      : [text(t('invitation.schoolTeam.noMembers'))]),
    ...(data.canManage
      ? [
          actions(
            link(
              t('invitation.schoolTeam.addStaff'),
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
  const t = input.t;
  const id = input.route.screen === 'ST1' ? 'ST1' : 'INV1';
  if (
    !currentScope(input.route, input.snapshot.context, d) ||
    !rosterTeacher(input.snapshot.context, d.teacherRosterRequestAllowed) ||
    d.subject.source !== 'district' ||
    team.canManage !== true ||
    !team.operationId
  )
    return unavailable(t, id);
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
    row(t('invitation.addSupport.schoolLearner'), d.subject.learnerName),
    row(t('invitation.addSupport.school'), d.subject.sourceLabel),
    text(t('invitation.addSupport.chooseStaffNote')),
  ];
  if (!team.eligibleStaff.length)
    fields.push(text(t('invitation.addSupport.noEligibleStaff')));
  else {
    fields.push({
      kind: 'select',
      key: 'staffUserId',
      label: t('invitation.addSupport.verifiedStaffMember'),
      value: selected?.staffUserId || '',
      options: [
        { value: '', label: t('invitation.addSupport.chooseStaff') },
        ...team.eligibleStaff.map((p) => ({ value: p.staffUserId, label: p.label })),
      ],
      required: true,
    });
    if (selected)
      fields.push({
        kind: 'select',
        key: 'roleId',
        label: t('invitation.addSupport.supportRole'),
        value: role?.id || '',
        options: [
          { value: '', label: t('invitation.addSupport.chooseSchoolRole') },
          ...roles.map((r) => ({ value: r.id, label: r.label })),
        ],
        required: true,
      });
    if (already)
      fields.push(text(t('invitation.addSupport.alreadyAssigned', { role: already.roleLabel })));
    if (selected && role && !already) {
      fields.push(
        {
          kind: 'input',
          key: 'instruction',
          label: t('invitation.addSupport.instructionsLabel'),
          inputType: 'multiline',
          value: draftInstruction,
          maxLength: 500,
          hint: t('invitation.addSupport.instructionsHint'),
        },
        ...(instructionTooLong
          ? [text(t('invitation.addSupport.instructionsTooLong'))]
          : []),
        ...(instruction && !instructionTooLong
          ? [row(t('invitation.addSupport.instructionsPreview'), instruction)]
          : []),

        row(
          t('invitation.addSupport.confirmAssignment'),
          selected.label + ' · ' + role.label + ' · ' + d.subject.learnerName,
        ),
        actions({
          label: t('invitation.addSupport.addToTeam'),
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
  fields.push(
    actions(link(t('invitation.addSupport.backToTeam'), id === 'ST1' ? 'ST1' : 'TM1', subjectRoute(d.subject))),
  );
  return { id, title: t('invitation.schoolTeam.addStaff'), panels: [panel(t('invitation.addSupport.panel'), fields)] };
}
function schoolMember(input: PresenterInput, d: SchoolMemberData): ScreenModel {
  const t = input.t;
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
    return unavailable(t, id);
  const fields: Item[] = [
    row(t('invitation.schoolMember.staff'), m.label),
    row(t('invitation.schoolMember.schoolRole'), m.roleLabel),
    row(t('common.learner'), d.subject.learnerName),
    row(t('invitation.addSupport.school'), d.subject.sourceLabel),
    row(t('invitation.schoolMember.assignmentStatus'), t('invitation.schoolMember.active')),
    ...(typeof m.instruction === 'string' && m.instruction.trim() && m.instruction.length <= 500
      ? [row(t('invitation.schoolMember.assignmentInstructions'), m.instruction)]
      : []),
    row(
      t('invitation.schoolMember.schoolPermissions'),
      m.scopes.map((s) => s.label).join(' · ') || t('invitation.schoolMember.noAdditionalPermissions'),
    ),
    text(t('invitation.schoolMember.scopeNote')),
  ];
  if (teacher) {
    if (
      (id === 'AC2' && input.route.subview === 'remove-school-support') ||
      (id === 'ST1' && input.route.subview === 'remove')
    )
      fields.push(
        text(
          t('invitation.schoolMember.removePrompt', {
            name: m.label,
            role: m.roleLabel,
            learner: d.subject.learnerName,
            school: d.subject.sourceLabel,
          }),
        ),
        actions(
          boundCommand('removeSchoolSupport', t('invitation.schoolMember.confirmRemoval'), m, 'danger', {
            source: 'district',
            learnerId: d.subject.learnerId,
          }),
          link(t('invitation.schoolMember.keepAssignment'), id === 'ST1' ? 'ST1' : 'AC2', {
            ...resource(m, d.subject),
            subview: id === 'ST1' ? 'member' : 'school-support',
          }),
        ),
      );
    else
      fields.push(
        actions(
          link(
            t('invitation.schoolMember.removeAssignment'),
            id === 'ST1' ? 'ST1' : 'AC2',
            { ...resource(m, d.subject), subview: id === 'ST1' ? 'remove' : 'remove-school-support' },
            'danger',
          ),
        ),
      );
    fields.push(
      actions(link(t('invitation.addSupport.backToTeam'), id === 'ST1' ? 'ST1' : 'TM1', subjectRoute(d.subject))),
    );
  }
  return {
    id,
    title:
      id === 'INV6' || (id === 'ST1' && input.route.subview === 'receipt')
        ? t('invitation.schoolMember.activeTitle')
        : t('invitation.schoolMember.title'),
    panels: [panel(t('invitation.schoolMember.panel'), fields)],
  };
}
function team(input: PresenterInput, d: TeamData): ScreenModel {
  const t = input.t;
  const c = input.snapshot.context,
    manager = managingParent(c),
    teacher = rosterTeacher(c, d.teacherRosterRequestAllowed);
  if (!currentScope(input.route, c, d) || (!manager && !teacher)) return unavailable(t, 'TM1');
  const subject = d.subject,
    items: Panel[] = [];
  if (teacher && subject.source === 'district' && d.schoolSupport?.canManage === true)
    items.push(schoolTeamPanel(t, d.schoolSupport, subject));
  if (manager) {
    const members = d.members.filter((m) => m.kind === 'profile');
    items.push(
      panel(
        t('invitation.team.peoplePanel'),
        members.length
          ? members.map((m) =>
              row(
                m.label,
                m.relationshipLabel + ' · ' + m.originLabel,
                link(t('invitation.team.viewAccess'), 'AC2', resource(m, subject)),
              ),
            )
          : [text(t('invitation.team.noAdditionalPeople'))],
      ),
    );
    const school = d.members.filter((m) => m.kind === 'school-assignment');
    if (school.length)
      items.push(
        panel(
          t('invitation.team.schoolAssignments'),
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
          t('invitation.team.removalRequests'),
          d.removalRequests.map((r) =>
            row(
              r.personLabel,
              t('invitation.team.askedToEnd'),
              link(t('invitation.team.reviewRequest'), 'TM1', { ...resource(r, subject), subview: 'confirm-stop' }),
            ),
          ),
        ),
      );
      if (selected)
        items.push(
          panel(t('invitation.team.confirmRemovalPanel'), [
            text(
              t('invitation.team.endAccessPrompt', {
                name: selected.personLabel,
                learner: subject.learnerName,
                school: subject.sourceLabel,
              }),
            ),
            actions(
              boundCommand('confirmStop', t('invitation.team.confirmRequestedRemoval'), selected, 'danger'),
              link(t('invitation.team.keepPending'), 'TM1', subjectRoute(subject)),
            ),
          ]),
        );
    }
  }
  const invitations = d.invitations.filter(
    (i) => manager || (i.flow === 'teacher-guardian' && i.issuerId === c?.principalId),
  );
  items.push(
    panel(teacher ? t('invitation.team.myGuardianRequests') : t('invitation.team.invitationsPanel'), [
      ...(invitations.length
        ? invitations.map((i) =>
            row(
              i.recipientLabel,
              flowName(t, i.flow) + ' · ' + statusName(t, i.status),
              link(t('invitation.team.viewActivity'), 'INV2', resource(i, subject)),
            ),
          )
        : [
            text(
              teacher
                ? t('invitation.team.noContactRequests')
                : t('invitation.team.noInvitations'),
            ),
          ]),
      actions(
        link(
          teacher ? t('invitation.team.requestGuardianConfirmation') : t('workspace.home.inviteSomeone'),
          'INV1',
          subjectRoute(subject),
          'primary',
        ),
        link(t('invitation.team.changeLearnerOrSource'), 'AC1'),
      ),
    ]),
  );
  return {
    id: 'TM1',
    title: teacher
      ? d.schoolSupport
        ? t('invitation.team.schoolLearnerTeam')
        : t('invitation.team.guardianContactRequests')
      : t('invitation.team.learnerTeam'),
    description: subject.learnerName + ' · ' + subject.sourceLabel,
    panels: items,
  };
}
function compose(input: PresenterInput, d: ComposeData): ScreenModel {
  const t = input.t;
  const c = input.snapshot.context,
    manager = managingParent(c),
    teacher = rosterTeacher(c, d.teacherRosterRequestAllowed),
    s = d.subject,
    values = input.values;
  if (input.route.subview === 'school-support')
    return d.schoolSupport ? addSchoolSupport(input, d, d.schoolSupport) : unavailable(t, 'INV1');
  if (!currentScope(input.route, c, d) || (!manager && !teacher) || !d.operationId)
    return unavailable(t, 'INV1');
  const offers = d.offers.filter((o) =>
    teacher ? o.flow === 'teacher-guardian' : o.flow !== 'teacher-guardian',
  );
  const selected = offers.find((x) => x.flow === values.flow) || (!values.flow ? offers[0] : undefined);
  if (!selected) return unavailable(t, 'INV1');
  const checked = selected.scopes.filter((x) =>
    values['scope.' + x.id] === undefined ? x.selected : values['scope.' + x.id] === 'true',
  );
  const email = (values.recipientEmail || '').trim();
  const duration = values.duration || selected.defaultDuration || '';
  const validDuration = !selected.durations.length || selected.durations.some((x) => x.id === duration);
  const validEmail = email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const submit: Control = {
    label: teacher ? t('invitation.compose.sendContactRequest') : t('invitation.compose.sendInvitation'),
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
    row(t('common.learner'), s.learnerName, link(t('invitation.compose.chooseAnotherLearner'), 'AC1')),
    row(t('common.source'), s.sourceLabel),
  ];
  if (!teacher)
    fields.push({
      kind: 'select',
      key: 'flow',
      label: t('common.relationship'),
      value: selected.flow,
      options: offers.map((x) => ({ value: x.flow, label: flowName(t, x.flow) })),
      required: true,
    });
  fields.push({
    kind: 'input',
    key: 'recipientEmail',
    label: teacher ? t('invitation.compose.guardianEmail') : t('invitation.compose.recipientEmail'),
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
        label: t('invitation.compose.accessDuration'),
        options: selected.durations.map((x) => ({ value: x.id, label: x.label })),
        value: duration,
        required: true,
      });
  }
  fields.push(
    text(
      teacher
        ? t('invitation.compose.teacherNote')
        : t('invitation.compose.recipientNote'),
    ),
    actions(submit, link(t('common.cancel'), 'TM1', subjectRoute(s))),
  );
  return {
    id: 'INV1',
    title: teacher ? t('invitation.team.requestGuardianConfirmation') : t('invitation.compose.title'),
    panels: [panel(t('invitation.compose.detailsPanel'), fields)],
  };
}

function activity(input: PresenterInput, d: ActivityData): ScreenModel {
  const t = input.t;
  const c = input.snapshot.context,
    manager = managingParent(c),
    request = d.flow === 'teacher-guardian';
  const ownRequest =
    request && rosterTeacher(c, d.teacherRosterRequestAllowed) && c?.principalId === d.issuerId;
  if (!currentScope(input.route, c, d) || !currentRecord(input.route, d) || (!manager && !ownRequest))
    return unavailable(t, 'INV2');
  const subject = d.subject,
    pending = d.status === 'pending',
    canReissue = pending || d.status === 'expired';
  const summary: Item[] = [
    row(t('invitation.activity.recipient'), d.recipientLabel),
    row(t('invitation.activity.status'), statusName(t, d.status)),
    row(t('common.relationship'), flowName(t, d.flow)),
  ];
  if (!request && d.scopes.length)
    summary.push(row(t('invitation.activity.offeredPermissions'), d.scopes.map((x) => x.label).join(' · ')));
  if (d.replacementRequested) summary.push(text(t('invitation.activity.freshMessageRequested')));
  const controls: Control[] = [];
  if (canReissue && ((!request && manager) || ownRequest))
    controls.push(
      boundCommand(
        request ? 'resendRequest' : 'resend',
        request ? t('invitation.activity.sendFreshRequest') : t('invitation.activity.sendReplacementLink'),
        d,
      ),
    );
  const canWithdraw = pending && ((!request && manager) || (ownRequest && !d.claimReviewed));
  if (canWithdraw) {
    if (input.route.subview === 'confirm-withdraw') {
      summary.push(
        text(
          request
            ? t('invitation.activity.withdrawRequestPrompt')
            : t('invitation.activity.withdrawOfferPrompt', {
                learner: subject.learnerName,
                school: subject.sourceLabel,
              }),
        ),
      );
      controls.push(
        boundCommand(request ? 'withdrawRequest' : 'withdraw', t('invitation.activity.confirmWithdrawal'), d, 'danger'),
        link(t('invitation.team.keepPending'), 'INV2', resource(d, subject)),
      );
    } else
      controls.push(
        link(
          request ? t('invitation.activity.withdrawRequest') : t('invitation.activity.withdrawInvitation'),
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
    summary.push(text(t('invitation.activity.nomineeVerified')));
    controls.push(
      boundCommand('approveNominee', t('invitation.activity.offerParentAccess'), d),
      boundCommand('declineNominee', t('invitation.activity.declineNominee'), d, 'danger'),
    );
  }
  if (ownRequest) summary.push(text(t('invitation.activity.teacherContactNote')));
  if (manager && d.status === 'accepted' && d.membership)
    controls.push(link(t('invitation.activity.reviewMembership'), 'AC2', resource(d.membership, subject)));
  controls.push(
    link(
      ownRequest ? t('invitation.activity.myGuardianRequests') : t('invitation.team.learnerTeam'),
      'TM1',
      subjectRoute(subject),
    ),
  );
  summary.push(actions(...controls));
  return {
    id: 'INV2',
    title: request ? t('invitation.activity.requestTitle') : t('invitation.activity.title'),
    description: subject.learnerName + ' · ' + subject.sourceLabel,
    ...(d.receipt === 'existing-pending'
      ? { notice: t('invitation.activity.existingPendingNotice') }
      : {}),
    panels: [
      panel(t('invitation.compose.detailsPanel'), summary),
      panel(
        t('invitation.activity.deliveryHistory'),
        d.deliveries.length
          ? d.deliveries.map((v) =>
              row(
                v.versionLabel,
                t('deliveryStatus.' + v.status) +
                  (v.current ? t('invitation.activity.currentSuffix') : t('invitation.activity.retiredSuffix')),
              ),
            )
          : [text(t('invitation.activity.noDeliveryReceipt'))],
      ),
      ...(d.activity.length && !ownRequest
        ? [panel(t('invitation.activity.activityPanel'), d.activity.map(text))]
        : []),
    ],
  };
}
function safeMask(value: string | undefined): string | undefined {
  // A clear recipient address must never accidentally be rendered by a public preflight.
  return value && value.length < 256 && /^[^\s@]{0,2}[•*…]+@[^\s@]+$/.test(value) ? value : undefined;
}
function terminal(
  t: Translate,
  linkResult: Exclude<LinkResult, 'active'>,
  ref: InvitationRef,
  replacementRequested = false,
): ScreenModel {
  const title = t('invitation.terminal.' + linkResult + '.title');
  const body = t('invitation.terminal.' + linkResult + '.body');
  const controls: Control[] = [];
  if (linkResult === 'expired' && !replacementRequested)
    controls.push(boundCommand('requestReplacement', t('invitation.terminal.requestNewLink'), ref));
  if (linkResult === 'consumed')
    controls.push(boundCommand('lookupExisting', t('invitation.terminal.checkExistingAccess'), ref));
  return {
    id: 'INV6',
    title,
    panels: [
      panel(t('invitation.terminal.panel'), [
        text(body),
        ...(replacementRequested && linkResult === 'expired'
          ? [text(t('invitation.terminal.replacementRequested'))]
          : []),
        ...(controls.length ? [actions(...controls)] : []),
      ]),
    ],
  };
}
function notice(input: PresenterInput, d: NoticeData): ScreenModel {
  const t = input.t;
  if (!currentRecord(input.route, d)) return unavailable(t, 'INV3');
  if (d.link !== 'active') return { ...terminal(t, d.link, d), id: 'INV3' };
  const mask = safeMask(d.maskedAddress);
  return {
    id: 'INV3',
    title: t('invitation.notice.title'),
    panels: [
      panel(t('invitation.notice.panel'), [
        ...(mask ? [row(t('invitation.notice.sentTo'), mask)] : []),
        text(t('invitation.notice.continueNote')),
        actions(link(t('invitation.notice.continueSecurely'), 'INV4', resource(d), 'primary')),
      ]),
    ],
  };
}
function identity(input: PresenterInput, d: IdentityData): ScreenModel {
  const t = input.t;
  if (!currentRecord(input.route, d)) return unavailable(t, 'INV4');
  if (d.link && d.link !== 'active') return { ...terminal(t, d.link, d), id: 'INV4' };
  const mask = safeMask(d.maskedAddress),
    items: Item[] = mask ? [row(t('invitation.identity.invitedAddress'), mask)] : [];
  if (d.session === 'wrong-account') {
    items.push(
      text(t('invitation.identity.wrongAccount')),
      actions(boundCommand('switchAccount', t('invitation.identity.switchAccount'), d)),
    );
  } else if (d.session === 'email-unverified') {
    items.push(
      text(t('invitation.identity.verifyAddressNote')),
      actions(
        boundCommand('verifyEmail', t('invitation.identity.verifyMyEmail'), d),
        again(t('invitation.identity.haveVerified')),
      ),
    );
  } else if (d.session === 'verified-for-invitation' && input.snapshot.context?.principalId) {
    items.push(
      text(
        d.roleConflict
          ? t('invitation.identity.roleConflictNote')
          : t('invitation.identity.continueToReview'),
      ),
      actions(
        link(t('invitation.identity.reviewThisInvitation'), 'INV5', resource(d), 'primary'),
        ...(d.roleConflict ? [link(t('invitation.identity.keepCurrentRole'), 'AC1')] : []),
        boundCommand('switchAccount', t('invitation.identity.switchAccount'), d, 'secondary'),
      ),
    );
  } else {
    items.push(
      text(t('invitation.identity.signInNote')),
      actions(
        boundCommand('startSignIn', t('account.welcome.signIn'), d),
        ...(d.allowSignup
          ? [boundCommand('startSignup', t('invitation.identity.createAccount'), d, 'secondary')]
          : []),
      ),
    );
  }
  return {
    id: 'INV4',
    title: t('invitation.identity.title'),
    panels: [panel(t('invitation.identity.panel'), items)],
  };
}
function review(input: PresenterInput, d: RecipientData): ScreenModel {
  const t = input.t;
  if (!currentRecord(input.route, d)) return unavailable(t, 'INV5');
  const step = recipientStep(d);
  if (step === 'terminal' && d.link !== 'active') return { ...terminal(t, d.link, d), id: 'INV5' };
  if (
    step === 'authenticate' ||
    !d.verifiedRecipientId ||
    input.snapshot.context?.principalId !== d.verifiedRecipientId
  ) {
    return {
      id: 'INV5',
      title: t('invitation.review.verifyTitle'),
      panels: [
        panel(t('invitation.identity.panel'), [
          text(t('invitation.review.detailsPrivate')),
          actions(link(t('invitation.review.verifyMyAccount'), 'INV4', resource(d), 'primary')),
        ]),
      ],
    };
  }
  if (step === 'roster-wait' || step === 'parent-wait' || step === 'parent-declined') {
    const wording =
      step === 'roster-wait'
        ? [t('invitation.review.rosterWait.title'), t('invitation.review.rosterWait.body')]
        : step === 'parent-wait'
          ? [t('invitation.review.parentWait.title'), t('invitation.review.parentWait.body')]
          : [t('invitation.review.parentDeclined.title'), t('invitation.review.parentDeclined.body')];
    return {
      id: 'INV5',
      title: wording[0],
      panels: [
        panel(t('invitation.review.guardianRequestPanel'), [
          text(wording[1]),
          actions(
            again(t('invitation.review.checkCurrentStatus')),
            ...(step !== 'parent-declined'
              ? [boundCommand('decline', t('invitation.review.declineThisRequest'), d, 'secondary')]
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
    return unavailable(t, 'INV5');
  const guardian = step === 'guardian-confirm',
    second = d.flow === 'parent-second',
    verifiedSecond = d.coParentProof === 'independently-verified';
  if (guardian && s.source !== 'district') return unavailable(t, 'INV5');
  const fields: Item[] = [
    row(guardian ? t('invitation.review.requestFrom') : t('invitation.review.offeredBy'), d.issuerLabel),
    row(t('common.learner'), s.learnerName),
    row(t('common.source'), s.sourceLabel),
    row(t('common.relationship'), flowName(t, d.flow)),
    row(t('invitation.review.accessOffered'), d.scopes.map((x) => x.label).join(' · ')),
  ];
  if (d.durationLabel) fields.push(row(t('invitation.review.duration'), d.durationLabel));
  if (guardian)
    fields.push(
      text(
        d.parentDecision === 'returning-parent'
          ? t('invitation.review.returningParentNote')
          : t('invitation.review.guardianMatchNote'),
      ),
    );
  if (second)
    fields.push(
      text(
        verifiedSecond
          ? t('invitation.review.verifiedSecondNote')
          : t('invitation.review.ordinarySecondNote'),
      ),
    );
  if (second && d.coParentProof === 'proof-requested')
    fields.push(text(t('invitation.review.parentVerificationPending')));
  const acceptLabel = guardian
    ? t('invitation.review.confirmGuardianConnection')
    : second && verifiedSecond
      ? t('invitation.review.acceptVerifiedParentRole')
      : t('invitation.review.acceptOfferedAccess');
  fields.push(
    actions(
      boundCommand(guardian ? 'confirmGuardian' : 'accept', acceptLabel, d),
      ...(second && d.coParentProof === 'ordinary-offer'
        ? [boundCommand('requestParentProof', t('invitation.review.requestParentVerification'), d, 'secondary')]
        : []),
      boundCommand('decline', t('invitation.review.decline'), d, 'secondary'),
    ),
  );
  return {
    id: 'INV5',
    title: guardian ? t('invitation.review.confirmGuardianTitle') : t('invitation.review.title'),
    panels: [panel(t('invitation.review.decisionPanel'), fields)],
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
  const t = input.t;
  if (!currentRecord(input.route, d)) return unavailable(t, 'INV6');
  if (d.result === 'no-active-membership')
    return {
      id: 'INV6',
      title: t('invitation.result.noActiveTitle'),
      panels: [
        panel(t('invitation.result.currentAccessPanel'), [text(t('invitation.result.noActiveBody'))]),
      ],
    };
  if (d.result === 'current-offer')
    return {
      id: 'INV6',
      title: t('invitation.result.readyTitle'),
      panels: [
        panel(t('invitation.result.continuePanel'), [
          actions(link(t('invitation.result.reviewTheInvitation'), 'INV4', resource(d), 'primary')),
        ]),
      ],
    };
  if (d.result !== 'active-membership') return terminal(t, d.result, d, d.replacementRequested);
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
    return unavailable(t, 'INV6');
  const home = a.role === 'parent' && a.subject.source === 'district' ? 'P2' : roleHomes[a.role];
  const items: Item[] = [
    row(t('common.learner'), a.subject.learnerName),
    row(t('common.source'), a.subject.sourceLabel),
    actions(link(t('common.openMyWorkspace'), home, subjectRoute(a.subject), 'primary')),
  ];
  if (a.role === 'second' && !a.verifiedParent) {
    if (d.coParentProof === 'independently-verified')
      items.push(
        actions(boundCommand('confirmParentAuthority', t('invitation.result.confirmVerifiedParentRole'), d)),
      );
    else if (d.coParentProof === 'ordinary-offer')
      items.push(
        actions(boundCommand('requestParentProof', t('invitation.review.requestParentVerification'), d, 'secondary')),
      );
    else if (d.coParentProof === 'proof-requested')
      items.push(
        text(t('invitation.result.parentVerificationPending')),
        actions(again(t('invitation.review.checkCurrentStatus'))),
      );
  }
  return {
    id: 'INV6',
    title: t('invitation.result.accessReadyTitle'),
    panels: [panel(t('invitation.result.activeRelationshipPanel'), items)],
  };
}
function membership(input: PresenterInput, d: MemberData): ScreenModel {
  const t = input.t;
  const c = input.snapshot.context,
    s = d.subject,
    route = input.route;
  if (!currentScope(route, c, d) || !managingParent(c) || !currentRecord(route, d))
    return unavailable(t, 'AC2');
  const fields: Item[] = [
    row(t('invitation.membership.person'), d.memberLabel),
    row(t('invitation.membership.role'), d.roleLabel),
    row(t('common.learner'), s.learnerName),
    row(t('common.source'), s.sourceLabel),
    row(t('invitation.membership.origin'), d.originLabel),
  ];
  const close = link(t('invitation.team.learnerTeam'), 'TM1', subjectRoute(s)),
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
    fields.push(text(t('invitation.membership.schoolRecordNote')), actions(close));
  } else {
    if (d.otherProfileSources.length)
      fields.push(row(t('invitation.membership.otherSources'), d.otherProfileSources.join(' · ')));
    if (route.subview === 'remove' && remove) {
      fields.push(
        text(
          t('invitation.membership.removePrompt', {
            name: d.memberLabel,
            learner: s.learnerName,
            school: s.sourceLabel,
          }),
        ),
      );
      if (d.isVerifiedParent) fields.push(text(t('invitation.membership.anotherParentRemains')));
      fields.push(
        actions(
          boundCommand('removeMembership', t('invitation.membership.confirmRemoval'), d, 'danger'),
          link(t('common.keepAccess'), 'AC2', resource(d, s)),
        ),
      );
    } else if (route.subview === 'owner-review' && reviewOwner) {
      const kind = input.values.ownerRequest === 'closure' ? 'closure' : 'transfer';
      fields.push(
        {
          kind: 'select',
          key: 'ownerRequest',
          label: t('invitation.membership.requestType'),
          value: kind,
          options: [
            { value: 'transfer', label: t('invitation.membership.transferOwnership') },
            { value: 'closure', label: t('invitation.membership.reviewClosure') },
          ],
        },
        text(t('invitation.membership.reviewContinuesNote')),
        actions(
          boundCommand('requestOwnerReview', t('common.submitForReview'), d, 'primary', { requestType: kind }),
          link(t('common.cancel'), 'AC2', resource(d, s)),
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
            label: t('invitation.compose.accessDuration'),
            value: duration,
            options: d.durations.map((x) => ({ value: x.id, label: x.label })),
          });
        const save = boundCommand('saveMembership', t('invitation.membership.savePermissions'), d, 'primary', {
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
            t('invitation.membership.activePermissions'),
            d.scopes
              .filter((x) => x.selected)
              .map((x) => x.label)
              .join(' · '),
          ),
        );
      if (d.isVerifiedParent && !d.anotherVerifiedParentRemains)
        fields.push(text(t('invitation.membership.lastVerifiedParent')));
      fields.push(
        actions(
          ...(remove
            ? [
                link(
                  t('invitation.membership.removeThisMembership'),
                  'AC2',
                  { ...resource(d, s), subview: 'remove' },
                  'danger',
                ),
              ]
            : []),
          ...(reviewOwner
            ? [
                link(t('invitation.membership.requestReview'), 'AC2', {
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
  return {
    id: 'AC2',
    title: t('invitation.membership.title'),
    panels: [panel(d.memberLabel, fields)],
  };
}

export function invitationScreen(input: PresenterInput): ScreenModel {
  const t = input.t;
  const d = input.snapshot.invitations;
  if (!d) return unavailable(t, input.route.screen);
  if (input.route.screen === 'ST1') {
    if (input.route.source !== 'district' || !input.route.learnerId) return unavailable(t, 'ST1');
    if (
      !input.route.subview &&
      d.kind === 'team' &&
      d.schoolSupport?.canManage === true &&
      currentScope(input.route, input.snapshot.context, d) &&
      rosterTeacher(input.snapshot.context, d.teacherRosterRequestAllowed)
    )
      return {
        id: 'ST1',
        title: t('invitation.schoolTeam.title'),
        description: d.subject.learnerName + ' · ' + d.subject.sourceLabel,
        panels: [schoolTeamPanel(t, d.schoolSupport, d.subject, true)],
      };
    if (input.route.subview === 'add' && d.kind === 'compose' && d.schoolSupport)
      return addSchoolSupport(input, d, d.schoolSupport);
    if (['member', 'receipt', 'remove'].includes(input.route.subview || '') && d.kind === 'school-support')
      return schoolMember(input, d);
    return unavailable(t, 'ST1');
  }
  if (d.kind === 'school-support') return schoolMember(input, d);
  switch (input.route.screen) {
    case 'TM1':
      return d.kind === 'team' ? team(input, d) : unavailable(t, 'TM1');
    case 'INV1':
      return d.kind === 'compose' ? compose(input, d) : unavailable(t, 'INV1');
    case 'INV2':
      return d.kind === 'activity' ? activity(input, d) : unavailable(t, 'INV2');
    case 'INV3':
      return d.kind === 'notice' ? notice(input, d) : unavailable(t, 'INV3');
    case 'INV4':
      return d.kind === 'identity' ? identity(input, d) : unavailable(t, 'INV4');
    case 'INV5':
      return d.kind === 'review' ? review(input, d) : unavailable(t, 'INV5');
    case 'INV6':
      return d.kind === 'result' ? result(input, d) : unavailable(t, 'INV6');
    case 'AC2':
      return d.kind === 'membership' ? membership(input, d) : unavailable(t, 'AC2');
    default:
      return unavailable(t, input.route.screen);
  }
}
