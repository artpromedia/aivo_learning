import { createHash } from 'node:crypto';
import { sql, type SQL } from 'drizzle-orm';
import { withTenantContext, type Database, type TenantTransaction } from '@aivo/db';
import { isUuid, type AuthUser } from '../auth.js';

export type SchoolSupportRole = 'therapist' | 'aide' | 'intervention';
export type SupportError = { ok: false; status: 400 | 403 | 404 | 409; code: string };
export type SupportResult<T> = { ok: true; value: T } | SupportError;
type Row = Record<string, unknown>;
type Scope = {
  learnerId: string;
  learnerName: string;
  schoolId: string;
  schoolName: string;
  enrollmentId: string;
  enrollmentEpoch: string;
};
type Staff = { staffUserId: string; displayName: string; role: SchoolSupportRole; assignmentId: string };
const roleNames: readonly SchoolSupportRole[] = ['therapist', 'aide', 'intervention'];
const permissions = ['School support work', 'School support notes'];
const good = <T>(value: T): SupportResult<T> => ({ ok: true, value });
const bad = (status: SupportError['status'], code: string): SupportError => ({ ok: false, status, code });
const scopeDenied = () => bad(403, 'school_support_scope_denied');
const validClaims = (c: AuthUser) => isUuid(c.sub) && isUuid(c.tenantId);
const validRevision = (v: string) => /^[0-9]{1,16}$/.test(v);
const validRole = (r: unknown): r is SchoolSupportRole => roleNames.includes(r as SchoolSupportRole);
export const schoolSupportRoleIsValid = validRole;

async function query(tx: TenantTransaction, statement: SQL): Promise<Row[]> {
  const result: unknown = await tx.execute(statement);
  if (Array.isArray(result)) return result as Row[];
  const rows = (result as { rows?: unknown[] })?.rows;
  if (Array.isArray(rows)) return rows as Row[];
  throw new Error('Unsupported database row result');
}
/** School job is independently assigned. A family caregiver relationship or district-wide
 * role is never an assignment here. A general TEACHER job does not imply intervention. */
