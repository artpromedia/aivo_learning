/**
 * A03 / B4 / J1(a) — the concept entry check for plant and animal cells
 * against real Postgres (same harness as entry-check.integration.test.ts).
 *
 *   - registry: a domain-wide science request is still honestly unavailable;
 *     the cells CONCEPT check is offered, scoped by concept_id;
 *   - the draft item bank is refused under the production content policy
 *     (fail closed) and served where drafts are allowed;
 *   - the projection never carries a key; every item offers "I'm not sure yet";
 *   - "not sure" is a valid, recorded response — never a miss — and an
 *     unknown option is a 400;
 *   - complete writes provisional evidence per construct (counts only); the
 *     versioned evidence rule turns it into met / gap / unknown;
 *   - a music check and a cells check can be open at once (concept-scoped
 *     open-session rule).
 *
 * Synthetic learners only. Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { scienceCellsConstructState, SCIENCE_CELLS_ITEMS_PER_CONSTRUCT } from "../src/services/entry-check/science-cells.js";
import {
  acquireContentReviewReadLock,
  type ContentReviewLockHandle,
} from "./helpers/content-review-lock.js";

const SKIP = dbSuiteSkip();
const CONCEPT = "science.cells.plant-animal";

let app: any;
let db: any;
let closeDb: any;
let reviewLock: ContentReviewLockHandle | undefined;

async function boot() {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
}

async function seedFamily() {
  const { tenants, users, learners, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `ecs-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "Synthetic Parent", email: `ecs-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "Synthetic Learner", email: `ecs-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Synthetic Learner", gradeLevel: "7" } as any).returning();
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  return { tenantId: t.id, learnerId: learner.id, token: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }) };
}

async function call(fam: any, method: string, path: string, body?: any) {
  const res = await app.inject({ method, url: path, headers: { authorization: `Bearer ${fam.token}` }, payload: body });
  return { status: res.statusCode, body: res.json() };
}

const base = (fam: any) => `/api/learning/learners/${fam.learnerId}/entry-check`;

before(async () => {
  if (SKIP) return;
  reviewLock = await acquireContentReviewReadLock();
  await boot();
});
after(async () => {
  if (SKIP) return;
  try {
    await app?.close?.();
    if (db && closeDb) await closeDb(db);
  } finally {
    await reviewLock?.release();
  }
});

test("science: domain-wide is unavailable; the cells concept check is offered and concept-scoped", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const domainWide = await call(fam, "POST", base(fam), { domain: "science" });
  assert.equal(domainWide.body.status, "unavailable");

  const offered = await call(fam, "POST", base(fam), { domain: "science", conceptId: CONCEPT });
  assert.equal(offered.status, 201);
  assert.equal(offered.body.session.policyVersion, "EC-SCI-CELLS@v1");
  assert.equal(offered.body.session.conceptId, CONCEPT);
  assert.equal(offered.body.session.bound, 6);

  // A music check can be open at the same time — the open rule is per concept.
  const music = await call(fam, "POST", base(fam), { domain: "music" });
  assert.equal(music.status, 201);
  assert.notEqual(music.body.session.id, offered.body.session.id);

  const again = await call(fam, "POST", base(fam), { domain: "science", conceptId: CONCEPT });
  assert.equal(again.body.session.id, offered.body.session.id);
});

test("the draft item bank fails closed under the production content policy", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const prior = process.env.AIVO_DRAFT_CONCEPT_CONTENT;
  process.env.AIVO_DRAFT_CONCEPT_CONTENT = "deny";
  try {
    const denied = await call(fam, "POST", base(fam), { domain: "science", conceptId: CONCEPT });
    assert.equal(denied.body.status, "unavailable");
    assert.equal(denied.body.reason, "content_pending_review");
    process.env.AIVO_DRAFT_CONCEPT_CONTENT = "typo";
    const invalid = await call(fam, "POST", base(fam), { domain: "science", conceptId: CONCEPT });
    assert.equal(invalid.body.status, "unavailable", "an invalid policy value never serves draft items");
  } finally {
    if (prior === undefined) delete process.env.AIVO_DRAFT_CONCEPT_CONTENT;
    else process.env.AIVO_DRAFT_CONCEPT_CONTENT = prior;
  }
});

test("projection carries no key; 'not sure' is recorded, never a miss; evidence maps to met/gap/unknown", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const open = await call(fam, "POST", base(fam), { domain: "science", conceptId: CONCEPT });
  const sid = open.body.session.id;
  const active = await call(fam, "PATCH", `${base(fam)}/${sid}/access-check`, { audio: "ok" });
  const first = active.body.currentTask;
  assert.equal(first.kind, "concept_choice");
  assert.equal(first.modality, "read_aloud");
  assert.ok(first.options.some((o: any) => o.id === "unsure"), "every item offers I'm not sure yet");
  assert.doesNotMatch(JSON.stringify(active.body), /"key"|"correct"/);

  // sc1 (cells): correct · sc2 (function): "not sure" · sc3 (boundary): wrong
  // sc4 (cells): correct · sc5 (function): correct · sc6 (boundary): correct
  const answers: Array<[string, string]> = [["sc1", "a"], ["sc2", "unsure"], ["sc3", "b"], ["sc4", "a"], ["sc5", "a"], ["sc6", "a"]];
  for (const [taskId, choiceId] of answers) {
    const r = await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId, choiceId });
    assert.equal(r.status, 201, `${taskId} recorded`);
    assert.equal(r.body.attempt.result, "valid");
  }
  const bad = await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "sc1", choiceId: "zzz" });
  assert.equal(bad.status, 400);

  const done = await call(fam, "POST", `${base(fam)}/${sid}/complete`, {});
  assert.equal(done.status, 200);
  const byConstruct = Object.fromEntries(done.body.evidence.map((e: any) => [e.constructId, e]));
  assert.equal(byConstruct.living_things_made_of_cells.evidenceClass, "provisional");
  const state = (c: string) =>
    scienceCellsConstructState({
      validCount: byConstruct[c].validCount,
      correctCount: byConstruct[c].correctCount,
      itemsPerConstruct: SCIENCE_CELLS_ITEMS_PER_CONSTRUCT,
    });
  assert.equal(state("living_things_made_of_cells"), "met");
  assert.equal(state("part_has_function"), "gap", "'not sure' means teach it — not a measured miss");
  assert.equal(state("boundary_idea"), "gap");
});

test("skip keeps every construct unknown — never claimed as measured", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const open = await call(fam, "POST", base(fam), { domain: "science", conceptId: CONCEPT });
  const sid = open.body.session.id;
  await call(fam, "POST", `${base(fam)}/${sid}/skip`, {});
  const done = await call(fam, "POST", `${base(fam)}/${sid}/complete`, {});
  assert.equal(done.body.session.status, "skipped");
  for (const e of done.body.evidence) {
    assert.equal(e.evidenceClass, "not_assessed");
    assert.equal(scienceCellsConstructState({ validCount: e.validCount, correctCount: e.correctCount, itemsPerConstruct: 2 }), "unknown");
  }
});
