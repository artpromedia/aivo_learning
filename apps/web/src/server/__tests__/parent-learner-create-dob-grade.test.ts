/**
 * POST /api/parent/learners — date of birth and grade
 * (docs/onboarding/dob-grade-wire-contract.md).
 *
 * Pins the onboarding fix end to end through the real route, on both stores:
 *
 *   - the body is validated with @aivo/grade-placement BEFORE any store, and
 *     a bad date of birth is a typed, non-retryable 400 — never the 503 that
 *     made the client retry a request that could never succeed;
 *   - nothing at all (no grade, no date) is refused; there is no Grade 3
 *     default any more;
 *   - a legacy band keeps its LOWEST grade as `legacy_band` (no middle grade);
 *   - an activation v2 range is refused with GRADE_RANGE_NOT_ACCEPTED;
 *   - a date of birth alone selects the grade (`suggested_auto`);
 *   - the age comes from the date, not the grade;
 *   - an identity-svc 4xx passes through, non-retryable; only 5xx or an
 *     unreachable identity-svc is the retryable 503;
 *   - a first name longer than the canonical name column is a typed,
 *     non-retryable 400 before any store (it used to reach identity-svc,
 *     fail its insert, and come back as the retryable 503 on every retry).
 *
 * "Today" is pinned (Date only) so every expectation is a fixed calendar fact.
 */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as schema from "../db/schema";
import type { Actor } from "../core/rbac";
import { LEARNER_NAME_MAX_LENGTH } from "@/lib/onboarding/learner-name";

let db: Db;
let actor: Actor;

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
    getServiceSession: async () => ({ userId: actor.id, role: actor.role, tenantId: actor.tenantId, accessToken: "test-access-token" }),
  };
});

const ORIG_IDENTITY = process.env.IDENTITY_SVC_URL;
const TODAY = "2026-11-05T12:00:00Z";

type ErrorBody = { code: string; message: string; detail?: string; retryable?: boolean; ref?: string };
type Envelope = { status: string; data?: Record<string, unknown>; error?: ErrorBody };

