/**
 * WS3 — provider extractor coverage (normalized SIS shape).
 *
 * Pins the pure provider-payload → NormalizedRosterExport mappings for the
 * four extractors added so every connector sync can feed the canonical SIS
 * importer: ClassLink (/v2/my/*), Canvas (courses + enrollments), Schoology
 * (role_id vs teacher_role_id deduction), PowerSchool (nested /ws/v1
 * district resources), plus the RosterSnapshot → export projection reused by
 * the Google Classroom / Clever snapshot extractors. Fake fetch, no network —
 * same style as google-classroom-connector.test.ts.
 */
import { describe, it, expect } from "vitest";
import {
  buildClassLinkExport,
  extractClassLinkV2,
  CLASSLINK_SCHOOL_SOURCED_ID,
} from "../connectors/classlink/my-roster.js";
import {
  buildCanvasExport,
  extractCanvas,
  CANVAS_SCHOOL_SOURCED_ID,
} from "../connectors/canvas/index.js";
import {
  buildSchoologyExport,
  extractSchoology,
  SCHOOLOGY_FALLBACK_SCHOOL_ID,
} from "../connectors/schoology/index.js";
import {
  buildPowerSchoolExport,
  extractPowerSchool,
} from "../connectors/powerschool/index.js";
import { snapshotToNormalizedExport } from "../services/snapshot-export.js";
import { emptySnapshot } from "../types/canonical.js";

function jsonResponse(body: any, ok = true, status = 200) {
  return Promise.resolve({ ok, status, json: () => Promise.resolve(body) });
}

describe("classlink /v2/my extractor", () => {
  it("maps users by Role onto the synthetic school and skips non-roster roles", () => {
    const exp = buildClassLinkExport(
      [
        { UserId: "u1", FirstName: "Sam", LastName: "Student", Role: "Student", Grade: 5 },
        { UserId: "u2", FirstName: "Tina", LastName: "Teacher", Role: "Teacher", Email: "t@x.edu" },
        { UserId: "u3", FirstName: "Andy", LastName: "Admin", Role: "Admin" },
      ],
      [{ SourcedId: "c1", Title: "Math 5" }, { ClassId: "c2", ClassName: "Reading" }],
    );
    expect(exp.schools).toEqual([{ externalId: CLASSLINK_SCHOOL_SOURCED_ID, name: "ClassLink" }]);
    expect(exp.students).toEqual([
      {
        externalId: "u1",
        givenName: "Sam",
        familyName: "Student",
        schoolExternalId: CLASSLINK_SCHOOL_SOURCED_ID,
        grade: "5",
      },
    ]);
    expect(exp.teachers).toEqual([
      {
        externalId: "u2",
        givenName: "Tina",
        familyName: "Teacher",
        email: "t@x.edu",
        schoolExternalIds: [CLASSLINK_SCHOOL_SOURCED_ID],
      },
    ]);
    expect(exp.classes.map((c) => `${c.externalId}:${c.name}`)).toEqual([
      "c1:Math 5",
      "c2:Reading",
    ]);
    expect(exp.enrollments).toEqual([]);
  });

  it("fetches /v2/my/users + /v2/my/classes with the bearer token", async () => {
    const calls: Array<{ url: string; auth?: string }> = [];
    const fetchImpl = (url: string, init?: any) => {
      calls.push({ url, auth: init?.headers?.Authorization });
      if (url.includes("/v2/my/users")) {
        return jsonResponse([{ UserId: "u1", FirstName: "Sam", LastName: "S", Role: "Student" }]);
      }
      if (url.includes("/v2/my/classes")) return jsonResponse([{ SourcedId: "c1", Title: "Math" }]);
      return jsonResponse({}, false, 404);
    };
    const exp = await extractClassLinkV2({ accessToken: "cl-tok" }, fetchImpl);
    expect(calls[0].url).toBe("https://nodeapi.classlink.com/v2/my/users");
    expect(calls[0].auth).toBe("Bearer cl-tok");
    expect(exp.students).toHaveLength(1);
    expect(exp.classes).toHaveLength(1);
  });
});

