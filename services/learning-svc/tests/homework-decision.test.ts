import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { bootHarness, call, seedFamily, type Harness } from "./helpers/k12-7-harness.js";

const skip = dbSuiteSkip();
let h: Harness;
before(async () => { if (!skip) h = await bootHarness(); });
after(async () => { await h?.close(); });

async function fixture() {
  const family = await seedFamily(h, { grade: "4" });
  const { homeworkIntakes, homeworkAssignments } = h.dbm;
  const { tenantId, learnerId } = family;
  const base = { learnerId, subject: "science", homeworkMode: "STANDARD", status: "READY", currentVersion: 2 };
  const [assignment, other] = await h.db.insert(homeworkAssignments).values([base, base]).returning();
  const [row] = await h.db.insert(homeworkIntakes).values({
    tenantId, learnerId, detectedSubject: "Science", tutorSlug: "spark",
    taskText: "What do roots do?", objectiveGuess: { subject: "Science", tutorSlug: "spark" },
    status: "pending", assignmentId: assignment.id, assignmentVersion: 2,
  }).returning();
  const action = (name: string, body = {}) =>
    call(h, family.parentToken, "POST", "/api/learning/lesson-shell/homework/intake/" + row.id + "/" + name, body);
  const change = (data: object) => h.db.update(homeworkAssignments).set(data).where(h.orm.eq(homeworkAssignments.id, assignment.id));
  const read = async () => (await h.db.select().from(homeworkIntakes).where(h.orm.eq(homeworkIntakes.id, row.id)))[0];
  return { action, change, read, row, other };
}

for (const [change, code] of [
  [{ currentVersion: 3 }, "stale_version"], [{ status: "CANCELLED" }, "assignment_withdrawn"],
  [{ status: "FAILED" }, "assignment_withdrawn"],
] as const) {
  test("confirm by intake ID rechecks " + JSON.stringify(change), { skip }, async () => {
    const { change: update, action, read } = await fixture();
    await update(change);
    const result = await action("confirm", { objective: null });
    assert.equal(result.status, 409);
    assert.equal(result.body.code, code);
    assert.equal((await read()).status, "pending");
  });
}
test("confirmation cannot swap a linked page for a different assignment of the same learner", { skip }, async () => {
  const { action, other, read, row } = await fixture();
  const result = await action("confirm", { assignmentId: other.id, version: 2 });
  assert.equal(result.status, 409);
  assert.equal((await read()).assignmentId, row.assignmentId);
});

test("a later rejection cannot undo the confirmed question or clear its subject", { skip }, async () => {
  const { action, read } = await fixture();
  const confirmed = await action("confirm");
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.tutorSlug, "spark");
  assert.equal(confirmed.body.objective.objectiveText, "What do roots do?");
  const saved = await read();
  assert.equal((await action("reject")).status, 409);
  assert.equal((await action("confirm")).status, 409);
  assert.deepEqual(await read(), saved);
});

test("a confirmation and a rejection can only record one decision", { skip }, async () => {
  const { action, read } = await fixture();
  const [yes, no] = await Promise.all([action("confirm"), action("reject")]);
  assert.deepEqual([yes.status, no.status].sort(), [200, 409]);
  assert.equal((await read()).status, yes.status === 200 ? "confirmed" : "rejected");
});

for (const kind of ["confirm", "reject"]) {
  test(kind + " cannot change an intake from a previous tenant", { skip }, async () => {
    const { action, read, row } = await fixture();
    const { homeworkIntakes } = h.dbm;
    await h.db.update(homeworkIntakes).set({ tenantId: randomUUID() }).where(h.orm.eq(homeworkIntakes.id, row.id));
    assert.equal((await action(kind)).status, 404);
    assert.equal((await read()).status, "pending");
  });
}
