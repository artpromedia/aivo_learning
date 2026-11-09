/**
 * Audit A01 / slice C01 — fix round 5 regression: a family-svc teacher
 * REVOCATION reaches every web-local scoped read, and an unreachable
 * authority fails closed.
 *
 * The web tier mirrors family-svc's canonical `GET /api/teacher/roster` into
 * the local `learner_teachers` table (`teacher-scope-sync.ts`) and gates every
 * web-local learner read on an ACCEPTED local row (`server/core/scope.ts`).
 * Verify round 7 (`c01-verify7-probe-teacher-scope-revocation.test.ts`) showed
 * that the per-learner guards consulted the roster ONLY on a local miss, so a
 * teacher the parent revoked kept reading the Learning Brain summary and the
 * living IEP through a stale mirror row. The guards now revalidate BEFORE
 * trusting a local link, and deny when the authority cannot be consulted.
 *
 * This suite pins the rule at both layers:
 *   A. the guards (`assertCanReadLearner`, `teacherCanAccessLearner`,
 *      `readableLearnerIds`) on a warm mirror: revocation → deny + REVOKED
 *      row (one roster fetch per TTL, forwarding the caller's OWN credential);
 *      live link → still usable; family-svc 500 / transport error / no
 *      credential → deny, nothing written, short failure backoff; unconfigured
 *      family-svc (self-contained topology) → local link authoritative;
 *   B. the mounted routes a revoked teacher would deep-link to —
 *      `GET /api/team/learners/:id/brain-summary` and `GET /api/iep/:id` —
 *      driven through the real handlers with a signed session cookie: denied
 *      with no learner field and no audit row; permitted once the roster
 *      lists the learner again.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import { and, eq } from "drizzle-orm";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

import type { Db } from "../db/client";
import type { Actor } from "../core/rbac";

const ENV_KEY = "FAMILY_SVC_URL";
const originalEnv = process.env[ENV_KEY];
const FAMILY = "http://family.internal:3010";
const ROSTER_URL = `${FAMILY}/api/teacher/roster`;

const TEACHER = "ppl-c01-revalidate-teacher";
const LEARNER = "lrn-c01-revalidate-l1";
const OTHER = "lrn-c01-revalidate-l2";
const TEACHER_BEARER = "c01-teacher-own-access-token";

let T: string;
let db: Db;
let actor: Actor;
let scope: typeof import("../core/scope");
let sync: typeof import("../services/family/teacher-scope-sync");
let s: typeof import("../db/schema");

const rosterItem = (learnerId: string) => ({
  learnerId,
  learnerName: "Revalidate Learner",
  gradeLevel: "4",
  source: "parent_invite" as const,
  classroomId: null,
});

/** Stub family-svc: answers `body` only to the roster read carrying the teacher's OWN credential. */
function stubRoster(body: unknown, status = 200) {
  const spy = vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    const authorization = new Headers(init?.headers as HeadersInit | undefined).get("authorization");
    if (url !== ROSTER_URL) return new Response("not found", { status: 404 });
    if (authorization !== `Bearer ${TEACHER_BEARER}`) return new Response("{}", { status: 401 });
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  });
  vi.stubGlobal("fetch", spy);
  return spy;
}

async function linkStatus(learnerId = LEARNER): Promise<string | undefined> {
  const [row] = await db
    .select({ status: s.learnerTeachers.status })
    .from(s.learnerTeachers)
    .where(and(eq(s.learnerTeachers.teacherId, TEACHER), eq(s.learnerTeachers.learnerId, learnerId)));
  return row?.status;
}

/** Warm the mirror as an earlier, legitimate visit would have (ACCEPTED local link). */
async function warmMirror(...learnerIds: string[]) {
  await sync.applyTeacherRoster(db, actor, learnerIds.map(rosterItem));
  for (const id of learnerIds) expect(await linkStatus(id)).toBe("ACCEPTED");
  sync.resetTeacherScopeSyncTtl(); // the TTL has elapsed since that visit
}

