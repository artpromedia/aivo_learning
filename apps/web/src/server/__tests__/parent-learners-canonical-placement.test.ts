/**
 * GET /api/parent/learners — the roster reads the canonical grade, age and
 * name back from identity-svc (docs/onboarding/dob-grade-wire-contract.md,
 * "Reading the placement back").
 *
 * Through the real route, with the local store and both upstreams faked:
 *
 *   - a parent's edit that reached identity-svc only (a new date of birth, a
 *     grade change, the school-year rollover) shows in the list, and the
 *     local row is brought up to date;
 *   - a parent's explicit override stays an override: the grade is never
 *     recomputed from the date of birth;
 *   - no canonical answer (identity-svc unconfigured, unreachable, refusing,
 *     or answering an empty list) changes nothing and is not an error, and is
 *     never read as "this learner has no placement";
 *   - a canonical record from another tenant or another parent is never
 *     copied, onto a local row or onto a family-only learner;
 *   - a learner known only to family-svc gets the canonical placement, or is
 *     marked `placementUnavailable` instead of carrying "age 0";
 *   - the family-svc union and its fail-closed 503 are unchanged, and the
 *     date of birth never leaves in the response.
 *
 * "Today" is pinned (Date only) so every age is a fixed calendar fact.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as schema from "../db/schema";
import type { Actor } from "../core/rbac";

let db: Db;
let actor: Actor;
/** A "View As" session: platform staff acting as this parent. Read-only by policy. */
let viewAs = false;

vi.mock("@/server/core/http", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/core/http")>();
  return { ...real, authorize: async () => ({ actor }) };
});
vi.mock("@/server/db/client", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/db/client")>();
  return { ...real, getDb: async () => db };
});
vi.mock("@/lib/services/auth", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/services/auth")>();
  return {
    ...real,
    getServiceSession: async () => ({
      userId: actor.id, role: actor.role, tenantId: actor.tenantId, accessToken: "test-access-token",
      ...(viewAs ? { impersonator: { userId: "staff-1", role: "platform_admin" }, impSessionId: "imp-session-1" } : {}),
    }),
  };
});

const FAMILY = "http://family-svc.test";
const IDENTITY = "http://identity-svc.test";
const TODAY = "2026-11-05T12:00:00Z";
const ENV_KEYS = ["FAMILY_SVC_URL", "IDENTITY_SVC_URL", "ASSESSMENT_SVC_URL"] as const;
const ORIG_ENV = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));

type Dto = Record<string, unknown> & { id: string };
type Upstream = () => Response | Promise<Response>;
const jsonResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** What identity-svc's list returns for one of this parent's own learners. */
function canonicalLearner(id: string, over: Record<string, unknown> = {}) {
  return {
    id, tenantId: actor.tenantId, parentId: actor.id, name: "Maya Okoro",
    gradeLevel: "Grade 2", gradeSource: "suggested_confirmed", gradeSchoolYear: "2026-27", gradeRuleVersion: "grade-placement/1",
    dateOfBirth: "2018-06-04", ageYears: 8, ageBand: "g35", needsGradeConfirmation: false, needsDateOfBirth: false,
    ...over,
  };
}

/** A local row as it was written when the learner was created: Grade 4, born March 2016. */
async function seedLocal(over: Partial<typeof schema.learners.$inferInsert> = {}) {
  const [row] = await db
    .insert(schema.learners)
    .values({
      tenantId: actor.tenantId, firstName: "Maya", lastName: "Okoro", grade: "Grade 4", guardianIds: [actor.id],
      dateOfBirth: "2016-03-01", gradeSource: "parent_selected", gradeSchoolYear: "2026-27",
      gradeRuleVersion: "grade-placement/1", gradeNeedsConfirmation: false,
      ...over,
    })
    .returning();
  return row;
}
const storedRow = async (id: string) => (await db.select().from(schema.learners).where(eq(schema.learners.id, id)))[0];

const ASSESSMENT = "http://assessment-svc.test";
async function getRoster(upstreams: { family?: Upstream; identity?: Upstream; assessment?: Upstream }) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url.startsWith(FAMILY) && upstreams.family) return upstreams.family();
      if (url.startsWith(IDENTITY) && upstreams.identity) return upstreams.identity();
      if (url.startsWith(ASSESSMENT) && upstreams.assessment) return upstreams.assessment();
      throw new Error(`unexpected upstream ${url}`);
    }),
  );
  const { GET } = await import("@/app/api/parent/learners/route");
  const res = await GET();
  const text = await res.text();
  const body = JSON.parse(text) as { status: string; data?: Dto[]; error?: { code: string } };
  return {
    status: res.status,
    body,
    text,
    data: body.data ?? [],
    identityCalls: calls.filter((u) => u.startsWith(IDENTITY)),
  };
}
const family = (learners: Array<{ id: string; name: string }>): Upstream => () => jsonResponse({ learners });
const identity = (list: unknown): Upstream => () => jsonResponse(list);

