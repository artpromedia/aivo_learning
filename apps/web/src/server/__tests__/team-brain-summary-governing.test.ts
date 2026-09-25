/**
 * Four-area Discovery contract §7 / critic N-A — the care-team brain summary
 * (`GET /api/team/learners/:id/brain-summary`) serves the GOVERNING Brain
 * Clone: the newest teach-ready (approved | amended) row, chosen
 * deterministically. It used to select `brain_states` by tenant + learner
 * with `.limit(1)` and no ORDER BY / approval filter, so with several rows a
 * page could show a stale or in-review clone beside the governing care-team
 * placement summary.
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
  await db.insert(s.learners).values([
    { id: LEARNER, tenantId: T, firstName: "Ada", lastName: "Governing", grade: "Grade 7" },
    { id: IN_REVIEW_ONLY, tenantId: T, firstName: "Ben", lastName: "Governing", grade: "Grade 7" },
  ]);
  const sync = await import("../services/family/teacher-scope-sync");
  await sync.applyTeacherRoster(
    db,
    actor,
    [LEARNER, IN_REVIEW_ONLY].map((learnerId) => ({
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
    { tenantId: T, learnerId: LEARNER, version: 2, approvalStatus: "amended", accommodations: ["Governing v2 support"], updatedAt: new Date(t0 + 1_000) },
    { tenantId: T, learnerId: LEARNER, version: 3, approvalStatus: "pending_parent_review", accommodations: ["In-review v3 support"], updatedAt: new Date(t0 + 2_000) },
    { tenantId: T, learnerId: IN_REVIEW_ONLY, version: 1, approvalStatus: "pending_parent_review", accommodations: ["Unapproved support"] },
  ]);

  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: TEACHER, role: "teacher", tenantId: T, accessToken: "na-governing-teacher-token" });
}, 120_000);

afterAll(() => {
  if (originalFamily === undefined) delete process.env.FAMILY_SVC_URL;
  else process.env.FAMILY_SVC_URL = originalFamily;
});

describe("team brain summary serves the governing Brain Clone", () => {
  it("picks the newest approved/amended row — never the stale v1 nor the in-review v3", async () => {
    const { res, body } = await brainSummary(LEARNER);
    expect(res.status).toBe(200);
    expect(body.data?.learnerId).toBe(LEARNER);
    expect(body.data?.revision).toBe(2);
    expect(body.data?.status).toBe("amended");
    const supports = JSON.stringify(body.data?.supports ?? []);
    expect(supports).toContain("Governing v2 support");
    expect(supports).not.toContain("Stale v1 support");
    expect(supports).not.toContain("In-review v3 support");
  });

  it("is deterministic: repeated reads name the same revision", async () => {
    const revisions = new Set<number>();
    for (let i = 0; i < 5; i += 1) revisions.add((await brainSummary(LEARNER)).body.data?.revision);
    expect([...revisions]).toEqual([2]);
  });

  it("a learner whose only clone is in review has no governing summary (honest empty, never the unapproved clone)", async () => {
    const { res, body } = await brainSummary(IN_REVIEW_ONLY);
    expect(res.status).toBe(200);
    expect(body).toEqual({ status: "success", data: null });
  });
});
