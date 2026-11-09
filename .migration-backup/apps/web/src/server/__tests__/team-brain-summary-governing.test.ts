/**
 * Four-area Discovery contract §7 / critic N-A — the care-team brain summary
 * (`GET /api/team/learners/:id/brain-summary`) serves the GOVERNING Brain
 * Clone, decided on the SAME row the lesson-shell teach gate decides on
 * (services/brain/governing.ts): the newest clone, chosen deterministically,
 * governing only when it is teach-ready (approved | amended). When the newest
 * clone is back in review nothing governs, and the summary says so as a typed
 * "review_required" state with none of the unapproved clone's content. It
 * used to select `brain_states` by tenant + learner with `.limit(1)` and no
 * ORDER BY / approval filter, so a page could show a stale or in-review clone
 * beside the governing care-team placement summary.
 *
 * Driven through the real route handler with a signed teacher session on the
 * self-contained topology (FAMILY_SVC_URL unset → the local ACCEPTED teacher
 * link is authoritative), on an isolated PGlite database.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

import type { Db } from "../db/client";
import type { Actor } from "../core/rbac";

const TEACHER = "ppl-na-governing-teacher";
const LEARNER = "lrn-na-governing-l1";
const IN_REVIEW_ONLY = "lrn-na-governing-l2";
const REVIEWED = "lrn-na-governing-l3";
const TIED = "lrn-na-governing-l4";
const NO_CLONE = "lrn-na-governing-l5";
const DECLINED = "lrn-na-governing-l6";
const ALL = [LEARNER, IN_REVIEW_ONLY, REVIEWED, TIED, NO_CLONE, DECLINED];
const originalFamily = process.env.FAMILY_SVC_URL;

let T: string;
let db: Db;
let actor: Actor;
let s: typeof import("../db/schema");

async function brainSummary(learnerId: string) {
  const { GET } = await import("../../app/api/team/learners/[learnerId]/brain-summary/route");
  const res = await GET(new Request(`http://localhost/api/team/learners/${learnerId}/brain-summary`), {
    params: Promise.resolve({ learnerId }),
  });
  return { res, body: JSON.parse(await res.text()) as { status: string; data: any } };
}

beforeAll(async () => {
  delete process.env.FAMILY_SVC_URL;
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-na-governing-brain-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const client = await import("../db/client");
  const rbac = await import("../core/rbac");
  T = rbac.DEFAULT_TENANT_ID;
  db = await client.getDb();
  s = await import("../db/schema");
  actor = { id: TEACHER, role: "teacher", tenantId: T };

  await db.insert(s.people).values({ id: TEACHER, tenantId: T, name: "Ms. Governing", email: "governing@example.com", role: "teacher" });
  await db.insert(s.learners).values(
    ALL.map((id, i) => ({ id, tenantId: T, firstName: ["Ada", "Ben", "Cy", "Di", "Ed", "Flo"][i], lastName: "Governing", grade: "Grade 7" })),
  );
  const sync = await import("../services/family/teacher-scope-sync");
  await sync.applyTeacherRoster(
    db,
    actor,
    ALL.map((learnerId) => ({
      learnerId,
      learnerName: "Governing Learner",
      gradeLevel: "7",
      source: "parent_invite" as const,
      classroomId: null,
    })),
  );

  // Inserted oldest-first so an un-ordered read returns the stale v1 row.
  const t0 = Date.parse("2026-09-01T00:00:00.000Z");
  await db.insert(s.brainStates).values([
    { tenantId: T, learnerId: LEARNER, version: 1, approvalStatus: "approved", accommodations: ["Stale v1 support"], updatedAt: new Date(t0) },
    { tenantId: T, learnerId: LEARNER, version: 2, approvalStatus: "amended", accommodations: ["Older v2 support"], updatedAt: new Date(t0 + 1_000) },
    { tenantId: T, learnerId: LEARNER, version: 3, approvalStatus: "pending_parent_review", accommodations: ["In-review v3 support"], updatedAt: new Date(t0 + 2_000) },
    { tenantId: T, learnerId: IN_REVIEW_ONLY, version: 1, approvalStatus: "pending_parent_review", accommodations: ["Unapproved support"] },
    { tenantId: T, learnerId: REVIEWED, version: 1, approvalStatus: "approved", accommodations: ["Stale v1 support"], updatedAt: new Date(t0) },
    { tenantId: T, learnerId: REVIEWED, version: 2, approvalStatus: "amended", accommodations: ["Governing v2 support"], updatedAt: new Date(t0 + 1_000) },
    // Two rows tied on version AND updatedAt: the id breaks the tie.
    { id: "brain-na-tie-a", tenantId: T, learnerId: TIED, version: 1, approvalStatus: "approved", accommodations: ["Tie A support"], updatedAt: new Date(t0) },
    { id: "brain-na-tie-b", tenantId: T, learnerId: TIED, version: 1, approvalStatus: "approved", accommodations: ["Tie B support"], updatedAt: new Date(t0) },
    // The family DECLINED the newest clone: nothing governs, and nothing is
    // waiting for their review either.
    { tenantId: T, learnerId: DECLINED, version: 1, approvalStatus: "approved", accommodations: ["Stale v1 support"], updatedAt: new Date(t0) },
    { tenantId: T, learnerId: DECLINED, version: 2, approvalStatus: "declined", accommodations: ["Declined v2 support"], updatedAt: new Date(t0 + 1_000) },
  ]);

  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: TEACHER, role: "teacher", tenantId: T, accessToken: "na-governing-teacher-token" });
}, 120_000);

afterAll(() => {
  if (originalFamily === undefined) delete process.env.FAMILY_SVC_URL;
  else process.env.FAMILY_SVC_URL = originalFamily;
});

/** The typed not-governing state: no revision, no content from any clone. */
function expectInReview(data: any, learnerId: string, reviewState = "awaiting_family_review") {
  expect(data).toMatchObject({ learnerId, role: "teacher", status: "review_required", reviewState, strengths: [], supports: [], focus: [] });
  expect(data.revision).toBeUndefined();
  expect(data.approvedAt).toBeUndefined();
  expect(data.stats).toBeUndefined();
}

