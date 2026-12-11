/**
 * The canonical authoring path, end to end on real Postgres (skips cleanly
 * when `AIVO_TEST_DATABASE_URL` is unset): resume → save → support sections
 * → submit → reopen → import. Every step is checked by reading the record
 * back, not by trusting the response.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import {
  iepIngestionItems,
  iepIngestions,
  iepSourceDocuments,
  spedAccommodations,
  spedGoals,
  spedIepPlans,
  spedIepVersions,
  spedImplementationResponsibilities,
  spedLifecycleTransitions,
  spedPresentLevels,
} from "@aivo/db";
import { seedIdentity, setupTestStack, type SeededIdentity, type TestStack } from "./helpers.js";
import { auth, learnerScopeOf } from "./activation-fixture.js";

let stack: TestStack | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

beforeAll(async () => {
  stack = await setupTestStack();
}, 120_000);

const resume = (s: TestStack, identity: SeededIdentity, token = identity.caseManager.token) =>
  s.app.inject({ method: "POST", url: `/api/iep/learners/${identity.learnerId}/draft`, headers: auth(token), payload: {} });
const save = (s: TestStack, identity: SeededIdentity, versionId: string, payload: Record<string, unknown>) =>
  s.app.inject({ method: "PATCH", url: `/api/iep/versions/${versionId}/draft`, headers: auth(identity.caseManager.token), payload });
const post = (s: TestStack, identity: SeededIdentity, url: string, payload: Record<string, unknown>) =>
  s.app.inject({ method: "POST", url, headers: auth(identity.caseManager.token), payload });
const storedHash = async (s: TestStack, versionId: string) => (await s.db.select({ h: spedIepVersions.contentHash }).from(spedIepVersions).where(eq(spedIepVersions.id, versionId)))[0]!.h;
const lifecycle = async (s: TestStack, planId: string) => (await s.db.select({ l: spedIepPlans.lifecycleState }).from(spedIepPlans).where(eq(spedIepPlans.id, planId)))[0]!.l;

const GOAL = (id: string) => ({ id, statement: "Read grade-level passages at 90 words correct per minute.", domain: "reading", baselineStatement: "40 wcpm.", targetStatement: "90 wcpm." });
const LEVEL = (id: string) => ({ id, area: "reading", narrative: "Reads connected text at a third-grade level." });

async function opened(s: TestStack) {
  const identity = await seedIdentity(s.db, { app: s.app });
  const res = await resume(s, identity);
  expect(res.statusCode, res.body).toBe(201);
  return { identity, planId: res.json().plan.id as string, versionId: res.json().version.id as string, hash: res.json().contentHash as string };
}

describe("canonical draft authoring", () => {
  it("resume opens the learner's draft once — the plan reaches `draft` through the legal chain — and returns the same draft afterwards; only the case manager may", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const identity = await seedIdentity(s.db, { app: s.app });
    expect(await lifecycle(s, identity.planId!)).toBe("evidence_collecting");
    expect((await resume(s, identity, identity.teacher.token)).statusCode).toBe(403);

    const first = await resume(s, identity);
    expect(first.statusCode, first.body).toBe(201);
    expect(first.json()).toMatchObject({ plan: { id: identity.planId, lifecycleState: "draft" }, version: { versionNumber: 1, state: "draft", reason: "initial" }, created: true });
    const transitions = await s.db.select({ from: spedLifecycleTransitions.fromState, to: spedLifecycleTransitions.toState }).from(spedLifecycleTransitions).where(eq(spedLifecycleTransitions.planId, identity.planId!));
    expect(transitions.map((t) => `${t.from}>${t.to}`)).toEqual(expect.arrayContaining(["evidence_collecting>ready_for_generation", "ready_for_generation>generating", "generating>draft"]));

    const again = await resume(s, identity);
    expect(again.statusCode).toBe(200);
    expect(again.json()).toMatchObject({ created: false, version: { id: first.json().version.id }, contentHash: first.json().contentHash });
    expect(await s.db.select().from(spedIepVersions).where(eq(spedIepVersions.planId, identity.planId!))).toHaveLength(1);

    const noPlan = await seedIdentity(s.db, { bootstrap: false });
    const missing = await resume(s, noPlan, noPlan.caseManager.token);
    expect([403, 404]).toContain(missing.statusCode);
  }, 120_000);

  it("a save is bound to the content the client read: stale is refused, a retry of a landed save is idempotent, and an id never reaches another version's row", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const d = await opened(s);
    const goalId = crypto.randomUUID();
    const levelId = crypto.randomUUID();
    const accId = crypto.randomUUID();
    const body = { expectedVersion: d.hash, clientRequestId: "save-1", sections: { goals: [GOAL(goalId)], presentLevels: [LEVEL(levelId)], accommodations: [{ id: accId, name: "Extended time", description: "Time and a half.", context: ["instruction"] }] } };

    const saved = await save(s, d.identity, d.versionId, body);
    expect(saved.statusCode, saved.body).toBe(200);
    expect(saved.json()).toMatchObject({ idempotent: false, created: { goals: [goalId], presentLevels: [levelId], accommodations: [accId] } });
    const hash1 = saved.json().contentHash as string;
    expect(hash1).not.toBe(d.hash);
    expect(await storedHash(s, d.versionId)).toBe(hash1);
    const [acc] = await s.db.select().from(spedAccommodations).where(eq(spedAccommodations.id, accId));
    expect(acc).toMatchObject({ versionId: d.versionId, name: "Extended time", contexts: ["instruction"] });

    // The response was lost and the client retries the SAME save with the hash it had: nothing is duplicated.
    const retry = await save(s, d.identity, d.versionId, body);
    expect(retry.statusCode, retry.body).toBe(200);
    expect(retry.json()).toMatchObject({ idempotent: true, contentHash: hash1 });
    expect(await s.db.select().from(spedGoals).where(eq(spedGoals.versionId, d.versionId))).toHaveLength(1);

    // A DIFFERENT change against the old hash is stale.
    const stale = await save(s, d.identity, d.versionId, { expectedVersion: d.hash, sections: { goals: [{ id: goalId, targetStatement: "100 wcpm." }] } });
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toMatchObject({ code: "stale_version", currentVersion: hash1 });
    expect((await s.db.select().from(spedGoals).where(eq(spedGoals.id, goalId)))[0]!.targetStatement).toBe("90 wcpm.");

    // With the current hash it applies; only the named field changes.
    const updated = await save(s, d.identity, d.versionId, { expectedVersion: hash1, sections: { goals: [{ id: goalId, targetStatement: "100 wcpm." }] } });
    expect(updated.statusCode, updated.body).toBe(200);
    const [goal] = await s.db.select().from(spedGoals).where(eq(spedGoals.id, goalId));
    expect(goal).toMatchObject({ targetStatement: "100 wcpm.", baselineStatement: "40 wcpm." });
    const hash2 = updated.json().contentHash as string;

    // Another learner's draft: its goal id is not a handle into this version, and vice versa.
    const other = await opened(s);
    const cross = await save(s, other.identity, other.versionId, { expectedVersion: other.hash, sections: { goals: [{ id: goalId, statement: "Hijacked." }] } });
    expect(cross.statusCode).toBe(400);
    expect(cross.json().issues).toEqual(["goals[0].id:not-on-this-version"]);
    expect((await s.db.select().from(spedGoals).where(eq(spedGoals.id, goalId)))[0]!.statement).toBe(GOAL(goalId).statement);

    // Malformed saves are refused whole.
    const bad = await save(s, d.identity, d.versionId, { expectedVersion: hash2, sections: { nonsense: [{}], goals: [{ statement: "No domain." }, { id: "not-a-uuid" }, { id: goalId, lifecycleState: "active" }] } });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().issues).toEqual(expect.arrayContaining(["unknown-section:nonsense", "goals[1].id:not-a-uuid", "goals[2].lifecycleState:unknown-field"]));
    expect(await storedHash(s, d.versionId)).toBe(hash2);

    // Removing a goal someone was pre-assigned to measure closes that assignment with it.
    await s.db.insert(spedImplementationResponsibilities).values({ ...learnerScopeOf(d.identity), planId: d.planId, versionId: d.versionId, personId: d.identity.teacher.id, staffRole: "general_education_teacher", subjectKind: "goal_measure", subjectId: goalId, subjectSummary: "Weekly probe", state: "pending_ack", assignedBy: d.identity.caseManager.id, assignedAt: new Date() });
    const removed = await save(s, d.identity, d.versionId, { expectedVersion: hash2, remove: { goals: [goalId] } });
    expect(removed.statusCode, removed.body).toBe(200);
    expect(removed.json().responsibilitiesClosed).toBe(1);
    expect(await s.db.select().from(spedGoals).where(eq(spedGoals.id, goalId))).toHaveLength(0);
    const [duty] = await s.db.select().from(spedImplementationResponsibilities).where(and(eq(spedImplementationResponsibilities.versionId, d.versionId), eq(spedImplementationResponsibilities.subjectId, goalId)));
    expect(duty!.state).toBe("superseded");
  }, 120_000);

  it("the support sections are authorable: typed create / update / remove, one transition plan per version, and every write restamps the hash", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const d = await opened(s);
    const cm = auth(d.identity.caseManager.token);

    const created: Record<string, string> = {};
    for (const [path, payload] of [
      ["accommodations", { name: "Preferential seating", description: "Seat near the front.", context: ["environment"], settings: ["general education classroom"] }],
      ["modifications", { name: "Shortened assignments", description: "Fewer items.", curriculumImpact: "Same standards, reduced count." }],
      ["supplementary-aids", { name: "Visual schedule", description: "Daily picture schedule.", kind: "aid" }],
      ["assistive-technology", { device: "Text-to-speech", purpose: "Access to grade-level text.", kind: "software" }],
      ["behavior-supports", { kind: "positive_behavior_support", description: "Check-in / check-out." }],
      ["esy-decisions", { eligible: false, rationale: "No regression evidence over breaks." }],
      ["transportation", { required: false }],
      ["transition-plans", { postsecondaryGoals: [{ area: "education", goal: "Enroll in a two-year program." }], transitionServices: [], transitionAssessments: [] }],
    ] as const) {
      const before = await storedHash(s, d.versionId);
      const res = await s.app.inject({ method: "POST", url: `/api/iep/versions/${d.versionId}/${path}`, headers: cm, payload });
      expect(res.statusCode, `${path}: ${res.body}`).toBe(201);
      created[path] = res.json().id;
      const after = await storedHash(s, d.versionId);
      expect(after, path).not.toBe(before);
      expect(res.headers["x-iep-content-hash"], path).toBe(after);
      const listed = await s.app.inject({ method: "GET", url: `/api/iep/versions/${d.versionId}/${path}`, headers: cm });
      expect(listed.json().map((r: { id: string }) => r.id), path).toEqual([created[path]]);
    }
    const [acc] = await s.db.select().from(spedAccommodations).where(eq(spedAccommodations.id, created.accommodations!));
    expect(acc!.contexts).toEqual(["environment"]);

    // One transition plan / ESY decision / transportation decision per version.
    for (const [path, payload] of [["transition-plans", {}], ["esy-decisions", { eligible: true, rationale: "x" }], ["transportation", { required: true }]] as const) {
      const dup = await s.app.inject({ method: "POST", url: `/api/iep/versions/${d.versionId}/${path}`, headers: cm, payload });
      expect(dup.statusCode, path).toBe(409);
      expect(dup.json()).toMatchObject({ code: "already_exists", id: created[path] });
    }

    // Unknown fields never reach the row; a teacher cannot author.
    // (The request schema strips undeclared properties; a body cannot re-home a row.)
    const smuggled = await s.app.inject({ method: "POST", url: `/api/iep/versions/${d.versionId}/accommodations`, headers: cm, payload: { name: "x", description: "y", versionId: crypto.randomUUID(), learnerId: crypto.randomUUID(), source: "migration" } });
    expect(smuggled.statusCode, smuggled.body).toBe(201);
    expect(smuggled.json()).toMatchObject({ versionId: d.versionId, learnerId: d.identity.learnerId, source: "human_entry" });
    expect((await s.app.inject({ method: "POST", url: `/api/iep/versions/${d.versionId}/accommodations`, headers: auth(d.identity.teacher.token), payload: { name: "x", description: "y" } })).statusCode).toBe(403);

    const patched = await s.app.inject({ method: "PATCH", url: `/api/iep/accommodations/${created.accommodations}`, headers: cm, payload: { description: "Seat near the front, away from the door." } });
    expect(patched.statusCode, patched.body).toBe(200);
    expect(patched.json()).toMatchObject({ description: "Seat near the front, away from the door.", name: "Preferential seating" });

    await s.db.insert(spedImplementationResponsibilities).values({ ...learnerScopeOf(d.identity), planId: d.planId, versionId: d.versionId, personId: d.identity.teacher.id, staffRole: "general_education_teacher", subjectKind: "accommodation", subjectId: created.accommodations!, subjectSummary: "Preferential seating", state: "pending_ack", assignedBy: d.identity.caseManager.id, assignedAt: new Date() });
    const removed = await s.app.inject({ method: "DELETE", url: `/api/iep/accommodations/${created.accommodations}`, headers: cm });
    expect(removed.statusCode, removed.body).toBe(200);
    expect(removed.json()).toMatchObject({ removed: true, responsibilitiesClosed: 1, contentHash: await storedHash(s, d.versionId) });
    expect(await s.db.select().from(spedAccommodations).where(eq(spedAccommodations.id, created.accommodations!))).toHaveLength(0);

    // Once the version is no longer a draft, nothing here writes.
    await s.db.update(spedIepVersions).set({ state: "active" }).where(eq(spedIepVersions.id, d.versionId));
    const frozen = await s.app.inject({ method: "POST", url: `/api/iep/versions/${d.versionId}/modifications`, headers: cm, payload: { name: "n", description: "d", curriculumImpact: "c" } });
    expect(frozen.statusCode).toBe(409);
    expect(frozen.json().code).toBe("version_not_draft");
  }, 120_000);

  it("submit binds the exact content, names what is missing, and is not editable until reopened", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const d = await opened(s);
    const submit = (expectedVersion: string) => post(s, d.identity, `/api/iep/versions/${d.versionId}/submit`, { expectedVersion, clientRequestId: "submit-1" });

    const empty = await submit(d.hash);
    expect(empty.statusCode).toBe(409);
    expect(empty.json()).toMatchObject({ code: "draft_incomplete", issues: ["present-levels:none", "goals:none"] });
    expect(await lifecycle(s, d.planId)).toBe("draft");

    const goalId = crypto.randomUUID();
    const saved = await save(s, d.identity, d.versionId, { expectedVersion: d.hash, sections: { goals: [GOAL(goalId)], presentLevels: [LEVEL(crypto.randomUUID())] } });
    const hash = saved.json().contentHash as string;

    expect((await submit(d.hash)).json()).toMatchObject({ code: "stale_version", currentVersion: hash });
    expect((await s.app.inject({ method: "POST", url: `/api/iep/versions/${d.versionId}/submit`, headers: auth(d.identity.teacher.token), payload: { expectedVersion: hash } })).statusCode).toBe(403);

    const ok = await submit(hash);
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json()).toMatchObject({ lifecycleState: "team_review", contentHash: hash, idempotent: false });
    expect(await lifecycle(s, d.planId)).toBe("team_review");
    expect((await submit(hash)).json()).toMatchObject({ lifecycleState: "team_review", idempotent: true });

    // Under review: the composite save and resume both say so; nothing changes.
    const blocked = await save(s, d.identity, d.versionId, { expectedVersion: hash, sections: { goals: [{ id: goalId, targetStatement: "changed under review" }] } });
    expect(blocked.statusCode).toBe(409);
    expect(blocked.json().code).toBe("draft_under_review");
    expect((await resume(s, d.identity)).json().code).toBe("draft_under_review");
    expect(await storedHash(s, d.versionId)).toBe(hash);

    const reopened = await post(s, d.identity, `/api/iep/versions/${d.versionId}/reopen`, { reason: "Team asked for a clearer baseline." });
    expect(reopened.statusCode, reopened.body).toBe(200);
    expect(reopened.json()).toMatchObject({ lifecycleState: "changes_requested", idempotent: false, contentHash: hash });
    expect((await post(s, d.identity, `/api/iep/versions/${d.versionId}/reopen`, { reason: "again" })).json().idempotent).toBe(true);

    const edited = await save(s, d.identity, d.versionId, { expectedVersion: hash, sections: { goals: [{ id: goalId, baselineStatement: "40 wcpm on three probes in September." }] } });
    expect(edited.statusCode, edited.body).toBe(200);
    // The earlier submission named the earlier content; the new content is submitted as itself.
    expect((await submit(hash)).json().code).toBe("stale_version");
    expect((await submit(edited.json().contentHash)).json()).toMatchObject({ lifecycleState: "team_review", idempotent: false });
  }, 120_000);

  it("keeps a reviewed family upload private until the guardian shares the exact copy for school adoption", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const { identity, versionId, hash } = await opened(s);
    const { tenantId, learnerId, guardian, caseManager } = identity;
    const [doc] = await s.db.insert(iepSourceDocuments).values({ tenantId, learnerId, uploadedBy: guardian.id,
      privateFamily: true, fileName: "family.pdf", mimeType: "application/pdf", sizeBytes: 1, sha256: "c".repeat(64),
      storageKey: `test/${crypto.randomUUID()}`, scanStatus: "clean", extractionStatus: "complete" }).returning();
    const [ingestion] = await s.db.insert(iepIngestions).values({ tenantId, learnerId, sourceDocumentId: doc!.id,
      sourceFileName: "family.pdf", status: "review", createdBy: guardian.id }).returning();
    const [item] = await s.db.insert(iepIngestionItems).values([
      { tenantId, ingestionId: ingestion!.id, kind: "goal", text: "Rejected wording", decision: "pending" },
      { tenantId, ingestionId: ingestion!.id, kind: "goal", text: "Private detail", decision: "rejected" },
    ]).returning();
    const confirm = (token = guardian.token) => s.app.inject({ method: "POST", url: `/api/iep/learners/${learnerId}/family-drafts/import`,
      headers: auth(token), payload: { ingestionId: ingestion!.id } });
    const adopt = () => post(s, identity, "/api/iep/imports", { documentRef: ingestion!.id, versionId });
    expect((await confirm(caseManager.token)).statusCode).toBe(403);
    expect((await confirm()).statusCode).toBe(409);
    await s.db.update(iepIngestionItems).set({ decision: "accepted", decidedBy: guardian.id })
      .where(eq(iepIngestionItems.id, item!.id));
    // A decision already holds the ingestion lock when import begins. The
    // draft must contain the correction, never the earlier accepted wording.
    let queued!: Promise<Awaited<ReturnType<typeof confirm>>>;
    await s.db.transaction(async (tx) => {
      await tx.select({ id: iepIngestions.id }).from(iepIngestions)
        .where(eq(iepIngestions.id, ingestion!.id)).for("update");
      await tx.update(iepIngestionItems).set({ decision: "amended", editedText: "Family-reviewed reading goal", decidedBy: guardian.id })
        .where(eq(iepIngestionItems.id, item!.id));
      queued = Promise.resolve(confirm());
      const deadline = Date.now() + 10_000;
      do {
        const waiting = await tx.execute(sql`
          SELECT 1 FROM pg_catalog.pg_locks
           WHERE NOT granted AND pg_backend_pid() = ANY(pg_blocking_pids(pid))
           LIMIT 1`);
        if (waiting.length) return;
        await new Promise<void>((resolve) => setImmediate(resolve));
      } while (Date.now() < deadline);
      throw new Error("The private import did not wait for the review lock");
    });
    const saved = await queued;
    expect(saved.statusCode, saved.body).toBe(201);
    const draft = saved.json().draft;
    expect(draft).toMatchObject({ body: "Family-reviewed reading goal", visibility: "private_family", sharedRequestId: null });
    expect((await confirm()).json()).toMatchObject({ draft: { id: draft.id }, replayed: true });
    expect((await adopt()).statusCode).toBe(403);
    expect(await storedHash(s, versionId)).toBe(hash);
    const [reviewState] = await s.db.select({ state: iepIngestions.status }).from(iepIngestions).where(eq(iepIngestions.id, ingestion!.id));
    expect(reviewState?.state).toBe("done"); // The existing transient retention job may now purge the raw object.
    await s.db.update(iepSourceDocuments).set({ deletedAt: new Date(), scanStatus: "deleted" }).where(eq(iepSourceDocuments.id, doc!.id));
    expect((await confirm()).json()).toMatchObject({ draft: { id: draft.id }, replayed: true });
    const share = () => s.app.inject({ method: "POST", url: `/api/iep/family-drafts/${draft.id}/share`, headers: auth(guardian.token), payload: { clientRequestId: `share-${draft.id}` } });
    const shared = await share();
    expect(shared.statusCode, shared.body).toBe(201);
    expect((await share()).json()).toMatchObject({ sharedRequestId: shared.json().sharedRequestId, replayed: true });
    const visible = await s.app.inject({ method: "GET", url: `/api/iep/family-requests/${shared.json().sharedRequestId}`, headers: auth(caseManager.token) });
    expect(visible.json()).toMatchObject({ sharedIngestionId: ingestion!.id });
    const adopted = await adopt();
    expect(adopted.statusCode, adopted.body).toBe(200);
    expect(adopted.json().imported).toBe(1);
    expect(adopted.json().reviewItems).toHaveLength(1);
    expect((await adopt()).json().imported).toBe(0);
    await s.db.update(iepIngestionItems).set({ editedText: "Changed after sharing" }).where(eq(iepIngestionItems.id, item!.id));
    expect((await adopt()).statusCode).toBe(403);
  }, 120_000);

  it("a reviewed import is materialized once: accepted items only, nothing while review is pending, duplicates and retries add nothing, and nothing is invented", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const d = await opened(s);
    const existing = await save(s, d.identity, d.versionId, { expectedVersion: d.hash, sections: { goals: [GOAL(crypto.randomUUID())] } });
    const [doc] = await s.db.insert(iepSourceDocuments).values({ tenantId: d.identity.tenantId, learnerId: d.identity.learnerId, fileName: "prior-iep.pdf", mimeType: "application/pdf", sizeBytes: 1024, sha256: "a".repeat(64), storageKey: `test/${crypto.randomUUID()}` } as never).returning({ id: iepSourceDocuments.id });
    const [ing] = await s.db.insert(iepIngestions).values({ tenantId: d.identity.tenantId, learnerId: d.identity.learnerId, sourceDocumentId: doc!.id, sourceFileName: "prior-iep.pdf", status: "review" }).returning({ id: iepIngestions.id });
    const item = (kind: string, text: string, decision: string, editedText = "") => ({ tenantId: d.identity.tenantId, ingestionId: ing!.id, kind, text, decision, editedText });
    const rows = await s.db
      .insert(iepIngestionItems)
      .values([
        item("goal", "Write a five-sentence paragraph with a topic sentence.", "accepted"),
        item("goal", "  READ grade-level passages at 90 words correct per minute. ", "accepted"), // duplicate of the existing goal
        item("present_level", "Decodes CVC words.", "amended", "Decodes CVC and CVCe words accurately."),
        item("accommodation", "Small-group testing.", "accepted"),
        item("service", "Speech therapy 2x weekly 30 min.", "accepted"),
        item("goal", "Rejected goal text.", "rejected"),
        item("present_level", "Still being reviewed.", "pending"),
      ])
      .returning({ id: iepIngestionItems.id, text: iepIngestionItems.text });
    const importIt = () => post(s, d.identity, "/api/iep/imports", { documentRef: ing!.id, versionId: d.versionId, clientRequestId: "import-1" });

    const pending = await importIt();
    expect(pending.statusCode).toBe(409);
    expect(pending.json()).toMatchObject({ code: "review_incomplete", state: "review", importId: ing!.id });
    expect(pending.json().reviewItems).toHaveLength(7);
    expect(await storedHash(s, d.versionId)).toBe(existing.json().contentHash);

    await s.db.update(iepIngestionItems).set({ decision: "rejected" }).where(eq(iepIngestionItems.id, rows[6]!.id));
    const done = await importIt();
    expect(done.statusCode, done.body).toBe(200);
    expect(done.json()).toMatchObject({ importId: ing!.id, state: "materialized", imported: 3, idempotent: false });
    expect(done.json().reviewItems.map((r: { outcome: string }) => r.outcome)).toEqual(["imported", "duplicate", "imported", "imported", "needs_structured_entry", "not_imported", "not_imported"]);
    expect(await storedHash(s, d.versionId)).toBe(done.json().contentHash);

    const goals = await s.db.select().from(spedGoals).where(eq(spedGoals.versionId, d.versionId));
    expect(goals).toHaveLength(2);
    const imported = goals.find((g) => g.sourceId === rows[0]!.id)!;
    // The source stated neither a baseline nor a target: they are empty, not made up.
    expect(imported).toMatchObject({ statement: rows[0]!.text, baselineStatement: "", targetStatement: "", domain: "", sourceSystem: "iep_ingestion", sourceTable: "iep_ingestion_items" });
    const [level] = await s.db.select().from(spedPresentLevels).where(eq(spedPresentLevels.versionId, d.versionId));
    expect(level!.narrative).toBe("Decodes CVC and CVCe words accurately.");

    // A retry, or importing the same reviewed document again, adds nothing.
    const again = await importIt();
    expect(again.json()).toMatchObject({ imported: 0, idempotent: true, contentHash: done.json().contentHash });
    expect(again.json().reviewItems.map((r: { outcome: string }) => r.outcome).slice(0, 4)).toEqual(["already_imported", "duplicate", "already_imported", "already_imported"]);
    expect(await s.db.select().from(spedGoals).where(eq(spedGoals.versionId, d.versionId))).toHaveLength(2);

    // Submit names the gaps the import left for a person to fill.
    const submit = await post(s, d.identity, `/api/iep/versions/${d.versionId}/submit`, { expectedVersion: done.json().contentHash });
    expect(submit.statusCode).toBe(409);
    expect(submit.json().issues).toEqual(expect.arrayContaining([`goal:${imported.id}:domain-missing`, `goal:${imported.id}:baseline-missing`, `goal:${imported.id}:target-missing`]));

    // Another learner's import is not found from this draft.
    const other = await opened(s);
    expect((await post(s, other.identity, "/api/iep/imports", { documentRef: ing!.id, versionId: other.versionId })).statusCode).toBe(404);
  }, 120_000);
});