async function post(body: unknown): Promise<{ status: number; json: Envelope }> {
  const { POST } = await import("@/app/api/parent/learners/route");
  const res = await POST(
    new Request("http://x/api/parent/learners", {
      method: "POST",
      headers: { "idempotency-key": `dob-grade-test-${crypto.randomUUID()}` },
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, json: (await res.json()) as Envelope };
}

async function rowsFor(tenantId: string) {
  return db.select().from(schema.learners).where(eq(schema.learners.tenantId, tenantId));
}

function freshActor(): Actor {
  return { id: `parent-${crypto.randomUUID()}`, role: "parent", tenantId: `tenant-${crypto.randomUUID()}` };
}

beforeAll(async () => {
  db = await createTestDb();
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(TODAY));
  actor = freshActor();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  if (ORIG_IDENTITY === undefined) delete process.env.IDENTITY_SVC_URL;
  else process.env.IDENTITY_SVC_URL = ORIG_IDENTITY;
});

describe("local store (identity-svc not configured)", () => {
  beforeEach(() => {
    delete process.env.IDENTITY_SVC_URL;
  });

  it("an impossible date of birth is a typed 400, not a 503, and nothing is stored", async () => {
    const res = await post({ firstName: "Ada", dateOfBirth: "2019-02-30", zipCode: "90210", country: "US" });
    expect(res.status).toBe(400);
    expect(res.json.error).toMatchObject({ code: "INVALID_DATE_OF_BIRTH", detail: "not_a_date", retryable: false, ref: "AIVO-400-INVALID_DATE_OF_BIRTH" });
    expect(await rowsFor(actor.tenantId)).toHaveLength(0);
  });

  it.each([
    ["31/12/2019", "format"],
    ["2027-01-01", "in_future"],
    ["2025-06-01", "too_young"],
    ["1990-06-01", "too_old"],
  ])("date of birth %s → 400 INVALID_DATE_OF_BIRTH/%s, non-retryable", async (dateOfBirth, detail) => {
    const res = await post({ firstName: "Ada", dateOfBirth });
    expect(res.status).toBe(400);
    expect(res.json.error).toMatchObject({ code: "INVALID_DATE_OF_BIRTH", detail, retryable: false });
  });

  it("no grade and no date of birth → 400 GRADE_OR_DOB_REQUIRED; never a Grade 3 default", async () => {
    const res = await post({ firstName: "Ada", zipCode: "90210", country: "US" });
    expect(res.status).toBe(400);
    expect(res.json.error).toMatchObject({ code: "GRADE_OR_DOB_REQUIRED", retryable: false });
    expect(await rowsFor(actor.tenantId)).toHaveLength(0);
  });

  it("a legacy band keeps its LOWEST grade as legacy_band and asks the parent once (no middle grade)", async () => {
    const cases: Array<[string, string]> = [["preK", "PreK"], ["k2", "K"], ["g35", "Grade 3"], ["g68", "Grade 6"], ["g912", "Grade 9"]];
    for (const [band, lowest] of cases) {
      const res = await post({ firstName: `Kid-${band}`, grade: band });
      expect(res.status, band).toBe(200);
      expect(res.json.data).toMatchObject({ gradeLevel: lowest, gradeSource: "legacy_band", needsGradeConfirmation: true, needsDateOfBirth: true });
    }
    const stored = await rowsFor(actor.tenantId);
    expect(stored.map((r) => r.grade).sort()).toEqual(["Grade 3", "Grade 6", "Grade 9", "K", "PreK"]);
    expect(stored.map((r) => r.grade)).not.toEqual(expect.arrayContaining(["Grade 1"]));
    expect(stored.every((r) => r.gradeSource === "legacy_band" && r.gradeNeedsConfirmation === true)).toBe(true);
  });

  it("an activation v2 grade range → 400 GRADE_RANGE_NOT_ACCEPTED (send a date of birth or an exact grade)", async () => {
    const res = await post({ firstName: "Ada", grade: "g3_5" });
    expect(res.status).toBe(400);
    expect(res.json.error).toMatchObject({ code: "GRADE_RANGE_NOT_ACCEPTED", detail: "g3_5", retryable: false });
  });

  it("an unknown grade → 400 INVALID_GRADE; an unknown schooling mode → 400 INVALID_SCHOOLING_MODE", async () => {
    expect((await post({ firstName: "Ada", grade: "13" })).json.error).toMatchObject({ code: "INVALID_GRADE", retryable: false });
    expect((await post({ firstName: "Ada", grade: "4", schoolingMode: "boarding" })).json.error).toMatchObject({ code: "INVALID_SCHOOLING_MODE", retryable: false });
  });

  it("an explicit location is strict: a malformed ZIP or a wrong shape → 400 INVALID_LOCATION", async () => {
    const badZip = await post({ firstName: "Ada", dateOfBirth: "2020-03-10", location: { zip: "9021" } });
    expect(badZip.status).toBe(400);
    expect(badZip.json.error).toMatchObject({ code: "INVALID_LOCATION", detail: "zip_format", retryable: false });
    const badShape = await post({ firstName: "Ada", dateOfBirth: "2020-03-10", location: { zip: 90210 } });
    expect(badShape.status).toBe(400);
    expect(badShape.json.error).toMatchObject({ code: "INVALID_LOCATION", detail: "location_shape", retryable: false });
    expect(await rowsFor(actor.tenantId)).toHaveLength(0);
  });

  it("the form's legacy zipCode is used only when it is a ZIP (as identity-svc reads it), otherwise ignored", async () => {
    const res = await post({ firstName: "Ada", dateOfBirth: "2020-03-10", zipCode: "9021" });
    expect(res.status).toBe(200);
    expect(res.json.data).toMatchObject({ gradeLevel: "Grade 1", gradeSource: "suggested_auto", needsGradeConfirmation: true });
    const [row] = await rowsFor(actor.tenantId);
    expect(row.postalCode).toBeNull();
  });

  it("schoolingMode unknown is accepted and stored as null, as identity-svc stores it", async () => {
    const res = await post({ firstName: "Ada", grade: "2", schoolingMode: "unknown" });
    expect(res.status).toBe(200);
    const [row] = await rowsFor(actor.tenantId);
    expect(row.schoolingMode).toBeNull();
  });

  it("a name, a date of birth and a ZIP choose the grade automatically and store the calendar date unchanged", async () => {
    const res = await post({ firstName: "Mila", dateOfBirth: "2020-03-10", zipCode: "90210", country: "US", schoolingMode: "in_school" });
    expect(res.status).toBe(200);
    // California: age 6 on the cutoff in 2026-27 → Grade 1, from the cited rule.
    expect(res.json.data).toMatchObject({
      firstName: "Mila",
      gradeLevel: "Grade 1",
      gradeBand: "K-2",
      gradeSource: "suggested_auto",
      gradeSchoolYear: "2026-27",
      needsGradeConfirmation: false,
      needsDateOfBirth: false,
      age: 6,
      ageYears: 6,
      ageBand: "prek2",
      requiresParentConsent: true,
    });
    expect(res.json.data).not.toHaveProperty("dateOfBirth");
    const [row] = await rowsFor(actor.tenantId);
    expect(row.dateOfBirth).toBe("2020-03-10");
    expect(row.grade).toBe("Grade 1");
    expect(row.gradeSource).toBe("suggested_auto");
    expect(row.gradeRuleVersion).toMatch(/^grade-placement\/1\+/);
    expect(row.schoolingMode).toBe("in_school");
    expect(row.postalCode).toBe("90210");
    expect(row.country).toBe("US");
  });

  it("without a location the date of birth still chooses a grade, from the default rule, and asks once", async () => {
    const res = await post({ firstName: "Mila", dateOfBirth: "2020-03-10" });
    expect(res.status).toBe(200);
    expect(res.json.data).toMatchObject({ gradeLevel: "Grade 1", gradeSource: "suggested_auto", needsGradeConfirmation: true });
  });

  it("a parent's exact grade is kept as given and labelled against the suggestion", async () => {
    const same = await post({ firstName: "A", grade: "1", dateOfBirth: "2020-03-10", zipCode: "90210" });
    expect(same.json.data).toMatchObject({ gradeLevel: "Grade 1", gradeSource: "suggested_confirmed" });
    const far = await post({ firstName: "B", grade: "6", dateOfBirth: "2012-01-15", zipCode: "90210" });
    expect(far.json.data).toMatchObject({ gradeLevel: "Grade 6", gradeSource: "parent_override" });
    const noDate = await post({ firstName: "C", grade: "4" });
    expect(noDate.json.data).toMatchObject({ gradeLevel: "Grade 4", gradeSource: "parent_selected", needsDateOfBirth: true });
  });

  it("the age comes from the date of birth, not the grade (and the under-13 rule from the real age)", async () => {
    // Enrolled in Grade 6 (the grade estimate would say 11), born 2012-01-15: 14 today.
    const res = await post({ firstName: "Teo", grade: "6", dateOfBirth: "2012-01-15", zipCode: "90210" });
    expect(res.json.data).toMatchObject({ age: 14, ageYears: 14, ageBand: "g912", gradeBand: "6-8", requiresParentConsent: false });
    // No date on file: the grade estimate stays the legacy age, the band is not guessed, consent defaults on.
    const noDate = await post({ firstName: "Ivy", grade: "6" });
    expect(noDate.json.data).toMatchObject({ age: 11, ageYears: null, ageBand: null, requiresParentConsent: true, needsDateOfBirth: true });
  });
});

describe("first name length", () => {
  const overLimit = "N".repeat(LEARNER_NAME_MAX_LENGTH + 1);
  const atLimit = "N".repeat(LEARNER_NAME_MAX_LENGTH);
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  it("the limit is the width of the canonical name column", () => {
    expect(LEARNER_NAME_MAX_LENGTH).toBe(255);
  });

  it("local store: a first name over the limit is a typed, non-retryable 400 and nothing is stored", async () => {
    delete process.env.IDENTITY_SVC_URL;
    const res = await post({ firstName: overLimit, dateOfBirth: "2020-03-10" });
    expect(res.status).toBe(400);
    expect(res.json.error).toMatchObject({ code: "INVALID_NAME", detail: "too_long", retryable: false, ref: "AIVO-400-INVALID_NAME" });
    expect(await rowsFor(actor.tenantId)).toHaveLength(0);
  });

  it("identity-svc store: it is refused before the canonical store, never the retryable 503", async () => {
    process.env.IDENTITY_SVC_URL = "http://identity.test";
    // What identity-svc answered for this body before it validated the name.
    const fetchMock = vi.fn(async () => json(500, { error: "Failed to create learner" }));
    vi.stubGlobal("fetch", fetchMock);
    const res = await post({ firstName: overLimit, dateOfBirth: "2020-03-10" });
    expect(res.status).toBe(400);
    expect(res.json.error).toMatchObject({ code: "INVALID_NAME", detail: "too_long", retryable: false });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await rowsFor(actor.tenantId)).toHaveLength(0);
  });

  it("the length is measured after trimming, and a name exactly at the limit is forwarded", async () => {
    process.env.IDENTITY_SVC_URL = "http://identity.test";
    const sent: Array<Record<string, unknown>> = [];
    vi.stubGlobal("fetch", vi.fn(async (_input: unknown, init?: RequestInit) => {
      sent.push(JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
      return json(201, { learner: { id: "44444444-4444-4444-8444-444444444444", name: atLimit }, requiresParentConsent: true });
    }));
    const res = await post({ firstName: `  ${atLimit}  `, dateOfBirth: "2020-03-10" });
    expect(res.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0].name).toBe(atLimit);
  });

  it("identity-svc's own refusal of a name passes through with its code and detail", async () => {
    process.env.IDENTITY_SVC_URL = "http://identity.test";
    vi.stubGlobal("fetch", vi.fn(async () => json(400, { code: "INVALID_NAME", error: "The name can be at most 255 characters.", detail: "too_long", retryable: false })));
    const res = await post({ firstName: "Ada", dateOfBirth: "2020-03-10" });
    expect(res.status).toBe(400);
    expect(res.json.error).toMatchObject({ code: "INVALID_NAME", detail: "too_long", retryable: false });
  });
});

