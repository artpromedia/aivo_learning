import type { JourneyBindings, AdultSession } from './transport';
import type {
  InvitationData,
  InvitationSubject,
  SchoolSupportMember,
  SchoolSupportTeam,
} from './invitations';
import type { Action, JourneyContext, Outcome, Route, Values } from './ui';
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
const labels: Readonly<Record<string, string>> = {
  therapist: 'School therapist',
  aide: 'School aide',
  intervention: 'School intervention specialist',
};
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
const denied = (): Outcome<never> => ({
  ok: false,
  reason: 'denied',
  message: 'This school assignment is unavailable to the current account.',
});
const stale = (): Outcome<never> => ({
  ok: false,
  reason: 'conflict',
  message: 'The school team changed. Reload this assignment before continuing.',
});
const invalid = (): Outcome<never> => ({
  ok: false,
  reason: 'invalid',
  message: 'Select an eligible staff member and an available school role.',
});
const missing = (): Outcome<never> => ({
  ok: false,
  reason: 'unavailable',
  message: 'Current school support information could not be verified.',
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
  session: AdultSession,
  signal?: AbortSignal,
): Promise<Outcome<SchoolSeat[]>> {
  const data = obj(await request(base + '/mine', { method: 'GET', signal })),
    entries = rows(data?.memberships);
  if (!data || data.principalId !== session.principalId || !entries) return denied();
  const seats: SchoolSeat[] = [];
  for (const m of entries) {
    const id = text(m.id),
      learnerId = text(m.learnerId),
      learnerName = text(m.learnerName),
      schoolId = text(m.schoolId),
      role = text(m.role),
      revision = text(m.revision),
      perms = permissionList(m.permissions);
    if (!id || !learnerId || !learnerName || !schoolId || !role || !labels[role] || !revision || !perms)
      return missing();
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
      schoolLabel: text(m.schoolName) || 'School workspace',
      role,
      roleLabel: labels[role],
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
    return stale();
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
    return denied();
  const instruction = assignmentInstruction(data.instruction);
  if (!instruction) return missing();
  const projected = notes.map((n) => noteRow(n, c.principalId));
  if (projected.some((x) => !x)) return denied();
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
    return denied();
  const body = values.body?.trim();
  if (!body || body.length > 2000)
    return {
      ok: false,
      reason: 'invalid',
      message: 'Enter a school support note of 1–2000 characters.',
    };
  const current = await readSchoolWork(request, route, c, seat, signal);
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
    return missing();
  return ok({ message: 'Your school support note was recorded.' });
}
interface Team {
  subject: InvitationSubject;
  schoolId: string;
  data: SchoolSupportTeam;
}
function teamView(raw: unknown, context: JourneyContext): Outcome<Team> {
  const t = obj(raw),
    members = rows(t?.members),
    eligible = rows(t?.eligibleStaff);
  if (
    !t ||
    context.role !== 'teacher' ||
    context.source !== 'district' ||
    !context.permissions.includes('Roster') ||
    t.teacherId !== context.principalId ||
    t.learnerId !== context.learnerId ||
    !text(t.schoolId) ||
    !text(t.learnerName) ||
    t.canManage !== true ||
    !text(t.revision) ||
    !members ||
    !eligible
  )
    return denied();
  const mapped: SchoolSupportMember[] = [];
  for (const m of members) {
    const id = text(m.id),
      user = text(m.staffUserId),
      label = text(m.displayName),
      role = text(m.role),
      rev = text(m.revision),
      perms = permissionList(m.permissions);
    if (!id || !user || !label || !role || !labels[role] || !rev || !perms) return missing();
    if (m.status !== 'active') continue;
    const instruction = assignmentInstruction(m.instruction);
    if (!instruction) return missing();
    mapped.push({
      ...instruction,
      recordId: id,
      revision: rev,
      staffUserId: user,
      label,
      roleId: role,
      roleLabel: labels[role],
      scopes: perms.map((id) => ({ id, label: id })),
    });
  }
  const choices: SchoolSupportTeam['eligibleStaff'][number][] = [];
  for (const e of eligible) {
    const user = text(e.staffUserId),
      label = text(e.displayName),
      roleIds = strings(e.roles);
    if (!user || !label || !roleIds || roleIds.some((id) => !labels[id])) return missing();
    choices.push({ staffUserId: user, label, roleIds });
  }
  const roleIds = new Set(choices.flatMap((c) => c.roleIds));
  return ok({
    subject: {
      learnerId: context.learnerId!,
      learnerName: String(t.learnerName),
      source: 'district',
      sourceLabel: text(t.schoolName) || 'District workspace',
    },
    schoolId: String(t.schoolId),
    data: {
      canManage: true,
      operationId: String(t.revision),
      roles: [...roleIds].map((id) => ({ id, label: labels[id] })),
      eligibleStaff: choices,
      members: mapped,
    },
  });
}
export async function fetchSchoolTeam(
  request: Request,
  c: JourneyContext,
  signal?: AbortSignal,
): Promise<Outcome<Team>> {
  if (
    !c.learnerId ||
    c.role !== 'teacher' ||
    c.source !== 'district' ||
    !c.permissions.includes('Roster')
  )
    return denied();
  return teamView(
    await request(base + '/learners/' + seg(c.learnerId) + '/team', { method: 'GET', signal }),
    c,
  );
}
export function projectSchoolTeam(route: Route, c: JourneyContext, team: Team): Outcome<InvitationData> {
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
    if (!member || (route.revision && member.revision !== route.revision)) return stale();
    return ok({ kind: 'school-support', ...shared, canManage: true, member });
  }
  return missing();
}
export async function changeSchoolTeam(
  request: Request,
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
    return denied();
  const read = await fetchSchoolTeam(request, c, signal);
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
      return stale();
    const person = data.eligibleStaff.find(
      (s) => s.staffUserId === params.staffUserId && s.roleIds.includes(params.roleId),
    );
    if (!person || data.members.some((m) => m.staffUserId === params.staffUserId)) return invalid();
    const instruction = assignmentInstruction(params.instruction);
    if (!instruction)
      return {
        ok: false,
        reason: 'invalid',
        message: 'Keep the school assignment instruction to 500 characters.',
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
      return missing();
    return ok({ route: landing, message: 'The staff member now has this school assignment.' });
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
      return denied();
    const member = data.members.find((m) => m.recordId === params.recordId);
    if (!member || member.revision !== params.revision || r.revision !== params.revision) return stale();
    const next = teamView(
      await request(path + '/' + seg(member.recordId), {
        method: 'DELETE',
        body: { revision: member.revision },
        signal,
      }),
      c,
    );
    if (
      !next.ok ||
      next.value.schoolId !== schoolId ||
      next.value.data.members.some((m) => m.recordId === member.recordId)
    )
      return missing();
    return ok({
      route: landing,
      message: 'The school assignment ended. Other source memberships remain separate.',
    });
  }
  return denied();
}
