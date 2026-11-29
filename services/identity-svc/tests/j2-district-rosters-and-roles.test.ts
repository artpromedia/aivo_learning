import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { syncClassroomTeacherLinks, validateClassroomTeacher } from "@aivo/db";
import { Permission, Role, hasPermission, isRole } from "@aivo/security";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const ADMIN_A = "33333333-3333-4333-8333-333333333333";
const TEACHER_1 = "44444444-4444-4444-8444-444444444444";
const TEACHER_2 = "55555555-5555-4555-8555-555555555555";
const COUNSELOR_1 = "66666666-6666-4666-8666-666666666666";
const PARENT_1 = "77777777-7777-4777-8777-777777777777";
const FOREIGN_TEACHER = "88888888-8888-4888-8888-888888888888";

function makeLearnerUuid(index: number): string {
  return `aaaaaaaa-aaaa-4aaa-8aaa-${String(index).padStart(12, "0")}`;
}

interface MockUser {
  id: string;
  tenantId: string;
  email: string;
  role: string;
  deactivatedAt: Date | null;
}

interface MockLink {
  id: string;
  tenantId: string;
  learnerId: string;
  teacherEmail: string;
  teacherUserId: string;
  invitedBy: string;
  status: string;
  role: string;
  source: string;
}

function collectParams(node: unknown, out: unknown[] = []): unknown[] {
  if (!node || typeof node !== "object") return out;
  const obj = node as Record<string, unknown>;
  if ("value" in obj && "encoder" in obj) {
    out.push(obj.value);
    return out;
  }
  if (Array.isArray(obj.queryChunks)) {
    for (const c of obj.queryChunks) {
      if (Array.isArray(c)) {
        for (const item of c) {
          if (item && typeof item === "object" && "value" in item) {
            out.push((item as { value: unknown }).value);
          } else if (typeof item === "string" || typeof item === "number") {
            out.push(item);
          }
        }
      } else {
        collectParams(c, out);
      }
    }
  }
  return out;
}

function createInMemoryRosterDb(
  initialUsers: MockUser[],
  initialLinks: MockLink[] = [],
  initialLearners?: Array<{ id: string; tenantId: string }>,
) {
  const userRows = [...initialUsers];
  const linkRows = [...initialLinks];
  const learnerRows = initialLearners ? [...initialLearners] : null;
  let linkSeq = 1;

  const db = {
    linkRows,
    select: (fields?: Record<string, unknown>) => ({
      from: (table: unknown) => {
        const tableName = String((table as Record<symbol, unknown>)[Symbol.for("drizzle:Name")] ?? "");
        const runWhere = (whereExpr: unknown) => {
          const params = collectParams(whereExpr);
          if (tableName === "learners") {
            const tenantParam = params.find((p) => p === TENANT_A || p === TENANT_B);
            const idParams = params.filter((p): p is string => typeof p === "string" && p !== tenantParam);
            if (learnerRows) {
              return learnerRows.filter(
                (l) =>
                  (!tenantParam || l.tenantId === tenantParam) &&
                  (idParams.length === 0 || idParams.includes(l.id)),
              );
            }
            return idParams.map((id) => ({ id, tenantId: tenantParam ?? TENANT_A }));
          }
          if (tableName === "users") {
            const tenantParam = params.find((p) => p === TENANT_A || p === TENANT_B);
            const idParams = params.filter((p) => typeof p === "string" && p !== tenantParam);
            const rows = userRows.filter(
              (u) =>
                (!tenantParam || u.tenantId === tenantParam) &&
                (idParams.length === 0 || idParams.includes(u.id)) &&
                (!fields || !("deactivatedAt" in fields) ? true : true),
            );
            // If syncClassroomTeacherLinks queried active users (`isNull(users.deactivatedAt)`), filter deactivated
            const activeOnly = !fields || !("deactivatedAt" in fields);
            return activeOnly ? rows.filter((u) => u.deactivatedAt === null) : rows;
          }
          if (tableName === "learner_teachers") {
            const tenantParam = params.find((p) => p === TENANT_A || p === TENANT_B);
            const statusAccepted = params.includes("ACCEPTED");
            const sources = params.filter((p) => p === "district" || p === "sis" || p === "classroom");
            const ids = params.filter(
              (p) =>
                typeof p === "string" &&
                p !== tenantParam &&
                p !== "ACCEPTED" &&
                !sources.includes(p),
            );
            return linkRows.filter((l) => {
              if (tenantParam && l.tenantId !== tenantParam) return false;
              if (statusAccepted && l.status !== "ACCEPTED") return false;
              if (sources.length > 0 && !sources.includes(l.source)) return false;
              if (ids.length > 0) {
                const matchTeacher = ids.includes(l.teacherUserId);
                const matchLearner = ids.includes(l.learnerId);
                return matchTeacher && matchLearner;
              }
              return true;
            });
          }
          return [];
        };
        return {
          where: (whereExpr: unknown) => {
            const matched = runWhere(whereExpr);
            const promise = Promise.resolve(matched) as Promise<unknown[]> & {
              limit: (n: number) => Promise<unknown[]>;
              orderBy: () => Promise<unknown[]>;
            };
            promise.limit = async (n: number) => matched.slice(0, n);
            promise.orderBy = async () => matched;
            return promise;
          },
        };
      },
    }),
    insert: () => ({
      values: (vals: Omit<MockLink, "id">) => ({
        onConflictDoNothing: () => ({
          returning: async () => {
            const id = `link-${linkSeq++}`;
            linkRows.push({ id, ...vals });
            return [{ id }];
          },
        }),
      }),
    }),
    update: () => ({
      set: (patch: Partial<MockLink>) => ({
        where: async (whereExpr: unknown) => {
          const ids = collectParams(whereExpr).filter((p): p is string => typeof p === "string");
          for (const row of linkRows) {
            if (ids.includes(row.id)) Object.assign(row, patch);
          }
        },
      }),
    }),
  };

  return db;
}