beforeAll(async () => {
  db = await createTestDb();
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(TODAY));
  actor = { id: `parent-${crypto.randomUUID()}`, role: "parent", tenantId: `tenant-${crypto.randomUUID()}` };
  viewAs = false;
  process.env.FAMILY_SVC_URL = FAMILY;
  process.env.IDENTITY_SVC_URL = IDENTITY;
  delete process.env.ASSESSMENT_SVC_URL;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  for (const k of ENV_KEYS) {
    if (ORIG_ENV[k] === undefined) delete process.env[k];
    else process.env[k] = ORIG_ENV[k];
  }
});

describe("the local row follows the canonical record", () => {
  it("a date of birth and grade changed in identity-svc show in the list, and the local row is updated", async () => {
    const local = await seedLocal();
    const got = await getRoster({ family: family([]), identity: identity([canonicalLearner(local.id)]) });
    expect(got.status).toBe(200);
    expect(got.data).toHaveLength(1);
    expect(got.data[0]).toMatchObject({
      id: local.id, firstName: "Maya", lastName: "Okoro", gradeLevel: "Grade 2", gradeBand: "K-2",
      gradeSource: "suggested_confirmed", age: 8, ageYears: 8, ageBand: "g35", needsDateOfBirth: false,
    });
    expect(await storedRow(local.id)).toMatchObject({ grade: "Grade 2", gradeSource: "suggested_confirmed", dateOfBirth: "2018-06-04" });
    expect(got.identityCalls).toEqual([`${IDENTITY}/api/users/learners`]);
  });

  it("a date of birth added later clears needsDateOfBirth and gives the real age", async () => {
    const local = await seedLocal({ dateOfBirth: null });
    const before = await getRoster({ family: family([]), identity: identity([]) });
    expect(before.data[0]).toMatchObject({ gradeLevel: "Grade 4", age: 9, ageYears: null, needsDateOfBirth: true });

    const after = await getRoster({
      family: family([]),
      identity: identity([canonicalLearner(local.id, { gradeLevel: "Grade 4", gradeSource: "parent_selected", dateOfBirth: "2017-01-15", ageYears: 9 })]),
    });
    expect(after.data[0]).toMatchObject({ gradeLevel: "Grade 4", gradeSource: "parent_selected", age: 9, ageYears: 9, needsDateOfBirth: false });
  });

  it("a grade the school-year rollover advanced shows with its confirmation flag", async () => {
    const local = await seedLocal();
    const got = await getRoster({
      family: family([]),
      identity: identity([
        canonicalLearner(local.id, { gradeLevel: "Grade 5", gradeSource: "parent_selected", gradeSchoolYear: "2027-28", dateOfBirth: "2016-03-01", ageYears: 10, needsGradeConfirmation: true }),
      ]),
    });
    expect(got.data[0]).toMatchObject({ gradeLevel: "Grade 5", gradeBand: "3-5", gradeSchoolYear: "2027-28", needsGradeConfirmation: true, gradeSource: "parent_selected" });
  });

  it("a parent's explicit override stays an override: the grade is not recomputed from the date of birth", async () => {
    const local = await seedLocal({ grade: "Grade 2", gradeSource: "suggested_confirmed", dateOfBirth: "2018-06-04" });
    const got = await getRoster({
      family: family([]),
      identity: identity([canonicalLearner(local.id, { gradeLevel: "Grade 6", gradeSource: "parent_override" })]),
    });
    // Born June 2018 (age 8) with the parent's Grade 6: both are reported as they are.
    expect(got.data[0]).toMatchObject({ gradeLevel: "Grade 6", gradeBand: "6-8", gradeSource: "parent_override", age: 8, ageYears: 8 });
    expect(await storedRow(local.id)).toMatchObject({ grade: "Grade 6", gradeSource: "parent_override" });

    // A later date-of-birth edit that identity-svc stored beside the kept override.
    const later = await getRoster({
      family: family([]),
      identity: identity([canonicalLearner(local.id, { gradeLevel: "Grade 6", gradeSource: "parent_override", dateOfBirth: "2017-06-04", ageYears: 9 })]),
    });
    expect(later.data[0]).toMatchObject({ gradeLevel: "Grade 6", gradeSource: "parent_override", age: 9, ageYears: 9 });
  });

  it("reads again on the next request: a second edit shows without anything else refreshing the row", async () => {
    const local = await seedLocal();
    await getRoster({ family: family([]), identity: identity([canonicalLearner(local.id)]) });
    const got = await getRoster({
      family: family([]),
      identity: identity([canonicalLearner(local.id, { gradeLevel: "Grade 3", gradeSource: "parent_selected" })]),
    });
    expect(got.data[0]).toMatchObject({ gradeLevel: "Grade 3", gradeSource: "parent_selected", age: 8 });
  });
});

