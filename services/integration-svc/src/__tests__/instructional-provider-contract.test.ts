/**
 * Provider contract suite — the SAME assertions run over all three
 * instructional adapters (Google Classroom, Canvas, Schoology), each behind
 * a mocked provider API via the injectable fetchImpl:
 *
 *  (a) implementedCapabilities is a non-empty subset of the catalog and
 *      NEVER includes SUBMISSION_WRITE / GRADE_WRITEBACK;
 *  (b) listCourses returns canonical courses and honours pagination;
 *  (c) pullCourseDelta returns {topics, classwork, complete, nextCursor} and
 *      classwork carries alternateUrl (the SOURCE_LAUNCH_LINK truth);
 *  (d) 401 throws REAUTH_REQUIRED — never a fake empty success;
 *  (e) optional methods an adapter does not support are genuinely absent
 *      (undefined), not stubbed.
 */
import { describe, expect, it } from "vitest";
import {
  INSTRUCTIONAL_CAPABILITIES,
  type ConnectorContext,
  type InstructionalConnector,
} from "../instructional/contract.js";
import { googleClassroomInstructional } from "../instructional/google-classroom.js";
import { canvasInstructional } from "../instructional/canvas.js";
import { schoologyInstructional } from "../instructional/schoology.js";

function fakeResponse(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
    headers: { get: (k: string) => headers[k.toLowerCase()] ?? null },
  } as unknown as Response;
}

type Handler = (url: string, init?: RequestInit) => Response;

function makeCtx(handler: Handler, config: Record<string, unknown> = {}): ConnectorContext {
  return {
    tenantId: "t1",
    connectionId: "conn1",
    credentials: { accessToken: "tok", apiToken: "tok" },
    config,
    fetchImpl: (async (url: any, init?: any) => handler(String(url), init)) as typeof fetch,
  };
}

// ── Google Classroom fixture ───────────────────────────────────────────────

const googleHandler: Handler = (url) => {
  if (url.includes("/registrations")) throw new Error(`unexpected ${url}`);
  if (url.includes("/topics")) return fakeResponse(200, { topic: [{ topicId: "gt1", name: "Unit 1" }] });
  if (url.includes("/courseWorkMaterials")) return fakeResponse(200, { courseWorkMaterial: [] });
  if (url.includes("/courseWork")) {
    return fakeResponse(200, {
      courseWork: [
        {
          id: "gw1",
          title: "Essay",
          state: "PUBLISHED",
          workType: "ASSIGNMENT",
          alternateLink: "https://classroom.google.com/c/cg1/a/gw1",
        },
      ],
    });
  }
  if (url.includes("/courses")) {
    if (url.includes("pageToken=p2")) {
      return fakeResponse(200, { courses: [{ id: "c-g2", name: "Geometry", courseState: "ACTIVE" }] });
    }
    return fakeResponse(200, {
      courses: [{ id: "c-g1", name: "Algebra", courseState: "ACTIVE", alternateLink: "https://classroom.google.com/c/cg1" }],
      nextPageToken: "p2",
    });
  }
  throw new Error(`unexpected ${url}`);
};

// ── Canvas fixture (Link-header pagination) ────────────────────────────────

const CANVAS_BASE = "https://canvas.example.edu";

const canvasHandler: Handler = (url) => {
  if (url.includes("/modules/") && url.includes("/items")) {
    return fakeResponse(200, [
      { id: 31, type: "Assignment", content_id: 41 },
      {
        id: 32,
        type: "Page",
        title: "Syllabus",
        html_url: `${CANVAS_BASE}/courses/11/pages/syllabus`,
        published: true,
      },
    ]);
  }
  if (url.includes("/modules")) {
    return fakeResponse(200, [{ id: 21, name: "Cells", position: 1 }]);
  }
  if (url.includes("/assignments")) {
    return fakeResponse(200, [
      {
        id: 41,
        name: "Lab report",
        workflow_state: "published",
        html_url: `${CANVAS_BASE}/courses/11/assignments/41`,
        points_possible: 10,
        submission_types: ["online_text_entry"],
      },
    ]);
  }
  if (url.includes("/api/v1/courses")) {
    if (url.includes("page=2")) {
      return fakeResponse(200, [{ id: 12, name: "Chemistry", workflow_state: "available" }]);
    }
    return fakeResponse(
      200,
      [{ id: 11, name: "Biology", workflow_state: "available" }],
      { link: `<${CANVAS_BASE}/api/v1/courses?enrollment_state=active&page=2&per_page=100>; rel="next"` },
    );
  }
  throw new Error(`unexpected ${url}`);
};

