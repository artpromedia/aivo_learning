/**
 * BH-09 governance in the domain item bank: a SENSITIVE health-literacy item
 * (VIG-LIT@v1, `sensitivity` other than "general") must name the
 * district-policy topic the serving resolver gates it on (`policyTopic`,
 * one of the six sensitive topics) — in the learner-visible payload the
 * step carries after hydration and, when the server-only answer key carries
 * a payload, there too, and the two must agree. Refused through the
 * existing issues mechanism (400 `{ error, issues }`) at create, submit AND
 * approve, so a card the resolver could only ever withhold (`topic_unknown`)
 * never reaches review or approval. A general card needs no topic.
 *
 * Real routes on real Postgres (DB-gated like every learning-svc suite).
 * Nothing here touches the release flag.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();
let app: any, db: any, closeDb: any, dbmod: any, orm: any;
const realFetch = globalThis.fetch;
const insertedItemIds: string[] = [];

const sensitiveLit = (policyTopic?: string) => ({
  topic: "Restricted health topic",
  sensitivity: "sensitive",
  ...(policyTopic ? { policyTopic } : {}),
  info: "Restricted health information",
  options: [{ id: "ask", label: "Ask a trusted adult" }, { id: "source", label: "Check the source" }],
  acceptedAnswers: ["ask", "source"],
});
const GENERAL_LIT_PAYLOAD = { topic: "Finding reliable general health information", sensitivity: "general", info: "A trusted adult can help find a reliable source.", options: [{ id: "ask", label: "Ask a trusted adult" }], acceptedAnswers: ["ask"] };

before(async () => {
  if (SKIP) return;
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  dbmod = await import("@aivo/db");
  orm = await import("drizzle-orm");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 })) as typeof fetch;
});

after(async () => {
  globalThis.fetch = realFetch;
  if (SKIP) return;
  if (insertedItemIds.length) {
    await db
      .update(dbmod.domainItems)
      .set({ status: "retired", retiredAt: new Date(), retireReason: "test cleanup" })
      .where(orm.inArray(dbmod.domainItems.id, insertedItemIds));
  }
  await app?.close?.();
  if (db && closeDb) await closeDb(db);
});

async function call(token: string, method: string, url: string, payload?: unknown) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload });
  return { status: res.statusCode, body: res.json(), text: res.body as string };
}

test("item bank: a sensitive VIG-LIT@v1 item must name its policyTopic at create, submit and approve; a general card needs none", { skip: SKIP }, async () => {
  const admin = await signJWT({ sub: `admin-${randomUUID()}`, tenantId: randomUUID(), role: "PLATFORM_ADMIN" });
  const reviewer = await signJWT({ sub: `admin-${randomUUID()}`, tenantId: randomUUID(), role: "PLATFORM_ADMIN" });
  const run = randomUUID().slice(0, 6);
  const base = { schema: "VIG-LIT@v1", construct: "nutrition", scoringMode: "auto" };
  const payloadNoTopic = sensitiveLit();
  const payloadWithTopic = sensitiveLit("substance_use");

  // Create: sensitive without a topic → refused with the issues mechanism.
  const refused = await call(admin, "POST", "/api/learning/domain-items", { ...base, itemKey: `test.wlp.${run}.no-topic`, payload: payloadNoTopic, answerKey: { payload: payloadNoTopic } });
  assert.equal(refused.status, 400, JSON.stringify(refused.body));
  assert.equal(refused.body.error, "invalid_whole_learner_item");
  assert.deepEqual(refused.body.issues.map((i: any) => [i.code, i.path]), [["policy_topic_required", "payload.policyTopic"], ["policy_topic_required", "answerKey.payload.policyTopic"]]);

  // A topic on the learner-visible payload only, or two different topics: refused.
  const keyOnly = await call(admin, "POST", "/api/learning/domain-items", { ...base, itemKey: `test.wlp.${run}.key-only`, payload: payloadWithTopic, answerKey: { payload: payloadNoTopic } });
  assert.equal(keyOnly.status, 400);
  assert.deepEqual(keyOnly.body.issues.map((i: any) => i.path), ["answerKey.payload.policyTopic"]);
  const mismatch = await call(admin, "POST", "/api/learning/domain-items", { ...base, itemKey: `test.wlp.${run}.mismatch`, payload: payloadWithTopic, answerKey: { payload: { ...payloadWithTopic, policyTopic: "human_growth_puberty" } } });
  assert.equal(mismatch.status, 400);
  assert.equal(mismatch.body.issues[0].code, "policy_topic_mismatch");
  // A topic that is not one of the six sensitive topics is no topic.
  const notATopic = await call(admin, "POST", "/api/learning/domain-items", { ...base, itemKey: `test.wlp.${run}.not-a-topic`, payload: { ...payloadNoTopic, policyTopic: "nutrition_general" }, answerKey: null });
  assert.equal(notATopic.status, 400);
  assert.equal(notATopic.body.issues[0].code, "policy_topic_required");

  // A general card needs no topic; a sensitive card with one is accepted.
  const general = await call(admin, "POST", "/api/learning/domain-items", { ...base, itemKey: `test.wlp.${run}.general`, payload: GENERAL_LIT_PAYLOAD, answerKey: { payload: GENERAL_LIT_PAYLOAD } });
  assert.equal(general.status, 200, JSON.stringify(general.body));
  insertedItemIds.push(general.body.itemId);
  const ok = await call(admin, "POST", "/api/learning/domain-items", { ...base, itemKey: `test.wlp.${run}.ok`, payload: payloadWithTopic, answerKey: { payload: payloadWithTopic } });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  insertedItemIds.push(ok.body.itemId);
  assert.equal("answerKey" in ok.body, false);

  // Submit and approve re-run the check on rows that reached the bank without it.
  const [draft] = await db.insert(dbmod.domainItems).values({
    itemKey: `test.wlp.${run}.draft-no-topic`, version: 1, ...base, payload: payloadNoTopic, answerKey: { payload: payloadNoTopic }, status: "draft", authoredBy: "test:wlp",
  }).returning();
  insertedItemIds.push(draft.id);
  const submit = await call(admin, "POST", `/api/learning/domain-items/${draft.id}/submit`);
  assert.equal(submit.status, 400, JSON.stringify(submit.body));
  assert.equal(submit.body.error, "invalid_whole_learner_item");
  const [stillDraft] = await db.select({ status: dbmod.domainItems.status }).from(dbmod.domainItems).where(orm.eq(dbmod.domainItems.id, draft.id));
  assert.equal(stillDraft.status, "draft");
  const [inReview] = await db.insert(dbmod.domainItems).values({
    itemKey: `test.wlp.${run}.review-no-topic`, version: 1, ...base, payload: payloadNoTopic, answerKey: { payload: payloadNoTopic }, status: "in_review", authoredBy: "test:wlp",
  }).returning();
  insertedItemIds.push(inReview.id);
  const approve = await call(reviewer, "POST", `/api/learning/domain-items/${inReview.id}/approve`);
  assert.equal(approve.status, 400, JSON.stringify(approve.body));
  assert.equal(approve.body.error, "invalid_whole_learner_item");
  const [stillReview] = await db.select({ status: dbmod.domainItems.status }).from(dbmod.domainItems).where(orm.eq(dbmod.domainItems.id, inReview.id));
  assert.equal(stillReview.status, "in_review");
  // The well-formed item goes through submit and approve (reviewer != author).
  const submitOk = await call(admin, "POST", `/api/learning/domain-items/${ok.body.itemId}/submit`);
  assert.equal(submitOk.status, 200, JSON.stringify(submitOk.body));
  const approveOk = await call(reviewer, "POST", `/api/learning/domain-items/${ok.body.itemId}/approve`);
  assert.equal(approveOk.status, 200, JSON.stringify(approveOk.body));
  assert.equal(approveOk.body.status, "approved");
});