describe("no canonical answer changes nothing", () => {
  const unchanged = { gradeLevel: "Grade 4", gradeBand: "3-5", gradeSource: "parent_selected", age: 10, ageYears: 10, needsDateOfBirth: false };

  it.each<[string, Upstream | undefined]>([
    ["is unreachable", () => { throw new Error("ECONNREFUSED"); }],
    ["answers 500", () => new Response("boom", { status: 500 })],
    ["refuses", () => jsonResponse({ error: "Not authorized" }, 403)],
    ["answers something that is not a list", () => jsonResponse({ ok: true })],
    ["answers an empty list (its answer on an internal error)", () => jsonResponse([])],
    ["answers a body that is not JSON", () => new Response("<html>", { status: 200 })],
  ])("identity-svc %s: the list is the local row, 200, and the row is not written", async (_label, identityUpstream) => {
    const local = await seedLocal();
    const got = await getRoster({ family: family([]), identity: identityUpstream });
    expect(got.status).toBe(200);
    expect(got.data[0]).toMatchObject({ id: local.id, ...unchanged });
    expect(await storedRow(local.id)).toMatchObject({ grade: "Grade 4", gradeSource: "parent_selected", dateOfBirth: "2016-03-01", lastName: "Okoro" });
  });

  it("identity-svc not configured: the list is the local row and nothing is asked", async () => {
    delete process.env.IDENTITY_SVC_URL;
    const local = await seedLocal();
    const got = await getRoster({ family: family([]) });
    expect(got.status).toBe(200);
    expect(got.data[0]).toMatchObject({ id: local.id, ...unchanged });
    expect(got.identityCalls).toEqual([]);
  });

  it("a canonical record with nothing readable on it clears nothing", async () => {
    const local = await seedLocal();
    const got = await getRoster({
      family: family([]),
      identity: identity([{ id: local.id, tenantId: actor.tenantId, parentId: actor.id, name: "", gradeLevel: null, gradeSource: null, dateOfBirth: null, ageYears: null }]),
    });
    expect(got.data[0]).toMatchObject({ id: local.id, firstName: "Maya", lastName: "Okoro", ...unchanged });
    expect(await storedRow(local.id)).toMatchObject({ grade: "Grade 4", gradeSource: "parent_selected", dateOfBirth: "2016-03-01" });
  });
});