// ── Schoology fixture (start/limit pagination) ─────────────────────────────

const schoologyHandler: Handler = (url) => {
  const u = new URL(url);
  if (/\/sections\/[^/]+\/assignments$/.test(u.pathname)) {
    return fakeResponse(200, {
      assignment: [
        {
          id: 7001,
          title: "Worksheet",
          type: "assignment",
          due: "2026-08-10 23:59:00",
          max_points: "10",
          last_updated: 1754300000,
        },
      ],
    });
  }
  if (u.pathname.endsWith("/sections")) {
    const start = Number(u.searchParams.get("start") ?? 0);
    if (start === 0) {
      return fakeResponse(200, {
        section: Array.from({ length: 200 }, (_, i) => ({
          id: `sec-${i}`,
          course_title: `Course ${i}`,
          section_title: `S${i}`,
          active: "1",
        })),
      });
    }
    return fakeResponse(200, {
      section: [{ id: "sec-200", course_title: "Course 200", section_title: "S200", active: "1" }],
    });
  }
  throw new Error(`unexpected ${url}`);
};

// ── The shared contract table ──────────────────────────────────────────────

interface ProviderFixture {
  name: string;
  connector: InstructionalConnector;
  makeHappyCtx: () => ConnectorContext;
  make401Ctx: () => ConnectorContext;
  /** externalIds expected after draining listCourses pagination. */
  expectedCourseIds: string[];
  deltaCourseId: string;
  /** Every classwork alternateUrl must start with this (launch-link truth). */
  launchLinkPrefix: string;
  expectTopics: boolean;
  optionalMethodsAbsent: Array<keyof InstructionalConnector>;
  optionalMethodsPresent: Array<keyof InstructionalConnector>;
}

const FIXTURES: ProviderFixture[] = [
  {
    name: "google_classroom",
    connector: googleClassroomInstructional,
    makeHappyCtx: () => makeCtx(googleHandler),
    make401Ctx: () => makeCtx(() => fakeResponse(401, { error: "invalid_token" })),
    expectedCourseIds: ["c-g1", "c-g2"],
    deltaCourseId: "c-g1",
    launchLinkPrefix: "https://classroom.google.com/",
    expectTopics: true,
    optionalMethodsAbsent: [],
    optionalMethodsPresent: ["listLearnerSubmissions", "registerChangeFeed", "renewChangeFeed", "deleteChangeFeed"],
  },
  {
    name: "canvas_lms",
    connector: canvasInstructional,
    makeHappyCtx: () => makeCtx(canvasHandler, { canvasUrl: CANVAS_BASE }),
    make401Ctx: () => makeCtx(() => fakeResponse(401, {}), { canvasUrl: CANVAS_BASE }),
    expectedCourseIds: ["11", "12"],
    deltaCourseId: "11",
    launchLinkPrefix: `${CANVAS_BASE}/`,
    expectTopics: true,
    optionalMethodsAbsent: ["registerChangeFeed", "renewChangeFeed", "deleteChangeFeed"],
    optionalMethodsPresent: ["listLearnerSubmissions"],
  },
  {
    name: "schoology",
    connector: schoologyInstructional,
    makeHappyCtx: () => makeCtx(schoologyHandler, { schoologyApiBase: "https://api.schoology.com/v1" }),
    make401Ctx: () => makeCtx(() => fakeResponse(401, {}), { schoologyApiBase: "https://api.schoology.com/v1" }),
    expectedCourseIds: [...Array.from({ length: 200 }, (_, i) => `sec-${i}`), "sec-200"],
    deltaCourseId: "sec-0",
    launchLinkPrefix: "https://app.schoology.com/",
    expectTopics: false,
    optionalMethodsAbsent: ["listLearnerSubmissions", "registerChangeFeed", "renewChangeFeed", "deleteChangeFeed"],
    optionalMethodsPresent: [],
  },
];