describe("team brain summary serves the governing Brain Clone", () => {
  it("serves the newest clone when it is teach-ready — never a stale older row", async () => {
    const { res, body } = await brainSummary(REVIEWED);
    expect(res.status).toBe(200);
    expect(body.data?.learnerId).toBe(REVIEWED);
    expect(body.data?.revision).toBe(2);
    expect(body.data?.status).toBe("amended");
    const supports = JSON.stringify(body.data?.supports ?? []);
    expect(supports).toContain("Governing v2 support");
    expect(supports).not.toContain("Stale v1 support");
  });

  it("agrees with the teach gate: a newer clone in review means nothing governs — no older approved clone in its place", async () => {
    const { latestBrainState } = await import("../services/lesson-shell/store");
    // The gate decides on v3 (pending) and refuses to teach…
    const gateRow = await latestBrainState(db, T, LEARNER);
    expect(gateRow?.version).toBe(3);
    expect(gateRow?.approvalStatus).toBe("pending_parent_review");
    // …so the summary shows no clone's content: not v3's, and not the v2 the
    // gate would never teach from.
    const { res, body } = await brainSummary(LEARNER);
    expect(res.status).toBe(200);
    expectInReview(body.data, LEARNER);
    const wire = JSON.stringify(body.data);
    for (const text of ["In-review v3 support", "Older v2 support", "Stale v1 support"]) expect(wire).not.toContain(text);
  });

  it("a learner whose only clone is in review gets the typed in-review state, never the unapproved clone", async () => {
    const { res, body } = await brainSummary(IN_REVIEW_ONLY);
    expect(res.status).toBe(200);
    expectInReview(body.data, IN_REVIEW_ONLY);
    expect(JSON.stringify(body.data)).not.toContain("Unapproved support");
  });

  it("a declined newest clone is not in use — typed as such, never 'awaiting the family' and never an older clone", async () => {
    const { latestBrainState } = await import("../services/lesson-shell/store");
    expect((await latestBrainState(db, T, DECLINED))?.approvalStatus).toBe("declined");
    const { res, body } = await brainSummary(DECLINED);
    expect(res.status).toBe(200);
    expectInReview(body.data, DECLINED, "not_in_use");
    const wire = JSON.stringify(body.data);
    for (const text of ["Declined v2 support", "Stale v1 support"]) expect(wire).not.toContain(text);
  });

  it("is deterministic and matches the gate's row, ties included", async () => {
    const { latestBrainState } = await import("../services/lesson-shell/store");
    for (const learnerId of [REVIEWED, TIED]) {
      const gateRow = await latestBrainState(db, T, learnerId);
      const seen = new Set<string>();
      for (let i = 0; i < 5; i += 1) seen.add(JSON.stringify((await brainSummary(learnerId)).body.data?.supports));
      expect(seen.size).toBe(1);
      expect([...seen][0]).toContain(String((gateRow?.accommodations as string[])[0]));
    }
    // Version and updatedAt tie: the id breaks it (descending) — the same row every time.
    expect(JSON.stringify((await brainSummary(TIED)).body.data?.supports)).toContain("Tie B support");
  });

  it("no clone built yet stays the honest empty", async () => {
    const { res, body } = await brainSummary(NO_CLONE);
    expect(res.status).toBe(200);
    expect(body).toEqual({ status: "success", data: null });
  });
});
