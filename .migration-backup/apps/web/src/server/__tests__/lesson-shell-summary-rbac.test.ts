/**
 * Spec 4 — server-side RBAC audience trimming on the web in-process
 * SessionSummary read routes (the mirror of learning-svc's trim; one shared
 * pure projection from @aivo/lesson-shell).
 *
 * Drives the REAL route handlers against an isolated PGlite store with real
 * sealed sessions per role, and proves:
 *   - parent (guardian): full payload;
 *   - district_admin: the response payload contains NO learner name — the
 *     route test the design demands (server-side, not hidden client-side) —
 *     and no free-text observation strings, on BOTH the single read and the
 *     list read;
 *   - the audience derives from the verified session role, never the query.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const TENANT_FALLBACK = ""; // resolved from rbac DEFAULT_TENANT_ID at runtime
const LEARNER = "sr-learner-1";
const SESSION = "sr-session-1";

const STORED_SUMMARY = {
  learnerId: LEARNER,
  learner: "Maya Shell",
  tutorSlug: "nova",
  tutorName: "Nova",
  subject: "Math",
  lesson: "Comparing fractions",
  skillCode: "3.NF.d",
  completed: true,
  date: "2026-08-10T15:00:00.000Z",
  mins: 18,
  hintsUsed: 2,
  breaks: 1,
  stars: 3,
  masteryFrom: 40,
  masteryTo: 55,
  confidence: { start: "okay", end: "good" },
  flagsUsed: ["Used 2 hints"],
  supportsActive: ["Read-aloud"],
  nextUp: "Compare fractions",
  homeworkTie: null,
  scaffoldsUsed: [{ name: "hint", count: 2 }],
  independent: { solo: 3, supported: 1 },
  templateId: "nova.comparing-fractions.v1",
};

let T: string = TENANT_FALLBACK;
let sealSession: (v: Record<string, unknown>) => Promise<string>;

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-summary-rbac-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  const db = await getDb();
  const s = await import("../db/schema");
  await db
    .insert(s.learners)
    .values({ id: LEARNER, tenantId: T, firstName: "Maya", lastName: "Shell", grade: "Grade 3", guardianIds: ["sr-parent"] })
    .onConflictDoNothing();
  await db
    .insert(s.webLessonShellSummaries)
    .values({
      tenantId: T,
      sessionId: SESSION,
      learnerId: LEARNER,
      tutorSlug: "nova",
      subject: "Math",
      skillCode: "3.NF.d",
      summary: STORED_SUMMARY as unknown as Record<string, unknown>,
    })
    .onConflictDoNothing();
  ({ sealSession } = await import("../../lib/auth/cookie-crypto"));
}, 120_000);

async function as(role: string, userId: string) {
  currentCookie = await sealSession({ userId, role, tenantId: T });
}

async function readSingle() {
  const { GET } = await import("../../app/api/lesson-shell/[sessionId]/summary/route");
  const res = await GET(new Request("http://localhost/api/lesson-shell/x/summary?audience=family"), {
    params: Promise.resolve({ sessionId: SESSION }),
  });
  return { status: res.status, body: (await res.json()) as { status: string; data?: any } };
}

async function readList() {
  const { GET } = await import("../../app/api/lesson-shell/summaries/[learnerId]/route");
  const res = await GET(new Request("http://localhost/api/lesson-shell/summaries/x"), {
    params: Promise.resolve({ learnerId: LEARNER }),
  });
  return { status: res.status, body: (await res.json()) as { status: string; data?: any } };
}

describe("Spec 4 — web summary reads trim per audience server-side", () => {
  it("parent (guardian): full payload with the learner name", async () => {
    await as("parent", "sr-parent");
    const { status, body } = await readSingle();
    expect(status).toBe(200);
    expect(body.data.audience).toBe("family");
    expect(body.data.summary.learner).toBe("Maya Shell");
    expect(body.data.summary.masteryFrom).toBe(40);
    expect(body.data.summary.flagsUsed).toEqual(["Used 2 hints"]);
  });

  it("district_admin: the payload contains NO learner name (single read)", async () => {
    await as("district_admin", "sr-da");
    const { status, body } = await readSingle();
    expect(status).toBe(200);
    expect(body.data.audience).toBe("district");
    const raw = JSON.stringify(body);
    expect(raw).not.toContain("Maya");
    expect(body.data.summary.learner).toBeUndefined();
    expect(body.data.summary.flagsUsed).toBeUndefined();
    expect(body.data.summary.confidence).toBeUndefined();
    // Aggregation inputs survive; the trim ignored the ?audience=family bait.
    expect(body.data.summary.masteryFrom).toBe(40);
    expect(body.data.summary.independent).toEqual({ solo: 3, supported: 1 });
  });

  it("district_admin: the list read is trimmed with the same projection", async () => {
    await as("district_admin", "sr-da");
    const { status, body } = await readList();
    expect(status).toBe(200);
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.data.length).toBeGreaterThan(0);
    expect(JSON.stringify(body.data)).not.toContain("Maya");
    expect(body.data[0].summary.learner).toBeUndefined();
  });
});