describe("local store honours the Idempotency-Key (docs/onboarding/part-b-frontend-requests.md item 4)", () => {
  beforeEach(() => {
    delete process.env.IDENTITY_SVC_URL;
  });

  async function postWithKey(key: string, body: unknown): Promise<{ status: number; json: Envelope }> {
    const { POST } = await import("@/app/api/parent/learners/route");
    const res = await POST(
      new Request("http://x/api/parent/learners", {
        method: "POST",
        headers: { "idempotency-key": key },
        body: JSON.stringify(body),
      }),
    );
    return { status: res.status, json: (await res.json()) as Envelope };
  }

  const body = { firstName: "Ada", dateOfBirth: "2019-04-12", zipCode: "90210", country: "US" };

  it("a same-key, same-body replay returns the FIRST learner and inserts no duplicate", async () => {
    const key = `learner-create.${crypto.randomUUID()}`;
    const first = await postWithKey(key, body);
    expect(first.status).toBe(200);
    const replay = await postWithKey(key, body);
    expect(replay.status).toBe(200);
    expect(replay.json.data?.id).toBe(first.json.data?.id);
    expect(await rowsFor(actor.tenantId)).toHaveLength(1);
  });

  it("a same-key, DIFFERENT-body request is the 409 the identity path answers, and stores nothing new", async () => {
    const key = `learner-create.${crypto.randomUUID()}`;
    const first = await postWithKey(key, body);
    expect(first.status).toBe(200);
    const conflicting = await postWithKey(key, { ...body, firstName: "Maya" });
    expect(conflicting.status).toBe(409);
    expect(conflicting.json.error).toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });
    expect(await rowsFor(actor.tenantId)).toHaveLength(1);
  });

  it("serializes concurrent new saves and identifies the existing child; deliberate separate profiles remain possible", async () => {
    const results = await Promise.all([post(body), post({ ...body, firstName: "  ADA  " })]);
    const saved = results.find(r => r.status === 200);
    const duplicate = results.find(r => r.status === 409);
    expect(saved?.json.data?.id).toBeTruthy();
    expect(duplicate?.json.error).toMatchObject({ code:"DUPLICATE_LEARNER", retryable:false,
      details:{ existingLearnerId:saved?.json.data?.id } });
    expect(await rowsFor(actor.tenantId)).toHaveLength(1);
    expect((await post({ ...body, allowDuplicate:true })).status).toBe(200);
    expect(await rowsFor(actor.tenantId)).toHaveLength(2);
  });

  it("never offers another guardian's child and distinguishes different birth dates", async () => {
    expect((await post(body)).status).toBe(200);
    actor = { ...freshActor(), tenantId:actor.tenantId };
    expect((await post(body)).status).toBe(200);
    expect((await post({ ...body, dateOfBirth:"2019-04-13" })).status).toBe(200);
    expect(await rowsFor(actor.tenantId)).toHaveLength(3);
  });

  it("the operations table stores only the key and a body hash — never the date of birth", async () => {
    const key = `learner-create.${crypto.randomUUID()}`;
    await postWithKey(key, body);
    const ops = await db
      .select()
      .from(schema.learnerCreateOperations)
      .where(and(eq(schema.learnerCreateOperations.tenantId, actor.tenantId), eq(schema.learnerCreateOperations.operationKey, key)));
    expect(ops).toHaveLength(1);
    expect(JSON.stringify(ops[0])).not.toContain("2019-04-12");
  });
});