const schoolJob = sql`CASE
  WHEN upper(trim(sa.role_at_school)) IN ('THERAPIST','SCHOOL_THERAPIST','SPEECH_LANGUAGE_PATHOLOGIST','OCCUPATIONAL_THERAPIST','PHYSICAL_THERAPIST') AND upper(u.role::text)='THERAPIST' THEN 'therapist'
  WHEN upper(trim(sa.role_at_school)) IN ('AIDE','CLASSROOM_AIDE','PARAPROFESSIONAL') AND upper(u.role::text) IN ('CAREGIVER','TEACHER') THEN 'aide'
  WHEN upper(trim(sa.role_at_school)) IN ('INTERVENTION','INTERVENTIONIST','LEARNING_SPECIALIST') AND upper(u.role::text) IN ('TEACHER','THERAPIST') THEN 'intervention'
END`;
async function teacherScope(
  tx: TenantTransaction,
  c: AuthUser,
  learnerId: string,
): Promise<SupportResult<Scope>> {
  if (c.role.toUpperCase() !== 'TEACHER') return bad(403, 'school_support_teacher_required');
  const rows = await query(
    tx,
    sql`
    SELECT l.id AS learner_id,l.name AS learner_name,s.id AS school_id,s.name AS school_name,e.id AS enrollment_id,e.school_support_epoch AS enrollment_epoch
    FROM learners l JOIN schools s ON s.id=l.school_id AND s.tenant_id=l.tenant_id AND lower(s.status)='active'
    JOIN classrooms cl ON cl.school_id=s.id AND cl.tenant_id=l.tenant_id AND cl.teacher_id=${c.sub}::uuid
    JOIN classroom_enrollments e ON e.classroom_id=cl.id AND e.learner_id=l.id AND e.removed_at IS NULL
    JOIN users teacher ON teacher.id=cl.teacher_id AND teacher.tenant_id=l.tenant_id AND teacher.role::text='TEACHER' AND teacher.deactivated_at IS NULL
    JOIN staff_assignments ts ON ts.user_id=teacher.id AND ts.school_id=s.id AND ts.removed_at IS NULL
    WHERE l.id=${learnerId}::uuid AND l.tenant_id=${c.tenantId}::uuid
    ORDER BY e.id LIMIT 1 FOR NO KEY UPDATE OF l FOR SHARE OF s,cl,e,teacher,ts`,
  );
  if (!rows.length) return scopeDenied();
  const r = rows[0]!;
  return good({
    learnerId: String(r.learner_id),
    learnerName: String(r.learner_name),
    schoolId: String(r.school_id),
    schoolName: String(r.school_name),
    enrollmentId: String(r.enrollment_id),
    enrollmentEpoch: String(r.enrollment_epoch),
  });
}
async function directory(
  tx: TenantTransaction,
  c: AuthUser,
  scope: Scope,
  filter?: { id?: string; email?: string },
): Promise<Staff[]> {
  const where = filter?.id
    ? sql`AND u.id=${filter.id}::uuid`
    : filter?.email
      ? sql`AND lower(trim(u.email))=${filter.email} AND u.email_verified IS TRUE`
      : sql``;
  const rows = await query(
    tx,
    sql`SELECT u.id,u.name,sa.id AS assignment_id,${schoolJob} AS role
    FROM staff_assignments sa JOIN users u ON u.id=sa.user_id AND u.tenant_id=${c.tenantId}::uuid AND u.deactivated_at IS NULL
    WHERE sa.school_id=${scope.schoolId}::uuid AND sa.removed_at IS NULL AND u.id<>${c.sub}::uuid AND (${schoolJob}) IS NOT NULL ${where}
    ORDER BY u.name,u.id FOR SHARE OF sa,u`,
  );
  return rows.map((r) => ({
    staffUserId: String(r.id),
    displayName: String(r.name),
    assignmentId: String(r.assignment_id),
    role: r.role as SchoolSupportRole,
  }));
}
const authorityJoin = sql`JOIN learners l ON l.id=m.learner_id AND l.tenant_id=m.tenant_id AND l.school_id=m.school_id
  JOIN schools s ON s.id=m.school_id AND s.tenant_id=m.tenant_id AND lower(s.status)='active'
  JOIN classroom_enrollments e ON e.id=m.enrollment_id AND e.school_support_epoch=m.enrollment_epoch AND e.learner_id=l.id AND e.removed_at IS NULL
  JOIN classrooms cl ON cl.id=e.classroom_id AND cl.tenant_id=m.tenant_id AND cl.school_id=m.school_id
  JOIN staff_assignments sa ON sa.id=m.staff_assignment_id AND sa.school_id=m.school_id AND sa.user_id=m.staff_user_id
      AND sa.removed_at IS NULL AND sa.assigned_at=m.staff_assigned_at
  JOIN users u ON u.id=m.staff_user_id AND u.tenant_id=m.tenant_id AND u.deactivated_at IS NULL`;