describe("tenant and parent scope", () => {
  it("a canonical record of the same id from another tenant is never copied", async () => {
    const local = await seedLocal();
    const got = await getRoster({ family: family([]), identity: identity([canonicalLearner(local.id, { tenantId: `tenant-${crypto.randomUUID()}` })]) });
    expect(got.data[0]).toMatchObject({ id: local.id, gradeLevel: "Grade 4", gradeSource: "parent_selected", age: 10 });
    expect(await storedRow(local.id)).toMatchObject({ grade: "Grade 4", dateOfBirth: "2016-03-01" });
  });

  it("a canonical record that belongs to another parent is never copied", async () => {
    // identity-svc's list for a parent also carries learners the parent is
    // only connected to (another family's child); those are not this roster's.
    const local = await seedLocal();
    const got = await getRoster({ family: family([]), identity: identity([canonicalLearner(local.id, { parentId: `parent-${crypto.randomUUID()}` })]) });
    expect(got.data[0]).toMatchObject({ id: local.id, gradeLevel: "Grade 4", gradeSource: "parent_selected", age: 10 });
    expect(await storedRow(local.id)).toMatchObject({ grade: "Grade 4", dateOfBirth: "2016-03-01" });
  });

  it("another parent's local row is neither listed nor written, even when the canonical list names it", async () => {
    const theirs = await seedLocal({ guardianIds: [`parent-${crypto.randomUUID()}`] });
    const otherTenant = await seedLocal({ tenantId: `tenant-${crypto.randomUUID()}` });
    const got = await getRoster({ family: family([]), identity: identity([canonicalLearner(theirs.id), canonicalLearner(otherTenant.id)]) });
    expect(got.status).toBe(200);
    expect(got.data).toEqual([]);
    expect(await storedRow(theirs.id)).toMatchObject({ grade: "Grade 4", dateOfBirth: "2016-03-01" });
    expect(await storedRow(otherTenant.id)).toMatchObject({ grade: "Grade 4", dateOfBirth: "2016-03-01" });
  });

  it("a family-only learner is not given another tenant's or another parent's canonical record", async () => {
    const got = await getRoster({
      family: family([{ id: "fam-other-tenant", name: "Noor Hill" }, { id: "fam-other-parent", name: "Omar Hill" }]),
      identity: identity([
        canonicalLearner("fam-other-tenant", { tenantId: `tenant-${crypto.randomUUID()}` }),
        canonicalLearner("fam-other-parent", { parentId: `parent-${crypto.randomUUID()}` }),
      ]),
    });
    expect(got.data.map((l) => [l.id, l.placementUnavailable, l.age, l.gradeBand])).toEqual([
      ["fam-other-tenant", true, 0, ""],
      ["fam-other-parent", true, 0, ""],
    ]);
    for (const learner of got.data) expect(learner).not.toHaveProperty("gradeLevel");
  });
});