describe("canvas extractor", () => {
  it("splits enrollments by type, dedups users across courses, and anchors to the synthetic school", () => {
    const exp = buildCanvasExport(
      [
        { id: 101, name: "Algebra" },
        { id: 102, name: "Geometry" },
      ],
      {
        "101": [
          { type: "TeacherEnrollment", user_id: 8, user: { name: "Tina Teacher", login_id: "tina@x.edu" } },
          { type: "StudentEnrollment", user_id: 7, user: { name: "Sam Student" } },
          { type: "ObserverEnrollment", user_id: 9, user: { name: "Olive Observer" } },
        ],
        "102": [
          { type: "TeacherEnrollment", user_id: 8, user: { name: "Tina Teacher", login_id: "tina@x.edu" } },
          { type: "StudentEnrollment", user_id: 7, user: { name: "Sam Student" } },
        ],
      },
    );
    expect(exp.schools).toEqual([{ externalId: CANVAS_SCHOOL_SOURCED_ID, name: "Canvas LMS" }]);
    // Deduped: one teacher, one student, despite appearing in both courses.
    expect(exp.teachers).toEqual([
      {
        externalId: "8",
        givenName: "Tina",
        familyName: "Teacher",
        email: "tina@x.edu",
        schoolExternalIds: [CANVAS_SCHOOL_SOURCED_ID],
      },
    ]);
    expect(exp.students).toEqual([
      {
        externalId: "7",
        givenName: "Sam",
        familyName: "Student",
        schoolExternalId: CANVAS_SCHOOL_SOURCED_ID,
      },
    ]);
    expect(exp.classes.map((c) => c.teacherExternalIds)).toEqual([["8"], ["8"]]);
    expect(exp.enrollments).toEqual([
      { classExternalId: "101", studentExternalId: "7" },
      { classExternalId: "102", studentExternalId: "7" },
    ]);
  });

  it("fetches active courses then per-course enrollments", async () => {
    const calls: string[] = [];
    const fetchImpl = (url: string) => {
      calls.push(url);
      if (url.includes("/api/v1/courses?")) return jsonResponse([{ id: 101, name: "Algebra" }]);
      if (url.includes("/api/v1/courses/101/enrollments")) {
        return jsonResponse([{ type: "StudentEnrollment", user_id: 7, user: { name: "Sam S" } }]);
      }
      return jsonResponse({}, false, 404);
    };
    const exp = await extractCanvas({ baseUrl: "https://canvas.test/", apiToken: "tok" }, fetchImpl);
    expect(calls[0]).toBe("https://canvas.test/api/v1/courses?enrollment_state=active&per_page=100");
    expect(calls[1]).toContain("/api/v1/courses/101/enrollments");
    expect(exp.classes).toHaveLength(1);
    expect(exp.enrollments).toHaveLength(1);
  });
});

describe("schoology extractor", () => {
  it("deduces teacher vs student from role_id === teacher_role_id and derives schools from ids", () => {
    const exp = buildSchoologyExport(
      {
        teacher_role_id: 2,
        user: [
          { uid: 10, role_id: 1, name_display: "Sam Student", primary_email: "sam@s.edu", grad_year: 2031, school_id: 7 },
          { uid: 11, role_id: 2, name_first: "Tina", name_last: "Teacher", primary_email: "tina@s.edu", school_id: 7 },
          { uid: 12, role_id: 1, name_display: "Nia NoSchool" },
        ],
      },
      { section: [{ id: 99, section_title: "Math 1", school_id: 7 }] },
    );
    expect(exp.teachers).toEqual([
      {
        externalId: "11",
        givenName: "Tina",
        familyName: "Teacher",
        email: "tina@s.edu",
        schoolExternalIds: ["7"],
      },
    ]);
    expect(exp.students.map((s) => `${s.externalId}:${s.schoolExternalId}`)).toEqual([
      "10:7",
      `12:${SCHOOLOGY_FALLBACK_SCHOOL_ID}`,
    ]);
    expect(exp.students[0]).toMatchObject({ givenName: "Sam", familyName: "Student", grade: "2031" });
    expect(exp.classes).toEqual([
      { externalId: "99", name: "Math 1", schoolExternalId: "7", teacherExternalIds: [] },
    ]);
    expect(exp.schools.map((s) => s.externalId).sort()).toEqual(
      ["7", SCHOOLOGY_FALLBACK_SCHOOL_ID].sort(),
    );
  });

  it("fetches /users then /sections from the configured base", async () => {
    const calls: string[] = [];
    const fetchImpl = (url: string) => {
      calls.push(url);
      if (url.includes("/users")) {
        return jsonResponse({ teacher_role_id: 2, user: [{ uid: 10, role_id: 2, name_display: "T T" }] });
      }
      if (url.includes("/sections")) return jsonResponse({ section: [] });
      return jsonResponse({}, false, 404);
    };
    const exp = await extractSchoology(
      { accessToken: "tok", apiBase: "https://sgy.test/v1" },
      fetchImpl,
    );
    expect(calls[0]).toBe("https://sgy.test/v1/users?limit=200");
    expect(exp.teachers).toHaveLength(1);
  });
});