async function activeRows(tx: TenantTransaction, c: AuthUser, where: SQL): Promise<Row[]> {
  return query(
    tx,
    sql`SELECT m.id,m.role,m.instruction,m.revision,m.staff_user_id,m.learner_id,m.school_id,u.name AS staff_name,l.name AS learner_name,s.name AS school_name
    FROM school_support_memberships m ${authorityJoin}
    WHERE m.tenant_id=${c.tenantId}::uuid AND m.revoked_at IS NULL AND m.role=(${schoolJob}) AND ${where}
    ORDER BY l.name,u.name,m.id FOR SHARE OF m,l,s,e,cl,sa,u`,
  );
}
async function teamRevision(tx: TenantTransaction, c: AuthUser, s: Scope): Promise<string> {
  const rows = await query(
    tx,
    sql`SELECT COALESCE(sum(revision),0)::text AS revision FROM school_support_memberships
    WHERE tenant_id=${c.tenantId}::uuid AND school_id=${s.schoolId}::uuid AND learner_id=${s.learnerId}::uuid`,
  );
  const scope = [
    c.tenantId,
    s.learnerId,
    s.schoolId,
    s.enrollmentId,
    s.enrollmentEpoch,
    String(rows[0]!.revision),
  ];
  return createHash('sha256').update(JSON.stringify(scope)).digest('hex');
}
async function audit(
  tx: TenantTransaction,
  c: AuthUser,
  learner: string,
  membership: string,
  operation: 'provision' | 'expire' | 'revoke' | 'record_note',
) {
  await tx.execute(sql`INSERT INTO school_support_audit (tenant_id,learner_id,membership_id,actor_id,operation)
    VALUES(${c.tenantId}::uuid,${learner}::uuid,${membership}::uuid,${c.sub}::uuid,${operation})`);
}
async function teamView(tx: TenantTransaction, c: AuthUser, s: Scope) {
  const rows = await activeRows(
    tx,
    c,
    sql`m.school_id=${s.schoolId}::uuid AND m.learner_id=${s.learnerId}::uuid`,
  );
  const staff = await directory(tx, c, s);
  const current = new Set(rows.map((r) => String(r.staff_user_id)));
  return {
    learnerId: s.learnerId,
    learnerName: s.learnerName,
    teacherId: c.sub,
    schoolId: s.schoolId,
    schoolName: s.schoolName,
    canManage: true as const,
    revision: await teamRevision(tx, c, s),
    members: rows.map((r) => ({
      id: String(r.id),
      staffUserId: String(r.staff_user_id),
      displayName: String(r.staff_name),
      ...(r.instruction ? { instruction: String(r.instruction) } : {}),
      role: r.role as SchoolSupportRole,
      permissions: [...permissions],
      status: 'active' as const,
      revision: String(r.revision),
    })),
    eligibleStaff: staff
      .filter((d) => !current.has(d.staffUserId))
      .map((d) => ({ staffUserId: d.staffUserId, displayName: d.displayName, roles: [d.role] })),
  };
}
type Team = Awaited<ReturnType<typeof teamView>>;
function asTeacher<T>(
  db: Database,
  c: AuthUser,
  learnerId: string,
  fn: (tx: TenantTransaction, s: Scope) => Promise<SupportResult<T>>,
): Promise<SupportResult<T>> {
  if (c.role.toUpperCase() !== 'TEACHER') return Promise.resolve(bad(403, 'school_support_teacher_required'));
  if (!validClaims(c) || !isUuid(learnerId)) return Promise.resolve(scopeDenied());
  return withTenantContext(
    db,
    c.tenantId,
    async (tx) => {
      const s = await teacherScope(tx, c, learnerId);
      return s.ok ? fn(tx, s.value) : s;
    },
    { userId: c.sub },
  );
}
export const readSchoolSupportTeam = (db: Database, c: AuthUser, learnerId: string) =>
  asTeacher<Team>(db, c, learnerId, async (tx, s) => good(await teamView(tx, c, s)));