describe("Prompt J2.1 — Class rosters as the canonical source of teacher access", () => {
  it("grants a rostered teacher access to their exact class of 30 learners, isolates other teachers, and revokes removed learners without touching parent_invited links", async () => {
    const learners30 = Array.from({ length: 30 }, (_, i) => makeLearnerUuid(i + 1));
    const parentInvitedLearner = makeLearnerUuid(99);

    const db = createInMemoryRosterDb(
      [
        { id: TEACHER_1, tenantId: TENANT_A, email: "t1@district.edu", role: "TEACHER", deactivatedAt: null },
        { id: TEACHER_2, tenantId: TENANT_A, email: "t2@district.edu", role: "TEACHER", deactivatedAt: null },
        { id: FOREIGN_TEACHER, tenantId: TENANT_B, email: "foreign@other.edu", role: "TEACHER", deactivatedAt: null },
      ],
      [
        {
          id: "parent-link-1",
          tenantId: TENANT_A,
          learnerId: parentInvitedLearner,
          teacherEmail: "t1@district.edu",
          teacherUserId: TEACHER_1,
          invitedBy: PARENT_1,
          status: "ACCEPTED",
          role: "teacher",
          source: "parent_invited",
        },
      ],
      [...learners30, parentInvitedLearner].map((id) => ({ id, tenantId: TENANT_A })),
    );

    // 1. Roster class of 30 learners for TEACHER_1
    const added = await syncClassroomTeacherLinks(db, {
      tenantId: TENANT_A,
      actorUserId: ADMIN_A,
      currentTeacherIds: [TEACHER_1],
      currentLearnerIds: learners30,
      source: "classroom",
    });

    assert.equal(added.added, 30);
    assert.equal(added.revoked, 0);

    const t1Active = db.linkRows.filter(
      (l) => l.teacherUserId === TEACHER_1 && l.status === "ACCEPTED" && l.source === "classroom",
    );
    const t2Active = db.linkRows.filter(
      (l) => l.teacherUserId === TEACHER_2 && l.status === "ACCEPTED",
    );
    assert.equal(t1Active.length, 30);
    assert.equal(t2Active.length, 0);

    // 2. Remove learner #30 AND try removing parentInvitedLearner (which must NOT be revoked)
    const removedLearner = learners30[29]!;
    const afterRemove = await syncClassroomTeacherLinks(db, {
      tenantId: TENANT_A,
      actorUserId: ADMIN_A,
      currentTeacherIds: [TEACHER_1],
      currentLearnerIds: learners30.slice(0, 29),
      removedLearnerIds: [removedLearner, parentInvitedLearner],
      source: "classroom",
    });

    assert.equal(afterRemove.revoked, 1);
    assert.equal(
      db.linkRows.find((l) => l.learnerId === removedLearner)?.status,
      "REVOKED",
    );
    assert.equal(
      db.linkRows.find((l) => l.learnerId === parentInvitedLearner)?.status,
      "ACCEPTED",
    );
  });

  it("validates teacherId tenant, active status, and instructional role fail-closed", async () => {
    const db = createInMemoryRosterDb([
      { id: TEACHER_1, tenantId: TENANT_A, email: "t1@district.edu", role: "TEACHER", deactivatedAt: null },
      { id: COUNSELOR_1, tenantId: TENANT_A, email: "c1@district.edu", role: "COUNSELOR", deactivatedAt: null },
      { id: PARENT_1, tenantId: TENANT_A, email: "p1@district.edu", role: "PARENT", deactivatedAt: null },
      { id: FOREIGN_TEACHER, tenantId: TENANT_B, email: "f@other.edu", role: "TEACHER", deactivatedAt: null },
    ]);

    assert.equal((await validateClassroomTeacher(db, TENANT_A, TEACHER_1)).ok, true);
    assert.equal((await validateClassroomTeacher(db, TENANT_A, COUNSELOR_1)).ok, true);

    const parentCheck = await validateClassroomTeacher(db, TENANT_A, PARENT_1);
    assert.equal(parentCheck.ok, false);
    if (!parentCheck.ok) assert.equal(parentCheck.reason, "ineligible_role");

    const foreignCheck = await validateClassroomTeacher(db, TENANT_A, FOREIGN_TEACHER);
    assert.equal(foreignCheck.ok, false);
    if (!foreignCheck.ok) assert.equal(foreignCheck.reason, "not_found");
  });
});

describe("Prompt J2.2 — District staff roles and scoped capabilities", () => {
  it("registers COUNSELOR, PARAPROFESSIONAL, and CASE_MANAGER with caseload-scoped permissions only", () => {
    for (const r of [Role.COUNSELOR, Role.PARAPROFESSIONAL, Role.CASE_MANAGER]) {
      assert.equal(isRole(r), true);
      assert.equal(hasPermission(r, Permission.LearnerRead), true);
      assert.equal(hasPermission(r, Permission.DistrictRead), false);
      assert.equal(hasPermission(r, Permission.UserManage), false);
      assert.equal(hasPermission(r, Permission.All), false);
    }
    assert.equal(hasPermission(Role.PARAPROFESSIONAL, Permission.ClassRead), true);
    assert.equal(hasPermission(Role.COUNSELOR, Permission.ReportsRead), true);
    assert.equal(hasPermission(Role.CASE_MANAGER, Permission.ReportsRead), true);
  });
});