async function drainCourses(connector: InstructionalConnector, ctx: ConnectorContext) {
  const courses = [];
  let cursor: string | undefined;
  for (let i = 0; i < 10; i++) {
    const page = await connector.listCourses(ctx, cursor);
    courses.push(...page.courses);
    if (!page.nextCursor) return courses;
    cursor = page.nextCursor;
  }
  throw new Error("pagination did not terminate");
}

for (const fixture of FIXTURES) {
  describe(`instructional provider contract: ${fixture.name}`, () => {
    it("(a) implements a non-empty subset of the capability catalog, never write-back", () => {
      const implemented = fixture.connector.implementedCapabilities();
      expect(implemented.length).toBeGreaterThan(0);
      for (const cap of implemented) {
        expect(INSTRUCTIONAL_CAPABILITIES).toContain(cap);
      }
      expect(implemented).not.toContain("SUBMISSION_WRITE");
      expect(implemented).not.toContain("GRADE_WRITEBACK");
      // Reads every adapter must actually have:
      expect(implemented).toContain("COURSE_DISCOVERY");
      expect(implemented).toContain("CLASSWORK_READ");
      expect(implemented).toContain("SOURCE_LAUNCH_LINK");
    });

    it("(b) lists provider-shaped courses and honours pagination across pages", async () => {
      const courses = await drainCourses(fixture.connector, fixture.makeHappyCtx());
      expect(courses.map((c) => c.externalId)).toEqual(fixture.expectedCourseIds);
      for (const course of courses) {
        expect(typeof course.externalId).toBe("string");
        expect(course.externalId.length).toBeGreaterThan(0);
        expect(typeof course.name).toBe("string");
        expect(course.name.length).toBeGreaterThan(0);
        expect(typeof course.state).toBe("string");
      }
    });

    it("(c) pullCourseDelta returns a complete delta whose classwork carries launch links", async () => {
      const delta = await fixture.connector.pullCourseDelta(fixture.makeHappyCtx(), fixture.deltaCourseId);
      expect(Array.isArray(delta.topics)).toBe(true);
      expect(Array.isArray(delta.classwork)).toBe(true);
      expect(delta.complete).toBe(true);
      expect(delta.nextCursor).toBeTypeOf("object");
      expect(delta.classwork.length).toBeGreaterThan(0);
      if (fixture.expectTopics) expect(delta.topics.length).toBeGreaterThan(0);
      for (const item of delta.classwork) {
        expect(item.externalId.length).toBeGreaterThan(0);
        expect(item.title.length).toBeGreaterThan(0);
        expect(item.alternateUrl, `${fixture.name} item ${item.externalId} must carry alternateUrl`).toBeDefined();
        expect(item.alternateUrl!.startsWith(fixture.launchLinkPrefix)).toBe(true);
      }
    });

    it("(d) a 401 throws REAUTH_REQUIRED — never a fake empty success", async () => {
      await expect(fixture.connector.listCourses(fixture.make401Ctx())).rejects.toMatchObject({
        name: "InstructionalError",
        code: "REAUTH_REQUIRED",
      });
      await expect(
        fixture.connector.pullCourseDelta(fixture.make401Ctx(), fixture.deltaCourseId),
      ).rejects.toMatchObject({ name: "InstructionalError", code: "REAUTH_REQUIRED" });
    });

    it("(e) unsupported optional methods are genuinely absent, supported ones present", () => {
      for (const method of fixture.optionalMethodsAbsent) {
        expect(fixture.connector[method], `${fixture.name}.${String(method)} must be absent`).toBeUndefined();
      }
      for (const method of fixture.optionalMethodsPresent) {
        expect(typeof fixture.connector[method], `${fixture.name}.${String(method)} must exist`).toBe("function");
      }
    });

    it("(e2) the probe reflects provider truth (ok on 200, not-ok with reason on failure)", async () => {
      await expect(fixture.connector.probe(fixture.makeHappyCtx())).resolves.toMatchObject({ ok: true });
      await expect(fixture.connector.probe(fixture.make401Ctx())).resolves.toMatchObject({
        ok: false,
        reason: "REAUTH_REQUIRED",
      });
    });
  });
}