describe("powerschool extractor", () => {
  it("maps nested district resources and collapses single-object collections", () => {
    const exp = buildPowerSchoolExport(
      {
        students: {
          student: [
            {
              id: 500,
              local_id: "S500",
              name: { first_name: "Pat", last_name: "Pupil" },
              school_enrollment: { grade_level: 4, school_number: 7 },
            },
          ],
        },
      },
      {
        // Single-object collection (PowerSchool collapses one-row arrays).
        staffs: {
          staff: {
            id: 800,
            name: { first_name: "Ed", last_name: "Educator" },
            emails: { work_email: "ed@ps.edu" },
            school_affiliations: { school_affiliation: [{ school_number: 7 }] },
          },
        },
      },
      { sections: { section: [{ id: 900, section_number: "4A", staff_id: 800, school_id: 7 }] } },
    );
    expect(exp.students).toEqual([
      { externalId: "500", givenName: "Pat", familyName: "Pupil", schoolExternalId: "7", grade: "4" },
    ]);
    expect(exp.teachers).toEqual([
      {
        externalId: "800",
        givenName: "Ed",
        familyName: "Educator",
        email: "ed@ps.edu",
        schoolExternalIds: ["7"],
      },
    ]);
    expect(exp.classes).toEqual([
      { externalId: "900", name: "4A", schoolExternalId: "7", teacherExternalIds: ["800"] },
    ]);
    expect(exp.schools).toEqual([{ externalId: "7", name: "School 7" }]);
  });

  it("fetches the three /ws/v1/district resources with pagesize", async () => {
    const calls: string[] = [];
    const fetchImpl = (url: string) => {
      calls.push(url);
      if (url.includes("/student")) return jsonResponse({ students: { student: [] } });
      if (url.includes("/staff")) return jsonResponse({ staffs: { staff: [] } });
      if (url.includes("/section")) return jsonResponse({ sections: { section: [] } });
      return jsonResponse({}, false, 404);
    };
    await extractPowerSchool({ host: "https://ps.test/", accessToken: "tok" }, fetchImpl);
    expect(calls).toEqual([
      "https://ps.test/ws/v1/district/student?pagesize=200",
      "https://ps.test/ws/v1/district/staff?pagesize=200",
      "https://ps.test/ws/v1/district/section?pagesize=200",
    ]);
  });
});

describe("snapshotToNormalizedExport (google/clever snapshot bridge)", () => {
  it("projects schools/users/classes/enrollments onto the SIS import shape", () => {
    const snap = emptySnapshot("google_classroom");
    snap.orgs.push({
      provider: "google_classroom",
      sourcedId: "gc-school",
      status: "active",
      name: "Google Classroom",
      type: "school",
    });
    snap.users.push(
      {
        provider: "google_classroom",
        sourcedId: "t1",
        status: "active",
        enabled: true,
        givenName: "Ada",
        familyName: "Lovelace",
        email: "ada@s.edu",
        roles: ["teacher"],
        primaryRole: "teacher",
        orgSourcedIds: ["gc-school"],
      },
      {
        provider: "google_classroom",
        sourcedId: "s1",
        status: "active",
        enabled: true,
        givenName: "Sam",
        familyName: "Student",
        roles: ["student"],
        primaryRole: "student",
        grades: ["05"],
        orgSourcedIds: ["gc-school"],
      },
      {
        provider: "google_classroom",
        sourcedId: "a1",
        status: "active",
        enabled: true,
        givenName: "Andy",
        familyName: "Admin",
        roles: ["administrator"],
        primaryRole: "administrator",
        orgSourcedIds: ["gc-school"],
      },
    );
    snap.classes.push({
      provider: "google_classroom",
      sourcedId: "c1",
      status: "active",
      title: "Algebra",
      type: "scheduled",
      schoolSourcedId: "gc-school",
      termSourcedIds: [],
    });
    snap.enrollments.push(
      {
        provider: "google_classroom",
        sourcedId: "c1-t1",
        status: "active",
        classSourcedId: "c1",
        schoolSourcedId: "gc-school",
        userSourcedId: "t1",
        role: "teacher",
      },
      {
        provider: "google_classroom",
        sourcedId: "c1-s1",
        status: "active",
        classSourcedId: "c1",
        schoolSourcedId: "gc-school",
        userSourcedId: "s1",
        role: "student",
      },
    );

    const exp = snapshotToNormalizedExport(snap);
    expect(exp.schools).toEqual([{ externalId: "gc-school", name: "Google Classroom" }]);
    expect(exp.teachers).toEqual([
      {
        externalId: "t1",
        givenName: "Ada",
        familyName: "Lovelace",
        email: "ada@s.edu",
        schoolExternalIds: ["gc-school"],
      },
    ]);
    // Admin has no slot in the SIS import shape — dropped.
    expect(exp.students).toEqual([
      {
        externalId: "s1",
        givenName: "Sam",
        familyName: "Student",
        schoolExternalId: "gc-school",
        grade: "05",
      },
    ]);
    // Teacher assignment regrouped from enrollments; student enrollments kept.
    expect(exp.classes).toEqual([
      { externalId: "c1", name: "Algebra", schoolExternalId: "gc-school", teacherExternalIds: ["t1"] },
    ]);
    expect(exp.enrollments).toEqual([{ classExternalId: "c1", studentExternalId: "s1" }]);
  });
});
