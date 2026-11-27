/**
 * J4.2: with AIVO_BRAIN_CANONICAL_WRITES on, a legacy recommendation effect is a
 * brain-svc inbox command (closed deltas) — family-svc never writes brain_states.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const TENANT = "11111111-1111-4111-8111-111111111111";
const LEARNER = "22222222-2222-4222-8222-222222222222";

function stubDb(row: Record<string, unknown>) {
  const writes: string[] = [];
  const chain = { from: () => chain, where: () => chain, orderBy: () => chain, limit: async () => [row] };
  return {
    writes,
    db: {
      select: () => chain,
      update: () => {
        writes.push("update");
        return { set: () => ({ where: async () => undefined }) };
      },
      insert: () => {
        writes.push("insert");
        return { values: () => ({ returning: async () => [{ id: "s" }] }) };
      },
    },
  };
}

test("canonical writes: accommodation_add is a list_add command to the brain inbox", async () => {
  process.env.AIVO_BRAIN_CANONICAL_WRITES = "true";
  process.env.INTERNAL_SERVICE_TOKEN = "tok-for-test-only-0123456789";
  const sent: { url?: string; body?: any } = {};
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: any) => {
    sent.url = url;
    sent.body = JSON.parse(init.body);
    return new Response(JSON.stringify({ status: "applied" }), { status: 200 });
  }) as typeof fetch;
  try {
    const { applyRecommendationEffect } = await import("../src/routes/recommendation-effects.js");
    const { db, writes } = stubDb({ id: "b1", tenantId: TENANT, version: 1, activeAccommodations: [] });
    const out = await applyRecommendationEffect({
      db: db as any,
      learnerId: LEARNER,
      recId: "rec-1",
      recType: "accommodation_add",
      payload: { accommodation: "quiet room" },
      trigger: "parent_approved",
    });
    assert.deepEqual(out.changedFields, ["active_accommodations"]);
    assert.deepEqual(writes, [], "no direct brain_states / snapshot write");
    assert.ok(sent.url?.endsWith("/api/brain/inbox/commands"));
    assert.equal(sent.body.commandType, "brain.recommendation_effect.apply");
    assert.equal(sent.body.tenantId, TENANT);
    assert.deepEqual(sent.body.payload.effects, [{ kind: "list_add", field: "activeAccommodations", token: "quiet room" }]);

    globalThis.fetch = (async () => new Response("{}", { status: 422 })) as typeof fetch;
    await assert.rejects(
      applyRecommendationEffect({
        db: db as any, learnerId: LEARNER, recId: "rec-2", recType: "tutor_suggestion",
        payload: { tutor: "pixel" }, trigger: "parent_approved",
      }),
      /brain_inbox_refused:422/,
    );
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.AIVO_BRAIN_CANONICAL_WRITES;
  }
});