async function auditCount(action: string): Promise<number> {
  const rows = await db
    .select({ id: s.auditEvents.id })
    .from(s.auditEvents)
    .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.actorId, TEACHER), eq(s.auditEvents.action, action)));
  return rows.length;
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-c01-teacher-revalidate-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const client = await import("../db/client");
  const rbac = await import("../core/rbac");
  T = rbac.DEFAULT_TENANT_ID;
  db = await client.getDb();
  scope = await import("../core/scope");
  sync = await import("../services/family/teacher-scope-sync");
  s = await import("../db/schema");
  actor = { id: TEACHER, role: "teacher", tenantId: T };

  await db.insert(s.people).values({ id: TEACHER, tenantId: T, name: "Ms. Revalidate", email: "revalidate@example.com", role: "teacher" });
  await db.insert(s.learners).values([
    { id: LEARNER, tenantId: T, firstName: "Ada", lastName: "Revalidate", grade: "Grade 4" },
    { id: OTHER, tenantId: T, firstName: "Ben", lastName: "Revalidate", grade: "Grade 4" },
  ]);
  // The sensitive web-local records a teacher's reads project: a built Learning
  // Brain (supports / sensory profile) and a living IEP profile.
  await db.insert(s.brainStates).values({
    tenantId: T,
    learnerId: LEARNER,
    approvalStatus: "approved",
    functioningLevel: "STANDARD",
    masteryLevels: { math: 0.4 },
    accommodations: ["Extended time", "Visual schedule"],
    sensoryProfile: { pattern: "seeking", sensitivities: ["noise"] },
  });
  await db.insert(s.iepProfiles).values({ tenantId: T, learnerId: LEARNER, status: "active", lifecycleState: "active", reviewDate: new Date() });

  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: TEACHER, role: "teacher", tenantId: T, accessToken: TEACHER_BEARER });
}, 120_000);

afterEach(() => {
  if (originalEnv === undefined) delete process.env[ENV_KEY];
  else process.env[ENV_KEY] = originalEnv;
  vi.unstubAllGlobals();
  sync.resetTeacherScopeSyncTtl();
});