async function provision(
  tx: TenantTransaction,
  c: AuthUser,
  s: Scope,
  target: { id?: string; email?: string },
  role: SchoolSupportRole,
  revision?: string,
  instruction?: string,
): Promise<SupportResult<{ memberId: string; revision: string; created: boolean }>> {
  const found = await directory(tx, c, s, target);
  if (found.length !== 1 || found[0]!.role !== role) return bad(404, 'eligible_school_staff_not_found');
  const staff = found[0]!;
  const live = await activeRows(
    tx,
    c,
    sql`m.school_id=${s.schoolId}::uuid AND m.learner_id=${s.learnerId}::uuid AND m.staff_user_id=${staff.staffUserId}::uuid`,
  );
  const currentRevision = await teamRevision(tx, c, s);
  if (live.length) {
    if (instruction !== undefined && instruction !== live[0]!.instruction)
      return bad(409, 'school_support_instruction_conflict');
    return good({ memberId: String(live[0]!.id), revision: String(live[0]!.revision), created: false });
  }
  if (revision !== undefined && revision !== currentRevision)
    return bad(409, 'school_support_revision_conflict');
  // A removed employee or retired enrollment cannot regain old notes on a new grant.
  const obsolete = await query(
    tx,
    sql`UPDATE school_support_memberships SET revoked_at=now(),revoked_by=${c.sub}::uuid,revision=revision+1
    WHERE tenant_id=${c.tenantId}::uuid AND school_id=${s.schoolId}::uuid AND learner_id=${s.learnerId}::uuid
      AND staff_user_id=${staff.staffUserId}::uuid AND revoked_at IS NULL RETURNING id`,
  );
  for (const old of obsolete) await audit(tx, c, s.learnerId, String(old.id), 'expire');
  const rows = await query(
    tx,
    sql`INSERT INTO school_support_memberships(tenant_id,school_id,learner_id,enrollment_id,enrollment_epoch,instruction,staff_user_id,staff_assignment_id,staff_assigned_at,role,provisioned_by)
    SELECT ${c.tenantId}::uuid,${s.schoolId}::uuid,${s.learnerId}::uuid,${s.enrollmentId}::uuid,${s.enrollmentEpoch}::uuid,${instruction ?? null},${staff.staffUserId}::uuid,sa.id,sa.assigned_at,${role},${c.sub}::uuid
    FROM staff_assignments sa WHERE sa.id=${staff.assignmentId}::uuid AND sa.removed_at IS NULL RETURNING id,revision`,
  );
  if (rows.length !== 1) throw new Error('School staff assignment changed while locked');
  const memberId = String(rows[0]!.id);
  await audit(tx, c, s.learnerId, memberId, 'provision');
  return good({ memberId, revision: String(rows[0]!.revision), created: true });
}
export function provisionSchoolSupportByEmail(
  db: Database,
  c: AuthUser,
  learnerId: string,
  email: string,
): Promise<SupportResult<{ memberId: string; revision: string; created: boolean }>> {
  const address = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!address || address.length > 254) return Promise.resolve(bad(400, 'invalid_staff_email'));
  return asTeacher(db, c, learnerId, (tx, s) => provision(tx, c, s, { email: address }, 'therapist'));
}
export function addSchoolSupportMember(
  db: Database,
  c: AuthUser,
  learnerId: string,
  staffUserId: string,
  role: SchoolSupportRole,
  revision: string,
  instruction?: string,
): Promise<SupportResult<Team>> {
  if (!isUuid(staffUserId) || !validRole(role) || !/^[a-f0-9]{64}$/.test(revision))
    return Promise.resolve(bad(400, 'invalid_school_member_request'));
  if (instruction !== undefined && (typeof instruction !== 'string' || instruction.length > 500))
    return Promise.resolve(bad(400, 'invalid_school_instruction'));
  return asTeacher(db, c, learnerId, async (tx, s) => {
    const added = await provision(
      tx,
      c,
      s,
      { id: staffUserId },
      role,
      revision,
      instruction?.trim() || undefined,
    );
    return added.ok ? good(await teamView(tx, c, s)) : added;
  });
}
export function removeSchoolSupportMember(
  db: Database,
  c: AuthUser,
  learnerId: string,
  memberId: string,
  revision: string,
): Promise<SupportResult<Team>> {
  if (!isUuid(memberId) || !validRevision(revision))
    return Promise.resolve(bad(400, 'invalid_school_member_request'));
  return asTeacher(db, c, learnerId, async (tx, s) => {
    const matches = await query(
      tx,
      sql`SELECT id,revision,revoked_at FROM school_support_memberships WHERE id=${memberId}::uuid AND learner_id=${learnerId}::uuid AND school_id=${s.schoolId}::uuid AND tenant_id=${c.tenantId}::uuid FOR UPDATE`,
    );
    if (!matches.length) return bad(404, 'school_support_member_not_found');
    if (!matches[0]!.revoked_at) {
      if (String(matches[0]!.revision) !== revision) return bad(409, 'school_support_revision_conflict');
      await tx.execute(
        sql`UPDATE school_support_memberships SET revoked_at=now(),revoked_by=${c.sub}::uuid,revision=revision+1 WHERE id=${memberId}::uuid`,
      );
      await audit(tx, c, s.learnerId, memberId, 'revoke');
    }
    return good(await teamView(tx, c, s));
  });
}
export function listMySchoolSupport(db: Database, c: AuthUser) {
  if (!validClaims(c)) return Promise.resolve(scopeDenied());
  return withTenantContext(
    db,
    c.tenantId,
    async (tx) => {
      const rows = await activeRows(
        tx,
        c,
        sql`m.staff_user_id=${c.sub}::uuid AND upper(u.role::text)=${c.role.toUpperCase()}`,
      );
      return good({
        principalId: c.sub,
        memberships: rows.map((r) => ({
          id: String(r.id),
          learnerId: String(r.learner_id),
          learnerName: String(r.learner_name),
          schoolId: String(r.school_id),
          schoolName: String(r.school_name),
          role: r.role as SchoolSupportRole,
          permissions: [...permissions],
          status: 'active' as const,
          revision: String(r.revision),
        })),
      });
    },
    { userId: c.sub },
  );
}
export type NoteInput = { body: string; revision: string; clientRequestId: string };
export function schoolSupportWork(db: Database, c: AuthUser, memberId: string, input?: NoteInput) {
  if (!validClaims(c) || !isUuid(memberId)) return Promise.resolve(scopeDenied());
  if (
    input &&
    (!validRevision(input.revision) ||
      !input.body.trim() ||
      input.body.trim().length > 2000 ||
      !/^[a-zA-Z0-9._:-]{1,96}$/.test(input.clientRequestId))
  )
    return Promise.resolve(bad(400, 'invalid_school_note'));
  return withTenantContext(
    db,
    c.tenantId,
    async (tx) => {
      const rows = await activeRows(
        tx,
        c,
        sql`m.id=${memberId}::uuid AND m.staff_user_id=${c.sub}::uuid AND upper(u.role::text)=${c.role.toUpperCase()}`,
      );
      if (!rows.length) return bad(404, 'school_support_member_not_found');
      const r = rows[0]!,
        learnerId = String(r.learner_id),
        revision = String(r.revision);
      const scope = {
        membershipId: memberId,
        learnerId,
        schoolId: String(r.school_id),
        principalId: c.sub,
        revision,
        ...(r.instruction ? { instruction: String(r.instruction) } : {}),
      };
      const shape = (n: Row) => ({
        id: String(n.id),
        authorId: String(n.author_id),
        body: String(n.body),
        createdAt: (n.created_at instanceof Date
          ? n.created_at
          : new Date(String(n.created_at))
        ).toISOString(),
      });
      if (!input) {
        const notes = await query(
          tx,
          sql`SELECT id,author_id,body,created_at FROM school_support_notes
        WHERE membership_id=${memberId}::uuid AND author_id=${c.sub}::uuid AND tenant_id=${c.tenantId}::uuid AND learner_id=${learnerId}::uuid ORDER BY created_at,id`,
        );
        return good({ ...scope, notes: notes.map(shape) });
      }
      if (revision !== input.revision) return bad(409, 'school_support_revision_conflict');
      const body = input.body.trim();
      const inserted = await query(
        tx,
        sql`INSERT INTO school_support_notes(membership_id,tenant_id,learner_id,author_id,body,client_request_id)
      VALUES(${memberId}::uuid,${c.tenantId}::uuid,${learnerId}::uuid,${c.sub}::uuid,${body},${input.clientRequestId})
      ON CONFLICT (membership_id,author_id,client_request_id) DO NOTHING RETURNING id,author_id,body,created_at`,
      );
      let record = inserted[0];
      if (record) await audit(tx, c, learnerId, memberId, 'record_note');
      else {
        const duplicate = await query(
          tx,
          sql`SELECT id,author_id,body,created_at FROM school_support_notes WHERE membership_id=${memberId}::uuid AND tenant_id=${c.tenantId}::uuid AND author_id=${c.sub}::uuid AND client_request_id=${input.clientRequestId}`,
        );
        record = duplicate[0];
        if (!record || record.body !== body) return bad(409, 'school_support_note_key_conflict');
      }
      return good({ ...scope, note: shape(record) });
    },
    { userId: c.sub },
  );
}
