import type { JourneyBindings, AdultSession } from './transport';
import type {
  InvitationData,
  InvitationSubject,
  SchoolSupportMember,
  SchoolSupportTeam,
} from './invitations';
import type { Action, JourneyContext, Outcome, Route, Translate, Values } from './ui';
import type { WorkspaceData } from './workspaces';
type Request = NonNullable<JourneyBindings['workspaceRequest']>;
type Write = Extract<Action, { kind: 'command' }>;
type Json = Record<string, unknown>;
const base = '/api/bff/family/api/family/school-support';
const schoolPermissions = new Set(['School support work', 'School support notes']);
function permissionList(raw: unknown): string[] | undefined {
  const ps = strings(raw);
  return ps && ps.every((p) => schoolPermissions.has(p)) ? ps : undefined;
}
const roleIds = new Set(['therapist', 'aide', 'intervention']);
const roleLabelOf = (t: Translate, role: string) => t('school.roles.' + role);
const scopeSlugs: Readonly<Record<string, string>> = {
  'School support work': 'supportWork',
  'School support notes': 'supportNotes',
};
const scopeLabelOf = (t: Translate, id: string) => t('school.permissions.' + (scopeSlugs[id] ?? id));
const displayRoles: Readonly<Record<string, AdultSession['role']>> = {
  therapist: 'therapist',
  aide: 'caregiver',
  intervention: 'teacher',
};
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined);
const obj = (v: unknown): Json | undefined =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : undefined;
function rows(v: unknown): Json[] | undefined {
  return Array.isArray(v) && v.every((x) => obj(x)) ? (v as Json[]) : undefined;
}
function seg(v: string) {
  return encodeURIComponent(v);
}
function strings(v: unknown): string[] | undefined {
  return Array.isArray(v) && v.every((x) => typeof x === 'string' && x.trim()) ? v : undefined;
}
const denied = (t: Translate): Outcome<never> => ({
  ok: false,
  reason: 'denied',
  message: t('school.errors.assignmentUnavailable'),
});
const stale = (t: Translate): Outcome<never> => ({
  ok: false,
  reason: 'conflict',
  message: t('school.errors.teamChanged'),
});
const invalid = (t: Translate): Outcome<never> => ({
  ok: false,
  reason: 'invalid',
  message: t('school.errors.selectEligible'),
});
const missing = (t: Translate): Outcome<never> => ({
  ok: false,
  reason: 'unavailable',
  message: t('school.errors.notVerified'),
  dependency: 'school-support-service',
});
const ok = <T>(value: T): Outcome<T> => ({ ok: true, value });
export interface SchoolSeat {
  id: string;
  learnerId: string;
  learnerName: string;
  schoolId: string;
  schoolLabel: string;
  role: string;
  roleLabel: string;
  revision: string;
  permissions: string[];
}
export async function mySchoolSeats(
  request: Request,
  t: Translate,
  session: AdultSession,
  signal?: AbortSignal,
): Promise<Outcome<SchoolSeat[]>> {
  const data = obj(await request(base + '/mine', { method: 'GET', signal })),
    entries = rows(data?.memberships);
  if (!data || data.principalId !== session.principalId || !entries) return denied(t);
  const seats: SchoolSeat[] = [];
  for (const m of entries) {
    const id = text(m.id),
      learnerId = text(m.learnerId),
      learnerName = text(m.learnerName),
      schoolId = text(m.schoolId),
      role = text(m.role),
      revision = text(m.revision),
      perms = permissionList(m.permissions);
    if (!id || !learnerId || !learnerName || !schoolId || !role || !roleIds.has(role) || !revision || !perms)
      return missing(t);
    if (
      m.status !== 'active' ||
      displayRoles[role] !== session.role ||
      !perms.includes('School support work')
    )
      continue;
    seats.push({
      id,
      learnerId,
      learnerName,
      schoolId,
      schoolLabel: text(m.schoolName) || t('school.workspaceFallback'),
      role,
      roleLabel: roleLabelOf(t, role),
      revision,
      permissions: perms,
    });
  }
  return ok(seats);
}
export function schoolWorkSummary(seat: SchoolSeat): NonNullable<WorkspaceData['schoolSupport']> {
  return {
    membershipId: seat.id,
    roleLabel: seat.roleLabel,
    schoolLabel: seat.schoolLabel,
    revision: seat.revision,
  };
}
function schoolScope(c: JourneyContext, r: Route): boolean {
  return (
    c.source === 'district' && r.source === 'district' && !!c.learnerId && r.learnerId === c.learnerId
  );
}
function assignmentInstruction(raw: unknown): { instruction?: string } | undefined {
  if (raw == null) return {};
  if (typeof raw !== 'string') return undefined;
  const instruction = raw.trim();
  return instruction.length > 500 ? undefined : instruction ? { instruction } : {};
}
function noteRow(x: Json, principalId: string) {
  const id = text(x.id),
    body = text(x.body),
    createdAt = text(x.createdAt);
  return id && body && createdAt && x.authorId === principalId ? { id, body, createdAt } : undefined;
}
export async function readSchoolWork(
  request: Request,
  t: Translate,
  route: Route,
  c: JourneyContext,
  seat: SchoolSeat,
  signal?: AbortSignal,
): Promise<Outcome<Partial<WorkspaceData>>> {
  if (
    !schoolScope(c, route) ||
    !seat.permissions.includes('School support work') ||
    seat.learnerId !== c.learnerId ||
    seat.id !== route.recordId ||
    (route.revision && route.revision !== seat.revision)
  )
    return stale(t);
  const data = obj(
      await request(base + '/memberships/' + seg(seat.id) + '/work', { method: 'GET', signal }),
    ),
    notes = rows(data?.notes);
  if (
    !data ||
    data.principalId !== c.principalId ||
    data.membershipId !== seat.id ||
    data.learnerId !== seat.learnerId ||
    data.schoolId !== seat.schoolId ||
    data.revision !== seat.revision ||
    !notes
  )
    return denied(t);
  const instruction = assignmentInstruction(data.instruction);
  if (!instruction) return missing(t);
  const projected = notes.map((n) => noteRow(n, c.principalId));
  if (projected.some((x) => !x)) return denied(t);
  return ok({
    schoolSupport: {
      ...schoolWorkSummary(seat),
      ...instruction,
      notes: projected.filter((x) => x !== undefined),
    },
  });
}
export async function saveSchoolWork(
  request: Request,
  t: Translate,
  route: Route,
  c: JourneyContext,
  action: Write,
  values: Values,
  seat: SchoolSeat,
  requestId: string,
  signal?: AbortSignal,
): Promise<Outcome<{ message: string }>> {
  const p = action.params;
  if (
    !seat.permissions.includes('School support notes') ||
    route.subview !== 'school-support-work' ||
    !schoolScope(c, route) ||
    p?.source !== 'district' ||
    p.learnerId !== seat.learnerId ||
    p.membershipId !== seat.id ||
    p.revision !== seat.revision ||
    route.recordId !== seat.id
  )
    return denied(t);
  const body = values.body?.trim();
  if (!body || body.length > 2000)
    return {
      ok: false,
      reason: 'invalid',
      message: t('school.errors.noteLength'),
    };
  const current = await readSchoolWork(request, t, route, c, seat, signal);
  if (!current.ok) return current;
  const res = obj(
    await request(base + '/memberships/' + seg(seat.id) + '/work', {
      method: 'POST',
      body: { body, revision: seat.revision, clientRequestId: requestId },
      signal,
    }),
  );
  const note = obj(res?.note);
  if (
    !res ||
    res.membershipId !== seat.id ||
    res.learnerId !== seat.learnerId ||
    res.schoolId !== seat.schoolId ||
    !text(res.revision) ||
    !note ||
    !noteRow(note, c.principalId) ||
    note.body !== body
  )
    return missing(t);
  return ok({ message: t('school.noteRecorded') });
}
interface Team {
  subject: InvitationSubject;
  schoolId: string;
  data: SchoolSupportTeam;
}
function teamView(raw: unknown, t: Translate, context: JourneyContext): Outcome<Team> {
  const wire = obj(raw),
    members = rows(wire?.members),
    eligible = rows(wire?.eligibleStaff);
  if (
    !wire ||
    context.role !== 'teacher' ||
    context.source !== 'district' ||
    !context.permissions.includes('Roster') ||
    wire.teacherId !== context.principalId ||
    wire.learnerId !== context.learnerId ||
    !text(wire.schoolId) ||
    !text(wire.learnerName) ||
    wire.canManage !== true ||
    !text(wire.revision) ||
    !members ||
    !eligible
  )
    return denied(t);
  const mapped: SchoolSupportMember[] = [];
  for (const m of members) {
    const id = text(m.id),
      user = text(m.staffUserId),
      label = text(m.displayName),
      role = text(m.role),
      rev = text(m.revision),
      perms = permissionList(m.permissions);
    if (!id || !user || !label || !role || !roleIds.has(role) || !rev || !perms) return missing(t);
    if (m.status !== 'active') continue;
    const instruction = assignmentInstruction(m.instruction);
    if (!instruction) return missing(t);
    mapped.push({
      ...instruction,
      recordId: id,
      revision: rev,
      staffUserId: user,
      label,
      roleId: role,
      roleLabel: roleLabelOf(t, role),
      scopes: perms.map((id) => ({ id, label: scopeLabelOf(t, id) })),
    });
  }
  const choices: SchoolSupportTeam['eligibleStaff'][number][] = [];
  for (const e of eligible) {
    const user = text(e.staffUserId),
      label = text(e.displayName),
      staffRoles = strings(e.roles);
    if (!user || !label || !staffRoles || staffRoles.some((id) => !roleIds.has(id))) return missing(t);
    choices.push({ staffUserId: user, label, roleIds: staffRoles });
  }
  const offeredRoleIds = new Set(choices.flatMap((c) => c.roleIds));
  return ok({
    subject: {
      learnerId: context.learnerId!,
      learnerName: String(wire.learnerName),
      source: 'district',
      sourceLabel: text(wire.schoolName) || t('transport.districtWorkspace'),
    },
    schoolId: String(wire.schoolId),
    data: {
      canManage: true,
      operationId: String(wire.revision),
      roles: [...offeredRoleIds].map((id) => ({ id, label: roleLabelOf(t, id) })),
      eligibleStaff: choices,
      members: mapped,
    },
  });
}
export async function fetchSchoolTeam(
  request: Request,
  t: Translate,
  c: JourneyContext,
  signal?: AbortSignal,
): Promise<Outcome<Team>> {
  if (
    !c.learnerId ||
    c.role !== 'teacher' ||
    c.source !== 'district' ||
    !c.permissions.includes('Roster')
  )
    return denied(t);
  return teamView(
    await request(base + '/learners/' + seg(c.learnerId) + '/team', { method: 'GET', signal }),
    t,
    c,
  );
}
export function projectSchoolTeam(t: Translate, route: Route, c: JourneyContext, team: Team): Outcome<InvitationData> {
  const shared = {
    principalId: c.principalId,
    subject: team.subject,
    teacherRosterRequestAllowed: true,
  };
  if (route.screen === 'TM1' || (route.screen === 'ST1' && !route.subview && !route.recordId))
    return ok({
      kind: 'team',
      ...shared,
      members: [],
      invitations: [],
      removalRequests: [],
      schoolSupport: team.data,
    });
  if (
    (route.screen === 'INV1' && route.subview === 'school-support') ||
    (route.screen === 'ST1' && route.subview === 'add' && !route.recordId)
  )
    return ok({
      kind: 'compose',
      ...shared,
      offers: [],
      operationId: team.data.operationId,
      schoolSupport: team.data,
    });
  if (
    route.screen === 'AC2' ||
    route.screen === 'INV2' ||
    route.screen === 'INV6' ||
    (route.screen === 'ST1' && ['member', 'receipt', 'remove'].includes(route.subview || ''))
  ) {
    const member = team.data.members.find((m) => m.recordId === route.recordId);
    if (!member || (route.revision && member.revision !== route.revision)) return stale(t);
    return ok({ kind: 'school-support', ...shared, canManage: true, member });
  }
  return missing(t);
}
export async function changeSchoolTeam(
  request: Request,
  t: Translate,
  r: Route,
  c: JourneyContext,
  a: Write,
  signal?: AbortSignal,
): Promise<Outcome<{ route: Route; message: string }>> {
  if (
    !schoolScope(c, r) ||
    (r.screen !== 'ST1' && r.subview !== 'school-support' && r.subview !== 'remove-school-support') ||
    a.params?.source !== 'district' ||
    a.params.learnerId !== c.learnerId
  )
    return denied(t);
  const read = await fetchSchoolTeam(request, t, c, signal);
  if (!read.ok) return read;
  const { data, schoolId } = read.value,
    params = a.params,
    path = base + '/learners/' + seg(c.learnerId!) + '/team/members';
  const landing: Route = { screen: 'ST1', learnerId: c.learnerId, source: 'district' };
  if (a.name === 'invitations.addSchoolSupport') {
    if (
      !(
        (r.screen === 'INV1' && r.subview === 'school-support') ||
        (r.screen === 'ST1' && r.subview === 'add')
      ) ||
      params.operationId !== data.operationId
    )
      return stale(t);
    const person = data.eligibleStaff.find(
      (s) => s.staffUserId === params.staffUserId && s.roleIds.includes(params.roleId),
    );
    if (!person || data.members.some((m) => m.staffUserId === params.staffUserId)) return invalid(t);
    const instruction = assignmentInstruction(params.instruction);
    if (!instruction)
      return {
        ok: false,
        reason: 'invalid',
        message: t('school.errors.instructionLength'),
      };
    const next = teamView(
      await request(path, {
        method: 'POST',
        body: {
          staffUserId: person.staffUserId,
          role: params.roleId,
          revision: data.operationId,
          ...instruction,
        },
        signal,
      }),
      t,
      c,
    );
    if (
      !next.ok ||
      next.value.schoolId !== schoolId ||
      !next.value.data.members.some(
        (m) =>
          m.staffUserId === person.staffUserId &&
          m.roleId === params.roleId &&
          (!instruction.instruction || m.instruction === instruction.instruction),
      )
    )
      return missing(t);
    return ok({ route: landing, message: t('school.staffAssigned') });
  }
  if (a.name === 'invitations.removeSchoolSupport') {
    if (
      !(
        (r.screen === 'AC2' && r.subview === 'remove-school-support') ||
        (r.screen === 'ST1' && r.subview === 'remove')
      ) ||
      !r.recordId ||
      r.recordId !== params.recordId
    )
      return denied(t);
    const member = data.members.find((m) => m.recordId === params.recordId);
    if (!member || member.revision !== params.revision || r.revision !== params.revision) return stale(t);
    const next = teamView(
      await request(path + '/' + seg(member.recordId), {
        method: 'DELETE',
        body: { revision: member.revision },
        signal,
      }),
      t,
      c,
    );
    if (
      !next.ok ||
      next.value.schoolId !== schoolId ||
      next.value.data.members.some((m) => m.recordId === member.recordId)
    )
      return missing(t);
    return ok({
      route: landing,
      message: t('school.assignmentEnded'),
    });
  }
  return denied(t);
}