describe("family-only learners", () => {
  it("gets the canonical grade, provenance and age, with no local rows at all", async () => {
    const got = await getRoster({
      family: family([{ id: "fam-1", name: "Noor Hill" }]),
      identity: identity([canonicalLearner("fam-1", { name: "Noor Hill", gradeLevel: "Grade 6", gradeSource: "parent_override" })]),
    });
    expect(got.status).toBe(200);
    expect(got.identityCalls).toHaveLength(1);
    expect(got.data).toHaveLength(1);
    expect(got.data[0]).toMatchObject({
      id: "fam-1", firstName: "Noor", lastName: "Hill", gradeLevel: "Grade 6", gradeBand: "6-8", gradeSource: "parent_override",
      age: 8, ageYears: 8, ageBand: "g35", needsDateOfBirth: false, needsGradeConfirmation: false, requiresParentConsent: true,
      guardianIds: [actor.id],
    });
    expect(got.data[0]).not.toHaveProperty("placementUnavailable");
    // The roster read creates no local row for a learner it only reads about.
    expect(await db.select().from(schema.learners).where(eq(schema.learners.tenantId, actor.tenantId))).toHaveLength(0);
  });

  it.each<[string, Upstream | undefined]>([
    ["is unreachable", () => { throw new Error("ECONNREFUSED"); }],
    ["answers an empty list", () => jsonResponse([])],
    ["does not list this learner", () => jsonResponse([canonicalLearner("someone-else")])],
    ["lists it with nothing readable", () => jsonResponse([{ id: "fam-1", tenantId: actor.tenantId, parentId: actor.id, gradeLevel: "sophomore", ageYears: null }])],
  ])("is marked placementUnavailable, not given an age of 0 as a fact, when identity-svc %s", async (_label, identityUpstream) => {
    const got = await getRoster({ family: family([{ id: "fam-1", name: "Noor Hill" }]), identity: identityUpstream });
    expect(got.status).toBe(200);
    expect(got.data).toHaveLength(1);
    expect(got.data[0]).toMatchObject({ id: "fam-1", firstName: "Noor", lastName: "Hill", placementUnavailable: true, age: 0, gradeBand: "" });
    for (const field of ["gradeLevel", "gradeSource", "ageYears", "ageBand", "needsDateOfBirth", "needsGradeConfirmation"]) {
      expect(got.data[0]).not.toHaveProperty(field);
    }
  });

  it("is marked placementUnavailable when identity-svc is not configured", async () => {
    delete process.env.IDENTITY_SVC_URL;
    const got = await getRoster({ family: family([{ id: "fam-1", name: "Noor Hill" }]) });
    expect(got.data[0]).toMatchObject({ id: "fam-1", placementUnavailable: true });
  });

  it("local and family-only learners are served together from one canonical read; the local DTO wins for a shared id", async () => {
    const local = await seedLocal();
    const got = await getRoster({
      family: family([{ id: local.id, name: "Maya Okoro" }, { id: "fam-2", name: "Bo Okoro" }]),
      identity: identity([canonicalLearner(local.id), canonicalLearner("fam-2", { name: "Bo Okoro", gradeLevel: "K", dateOfBirth: "2021-02-01", ageYears: 5 })]),
    });
    expect(got.identityCalls).toHaveLength(1);
    expect(got.data.map((l) => l.id)).toEqual([local.id, "fam-2"]);
    expect(got.data[0]).toMatchObject({ gradeLevel: "Grade 2", age: 8 });
    expect(got.data[1]).toMatchObject({ firstName: "Bo", gradeLevel: "K", gradeBand: "K", age: 5, ageYears: 5, ageBand: "prek2" });
  });

  it("D10: a co-parent seat on family-svc's roster is not listed as this parent's learner (it is never a full guardian)", async () => {
    delete process.env.IDENTITY_SVC_URL;
    const got = await getRoster({
      family: () =>
        jsonResponse({
          learners: [
            { id: "fam-own", name: "Own Kid", relationship: "owner" },
            { id: "fam-seat", name: "Seat Kid", relationship: "co_parent", permissions: ["view_progress"] },
            { id: "fam-none", name: "None Kid", relationship: "co_parent", permissions: [] },
          ],
        }),
    });
    expect(got.status).toBe(200);
    expect(got.data.map((l) => l.id)).toEqual(["fam-own"]);
  });

  describe("D12: a family-only learner's unknown facts stay unknown", () => {
    const FAM = "6f0b4c1e-8a7d-4e55-9a51-0c6d2b7e9f10";

    // D12 (owner accepted the recommended default on 2026-11-15): the status
    // no service answered for is `unknown` (rendered with no badge), no
    // longer the `setup_needed` placeholder this case pinned before.
    it("gets the safe-unknown level, marks level and IEP withheld, and starts as unknown", async () => {
      const got = await getRoster({ family: family([{ id: FAM, name: "Noor Hill" }]), identity: identity([]) });
      expect(got.status).toBe(200);
      expect(got.data[0]).toMatchObject({ id: FAM, functioningLevel: 2, hasIep: false, status: "unknown" });
      expect(got.data[0].withheld).toEqual(["functioningLevel", "hasIep"]);
      expect(got.data[0].functioningLevel).not.toBe(1);
    });

    it.each([
      [true, "active"],
      [false, "setup_needed"],
    ] as const)("takes its status from the canonical stage when assessment-svc answers (setupComplete %s)", async (setupComplete, status) => {
      process.env.ASSESSMENT_SVC_URL = ASSESSMENT;
      const got = await getRoster({
        family: family([{ id: FAM, name: "Noor Hill" }]),
        identity: identity([]),
        assessment: () => jsonResponse({ stages: [{ learnerId: FAM, onboardingStage: "brain_approval", setupComplete }] }),
      });
      expect(got.status).toBe(200);
      expect(got.data[0]).toMatchObject({ id: FAM, setupComplete, status });
    });

    it("stays unknown when assessment-svc is configured but does not answer", async () => {
      process.env.ASSESSMENT_SVC_URL = ASSESSMENT;
      for (const assessment of [() => jsonResponse({ error: "down" }, 503), () => Promise.reject(new Error("ECONNREFUSED"))]) {
        const got = await getRoster({ family: family([{ id: FAM, name: "Noor Hill" }]), identity: identity([]), assessment });
        expect(got.status).toBe(200);
        expect(got.data[0]).toMatchObject({ id: FAM, status: "unknown" });
      }
    });

    it("leaves a LOCAL learner's status to its local evidence", async () => {
      process.env.ASSESSMENT_SVC_URL = ASSESSMENT;
      const local = await seedLocal({ id: "1d7e3a52-5b0c-4f1e-8c0a-9e2f4b6d8a31" });
      const got = await getRoster({
        family: family([{ id: local.id, name: "Maya Okoro" }]),
        identity: identity([]),
        assessment: () => jsonResponse({ stages: [{ learnerId: local.id, onboardingStage: "brain_approval", setupComplete: true }] }),
      });
      expect(got.data[0]).toMatchObject({ id: local.id, setupComplete: true, status: "setup_needed" });
      expect(got.data[0]).not.toHaveProperty("withheld");
    });
  });

  it("a canonical learner that is in neither the local rows nor the family roster is not added", async () => {
    const got = await getRoster({
      family: family([{ id: "fam-1", name: "Noor Hill" }]),
      identity: identity([canonicalLearner("fam-1"), canonicalLearner("not-on-the-roster", { name: "Zed Hill" })]),
    });
    expect(got.data.map((l) => l.id)).toEqual(["fam-1"]);
  });
});

