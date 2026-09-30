/**
 * WS3 — every provider sync feeds the canonical SIS importer.
 *
 * The connector sync handlers historically wrote ONLY the
 * integration_roster_mappings staging rows (mapping-review UI). These tests
 * pin the new behavior: after the staging writes, each of the six provider
 * syncs converts its extracted roster to a SisImportJobInput and enqueues it
 * via `enqueueSisImportJob` (mocked here) — ADDITIVELY, so the staging rows
 * still land; a canonical enqueue failure records on the errors array
 * without failing the sync; and while the sisSync flag is OFF the import is
 * skipped silently. Fake fetch + capturing fake db, same style as
 * __tests__/sis-connectors.test.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  syncGoogleClassroom,
  syncClever,
  syncClassLink,
  syncCanvasLMS,
  syncSchoology,
  syncPowerSchool,
} from "../routes/connectors.js";
import { enqueueSisImportJob } from "../services/sis-import-job.js";

vi.mock("../services/sis-import-job.js", () => ({
  enqueueSisImportJob: vi.fn(async () => ({
    jobId: "job-1",
    status: "queued",
    enqueuedAt: "2026-07-20T00:00:00.000Z",
    deduplicated: false,
  })),
}));

const enqueueMock = vi.mocked(enqueueSisImportJob);

/** Capturing fake db: records every roster-mapping insert (staging writes). */
function fakeDb() {
  const inserts: any[] = [];
  return {
    inserts,
    insert() {
      return {
        values(v: any) {
          return {
            onConflictDoNothing() {
              inserts.push(v);
              return Promise.resolve();
            },
          };
        },
      };
    },
  };
}

function jsonResponse(body: any, ok = true, status = 200) {
  return Promise.resolve({ ok, status, json: () => Promise.resolve(body) });
}

const TENANT = "11111111-1111-4111-8111-111111111111";
const ACTOR = { id: "admin-1", role: "DISTRICT_ADMIN" };

