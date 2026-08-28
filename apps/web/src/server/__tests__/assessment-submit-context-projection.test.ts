/**
 * POST /api/assessments/:learnerId/submit × education-context projection
 * (CTX program). Drives the REAL route handler against an isolated PGlite
 * store with sealed session cookies.
 *
 * Pins the atomicity mandate end-to-end:
 *  - mode-dependent context problems surface through the SAME 422
 *    INCOMPLETE contract as instrument completeness;
 *  - a projection failure on a configured identity plane BLOCKS the submit
 *    (typed CONTEXT_PROJECTION_FAILED, assessment stays a draft) — the
 *    release-gate scenario "submit succeeded but canonical context missing"
 *    is structurally impossible;
 *  - a successful projection PATCHes identity's affiliation command with
 *    the parent's forwarded token, the assessment:<id>:v<next> sourceRef,
 *    and the same value as Idempotency-Key, BEFORE markSubmitted runs;
 *  - the unconfigured plane (standalone deployments) and legacy drafts
 *    without the section skip the projection and submit unchanged.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import { roleInstrument } from "../../lib/assessment/constructs";

let currentCookie: string | undefined; // aivo_session
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined,
  }),
  headers: async () => ({ get: () => null }),
}));

const IDENTITY = "IDENTITY_SVC_URL";
const savedIdentity = process.env[IDENTITY];

afterEach(() => {
  if (savedIdentity === undefined) delete process.env[IDENTITY];
  else process.env[IDENTITY] = savedIdentity;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

let T: string;
let db: import("../db/client").Db;
let sealFor: (userId: string, role: string, accessToken?: string) => Promise<string>;
let saveSection: typeof import("../services/assessment/store").saveSection;
let getOrCreateAssessment: typeof import("../services/assessment/store").getOrCreateAssessment;

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-ctx-submit-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  db = await getDb(); // migrate + demo seed (ppl-sarah guards the demo learners)
  const store = await import("../services/assessment/store");
  saveSection = store.saveSection;
  getOrCreateAssessment = store.getOrCreateAssessment;
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  sealFor = (userId, role, accessToken) =>
    sealSession({ userId, role: role as never, tenantId: T, ...(accessToken ? { accessToken } : {}) });
}, 120_000);

const parent = { id: "ppl-sarah", role: "parent" as const };

const eduCells = (overrides: Record<string, unknown> = {}) => ({
  "EDU-MODE": { v: "in_school" },
  "EDU-YEAR": { v: "2026-2027" },
  "EDU-RHYTHM": { v: "traditional_year" },
  "EDU-FRAME": { v: "state_standards" },
  "EDU-SCHOOL": { v: JSON.stringify({ externalSchool: { name: "Lincoln Elementary", type: "public" } }) },
  "EDU-SUBJECTS": { k: "not_applicable" },
  "EDU-CONFIRM": { v: "confirm_accurate" },
  ...overrides,
});

/** Seed a COMPLETE parent construct draft (every non-optional question). */
async function seedCompleteParentDraft(
  learnerId: string,
  eduOverrides: Record<string, unknown> = {},
) {
  const actor = { id: parent.id, role: parent.role, tenantId: T } as never;
  for (const section of roleInstrument("parent", "Liam")) {
    const data: Record<string, unknown> = {};
    for (const q of section.questions) {
      if (section.key === "educationContext") continue;
      if (q.optional) continue;
      data[q.id] =
        q.type === "multi"
          ? { v: [q.opts![0]] }
          : q.type === "text"
            ? { v: "noted" }
            : { v: q.opts![0] };
    }
    if (Object.keys(data).length) await saveSection(db, actor, learnerId, section.key, data);
  }
  await saveSection(db, actor, learnerId, "educationContext", eduCells(eduOverrides));
}

async function submit(learnerId: string) {
  const { POST } = await import("../../app/api/assessments/[learnerId]/submit/route");
  const req = new Request(`http://localhost/api/assessments/${learnerId}/submit`, {
    method: "POST",
    body: JSON.stringify({ relationship: "parent" }),
  });
  const res = await POST(req, { params: Promise.resolve({ learnerId }) });
  return { status: res.status, body: (await res.json()) as any };
}