describe("GET /api/parent/onboarding-context reads the same rows", () => {
  async function getContext(identityList: Upstream | undefined) {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        calls.push(url);
        if (url === `${IDENTITY}/api/users/learners` && identityList) return identityList();
        // The per-learner affiliation read is not this suite's subject.
        if (url.startsWith(IDENTITY)) return jsonResponse({ error: "Not found" }, 404);
        throw new Error(`unexpected upstream ${url}`);
      }),
    );
    const { GET } = await import("@/app/api/parent/onboarding-context/route");
    const res = await GET();
    const text = await res.text();
    const body = JSON.parse(text) as { data?: { learners: Array<Record<string, unknown>>; canonicalGradeSources?: Record<string, string | null> } };
    return {
      status: res.status,
      text,
      data: body.data,
      learners: body.data?.learners ?? [],
      listCalls: calls.filter((u) => u === `${IDENTITY}/api/users/learners`),
    };
  }

  it("carries the grade, grade source and flags of the last save, read back before the context is built", async () => {
    const local = await seedLocal({ dateOfBirth: null });
    const got = await getContext(identity([canonicalLearner(local.id, { gradeLevel: "Grade 6", gradeSource: "parent_override" })]));
    expect(got.status).toBe(200);
    expect(got.listCalls).toHaveLength(1);
    expect(got.learners).toHaveLength(1);
    expect(got.learners[0]).toMatchObject({ id: local.id, gradeLevel: "Grade 6", grade: "6", gradeSource: "parent_override", needsDateOfBirth: false });
    expect(JSON.stringify(got.learners)).not.toContain("2018-06-04");
  });

  it.each<[string, Upstream | undefined]>([
    ["is unreachable", () => { throw new Error("ECONNREFUSED"); }],
    ["answers an empty list", () => jsonResponse([])],
    ["names the learner under another tenant", () => jsonResponse([canonicalLearner("x", { tenantId: "another-tenant" })])],
  ])("is the local row, unchanged, when identity-svc %s", async (_label, identityList) => {
    const local = await seedLocal();
    const got = await getContext(identityList);
    expect(got.status).toBe(200);
    expect(got.learners[0]).toMatchObject({ id: local.id, gradeLevel: "Grade 4", gradeSource: "parent_selected", needsDateOfBirth: false });
    expect(await storedRow(local.id)).toMatchObject({ grade: "Grade 4", gradeSource: "parent_selected", dateOfBirth: "2016-03-01" });
    // No canonical answer: no grade source is vouched for, whatever the (possibly stale) row says.
    expect(got.data).not.toHaveProperty("canonicalGradeSources");
  });

  // Child settings keeps a grade whose source it cannot tell, and tells it
  // only from what identity-svc answered on this request: a row can be
  // stale, and a learner with no local row has no row at all.
  it("names the grade source identity-svc answered for each of the guardian's own learners, and for nobody else", async () => {
    const local = await seedLocal();
    const got = await getContext(identity([
      canonicalLearner(local.id, { gradeLevel: "Grade 6", gradeSource: "parent_override" }),
      canonicalLearner("fam-override", { gradeSource: "parent_override" }),
      canonicalLearner("fam-confirmed"),
      canonicalLearner("fam-no-source", { gradeSource: null }),
      canonicalLearner("fam-unknown-source", { gradeSource: "made_up" }),
      canonicalLearner("fam-other-tenant", { tenantId: `tenant-${crypto.randomUUID()}`, gradeSource: "parent_override" }),
      canonicalLearner("fam-other-parent", { parentId: `parent-${crypto.randomUUID()}`, gradeSource: "parent_override" }),
    ]));
    expect(got.status).toBe(200);
    expect(got.listCalls).toHaveLength(1);
    // `learners` still lists only the learner that has a local row.
    expect(got.learners.map((l) => [l.id, l.gradeSource])).toEqual([[local.id, "parent_override"]]);
    expect(got.data?.canonicalGradeSources).toEqual({
      [local.id]: "parent_override",
      "fam-override": "parent_override",
      "fam-confirmed": "suggested_confirmed",
      "fam-no-source": null,
    });
    // Still no date of birth, and no local row is created for a learner the context only reads about.
    expect(got.text).not.toContain("2018-06-04");
    expect(got.text).not.toContain("dateOfBirth");
    expect(await db.select().from(schema.learners).where(eq(schema.learners.tenantId, actor.tenantId))).toHaveLength(1);
  });

  it("does not ask identity-svc, and names no source, for an actor who is not a parent", async () => {
    actor = { ...actor, role: "caregiver" };
    await seedLocal();
    const got = await getContext(identity([canonicalLearner("fam-override", { gradeSource: "parent_override" })]));
    expect(got.status).toBe(200);
    expect(got.listCalls).toEqual([]);
    expect(got.data).not.toHaveProperty("canonicalGradeSources");
  });
});