describe("identity-svc store", () => {
  let calls: Array<{ url: string; init: RequestInit | undefined }>;

  function stubIdentity(respond: (body: Record<string, unknown>) => Response | Promise<Response>) {
    calls = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown, init?: RequestInit) => {
        calls.push({ url: String(input), init });
        return respond(JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
      }),
    );
  }
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  beforeEach(() => {
    process.env.IDENTITY_SVC_URL = "http://identity.test";
  });

  it("preserves identity's guardian-scoped duplicate and only forwards an explicit override", async () => {
    stubIdentity(() => json(409, { code:"duplicate_learner", existingLearnerId:"child-id", error:"Duplicate" }));
    const result = await post({ firstName:"Alex", grade:"3" });
    expect(result.status).toBe(409);
    expect(result.json.error).toMatchObject({ code:"DUPLICATE_LEARNER", details:{existingLearnerId:"child-id"} });
    expect(JSON.parse(String(calls[0]?.init?.body))).not.toHaveProperty("allowDuplicate");
    await post({firstName:"Alex",grade:"3",allowDuplicate:true});
    expect(JSON.parse(String(calls[1]?.init?.body))).toHaveProperty("allowDuplicate",true);
  });

  it("validates BEFORE the canonical store: an invalid date never reaches identity-svc", async () => {
    stubIdentity(() => json(200, {}));
    const res = await post({ firstName: "Ada", dateOfBirth: "2019-13-01" });
    expect(res.status).toBe(400);
    expect(res.json.error?.code).toBe("INVALID_DATE_OF_BIRTH");
    expect(calls).toHaveLength(0);
  });

  it("forwards dateOfBirth, location and schoolingMode; the grade only as the parent gave it; no hasIep", async () => {
    stubIdentity(() => json(201, { learner: { id: "11111111-1111-4111-8111-111111111111", name: "Mila" }, requiresParentConsent: true }));
    await post({ firstName: "Mila", dateOfBirth: "2020-03-10", zipCode: "90210", country: "US", schoolingMode: "homeschool", iep: "yes" });
    const create = JSON.parse(String(calls[0].init?.body));
    expect(calls[0].url).toBe("http://identity.test/api/users/learners");
    expect(create).toMatchObject({ name: "Mila", dateOfBirth: "2020-03-10", location: { zip: "90210" }, schoolingMode: "homeschool", reportedIepStatus: "yes", zipCode: "90210" });
    // Date only: identity-svc chooses the grade itself (suggested_auto), so none is sent.
    expect(create).not.toHaveProperty("gradeLevel");
    expect(create).not.toHaveProperty("hasIep");

    await post({ firstName: "Ari", grade: "4", country: "CA" });
    expect(JSON.parse(String(calls[1].init?.body))).toMatchObject({ gradeLevel: "Grade 4", location: { country: "CA" } });
    await post({ firstName: "Bo", grade: "k2" });
    expect(JSON.parse(String(calls[2].init?.body))).toMatchObject({ gradeLevel: "k2" });
  });

  it("mirrors the canonical learner locally with the same date and provenance", async () => {
    const id = "22222222-2222-4222-8222-222222222222";
    stubIdentity(() => json(201, {
      learner: { id, name: "Mila", gradeLevel: "Grade 1", gradeSource: "suggested_auto", gradeSchoolYear: "2026-27", needsGradeConfirmation: false, ageBand: "prek2", ageYears: 6 },
      requiresParentConsent: true,
    }));
    const res = await post({ firstName: "Mila", dateOfBirth: "2020-03-10", zipCode: "90210" });
    expect(res.status).toBe(200);
    expect(res.json.data).toMatchObject({ id, gradeLevel: "Grade 1", gradeSource: "suggested_auto", ageYears: 6, ageBand: "prek2", requiresParentConsent: true, needsDateOfBirth: false });
    const [row] = await db.select().from(schema.learners).where(and(eq(schema.learners.tenantId, actor.tenantId), eq(schema.learners.id, id)));
    expect(row).toMatchObject({ dateOfBirth: "2020-03-10", grade: "Grade 1", gradeSource: "suggested_auto", postalCode: "90210" });
  });

  it("an identity-svc 400 passes through with its code and detail, non-retryable — never 503", async () => {
    stubIdentity(() => json(400, { code: "INVALID_DATE_OF_BIRTH", error: "The date of birth is too far in the past.", detail: "too_old", retryable: false }));
    const res = await post({ firstName: "Ada", dateOfBirth: "2020-03-10" });
    expect(res.status).toBe(400);
    expect(res.json.error).toMatchObject({ code: "INVALID_DATE_OF_BIRTH", detail: "too_old", retryable: false });
    expect(await rowsFor(actor.tenantId)).toHaveLength(0);
  });

  it.each([
    ["GRADE_RANGE_NOT_ACCEPTED", "preK_k"],
    ["INVALID_LOCATION", "location_shape"],
    ["INVALID_LOCATION", "country_format"],
    ["INVALID_GRADE", undefined],
    ["INVALID_SCHOOLING_MODE", undefined],
  ])("identity-svc 400 %s (detail %s) passes through, non-retryable", async (code, detail) => {
    stubIdentity(() => json(400, { code, error: "refused", ...(detail ? { detail } : {}), retryable: false }));
    const res = await post({ firstName: "Ada", grade: "3", schoolingMode: "hybrid" });
    expect(res.status).toBe(400);
    expect(res.json.error).toMatchObject({ code, retryable: false, ...(detail ? { detail } : {}) });
    if (!detail) expect(res.json.error).not.toHaveProperty("detail");
  });

  it("forwards schoolingMode unknown to identity-svc (it stores NULL) and keeps NULL locally", async () => {
    const id = "33333333-3333-4333-8333-333333333333";
    stubIdentity(() => json(201, { learner: { id, name: "Ada", gradeLevel: "Grade 2" }, requiresParentConsent: true }));
    await post({ firstName: "Ada", grade: "2", schoolingMode: "unknown" });
    expect(JSON.parse(String(calls[0].init?.body))).toMatchObject({ schoolingMode: "unknown", gradeLevel: "Grade 2" });
    const [row] = await db.select().from(schema.learners).where(eq(schema.learners.id, id));
    expect(row.schoolingMode).toBeNull();
  });

  it.each([
    [400, { code: "GRADE_OR_DOB_REQUIRED", error: "Grade or date of birth required", retryable: false }, "GRADE_OR_DOB_REQUIRED"],
    [403, { error: "Forbidden" }, "IDENTITY_REJECTED_403"],
    [409, { code: "LEARNER_EXISTS", error: "Already exists" }, "LEARNER_EXISTS"],
    [422, { code: "INVALID_LOCATION", error: "bad", detail: "zip_format" }, "INVALID_LOCATION"],
  ])("identity-svc %i passes through as the same status, retryable false", async (status, body, code) => {
    stubIdentity(() => json(status, body));
    const res = await post({ firstName: "Ada", grade: "3" });
    expect(res.status).toBe(status);
    expect(res.json.error).toMatchObject({ code, retryable: false });
  });

  it("the seat limit and an idempotency conflict keep their own typed 409s", async () => {
    stubIdentity(() => json(409, { error: "Learner limit reached" }));
    expect((await post({ firstName: "Ada", grade: "3" })).json.error?.code).toBe("LEARNER_LIMIT");
    stubIdentity(() => json(409, { error: "idempotency_conflict" }));
    expect((await post({ firstName: "Ada", grade: "3" })).json.error?.code).toBe("IDEMPOTENCY_CONFLICT");
  });

  it("only a 5xx or an unreachable identity-svc is 503 IDENTITY_UNAVAILABLE, retryable", async () => {
    stubIdentity(() => json(502, { error: "bad gateway" }));
    const upstream5xx = await post({ firstName: "Ada", grade: "3" });
    expect(upstream5xx.status).toBe(503);
    expect(upstream5xx.json.error).toMatchObject({ code: "IDENTITY_UNAVAILABLE", retryable: true });

    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("fetch failed"); }));
    const unreachable = await post({ firstName: "Ada", grade: "3" });
    expect(unreachable.status).toBe(503);
    expect(unreachable.json.error).toMatchObject({ code: "IDENTITY_UNAVAILABLE", retryable: true });

    // A 2xx without a learner id may still have created it: unknown, so retryable.
    stubIdentity(() => json(201, { ok: true }));
    expect((await post({ firstName: "Ada", grade: "3" })).json.error).toMatchObject({ code: "IDENTITY_UNAVAILABLE", retryable: true });
  });
});
