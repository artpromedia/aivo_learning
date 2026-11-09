/**
 * The parent onboarding BFF routes added with the date-of-birth fix
 * (docs/onboarding/dob-grade-wire-contract.md):
 *
 *   POST /api/parent/learners/grade-suggestion — the grade a date selects,
 *        with no side effects;
 *   GET  /api/parent/onboarding-context — what the parent already gave, for
 *        prefill; never a date of birth;
 *   POST/GET /api/parent/onboarding/confirmations — terms and guardian
 *        attestation, each its own versioned record.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as schema from "../db/schema";
import type { Actor } from "../core/rbac";

let db: Db;
let actor: Actor;
let authorized = true;

vi.mock("@/server/core/http", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/core/http")>();
  return {
    ...real,
    authorize: async () => (authorized ? { actor } : real.fail("UNAUTHENTICATED", "Sign in required", 401)),
  };
});
vi.mock("@/server/db/client", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/db/client")>();
  return { ...real, getDb: async () => db };
});
vi.mock("@/lib/services/auth", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/services/auth")>();
  return {
    ...real,
    getServiceSession: async () => ({ userId: actor.id, role: actor.role, tenantId: actor.tenantId, accessToken: "test-access-token" }),
  };
});

const ORIG_IDENTITY = process.env.IDENTITY_SVC_URL;
type Envelope = { status: string; data?: any; error?: { code: string; detail?: string; retryable?: boolean } };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeAll(async () => {
  db = await createTestDb();
});

beforeEach(() => {
  authorized = true;
  actor = { id: `parent-${crypto.randomUUID()}`, role: "parent", tenantId: `tenant-${crypto.randomUUID()}` };
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-05T12:00:00Z"));
  delete process.env.IDENTITY_SVC_URL;
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  if (ORIG_IDENTITY === undefined) delete process.env.IDENTITY_SVC_URL;
  else process.env.IDENTITY_SVC_URL = ORIG_IDENTITY;
});

describe("POST /api/parent/learners/grade-suggestion", () => {
  async function suggest(body: unknown) {
    const { POST } = await import("@/app/api/parent/learners/grade-suggestion/route");
    const res = await POST(new Request("http://x/api/parent/learners/grade-suggestion", { method: "POST", body: JSON.stringify(body) }));
    return { status: res.status, json: (await res.json()) as Envelope };
  }

  it("answers the cutoff rule's grade for a date of birth and a ZIP", async () => {
    const res = await suggest({ dateOfBirth: "2020-03-10", zipCode: "90210" });
    expect(res.status).toBe(200);
    expect(res.json.data).toMatchObject({
      suggestedGrade: "1",
      alternatives: [],
      confidence: "cutoff_rule",
      ageYears: 6,
      ageBand: "prek2",
      schoolYear: "2026-27",
      cutoff: { jurisdiction: "US-CA", districtMayVary: false },
    });
    expect(res.json.data.ruleVersion).toMatch(/^grade-placement\/1\+/);
    expect(typeof res.json.data.cutoff.date).toBe("string");
    expect(res.json.data.cutoff).toHaveProperty("source");
    expect(res.json.data.cutoff).toHaveProperty("reviewBy");
  });

  it("falls back to the documented default rule without a location", async () => {
    const res = await suggest({ dateOfBirth: "2020-03-10" });
    expect(res.json.data).toMatchObject({ suggestedGrade: "1", confidence: "default_rule" });
  });

  it("refuses a bad date or location with a typed, non-retryable 400", async () => {
    expect((await suggest({ dateOfBirth: "2020-02-30" })).json.error).toMatchObject({ code: "INVALID_DATE_OF_BIRTH", detail: "not_a_date", retryable: false });
    expect((await suggest({})).json.error).toMatchObject({ code: "INVALID_DATE_OF_BIRTH", detail: "format", retryable: false });
    const badZip = await suggest({ dateOfBirth: "2020-03-10", location: { zip: "abcde" } });
    expect(badZip.status).toBe(400);
    expect(badZip.json.error).toMatchObject({ code: "INVALID_LOCATION", detail: "zip_format", retryable: false });
    const badShape = await suggest({ dateOfBirth: "2020-03-10", location: ["90210"] });
    expect(badShape.json.error).toMatchObject({ code: "INVALID_LOCATION", detail: "location_shape", retryable: false });
    // The legacy form field is read as identity-svc reads it: ignored unless it is a ZIP.
    expect((await suggest({ dateOfBirth: "2020-03-10", zipCode: "abcde" })).json.data).toMatchObject({ confidence: "default_rule" });
  });

  it("has no side effects: nothing stored, nothing audited, nothing logged", async () => {
    const lines: string[] = [];
    for (const level of ["log", "info", "warn", "error"] as const) vi.spyOn(console, level).mockImplementation((...a: unknown[]) => { lines.push(a.map(String).join(" ")); });
    const before = (await db.select().from(schema.auditEvents)).length;
    await suggest({ dateOfBirth: "2018-07-21", zipCode: "10001" });
    expect((await db.select().from(schema.auditEvents)).length).toBe(before);
    expect(await db.select().from(schema.learners).where(eq(schema.learners.tenantId, actor.tenantId))).toHaveLength(0);
    expect(lines.join("\n")).not.toContain("2018-07-21");
  });

  it("requires a signed-in parent", async () => {
    authorized = false;
    expect((await suggest({ dateOfBirth: "2020-03-10" })).status).toBe(401);
  });
});

describe("GET /api/parent/onboarding-context", () => {
  async function context() {
    const { GET } = await import("@/app/api/parent/onboarding-context/route");
    const res = await GET();
    return { status: res.status, json: (await res.json()) as Envelope };
  }

  async function seedLearner(values: Partial<typeof schema.learners.$inferInsert> & { firstName: string }) {
    const [row] = await db.insert(schema.learners).values({ tenantId: actor.tenantId, lastName: "", grade: "Grade 1", guardianIds: [actor.id], ...values }).returning();
    return row;
  }

  it("returns what the parent gave — place, schooling mode, grade provenance and the access modes — and no date of birth", async () => {
    const older = await seedLearner({ firstName: "Ivy", grade: "Grade 4", gradeSource: "parent_selected", createdAt: new Date("2026-10-01T00:00:00Z") });
    const kid = await seedLearner({
      firstName: "Mila",
      grade: "Grade 1",
      dateOfBirth: "2020-03-10",
      gradeSource: "suggested_auto",
      gradeNeedsConfirmation: false,
      schoolingMode: "homeschool",
      postalCode: "90210",
      country: "US",
    });
    await db.insert(schema.learnerAssessments).values({
      tenantId: actor.tenantId,
      learnerId: kid.id,
      respondentId: actor.id,
      respondentRole: "parent",
      responses: {
        "communicationMode.mode": { v: "aac_device" },
        "responseMethod.method": "touch_select",
        "deviceInteraction.mode": "with_prompts",
      },
    });
    // Another learner's guardian: never in this parent's context.
    await db.insert(schema.learners).values({ tenantId: actor.tenantId, firstName: "Other", lastName: "", grade: "Grade 2", guardianIds: ["someone-else"] });

    const res = await context();
    expect(res.status).toBe(200);
    const data = res.json.data;
    expect(data).toMatchObject({ zip: "90210", country: "US", jurisdiction: "US-CA", schoolingMode: "homeschool", district: null });
    expect(data.learners.map((l: { firstName: string }) => l.firstName)).toEqual(["Mila", "Ivy"]);
    expect(data.learners[0]).toMatchObject({
      id: kid.id,
      grade: "1",
      gradeLevel: "Grade 1",
      gradeSource: "suggested_auto",
      needsGradeConfirmation: false,
      needsDateOfBirth: false,
      communicationMode: "aac_device",
      responseMethod: "touch_select",
      deviceInteraction: "with_prompts",
      affiliation: "unconfigured",
    });
    expect(data.learners[1]).toMatchObject({ id: older.id, grade: "4", gradeSource: "parent_selected", needsDateOfBirth: true, communicationMode: null });
    const raw = JSON.stringify(res.json);
    expect(raw).not.toContain("2020-03-10");
    expect(raw).not.toMatch(/dateOfBirth|date_of_birth/);
  });

  it("adds the district the parent picked from identity-svc, and says so when it cannot be read", async () => {
    process.env.IDENTITY_SVC_URL = "http://identity.test";
    const a = await seedLearner({ firstName: "Ann", postalCode: "07001", country: "US" });
    const b = await seedLearner({ firstName: "Ben" });
    vi.stubGlobal("fetch", vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.endsWith(`/api/users/learners/${a.id}/affiliation`)) {
        return json(200, { learnerId: a.id, affiliation: { schoolingMode: "in_school", districtId: "d-1", districtName: "Avenel", schoolId: null, externalSchool: null } });
      }
      return json(503, { error: "down" });
    }));
    const data = (await context()).json.data;
    const ann = data.learners.find((l: { id: string }) => l.id === a.id);
    const ben = data.learners.find((l: { id: string }) => l.id === b.id);
    expect(ann).toMatchObject({ affiliation: "ok", schoolingMode: "in_school", district: { districtId: "d-1", districtName: "Avenel" }, jurisdiction: "US-NJ" });
    expect(ben).toMatchObject({ affiliation: "unavailable", district: null });
    expect(data.district).toMatchObject({ districtId: "d-1" });
  });
});

describe("POST/GET /api/parent/onboarding/confirmations", () => {
  async function record(body: unknown) {
    const { POST } = await import("@/app/api/parent/onboarding/confirmations/route");
    const res = await POST(new Request("http://x/api/parent/onboarding/confirmations", { method: "POST", body: JSON.stringify(body) }));
    return { status: res.status, json: (await res.json()) as Envelope };
  }
  async function list() {
    const { GET } = await import("@/app/api/parent/onboarding/confirmations/route");
    const res = await GET();
    return { status: res.status, json: (await res.json()) as Envelope };
  }

  it("local store: terms and the guardian attestation are two separate versioned records, idempotent", async () => {
    const res = await record({ confirmations: [{ kind: "terms", documentVersion: "terms-2026-10" }, { kind: "guardian_attestation", documentVersion: "attest-v3" }] });
    expect(res.status).toBe(200);
    expect(res.json.data.confirmations).toEqual([
      { kind: "terms", documentVersion: "terms-2026-10", acceptedAt: expect.any(String) },
      { kind: "guardian_attestation", documentVersion: "attest-v3", acceptedAt: expect.any(String) },
    ]);
    // A retried save is the same record, not a duplicate.
    await record({ kind: "terms", documentVersion: "terms-2026-10" });
    const rows = await db.select().from(schema.userOnboardingConfirmations)
      .where(and(eq(schema.userOnboardingConfirmations.tenantId, actor.tenantId), eq(schema.userOnboardingConfirmations.userId, actor.id)));
    expect(rows.map((r) => `${r.kind}@${r.documentVersion}`).sort()).toEqual(["guardian_attestation@attest-v3", "terms@terms-2026-10"]);
    // A new document version is a new record.
    await record({ kind: "terms", documentVersion: "terms-2026-12" });
    const listed = (await list()).json.data.confirmations;
    expect(listed.map((c: { kind: string; documentVersion: string }) => `${c.kind}@${c.documentVersion}`).sort()).toEqual([
      "guardian_attestation@attest-v3",
      "terms@terms-2026-10",
      "terms@terms-2026-12",
    ]);
  });

  it.each([
    [{}, "INVALID_CONFIRMATION_KIND"],
    [{ kind: "cookies", documentVersion: "v1" }, "INVALID_CONFIRMATION_KIND"],
    [{ confirmations: [] }, "INVALID_CONFIRMATION_KIND"],
    [{ kind: "terms" }, "INVALID_DOCUMENT_VERSION"],
    [{ kind: "terms", documentVersion: "has spaces" }, "INVALID_DOCUMENT_VERSION"],
  ])("refuses %j with 400 %s (identity-svc's codes), non-retryable", async (body, code) => {
    const res = await record(body);
    expect(res.status).toBe(400);
    expect(res.json.error).toMatchObject({ code, retryable: false });
  });

  it("refuses the same kind twice in one request, and accepts identity-svc's version alphabet", async () => {
    const dup = await record({ confirmations: [{ kind: "terms", documentVersion: "a" }, { kind: "terms", documentVersion: "b" }] });
    expect(dup.json.error).toMatchObject({ code: "INVALID_CONFIRMATION_KIND", detail: "duplicate", retryable: false });
    expect((await record({ kind: "terms", documentVersion: "terms+2026.11:r1" })).status).toBe(200);
  });

  it("only a parent records or reads them (403 PARENT_ONLY), as identity-svc enforces", async () => {
    actor = { ...actor, role: "district_admin" };
    const post = await record({ kind: "terms", documentVersion: "t1" });
    expect(post.status).toBe(403);
    expect(post.json.error).toMatchObject({ code: "PARENT_ONLY", retryable: false });
    expect((await list()).status).toBe(403);
    expect(await db.select().from(schema.userOnboardingConfirmations).where(eq(schema.userOnboardingConfirmations.userId, actor.id))).toHaveLength(0);
  });

  it("identity-svc: forwards each kind as its own call, passes a 4xx through, and a 5xx is the retryable 503", async () => {
    process.env.IDENTITY_SVC_URL = "http://identity.test";
    const sent: unknown[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: unknown, init?: RequestInit) => {
      expect(String(input)).toBe("http://identity.test/api/users/me/onboarding-confirmations");
      if (init?.method === "GET") return json(200, { confirmations: [{ id: "c-1", kind: "terms", documentVersion: "t1", acceptedAt: "2026-11-05T12:00:00.000Z" }] });
      const body = JSON.parse(String(init?.body));
      sent.push(body);
      // 201 + created:true the first time; a repeat is 200 with the same record.
      return json(201, { confirmation: { id: `c-${body.kind}`, ...body, acceptedAt: "2026-11-05T12:00:00.000Z" }, created: true });
    }));
    const ok = await record({ confirmations: [{ kind: "terms", documentVersion: "t1" }, { kind: "guardian_attestation", documentVersion: "g1" }] });
    expect(ok.status).toBe(200);
    expect(sent).toEqual([{ kind: "terms", documentVersion: "t1" }, { kind: "guardian_attestation", documentVersion: "g1" }]);
    expect(ok.json.data.confirmations).toHaveLength(2);
    expect((await list()).json.data.confirmations).toEqual([{ kind: "terms", documentVersion: "t1", acceptedAt: "2026-11-05T12:00:00.000Z" }]);

    vi.stubGlobal("fetch", vi.fn(async () => json(200, { confirmation: { id: "c-terms", kind: "terms", documentVersion: "t1", acceptedAt: "2026-11-05T12:00:00.000Z" }, created: false })));
    expect((await record({ kind: "terms", documentVersion: "t1" })).json.data.confirmations).toEqual([
      { kind: "terms", documentVersion: "t1", acceptedAt: "2026-11-05T12:00:00.000Z" },
    ]);

    vi.stubGlobal("fetch", vi.fn(async () => json(403, { code: "PARENT_ONLY", error: "Only a signed-in parent can record onboarding confirmations.", retryable: false })));
    const refused = await record({ kind: "terms", documentVersion: "t9" });
    expect(refused.status).toBe(403);
    expect(refused.json.error).toMatchObject({ code: "PARENT_ONLY", retryable: false });

    vi.stubGlobal("fetch", vi.fn(async () => json(500, {})));
    const down = await record({ kind: "terms", documentVersion: "t1" });
    expect(down.status).toBe(503);
    expect(down.json.error).toMatchObject({ code: "IDENTITY_UNAVAILABLE", retryable: true });
    // Nothing fell back to the local table while identity-svc owns the records.
    expect(await db.select().from(schema.userOnboardingConfirmations).where(eq(schema.userOnboardingConfirmations.userId, actor.id))).toHaveLength(0);
  });
});