describe("what stays as it was", () => {
  it("a failing family-svc is still 503 ROSTER_UNAVAILABLE, with or without a canonical answer", async () => {
    const local = await seedLocal();
    const got = await getRoster({ family: () => new Response("boom", { status: 500 }), identity: identity([canonicalLearner(local.id)]) });
    expect(got.status).toBe(503);
    expect(got.body.error?.code).toBe("ROSTER_UNAVAILABLE");
    expect(got.body.data).toBeUndefined();
  });

  it("the date of birth never leaves in the response, local or canonical", async () => {
    const local = await seedLocal();
    const got = await getRoster({
      family: family([{ id: "fam-1", name: "Noor Hill" }]),
      identity: identity([canonicalLearner(local.id), canonicalLearner("fam-1", { dateOfBirth: "2019-09-09", ageYears: 7 })]),
    });
    expect(got.status).toBe(200);
    for (const date of ["2016-03-01", "2018-06-04", "2019-09-09"]) expect(got.text).not.toContain(date);
    expect(got.text).not.toContain("dateOfBirth");
  });
});

/*
 * A "View As" session is read-only (lib/auth/impersonation-policy.ts): every
 * unsafe request is refused. These two routes are GETs that write the local
 * mirror, so they must not write for such a session either. The canonical
 * record is still read and shown: that is what the parent would see.
 */
describe("a View As session reads the canonical placement and writes nothing", () => {
  const untouched = { grade: "Grade 4", gradeSource: "parent_selected", dateOfBirth: "2016-03-01", firstName: "Maya", lastName: "Okoro" };

  it("the roster shows the canonical grade and age, and the local row stays as it was", async () => {
    viewAs = true;
    const local = await seedLocal();
    const got = await getRoster({
      family: family([{ id: "fam-1", name: "Noor Hill" }]),
      // identity-svc sends no date of birth to a support session; the age still comes through.
      identity: identity([
        canonicalLearner(local.id, { name: "Mia Okoro", dateOfBirth: undefined }),
        canonicalLearner("fam-1", { name: "Noor Hill", gradeLevel: "Grade 6", dateOfBirth: undefined }),
      ]),
    });
    expect(got.status).toBe(200);
    expect(got.data[0]).toMatchObject({ id: local.id, firstName: "Mia", gradeLevel: "Grade 2", gradeBand: "K-2", gradeSource: "suggested_confirmed" });
    expect(got.data[1]).toMatchObject({ id: "fam-1", gradeLevel: "Grade 6", age: 8, ageYears: 8 });
    expect(await storedRow(local.id)).toMatchObject(untouched);
  });

  it("the same request from the parent's own session does write the row", async () => {
    const local = await seedLocal();
    await getRoster({ family: family([]), identity: identity([canonicalLearner(local.id, { name: "Mia Okoro" })]) });
    expect(await storedRow(local.id)).toMatchObject({ grade: "Grade 2", gradeSource: "suggested_confirmed", dateOfBirth: "2018-06-04", firstName: "Mia" });
  });

  it("the onboarding context is read without writing the local row", async () => {
    viewAs = true;
    const local = await seedLocal();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === `${IDENTITY}/api/users/learners`) return jsonResponse([canonicalLearner(local.id, { gradeLevel: "Grade 6", gradeSource: "parent_override" })]);
        if (url.startsWith(IDENTITY)) return jsonResponse({ error: "Not found" }, 404);
        throw new Error(`unexpected upstream ${url}`);
      }),
    );
    const { GET } = await import("@/app/api/parent/onboarding-context/route");
    const res = await GET();
    const body = (await res.json()) as { data?: { learners: Array<Record<string, unknown>>; canonicalGradeSources?: Record<string, string | null> } };
    expect(res.status).toBe(200);
    // What identity-svc answered is still stated; the stored row is not rewritten to match.
    expect(body.data?.canonicalGradeSources).toEqual({ [local.id]: "parent_override" });
    expect(await storedRow(local.id)).toMatchObject(untouched);
  });
});