describe("A. scope guards — the mirror is revalidated against family-svc BEFORE a local link is trusted", () => {
  it("a family-svc revocation denies the per-learner guards on a warm mirror: one roster fetch (own credential), row REVOKED, repeat read within the TTL stays denied without refetching", async () => {
    process.env[ENV_KEY] = FAMILY;
    await warmMirror(LEARNER);
    const fetchSpy = stubRoster([]); // the parent revoked the teacher: canonical roster no longer lists the learner

    expect(await scope.assertCanReadLearner(db, actor, LEARNER)).toBe(false);
    expect(await scope.teacherCanAccessLearner(db, actor, LEARNER)).toBe(false);
    expect(await linkStatus()).toBe("REVOKED");
    expect(fetchSpy).toHaveBeenCalledTimes(1); // both guards share one TTL-limited roster read
    const [, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(new Headers(init.headers as HeadersInit).get("authorization")).toBe(`Bearer ${TEACHER_BEARER}`);

    // A repeat read within the TTL is answered from the (now revoked) mirror.
    expect(await scope.assertCanReadLearner(db, actor, LEARNER)).toBe(false);
    expect(await scope.readableLearnerIds(db, actor)).toEqual(new Set());
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("a partial revocation is exact: the learner the roster still lists stays readable, the revoked one is denied", async () => {
    process.env[ENV_KEY] = FAMILY;
    await warmMirror(LEARNER, OTHER);
    stubRoster([rosterItem(OTHER)]); // only OTHER remains on the canonical roster

    expect(await scope.assertCanReadLearner(db, actor, LEARNER)).toBe(false);
    expect(await scope.assertCanReadLearner(db, actor, OTHER)).toBe(true);
    expect(await scope.teacherCanAccessLearner(db, actor, OTHER)).toBe(true);
    expect(await scope.readableLearnerIds(db, actor)).toEqual(new Set([OTHER]));
    expect(await linkStatus(LEARNER)).toBe("REVOKED");
    expect(await linkStatus(OTHER)).toBe("ACCEPTED");
  });

  it("a live relationship keeps working: the roster confirms the link and the guards allow after exactly one fetch", async () => {
    process.env[ENV_KEY] = FAMILY;
    await warmMirror(LEARNER);
    const fetchSpy = stubRoster([rosterItem(LEARNER)]);

    expect(await scope.assertCanReadLearner(db, actor, LEARNER)).toBe(true);
    expect(await scope.teacherCanAccessLearner(db, actor, LEARNER)).toBe(true);
    expect((await scope.readableLearnerIds(db, actor))?.has(LEARNER)).toBe(true);
    expect(await linkStatus()).toBe("ACCEPTED");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("family-svc unreachable (5xx): a warm ACCEPTED mirror is NOT trusted — every guard denies, nothing is written, and the failure is remembered for a short backoff", async () => {
    process.env[ENV_KEY] = FAMILY;
    await warmMirror(LEARNER);
    const fetchSpy = stubRoster({ error: "upstream down" }, 503);

    expect(await sync.revalidateTeacherLinks(db, actor)).toBe("failed");
    expect(await linkStatus()).toBe("ACCEPTED"); // untouched: a failed lookup writes nothing

    expect(await scope.assertCanReadLearner(db, actor, LEARNER)).toBe(false);
    expect(await scope.teacherCanAccessLearner(db, actor, LEARNER)).toBe(false);
    expect(await scope.readableLearnerIds(db, actor)).toEqual(new Set());
    expect(await linkStatus()).toBe("ACCEPTED");
    // Failure backoff: one probe failed; the three guard reads inside the
    // backoff window denied without re-probing (never served from the stale row).
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // The authority comes back: the next revalidation (backoff elapsed) allows again.
    sync.resetTeacherScopeSyncTtl();
    stubRoster([rosterItem(LEARNER)]);
    expect(await scope.assertCanReadLearner(db, actor, LEARNER)).toBe(true);
  });

  it("family-svc transport error (fetch throws) and a malformed roster both deny", async () => {
    process.env[ENV_KEY] = FAMILY;
    await warmMirror(LEARNER);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("ECONNREFUSED"); }));
    expect(await scope.assertCanReadLearner(db, actor, LEARNER)).toBe(false);
    expect(await linkStatus()).toBe("ACCEPTED");

    sync.resetTeacherScopeSyncTtl();
    stubRoster({ not: "an array" });
    expect(await scope.teacherCanAccessLearner(db, actor, LEARNER)).toBe(false);
    expect(await linkStatus()).toBe("ACCEPTED");
  });

  it("no verifiable credential to consult family-svc with → deny (never a roster read on someone else's behalf, never the stale row)", async () => {
    process.env[ENV_KEY] = FAMILY;
    await warmMirror(LEARNER);
    const fetchSpy = stubRoster([rosterItem(LEARNER)]);
    const cookie = currentCookie;
    currentCookie = undefined; // no session cookie, no Bearer header (mocked headers() → null)
    try {
      expect(await sync.revalidateTeacherLinks(db, actor)).toBe("failed");
      sync.resetTeacherScopeSyncTtl();
      expect(await scope.assertCanReadLearner(db, actor, LEARNER)).toBe(false);
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(await linkStatus()).toBe("ACCEPTED");
    } finally {
      currentCookie = cookie;
    }
  });

  it("self-contained topology (FAMILY_SVC_URL unset): the local ACCEPTED link is authoritative and nothing is fetched", async () => {
    delete process.env[ENV_KEY];
    await warmMirror(LEARNER);
    const fetchSpy = stubRoster([]);
    expect(await sync.revalidateTeacherLinks(db, actor)).toBe("skipped");
    expect(await scope.assertCanReadLearner(db, actor, LEARNER)).toBe(true);
    expect(await scope.teacherCanAccessLearner(db, actor, LEARNER)).toBe(true);
    expect((await scope.readableLearnerIds(db, actor))?.has(LEARNER)).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("the boolean wrapper keeps its contract: true only for a real sync, false for skipped AND failed", async () => {
    delete process.env[ENV_KEY];
    expect(await sync.syncTeacherLinksFromFamilySvc(db, actor)).toBe(false);
    process.env[ENV_KEY] = FAMILY;
    stubRoster({}, 500);
    expect(await sync.syncTeacherLinksFromFamilySvc(db, actor)).toBe(false);
    sync.resetTeacherScopeSyncTtl();
    stubRoster([rosterItem(LEARNER)]);
    expect(await sync.syncTeacherLinksFromFamilySvc(db, actor)).toBe(true);
  });
});

describe("B. the mounted web reads a revoked teacher would deep-link to", () => {
  const brainSummary = async () => {
    const { GET } = await import("../../app/api/team/learners/[learnerId]/brain-summary/route");
    const res = await GET(new Request(`http://localhost/api/team/learners/${LEARNER}/brain-summary`), {
      params: Promise.resolve({ learnerId: LEARNER }),
    });
    return { res, text: await res.text() };
  };
  const livingIep = async () => {
    const { GET } = await import("../../app/api/iep/[learnerId]/route");
    const res = await GET(new Request(`http://localhost/api/iep/${LEARNER}`), { params: Promise.resolve({ learnerId: LEARNER }) });
    return { res, text: await res.text() };
  };
  const LEARNER_STRINGS = ["Ada", "Revalidate", "Extended time", "Visual schedule", "seeking", "plaafp", "goals", "accommodations"];

  it("GET /api/team/learners/:id/brain-summary and GET /api/iep/:id: revoked in family-svc → denied through the stale mirror, no learner field, no audit row", async () => {
    process.env[ENV_KEY] = FAMILY;
    await warmMirror(LEARNER);
    const fetchSpy = stubRoster([]);
    const viewsBefore = { brain: await auditCount("view_team_brain_summary"), iep: await auditCount("view_iep") };

    const brain = await brainSummary();
    expect(brain.res.status).toBe(403);
    const brainBody = JSON.parse(brain.text) as { status: string; error?: { code: string } };
    expect(brainBody.status).toBe("error");
    expect(brainBody.error?.code).toBe("FORBIDDEN");
    for (const str of LEARNER_STRINGS) expect(brain.text).not.toContain(str);

    const iep = await livingIep();
    expect(iep.res.status).toBe(200);
    expect(JSON.parse(iep.text)).toEqual({ status: "success", data: null }); // the route's existing denial shape
    for (const str of LEARNER_STRINGS) expect(iep.text).not.toContain(str);

    expect(fetchSpy).toHaveBeenCalledTimes(1); // one roster read for both routes (TTL)
    expect(await linkStatus()).toBe("REVOKED");
    expect(await auditCount("view_team_brain_summary")).toBe(viewsBefore.brain);
    expect(await auditCount("view_iep")).toBe(viewsBefore.iep);
  });

  it("the same routes with family-svc unreachable: denied (fail closed), the ACCEPTED mirror row is left untouched", async () => {
    process.env[ENV_KEY] = FAMILY;
    await warmMirror(LEARNER);
    stubRoster({ error: "upstream down" }, 502);
    expect((await brainSummary()).res.status).toBe(403);
    expect(JSON.parse((await livingIep()).text)).toEqual({ status: "success", data: null });
    expect(await linkStatus()).toBe("ACCEPTED");
  });

  it("the positive stays usable: once the canonical roster lists the learner again, both routes serve the record and audit the read", async () => {
    process.env[ENV_KEY] = FAMILY;
    await warmMirror(LEARNER);
    stubRoster([rosterItem(LEARNER)]);
    const viewsBefore = { brain: await auditCount("view_team_brain_summary"), iep: await auditCount("view_iep") };

    const brain = await brainSummary();
    expect(brain.res.status).toBe(200);
    const brainBody = JSON.parse(brain.text) as { status: string; data: { learnerId: string; role: string; supports: unknown[] } | null };
    expect(brainBody.data?.learnerId).toBe(LEARNER);
    expect(brainBody.data?.role).toBe("teacher");

    const iep = await livingIep();
    expect(iep.res.status).toBe(200);
    const iepBody = JSON.parse(iep.text) as { status: string; data: { learnerId?: string } | null };
    expect(iepBody.data).not.toBeNull();

    expect(await auditCount("view_team_brain_summary")).toBe(viewsBefore.brain + 1);
    expect(await auditCount("view_iep")).toBe(viewsBefore.iep + 1);
  });
});
