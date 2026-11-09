/**
 * Aivo redesign D4: the web-local accessibility-preferences mirror
 * (GET/POST /api/assessments/accessibility-preferences/:learnerId).
 *
 * Drives the REAL route handlers against an isolated PGlite store, exactly
 * like the quiz-session sibling. The locks:
 *  - GET answers null while nothing is stored: "nothing stored" and
 *    "everything off" stay distinguishable, and no row is materialized;
 *  - POST is a MERGE (defaults <- stored <- patch): the stored row is always
 *    a COMPLETE profile and an unrelated later patch never truncates it,
 *    which is also what makes the client's offline outbox replay idempotent;
 *  - the DOCUMENTED FLOOR PASS-THROUGH: this topology has no adult-set
 *    accommodations store (no learner_settings mirror), so the derived floor
 *    is empty and a learner switch-off lands. The authoritative
 *    `403 { error: "adult_approval_required", fields }` refusal lives in
 *    assessment-svc; the route keeps the refusal wired for any local floor
 *    source that lands (see the route header);
 *  - the body is the contract's strict patch schema: an unknown key (a
 *    smuggled score, free text) rejects the write whole;
 *  - scope is F-15: learner-self only for learners (cross-learner 404s,
 *    existence hidden); adults need the guardian/caseload relationship.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import { ACCESSIBILITY_DEFAULTS, ACCESSIBILITY_FIELDS } from "@aivo/accessibility-contract";

let currentCookie: string | undefined; // aivo_session for the acting user
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const BASE = (learnerId: string) =>
  `http://localhost/api/assessments/accessibility-preferences/${learnerId}`;

type PrefsWire = Record<string, unknown> | null;

async function json(res: Response) {
  return res.json() as Promise<{ status?: string; data?: unknown; error?: unknown; fields?: unknown }>;
}

async function getPrefs(learnerId: string) {
  const { GET } = await import(
    "../../app/api/assessments/accessibility-preferences/[learnerId]/route"
  );
  return GET(new Request(BASE(learnerId)), { params: Promise.resolve({ learnerId }) });
}

async function postPrefs(learnerId: string, body: unknown) {
  const { POST } = await import(
    "../../app/api/assessments/accessibility-preferences/[learnerId]/route"
  );
  return POST(new Request(BASE(learnerId), { method: "POST", body: JSON.stringify(body) }), {
    params: Promise.resolve({ learnerId }),
  });
}

async function readOk(learnerId: string): Promise<PrefsWire> {
  const res = await getPrefs(learnerId);
  expect(res.status).toBe(200);
  return ((await json(res)).data as { prefs: PrefsWire }).prefs;
}

async function saveOk(learnerId: string, body: unknown) {
  const res = await postPrefs(learnerId, body);
  const payload = await json(res);
  expect(payload.status).toBe("success");
  return payload.data as { status: string; learnerId: string; prefs: Record<string, unknown> };
}

let T: string;
let asIvy: string; // learner "ap-ivy"
let asNed: string; // a DIFFERENT learner
let asParent: string; // guardian of ap-ivy and ap-ned
let asStranger: string; // parent guarding NEITHER learner

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-accessprefs-test-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  const db = await getDb();
  const s = await import("../db/schema");
  await db
    .insert(s.learners)
    .values([
      { id: "ap-ivy", tenantId: T, firstName: "Ivy", lastName: "Okafor", grade: "Grade 4", guardianIds: ["ap-parent"] },
      { id: "ap-ned", tenantId: T, firstName: "Ned", lastName: "Silva", grade: "Grade 4", guardianIds: ["ap-parent"] },
    ])
    .onConflictDoNothing();
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  asIvy = await sealSession({ userId: "ap-ivy", role: "learner", tenantId: T });
  asNed = await sealSession({ userId: "ap-ned", role: "learner", tenantId: T });
  asParent = await sealSession({ userId: "ap-parent", role: "parent", tenantId: T });
  asStranger = await sealSession({ userId: "ap-stranger", role: "parent", tenantId: T });
}, 120_000);

describe("accessibility prefs: read", () => {
  it("GET starts as null: nothing stored is not a profile", async () => {
    currentCookie = asIvy;
    expect(await readOk("ap-ivy")).toBeNull();
  });

  it("...and no row was materialized by the read", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { eq } = await import("drizzle-orm");
    const db = await getDb();
    const rows = await db
      .select()
      .from(s.webLearnerAccessibilityPrefs)
      .where(eq(s.webLearnerAccessibilityPrefs.learnerId, "ap-ivy"));
    expect(rows).toHaveLength(0);
  });
});

describe("accessibility prefs: the merge round trip", () => {
  it("a first partial patch persists a COMPLETE profile (defaults <- patch)", async () => {
    currentCookie = asIvy;
    const saved = await saveOk("ap-ivy", { learnerId: "ap-ivy", largeText: true });
    expect(saved.status).toBe("created");
    expect(saved.learnerId).toBe("ap-ivy");
    expect(saved.prefs).toEqual({ ...ACCESSIBILITY_DEFAULTS, largeText: true });
    // Every contract field is present: the stored row is never a fragment.
    expect(Object.keys(saved.prefs).sort()).toEqual([...ACCESSIBILITY_FIELDS].sort());
  });

  it("a later unrelated patch merges: untouched fields survive", async () => {
    currentCookie = asIvy;
    const saved = await saveOk("ap-ivy", {
      learnerId: "ap-ivy",
      readAloud: true,
      aacScanDelayMs: 2000,
    });
    expect(saved.status).toBe("updated");
    expect(saved.prefs.largeText).toBe(true); // survived
    expect(saved.prefs.readAloud).toBe(true);
    expect(saved.prefs.aacScanDelayMs).toBe(2000);
  });

  it("GET reads back exactly what the merge persisted", async () => {
    currentCookie = asIvy;
    const prefs = await readOk("ap-ivy");
    expect(prefs).toEqual({
      ...ACCESSIBILITY_DEFAULTS,
      largeText: true,
      readAloud: true,
      aacScanDelayMs: 2000,
    });
  });

  it("replaying the same patch lands the same profile (outbox idempotency)", async () => {
    currentCookie = asIvy;
    const first = await saveOk("ap-ivy", { learnerId: "ap-ivy", readAloud: true });
    const second = await saveOk("ap-ivy", { learnerId: "ap-ivy", readAloud: true });
    expect(second.prefs).toEqual(first.prefs);
  });

  it("one row per (learner): saving twice never forks the profile", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { eq } = await import("drizzle-orm");
    const db = await getDb();
    const rows = await db
      .select()
      .from(s.webLearnerAccessibilityPrefs)
      .where(eq(s.webLearnerAccessibilityPrefs.learnerId, "ap-ivy"));
    expect(rows).toHaveLength(1);
  });

  it("each save is audited with field NAMES only, never chosen values", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { and, eq } = await import("drizzle-orm");
    const db = await getDb();
    const rows = await db
      .select()
      .from(s.auditEvents)
      .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "accessibility_prefs_saved")));
    expect(rows.length).toBeGreaterThan(0);
    const details = JSON.stringify(rows.map((r) => r.details));
    expect(details).toContain("largeText");
    expect(details).not.toContain("true"); // names, not values
  });
});

describe("accessibility prefs: the documented floor pass-through", () => {
  it("a learner switch-off lands here: this topology has no adult-set floor source", async () => {
    // The authoritative refusal (403 adult_approval_required, nothing written)
    // lives in assessment-svc, derived from family-svc's adult-set
    // learner_settings.accommodations. The web-local schema has no such
    // store, so the mirror's derived floor is honestly EMPTY and the
    // switch-off passes through; the 403 stays wired in the route for any
    // local floor source that lands (see the route header comment).
    currentCookie = asIvy;
    await saveOk("ap-ivy", { learnerId: "ap-ivy", readAloud: true });
    const saved = await saveOk("ap-ivy", { learnerId: "ap-ivy", readAloud: false });
    expect(saved.prefs.readAloud).toBe(false);
  });
});

describe("accessibility prefs: the body is the contract's strict patch", () => {
  it("rejects a smuggled unknown key beside the patch", async () => {
    currentCookie = asIvy;
    const res = await postPrefs("ap-ivy", { learnerId: "ap-ivy", largeText: true, score: 100 });
    expect(res.status).toBe(400);
  });

  it("rejects a wrong-typed value and an out-of-range scan delay", async () => {
    currentCookie = asIvy;
    expect((await postPrefs("ap-ivy", { learnerId: "ap-ivy", largeText: "yes" })).status).toBe(400);
    expect((await postPrefs("ap-ivy", { learnerId: "ap-ivy", aacScanDelayMs: 50 })).status).toBe(400);
  });

  it("rejects a body learnerId that disagrees with the path", async () => {
    currentCookie = asIvy;
    const res = await postPrefs("ap-ivy", { learnerId: "ap-ned", largeText: true });
    // ap-ivy may not write ap-ned; and even naming ap-ivy in the path with a
    // different body target is malformed, never a second target.
    expect([400, 404]).toContain(res.status);
  });
});

describe("accessibility prefs: scope (F-15)", () => {
  it("a learner cannot read or write another learner's profile (404, existence hidden)", async () => {
    currentCookie = asNed;
    expect((await getPrefs("ap-ivy")).status).toBe(404);
    expect((await postPrefs("ap-ivy", { learnerId: "ap-ivy", largeText: false })).status).toBe(404);
    // ...and the target profile is untouched.
    currentCookie = asIvy;
    const prefs = await readOk("ap-ivy");
    expect(prefs?.largeText).toBe(true);
  });

  it("a guardian reads and writes their learner's profile (the adult path)", async () => {
    currentCookie = asParent;
    const prefs = await readOk("ap-ivy");
    expect(prefs?.largeText).toBe(true);
    const saved = await saveOk("ap-ivy", { learnerId: "ap-ivy", breakReminders: true });
    expect(saved.prefs.breakReminders).toBe(true);
    expect(saved.prefs.largeText).toBe(true); // still a merge for adults
  });

  it("a non-guardian parent 404s in both directions", async () => {
    currentCookie = asStranger;
    expect((await getPrefs("ap-ivy")).status).toBe(404);
    expect((await postPrefs("ap-ivy", { learnerId: "ap-ivy", largeText: false })).status).toBe(404);
  });

  it("unauthenticated calls are 401", async () => {
    currentCookie = undefined;
    expect((await getPrefs("ap-ivy")).status).toBe(401);
    expect((await postPrefs("ap-ivy", { learnerId: "ap-ivy", largeText: true })).status).toBe(401);
  });
});