/*
 * O31 (owner accepted the recommended default on 2026-11-15): the local
 * mirror write on these two reads appends ONE audit event for each row it
 * changes and none when it changes nothing. The event names the changed
 * columns, never their values (no name, no date of birth).
 */
describe("O31: the mirror write is audited when it changes a row", () => {
  const mirrorEvents = async () =>
    db
      .select()
      .from(schema.auditEvents)
      .where(eq(schema.auditEvents.tenantId, actor.tenantId))
      .then((rows) => rows.filter((r) => r.action === "learner_mirror_synced"));

  async function getContextWith(list: unknown[]) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === `${IDENTITY}/api/users/learners`) return jsonResponse(list);
        if (url.startsWith(IDENTITY)) return jsonResponse({ error: "Not found" }, 404);
        throw new Error(`unexpected upstream ${url}`);
      }),
    );
    const { GET } = await import("@/app/api/parent/onboarding-context/route");
    const res = await GET();
    expect(res.status).toBe(200);
  }

  it("the roster appends one event per changed row, naming the columns and not their values", async () => {
    const changed = await seedLocal();
    const same = await seedLocal({ firstName: "Noor", lastName: "Hill" });
    const got = await getRoster({
      family: family([]),
      identity: identity([
        canonicalLearner(changed.id),
        canonicalLearner(same.id, {
          name: "Noor Hill", gradeLevel: "Grade 4", gradeSource: "parent_selected", dateOfBirth: "2016-03-01", ageYears: 10,
        }),
      ]),
    });
    expect(got.status).toBe(200);
    const events = await mirrorEvents();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      actorId: actor.id,
      actorRole: "parent",
      resource: `learner/${changed.id}`,
      subjectId: changed.id,
      outcome: "OK",
      details: { via: "parent_roster", source: "identity-svc", fields: ["dateOfBirth", "grade", "gradeSource"] },
    });
    expect(JSON.stringify(events)).not.toContain("2018-06-04");
    expect(JSON.stringify(events)).not.toContain("Maya");
  });

  it("the roster appends nothing when the read changes nothing, and nothing on the next read either", async () => {
    const local = await seedLocal();
    await getRoster({ family: family([]), identity: identity([canonicalLearner(local.id)]) });
    expect(await mirrorEvents()).toHaveLength(1);
    // The row now matches: a second read writes and audits nothing.
    await getRoster({ family: family([]), identity: identity([canonicalLearner(local.id)]) });
    expect(await mirrorEvents()).toHaveLength(1);
  });

  it("the roster appends nothing with no canonical answer, and nothing for a View As session", async () => {
    await seedLocal();
    await getRoster({ family: family([]), identity: identity([]) });
    expect(await mirrorEvents()).toHaveLength(0);
    viewAs = true;
    const local = await seedLocal();
    await getRoster({ family: family([]), identity: identity([canonicalLearner(local.id)]) });
    expect(await mirrorEvents()).toHaveLength(0);
  });

  it("the onboarding context appends one event for a changed row and none on a read that changes nothing", async () => {
    const local = await seedLocal();
    const record = canonicalLearner(local.id, { gradeLevel: "Grade 6", gradeSource: "parent_override" });
    await getContextWith([record]);
    const events = await mirrorEvents();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      resource: `learner/${local.id}`,
      details: { via: "onboarding_context", source: "identity-svc", fields: ["dateOfBirth", "grade", "gradeSource"] },
    });
    await getContextWith([record]);
    expect(await mirrorEvents()).toHaveLength(1);
  });

  it("a failed audit append undoes the write: the row is never changed without its event", async () => {
    const local = await seedLocal();
    const audit = await import("@/server/core/audit");
    const spy = vi.spyOn(audit, "appendAudit").mockRejectedValueOnce(new Error("audit store down"));
    const got = await getRoster({ family: family([]), identity: identity([canonicalLearner(local.id)]) });
    spy.mockRestore();
    expect(got.status).toBe(200);
    expect(await storedRow(local.id)).toMatchObject({ grade: "Grade 4", gradeSource: "parent_selected", dateOfBirth: "2016-03-01" });
    expect(await mirrorEvents()).toHaveLength(0);
  });
});