describe("submit × education-context projection", () => {
  it("unconfigured identity plane → projection skipped, submit proceeds honestly", async () => {
    delete process.env[IDENTITY];
    currentCookie = await sealFor(parent.id, "parent");
    await seedCompleteParentDraft("liam");

    const { status, body } = await submit("liam");
    expect(status).toBe(200);
    expect(body.status).toBe("success");
    expect(body.data.submitted).toBe(true);
    expect(body.data.educationContext).toBe("skipped");
  });

  it("configured plane: PATCHes identity BEFORE markSubmitted with sourceRef = Idempotency-Key", async () => {
    process.env[IDENTITY] = "http://identity.test";
    currentCookie = await sealFor(parent.id, "parent", "parent-live-token");
    await seedCompleteParentDraft("maya");
    const before = await getOrCreateAssessment(
      db,
      { id: parent.id, role: "parent", tenantId: T } as never,
      "maya",
    );

    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ learnerId: "maya", affiliation: {}, confirmed: true }), {
        status: 200,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { status, body } = await submit("maya");
    expect(status).toBe(200);
    expect(body.data.educationContext).toBe("projected");
    expect(body.data.submissionVersion).toBe(before.submissionVersion + 1);

    const identityCall = (fetchMock.mock.calls as unknown as Array<[string, RequestInit]>).find(
      ([url]) => String(url).includes("/affiliation"),
    ) as [string, RequestInit];
    expect(identityCall).toBeDefined();
    expect(identityCall[0]).toBe("http://identity.test/api/users/learners/maya/affiliation");
    const headers = identityCall[1].headers as Record<string, string>;
    const expectedRef = `assessment:${before.id}:v${before.submissionVersion + 1}`;
    expect(headers["idempotency-key"]).toBe(expectedRef);
    expect(headers.authorization).toBe("Bearer parent-live-token");
    const sent = JSON.parse(String(identityCall[1].body));
    expect(sent).toMatchObject({
      schoolingMode: "in_school",
      confirmed: true,
      academicYear: "2026-2027",
      scheduleRhythm: "traditional_year",
      curriculumFramework: "state_standards",
      externalSchool: { name: "Lincoln Elementary", type: "public" },
      sourceRef: expectedRef,
    });
  });

  it("projection failure on a configured plane BLOCKS the submit (stays a draft)", async () => {
    process.env[IDENTITY] = "http://identity.test";
    currentCookie = await sealFor(parent.id, "parent", "parent-live-token");
    await seedCompleteParentDraft("noah");

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: "Not authorized" }), { status: 403 })),
    );

    const { status, body } = await submit("noah");
    expect(status).toBe(502);
    expect(body.error.code).toBe("CONTEXT_PROJECTION_FAILED");

    const row = await getOrCreateAssessment(
      db,
      { id: parent.id, role: "parent", tenantId: T } as never,
      "noah",
    );
    expect(row.submitted).toBe(false); // NOTHING was submitted
    expect(row.syncStatus).toBe("draft");
  });

  it("mode-dependent context problems ride the SAME 422 INCOMPLETE contract", async () => {
    delete process.env[IDENTITY];
    currentCookie = await sealFor(parent.id, "parent");
    // Confirmed in_school with the school binding explicitly knowledge-marked:
    // instrument-complete, but the confirmation has nothing to bind to.
    await seedCompleteParentDraft("ava", { "EDU-SCHOOL": { k: "unsure" } });

    const { status, body } = await submit("ava");
    expect(status).toBe(422);
    expect(body.error.code).toBe("INCOMPLETE");
    expect(body.error.missing).toEqual(["educationContext.EDU-SCHOOL"]);

    const row = await getOrCreateAssessment(
      db,
      { id: parent.id, role: "parent", tenantId: T } as never,
      "ava",
    );
    expect(row.submitted).toBe(false);
  });

  it("legacy parent draft without the section submits unchanged (no projection)", async () => {
    process.env[IDENTITY] = "http://identity.test";
    currentCookie = await sealFor(parent.id, "parent", "parent-live-token");
    const actor = { id: parent.id, role: "parent", tenantId: T } as never;
    // Legacy PLAIN values — the pre-construct mobile/web track.
    await saveSection(db, actor, "zoe", "communicationMode", { mode: "verbal" });
    await saveSection(db, actor, "zoe", "deviceInteraction", { mode: "independent" });
    await saveSection(db, actor, "zoe", "responseMethod", { method: "typing" });

    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const { status, body } = await submit("zoe");
    expect(status).toBe(200);
    expect(body.data.educationContext).toBe("skipped");
    // No identity affiliation call was made for a sectionless draft.
    expect(
      (fetchMock.mock.calls as unknown as Array<[string]>).some(([url]) =>
        String(url).includes("/affiliation"),
      ),
    ).toBe(false);
  });
});