beforeEach(() => {
  enqueueMock.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("syncSchoology → canonical importer", () => {
  const connection = { id: "conn-sgy", tenantId: TENANT, connectorId: "schoology", config: {} };
  const fetchImpl = (url: string) => {
    if (url.includes("/users")) {
      return jsonResponse({
        teacher_role_id: 2,
        user: [
          { uid: 10, role_id: 1, name_display: "Sam Student", primary_email: "sam@s.edu", school_id: 7 },
          { uid: 11, role_id: 2, name_display: "Tina Teacher", primary_email: "tina@s.edu", school_id: 7 },
        ],
      });
    }
    if (url.includes("/sections")) {
      return jsonResponse({ section: [{ id: 99, section_title: "Math 1", school_id: 7 }] });
    }
    return jsonResponse({}, false, 404);
  };

  it("still writes staging mappings AND enqueues a correctly-shaped SisImportJobInput", async () => {
    const db = fakeDb();
    const res = await syncSchoology(db, connection, { accessToken: "tok" }, fetchImpl, ACTOR);

    // Staging writes untouched.
    expect(res.synced).toBe(3);
    const types = db.inserts.map((i) => `${i.externalType}:${i.aivoType}`);
    expect(types).toEqual(
      expect.arrayContaining(["student:learner", "teacher:teacher", "section:class"]),
    );

    // Canonical import enqueued with the normalized roster.
    expect(enqueueMock).toHaveBeenCalledTimes(1);
    const [input, opts] = enqueueMock.mock.calls[0];
    expect(input.tenantId).toBe(TENANT);
    expect(input.vendor).toBe("schoology");
    expect(input.actor).toEqual(ACTOR);
    expect(input.teachers).toEqual([
      expect.objectContaining({ externalId: "11", givenName: "Tina", familyName: "Teacher" }),
    ]);
    expect(input.students).toEqual([
      expect.objectContaining({ externalId: "10", schoolExternalId: "7" }),
    ]);
    expect(input.classes).toEqual([
      expect.objectContaining({ externalId: "99", name: "Math 1" }),
    ]);
    expect(input.schools).toEqual([{ externalId: "7", name: "School 7" }]);
    expect(opts.db).toBe(db);

    // The handle is surfaced for the sync log's details JSON.
    expect(res.canonicalImport).toEqual({ jobId: "job-1", status: "queued", deduplicated: false });
  });

  it("records a canonical enqueue failure WITHOUT failing the sync", async () => {
    enqueueMock.mockRejectedValueOnce(new Error("importer down"));
    const db = fakeDb();
    const res = await syncSchoology(db, connection, { accessToken: "tok" }, fetchImpl, ACTOR);

    // Staging writes succeeded and counts are intact — the sync did not throw.
    expect(res.synced).toBe(3);
    expect(res.failed).toBe(0);
    expect(res.canonicalImport).toMatchObject({ status: "failed", reason: "importer down" });
    expect(res.errors).toEqual([
      { message: expect.stringContaining("Canonical roster import enqueue failed (schoology)") },
    ]);
  });

  it("skips the canonical import silently while the sisSync flag is OFF", async () => {
    vi.stubEnv("AIVO_FEATURE_SIS_SYNC", "false");
    const db = fakeDb();
    const res = await syncSchoology(db, connection, { accessToken: "tok" }, fetchImpl, ACTOR);

    expect(res.synced).toBe(3);
    expect(res.errors).toHaveLength(0);
    expect(enqueueMock).not.toHaveBeenCalled();
    expect(res.canonicalImport).toEqual({ status: "skipped", reason: "feature_disabled" });
  });
});

describe("syncPowerSchool → canonical importer", () => {
  const connection = {
    id: "conn-ps",
    tenantId: TENANT,
    connectorId: "powerschool",
    config: { powerschoolUrl: "https://ps.district.org/" },
  };

  it("still writes staging mappings AND enqueues the normalized district roster", async () => {
    const db = fakeDb();
    const fetchImpl = (url: string) => {
      if (url.includes("/student")) {
        return jsonResponse({
          students: {
            student: [
              {
                id: 500,
                name: { first_name: "Pat", last_name: "Pupil" },
                school_enrollment: { grade_level: 4, school_number: 7 },
              },
            ],
          },
        });
      }
      if (url.includes("/staff")) {
        return jsonResponse({
          staffs: { staff: { id: 800, name: { first_name: "Ed", last_name: "Educator" } } },
        });
      }
      if (url.includes("/section")) {
        return jsonResponse({
          sections: { section: [{ id: 900, section_number: "4A", staff_id: 800, school_id: 7 }] },
        });
      }
      return jsonResponse({}, false, 404);
    };
    const res = await syncPowerSchool(db, connection, { accessToken: "tok" }, fetchImpl, ACTOR);

    expect(res.synced).toBe(3);
    expect(db.inserts.some((i) => i.externalType === "student")).toBe(true);

    expect(enqueueMock).toHaveBeenCalledTimes(1);
    const [input] = enqueueMock.mock.calls[0];
    expect(input.vendor).toBe("powerschool");
    expect(input.tenantId).toBe(TENANT);
    expect(input.students).toEqual([
      expect.objectContaining({ externalId: "500", givenName: "Pat", grade: "4" }),
    ]);
    expect(input.teachers).toEqual([expect.objectContaining({ externalId: "800" })]);
    expect(input.classes).toEqual([
      expect.objectContaining({ externalId: "900", teacherExternalIds: ["800"] }),
    ]);
  });
});

describe("syncClassLink → canonical importer", () => {
  const connection = { id: "conn-cl", tenantId: TENANT, connectorId: "classlink", config: {} };

  it("still writes staging mappings AND enqueues the normalized roster from the same payloads", async () => {
    const db = fakeDb();
    const fetchImpl = (url: string) => {
      if (url.includes("/v2/my/users")) {
        return jsonResponse([
          { UserId: "u1", FirstName: "Sam", LastName: "Student", Role: "Student", Grade: 5 },
          { UserId: "u2", FirstName: "Tina", LastName: "Teacher", Role: "Teacher", Email: "t@x.edu" },
        ]);
      }
      if (url.includes("/v2/my/classes")) {
        return jsonResponse([{ SourcedId: "c1", Title: "Math 5" }]);
      }
      return jsonResponse({}, false, 404);
    };
    const res = await syncClassLink(db, connection, { accessToken: "tok" }, fetchImpl, ACTOR);

    expect(res.synced).toBe(3);
    expect(db.inserts.map((i) => i.externalType)).toEqual(["student", "teacher", "class"]);

    expect(enqueueMock).toHaveBeenCalledTimes(1);
    const [input] = enqueueMock.mock.calls[0];
    expect(input.vendor).toBe("classlink");
    expect(input.students).toEqual([expect.objectContaining({ externalId: "u1", grade: "5" })]);
    expect(input.teachers).toEqual([expect.objectContaining({ externalId: "u2" })]);
    expect(input.classes).toEqual([expect.objectContaining({ externalId: "c1", name: "Math 5" })]);
  });
});

describe("syncCanvasLMS → canonical importer", () => {
  const connection = {
    id: "conn-canvas",
    tenantId: TENANT,
    connectorId: "canvas_lms",
    config: { canvasUrl: "https://canvas.district.org" },
  };

  it("still writes staging mappings AND enqueues classes/users/enrollments from the same payloads", async () => {
    const db = fakeDb();
    const fetchImpl = (url: string) => {
      if (url.includes("/api/v1/courses?")) {
        return jsonResponse([{ id: 101, name: "Algebra" }]);
      }
      if (url.includes("/api/v1/courses/101/enrollments")) {
        return jsonResponse([
          { type: "TeacherEnrollment", user_id: 8, user: { name: "Tina Teacher", login_id: "tina@x.edu" } },
          { type: "StudentEnrollment", user_id: 7, user: { name: "Sam Student" } },
        ]);
      }
      return jsonResponse({}, false, 404);
    };
    const res = await syncCanvasLMS(db, connection, { apiToken: "tok" }, fetchImpl, ACTOR);

    expect(res.synced).toBe(3); // course + teacher + student mappings
    expect(db.inserts.some((i) => i.externalType === "class")).toBe(true);

    expect(enqueueMock).toHaveBeenCalledTimes(1);
    const [input] = enqueueMock.mock.calls[0];
    expect(input.vendor).toBe("canvas_lms");
    expect(input.classes).toEqual([
      expect.objectContaining({ externalId: "101", teacherExternalIds: ["8"] }),
    ]);
    expect(input.teachers).toEqual([expect.objectContaining({ externalId: "8" })]);
    expect(input.students).toEqual([expect.objectContaining({ externalId: "7" })]);
    expect(input.enrollments).toEqual([{ classExternalId: "101", studentExternalId: "7" }]);
  });
});

describe("syncGoogleClassroom → canonical importer", () => {
  const connection = {
    id: "conn-gc",
    tenantId: TENANT,
    connectorId: "google_classroom",
    config: {},
  };

  it("projects the extractor snapshot onto the SIS import shape and enqueues it", async () => {
    const db = fakeDb();
    const fetchImpl = (url: string) => {
      if (url.includes("/courses/c1/teachers")) {
        return jsonResponse({
          teachers: [{ userId: "t1", profile: { name: { givenName: "Ada", familyName: "L" }, emailAddress: "ada@s.edu" } }],
        });
      }
      if (url.includes("/courses/c1/students")) {
        return jsonResponse({
          students: [{ userId: "s1", profile: { name: { fullName: "Sam Student" } } }],
        });
      }
      if (url.includes("/courses")) {
        return jsonResponse({ courses: [{ id: "c1", name: "Algebra" }] });
      }
      return jsonResponse({}, false, 404);
    };
    const res = await syncGoogleClassroom(db, connection, { accessToken: "tok" }, fetchImpl, ACTOR);

    // Staging writes: 1 class + 2 users.
    expect(res.synced).toBe(3);

    expect(enqueueMock).toHaveBeenCalledTimes(1);
    const [input] = enqueueMock.mock.calls[0];
    expect(input.vendor).toBe("google_classroom");
    expect(input.schools).toEqual([{ externalId: "gc-school", name: "Google Classroom" }]);
    expect(input.teachers).toEqual([
      expect.objectContaining({ externalId: "t1", email: "ada@s.edu" }),
    ]);
    expect(input.students).toEqual([
      expect.objectContaining({ externalId: "s1", schoolExternalId: "gc-school" }),
    ]);
    expect(input.classes).toEqual([
      expect.objectContaining({ externalId: "c1", teacherExternalIds: ["t1"] }),
    ]);
    expect(input.enrollments).toEqual([{ classExternalId: "c1", studentExternalId: "s1" }]);
  });
});

describe("syncClever → canonical importer", () => {
  const connection = { id: "conn-clever", tenantId: TENANT, connectorId: "clever", config: {} };

  it("fails closed without a district-app token — never syncs a district with an SSO user token", async () => {
    const db = fakeDb();
    const fetchImpl = vi.fn(() => jsonResponse({ data: [] }));
    const res = await syncClever(db, connection, { accessToken: "il-sso-user-token" }, fetchImpl, ACTOR);
    expect(res.synced).toBe(0);
    expect(res.errors[0]).toMatchObject({ code: "REAUTH_REQUIRED" });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(enqueueMock).not.toHaveBeenCalled();
  });

  it("reuses extractClever for the canonical feed while keeping the staging writes", async () => {
    const db = fakeDb();
    const fetchImpl = (url: string) => {
      // Inline staging fetches (v3.0 base, role-filtered users + sections).
      if (url.endsWith("/v3.0/districts")) return jsonResponse({ data: [{ data: { id: "district-1" } }] });
      if (url.includes("role=student")) {
        return jsonResponse({ data: [{ data: { id: "stu1", name: { first: "Sam", last: "Student" } } }] });
      }
      if (url.includes("role=teacher")) {
        return jsonResponse({ data: [{ data: { id: "t1", name: { first: "Tina", last: "Teacher" } } }] });
      }
      // Canonical extractor fetches (fetchAllClever over /v3.0/*).
      if (url.includes("/v3.0/schools")) {
        return jsonResponse({ data: [{ data: { id: "sch1", name: "Central Elementary" } }] });
      }
      if (url.includes("/v3.0/terms")) return jsonResponse({ data: [] });
      if (url.includes("/v3.0/courses")) return jsonResponse({ data: [] });
      if (url.includes("/v3.0/users")) {
        return jsonResponse({
          data: [
            { data: { id: "t1", name: { first: "Tina", last: "Teacher" }, roles: { teacher: {} }, school: "sch1" } },
            { data: { id: "stu1", name: { first: "Sam", last: "Student" }, roles: { student: {} }, school: "sch1", grade: "5" } },
          ],
        });
      }
      if (url.includes("/v3.0/sections") || url.includes("/sections")) {
        return jsonResponse({
          data: [
            { data: { id: "sec1", name: "Math 5", school: "sch1", teacher: "t1", students: ["stu1"] } },
          ],
        });
      }
      return jsonResponse({}, false, 404);
    };
    const res = await syncClever(db, connection, { districtId: "district-1", districtToken: "tok" }, fetchImpl, ACTOR);

    // Staging writes: student + teacher + section.
    expect(res.synced).toBe(3);
    expect(db.inserts.map((i) => i.externalType)).toEqual(["student", "teacher", "section"]);

    expect(enqueueMock).toHaveBeenCalledTimes(1);
    const [input] = enqueueMock.mock.calls[0];
    expect(input.vendor).toBe("clever");
    expect(input.schools).toEqual([{ externalId: "sch1", name: "Central Elementary" }]);
    expect(input.teachers).toEqual([
      expect.objectContaining({ externalId: "t1", schoolExternalIds: ["sch1"] }),
    ]);
    expect(input.students).toEqual([
      expect.objectContaining({ externalId: "stu1", schoolExternalId: "sch1", grade: "5" }),
    ]);
    expect(input.classes).toEqual([
      expect.objectContaining({ externalId: "sec1", teacherExternalIds: ["t1"] }),
    ]);
    expect(input.enrollments).toEqual([{ classExternalId: "sec1", studentExternalId: "stu1" }]);
  });
});

describe("system actor fallback (worker/scheduled path has no request actor)", () => {
  it("falls back to connectedBy, then to the system identity", async () => {
    const db = fakeDb();
    const fetchImpl = (url: string) => {
      if (url.includes("/users")) return jsonResponse({ teacher_role_id: 2, user: [] });
      if (url.includes("/sections")) return jsonResponse({ section: [] });
      return jsonResponse({}, false, 404);
    };
    const connection = { id: "c", tenantId: TENANT, connectorId: "schoology", config: {} };
    await syncSchoology(db, connection, { accessToken: "tok" }, fetchImpl);
    expect(enqueueMock.mock.calls[0][0].actor).toEqual({
      id: "system:integration-sync",
      role: "system",
    });

    enqueueMock.mockClear();
    await syncSchoology(
      db,
      { ...connection, connectedBy: "admin-uuid" },
      { accessToken: "tok" },
      fetchImpl,
    );
    expect(enqueueMock.mock.calls[0][0].actor).toEqual({ id: "admin-uuid", role: "system" });
  });
});
