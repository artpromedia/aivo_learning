/**
 * Education-context projection (CTX program) — the pure assessment→canonical
 * builder and the identity command call.
 *
 * Pins the non-duplication mandate's load-bearing invariants:
 *  - the section is OPTIONAL for legacy drafts (absent → skip, submit
 *    unchanged) but, when present, projects through identity-svc's ONE
 *    affiliation command with closed vocabularies only;
 *  - a CONFIRMED school-bound context must bind to a school; a CONFIRMED
 *    hybrid must map ≥1 subject; two primaries per subject is an explicit
 *    conflict — all surfaced as 422-style problems BEFORE any write;
 *  - homeschool/not_in_school never carry school identity, whatever the
 *    cells claim; street addresses cannot ride through the school cell;
 *  - normalized subjectPrograms rows appear ONLY where the coarse
 *    subjectSourcePolicies map can't express the arrangement;
 *  - both ConstructAnswer cells and plain values (mobile track) project
 *    identically; unconfigured identity plane skips, any failure on a
 *    configured plane is a typed failure the submit route blocks on.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import {
  buildEducationContextProjection,
  projectEducationContext,
} from "../services/assessment/education-context";
import type { SessionData } from "@/lib/auth/session";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const cell = (v: unknown) => ({ v });
const k = (state: string) => ({ k: state });
const key = (id: string) => `educationContext.${id}`;

function inSchoolAnswers(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    [key("EDU-MODE")]: cell("in_school"),
    [key("EDU-YEAR")]: cell("2026-2027"),
    [key("EDU-RHYTHM")]: cell("traditional_year"),
    [key("EDU-FRAME")]: cell("state_standards"),
    [key("EDU-SCHOOL")]: cell(
      JSON.stringify({
        districtId: "nces-district-1",
        districtName: "Springfield USD",
        externalSchool: { name: "Lincoln Elementary", type: "public" },
        gradeLevel: "3",
        classroomHint: "Room 12",
        evidence: { candidates: 2, pickedRank: 0, queryKind: "zip", dataSource: "nces_database" },
      }),
    ),
    [key("EDU-SUBJECTS")]: k("not_applicable"),
    [key("EDU-CONFIRM")]: cell("confirm_accurate"),
    ...extra,
  };
}

describe("buildEducationContextProjection — presence and skip", () => {
  it("absent section → present:false (legacy drafts submit unchanged)", () => {
    const r = buildEducationContextProjection({
      "communicationMode.mode": "verbal",
      "strengths.STR-01": cell(["Solving puzzles"]),
    });
    expect(r.present).toBe(false);
    expect(r.problems).toEqual([]);
    expect(r.payload).toBeNull();
  });
});

describe("buildEducationContextProjection — payload shape", () => {
  it("confirmed in_school projects the full identity command body", () => {
    const r = buildEducationContextProjection(inSchoolAnswers());
    expect(r.present).toBe(true);
    expect(r.problems).toEqual([]);
    expect(r.confirmed).toBe(true);
    expect(r.payload).toMatchObject({
      schoolingMode: "in_school",
      confirmed: true,
      confirmationSource: "parent_selection",
      academicYear: "2026-2027",
      scheduleRhythm: "traditional_year",
      curriculumFramework: "state_standards",
      districtId: "nces-district-1",
      districtName: "Springfield USD",
      externalSchool: { name: "Lincoln Elementary", type: "public" },
      gradeLevel: "3",
      classroomHint: "Room 12",
    });
    expect(r.payload!.evidence).toMatchObject({
      capturedVia: "parent_assessment",
      candidates: 2,
      pickedRank: 0,
      dataSource: "nces_database",
    });
  });

  it("homeschool never carries school identity, whatever the cells claim", () => {
    const r = buildEducationContextProjection({
      [key("EDU-MODE")]: cell("homeschool"),
      [key("EDU-YEAR")]: cell("2026-2027"),
      [key("EDU-RHYTHM")]: cell("rolling"),
      // A stale/hostile school cell must not leak into a non-bound mode.
      [key("EDU-SCHOOL")]: cell(
        JSON.stringify({ districtId: "d1", externalSchool: { name: "Sneaky School" } }),
      ),
      [key("EDU-SUBJECTS")]: k("not_applicable"),
      [key("EDU-CONFIRM")]: cell("confirm_accurate"),
    });
    expect(r.problems).toEqual([]);
    expect(r.payload).toMatchObject({ schoolingMode: "homeschool", confirmed: true });
    expect(r.payload).not.toHaveProperty("districtId");
    expect(r.payload).not.toHaveProperty("schoolId");
    expect(r.payload).not.toHaveProperty("externalSchool");
    expect(r.payload).not.toHaveProperty("classroomHint");
  });

  it("a street address can never ride through the school cell", () => {
    const r = buildEducationContextProjection(
      inSchoolAnswers({
        [key("EDU-SCHOOL")]: cell(
          JSON.stringify({
            districtId: "d1",
            districtName: "D",
            streetAddress: "123 Main St",
            externalSchool: { name: "X", address: "123 Main St" },
          }),
        ),
      }),
    );
    expect(r.problems).toEqual([]);
    expect(JSON.stringify(r.payload)).not.toContain("123 Main St");
    expect(JSON.stringify(r.payload)).not.toContain("streetAddress");
  });

  it("off-vocabulary framework (free text) is dropped, never projected", () => {
    const r = buildEducationContextProjection(
      inSchoolAnswers({ [key("EDU-FRAME")]: cell("my own thing") }),
    );
    expect(r.problems).toEqual([]);
    expect(r.payload).not.toHaveProperty("curriculumFramework");
  });

  it("knowledge-marked mode projects as the honest unknown mode", () => {
    const r = buildEducationContextProjection({
      [key("EDU-MODE")]: k("unsure"),
      [key("EDU-SCHOOL")]: k("not_applicable"),
      [key("EDU-SUBJECTS")]: k("not_applicable"),
      [key("EDU-CONFIRM")]: k("unsure"),
    });
    expect(r.problems).toEqual([]);
    expect(r.payload).toMatchObject({ schoolingMode: "unknown", confirmed: false });
    expect(r.payload).not.toHaveProperty("confirmationSource");
  });

  it("plain values (mobile track) project identically to cells", () => {
    const r = buildEducationContextProjection({
      [key("EDU-MODE")]: "hybrid",
      [key("EDU-YEAR")]: "2026-2027",
      [key("EDU-RHYTHM")]: "semesters",
      [key("EDU-SCHOOL")]: { externalSchool: { name: "Hillside Co-op School" } },
      [key("EDU-SUBJECTS")]: [
        { subject: "math", source: "school" },
        { subject: "reading", source: "home" },
      ],
      [key("EDU-CONFIRM")]: "confirm_accurate",
    });
    expect(r.problems).toEqual([]);
    expect(r.payload).toMatchObject({
      schoolingMode: "hybrid",
      confirmed: true,
      academicYear: "2026-2027",
      scheduleRhythm: "semesters",
      externalSchool: { name: "Hillside Co-op School" },
      subjectSourcePolicies: { math: "school", reading: "home" },
    });
    // Plain school/home primaries need NO normalized program rows.
    expect(r.payload).not.toHaveProperty("subjectPrograms");
  });

  it("normalized subjectPrograms appear ONLY where the coarse map cannot express it", () => {
    const r = buildEducationContextProjection({
      [key("EDU-MODE")]: cell("hybrid"),
      [key("EDU-YEAR")]: cell("2026-2027"),
      [key("EDU-RHYTHM")]: cell("trimesters"),
      [key("EDU-SCHOOL")]: cell(JSON.stringify({ externalSchool: { name: "Main Campus" } })),
      [key("EDU-SUBJECTS")]: cell(
        JSON.stringify([
          { subject: "math", source: "school" },
          {
            subject: "science",
            source: "home",
            providerKind: "co_op",
            providerName: "Riverbend Co-op",
            curriculumAuthority: "co_op",
          },
          {
            subject: "math",
            source: "home",
            providerKind: "private_tutor",
            curriculumAuthority: "private_tutor",
            authorityRole: "supplemental",
          },
        ]),
      ),
      [key("EDU-CONFIRM")]: cell("confirm_accurate"),
    });
    expect(r.problems).toEqual([]);
    // Primary policies: math→school, science→home (supplemental doesn't own).
    expect(r.payload!.subjectSourcePolicies).toEqual({ math: "school", science: "home" });
    const programs = r.payload!.subjectPrograms as Array<Record<string, unknown>>;
    expect(programs).toHaveLength(2);
    expect(programs).toContainEqual({
      subject: "science",
      providerKind: "co_op",
      providerName: "Riverbend Co-op",
      curriculumAuthority: "co_op",
      authorityRole: "primary",
      confirmed: true,
    });
    expect(programs).toContainEqual({
      subject: "math",
      providerKind: "private_tutor",
      curriculumAuthority: "private_tutor",
      authorityRole: "supplemental",
      confirmed: true,
    });
  });
});

describe("buildEducationContextProjection — mode-dependent problems", () => {
  it("confirmed school-bound without a binding → EDU-SCHOOL problem", () => {
    const r = buildEducationContextProjection(
      inSchoolAnswers({ [key("EDU-SCHOOL")]: k("unsure") }),
    );
    expect(r.problems).toEqual(["educationContext.EDU-SCHOOL"]);
    expect(r.payload).toBeNull();
  });

  it("UNCONFIRMED school-bound without a binding stays legal (honest staging)", () => {
    const r = buildEducationContextProjection(
      inSchoolAnswers({
        [key("EDU-SCHOOL")]: k("unsure"),
        [key("EDU-CONFIRM")]: k("unsure"),
      }),
    );
    expect(r.problems).toEqual([]);
    expect(r.payload).toMatchObject({ schoolingMode: "in_school", confirmed: false });
  });

  it("confirmed hybrid without a subject map → EDU-SUBJECTS problem", () => {
    const r = buildEducationContextProjection({
      [key("EDU-MODE")]: cell("hybrid"),
      [key("EDU-SCHOOL")]: cell(JSON.stringify({ externalSchool: { name: "X School" } })),
      [key("EDU-SUBJECTS")]: cell(""),
      [key("EDU-CONFIRM")]: cell("confirm_accurate"),
    });
    expect(r.problems).toEqual(["educationContext.EDU-SUBJECTS"]);
  });

  it("two primary sources for one subject → explicit conflict problem", () => {
    const r = buildEducationContextProjection({
      [key("EDU-MODE")]: cell("hybrid"),
      [key("EDU-SCHOOL")]: cell(JSON.stringify({ externalSchool: { name: "X School" } })),
      [key("EDU-SUBJECTS")]: cell(
        JSON.stringify([
          { subject: "math", source: "school" },
          { subject: "math", source: "home" },
        ]),
      ),
      [key("EDU-CONFIRM")]: cell("confirm_accurate"),
    });
    expect(r.problems).toEqual(["educationContext.EDU-SUBJECTS"]);
  });

  it("invalid mode / year / rhythm are typed problems, not silent writes", () => {
    const r = buildEducationContextProjection({
      [key("EDU-MODE")]: cell("boarding_school"),
      [key("EDU-YEAR")]: cell("next year"),
      [key("EDU-RHYTHM")]: cell("whenever"),
      [key("EDU-SCHOOL")]: k("not_applicable"),
      [key("EDU-SUBJECTS")]: k("not_applicable"),
      [key("EDU-CONFIRM")]: k("unsure"),
    });
    expect(r.problems).toEqual([
      "educationContext.EDU-MODE",
      "educationContext.EDU-YEAR",
      "educationContext.EDU-RHYTHM",
    ]);
    expect(r.payload).toBeNull();
  });

  it("unparseable structured cells are problems, not skips", () => {
    const r = buildEducationContextProjection(
      inSchoolAnswers({ [key("EDU-SCHOOL")]: cell("{not json") }),
    );
    expect(r.problems).toEqual(["educationContext.EDU-SCHOOL"]);
  });
});

describe("projectEducationContext — the identity command call", () => {
  const session = {
    userId: "sarah",
    role: "parent",
    tenantId: "tenant-1",
    accessToken: "real-parent-token",
  } as SessionData;
  const args = {
    session,
    learnerId: "liam",
    payload: { schoolingMode: "homeschool", confirmed: true },
    sourceRef: "assessment:a1:v1",
  };

  it("unconfigured identity plane → skip (standalone deployments)", async () => {
    const r = await projectEducationContext(args);
    expect(r).toEqual({ kind: "skipped", reason: "service_unconfigured" });
  });

  it("PATCHes the affiliation command with the parent's token + Idempotency-Key", async () => {
    vi.stubEnv("IDENTITY_SVC_URL", "http://identity.test");
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ learnerId: "liam", affiliation: {}, confirmed: true }), {
        status: 200,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const r = await projectEducationContext(args);
    expect(r).toEqual({ kind: "projected", idempotent: false });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://identity.test/api/users/learners/liam/affiliation");
    expect(init.method).toBe("PATCH");
    const headers = init.headers as Record<string, string>;
    expect(headers.authorization).toBe("Bearer real-parent-token");
    expect(headers["idempotency-key"]).toBe("assessment:a1:v1");
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({
      schoolingMode: "homeschool",
      confirmed: true,
      sourceRef: "assessment:a1:v1",
    });
  });

  it("an idempotent replay is reported as such", async () => {
    vi.stubEnv("IDENTITY_SVC_URL", "http://identity.test");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ idempotent: true }), { status: 200 })),
    );
    const r = await projectEducationContext(args);
    expect(r).toEqual({ kind: "projected", idempotent: true });
  });

  it("a refusal on a configured plane is a typed failure (submit blocks)", async () => {
    vi.stubEnv("IDENTITY_SVC_URL", "http://identity.test");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: "Not authorized" }), { status: 403 })),
    );
    const r = await projectEducationContext(args);
    expect(r.kind).toBe("failed");
    if (r.kind === "failed") {
      expect(r.status).toBe(403);
      expect(r.reason).toBe("Not authorized");
    }
  });

  it("an unreachable configured plane is a typed failure, never a silent skip", async () => {
    vi.stubEnv("IDENTITY_SVC_URL", "http://identity.test");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("ECONNREFUSED");
      }),
    );
    const r = await projectEducationContext(args);
    expect(r).toEqual({ kind: "failed", reason: "unreachable" });
  });
});
