/**
 * P6 (D05 handoff) — content-workflow/v1 against the real routes + Postgres:
 *
 *   - workflow read: head version + recomputed digest, tasks/reviews,
 *     publication, serving eligibility computed with the catalog rules,
 *     caller capabilities and allowedActions;
 *   - task create (content.author) binds expectedVersion + contentDigest;
 *   - review create (content.review): the pack's AUTHOR — the actor the
 *     import audit attributes — is refused 403 reviewer_is_author; an
 *     independent reviewer's approval binds the exact digest + version;
 *   - publication (content.publish + content:publish step-up): the approving
 *     reviewer is refused 403 publisher_is_reviewer; a third actor publishes,
 *     the snapshot + publication + audit + receipt commit together, and the
 *     workflow then reads eligibility "servable";
 *   - withdrawal (content.withdraw + step-up) quarantines the digest through
 *     the EXISTING register and eligibility reads "quarantined";
 *   - W profile: missing key is 428 idempotency_key_required, exact replay
 *     returns the same {id}, same key + different body is 409
 *     idempotency_conflict; stale expectedVersion is 409
 *     stale_version{currentVersion}, wrong digest 409 digest_mismatch;
 *     missing step-up on publish is 401 step_up_required.
 *
 * Skipped without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import Fastify from "fastify";
import { mathKFall2026, sealAuthoredPack, computeContentDigest } from "@aivo/content-pack";

const SKIP = !process.env.DATABASE_URL;
const PACK_ID = `p6-workflow-${process.pid}-${Date.now()}`;

function makePack(id: string): any {
  const { review: _review, ...content } = mathKFall2026 as any;
  return sealAuthoredPack(
    { ...content, id, title: "P6 Workflow Pack (derived from math-k reference)" },
    {
      reviewerId: "curriculum-review@aivolearning.com",
      reviewerName: "AIVO Curriculum Review Board",
      reviewedAt: (mathKFall2026 as any).publishedAt,
      standards: [...(mathKFall2026 as any).review!.standards],
      releaseNotes: "P6 workflow test release.",
    },
  );
}

async function bootstrap() {
  const { createDb, closeDb } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerContentCmsRoutes } = await import("../src/routes/content-cms.js");
  const { registerContentWorkflowRoutes } = await import("../src/routes/content-workflow.js");
  const { ensureStubIdentity } = await import("./step-up-stub.js");
  await ensureStubIdentity();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  registerContentCmsRoutes(app, db);
  registerContentWorkflowRoutes(app, db);
  await app.ready();
  const actor = async (sub: string) => ({
    bearer: `Bearer ${await signJWT({ sub, role: "PLATFORM_ADMIN", email: `${sub.slice(0, 8)}@aivo.dev` } as any)}`,
    stepUp: await signJWT({
      sub,
      role: "PLATFORM_ADMIN",
      purpose: "step-up",
      token_use: "step_up",
      scope: "content:publish",
    } as any),
  });
  return { app, db, closeDb, actor };
}

const key = () => `p6-${crypto.randomUUID()}`;

test("P6: content workflow — tasks, independent review, bound publication, quarantining withdrawal", { skip: SKIP }, async () => {
  const { app, db, closeDb, actor } = await bootstrap();
  const author = await actor(crypto.randomUUID());
  const reviewer = await actor(crypto.randomUUID());
  const publisher = await actor(crypto.randomUUID());

  const post = (url: string, auth: { bearer: string; stepUp?: string }, k: string | null, payload: unknown, withStepUp = false) =>
    app.inject({
      method: "POST",
      url,
      headers: {
        authorization: auth.bearer,
        ...(k ? { "idempotency-key": k } : {}),
        ...(withStepUp && auth.stepUp ? { "x-step-up-token": auth.stepUp } : {}),
        "content-type": "application/json",
      },
      payload: payload as any,
    });
  const workflow = (auth: { bearer: string }) =>
    app.inject({ method: "GET", url: `/api/admin/content-cms/packs/${PACK_ID}/workflow`, headers: { authorization: auth.bearer } });

  try {
    // The AUTHOR imports the pack (the audit trail attributes authorship).
    const imported = await post("/api/admin/content-cms/packs", author, null, { pack: makePack(PACK_ID) });
    assert.equal(imported.statusCode, 201, imported.body);

    const wf0 = await workflow(reviewer);
    assert.equal(wf0.statusCode, 200, wf0.body);
    const head = wf0.json();
    assert.equal(head.contract, "content-workflow/v1");
    assert.equal(head.packId, PACK_ID);
    assert.equal(head.serving.eligibility, "not_published");
    assert.deepEqual(head.publication, null);
    assert.ok(head.caller.capabilities.includes("content.review"));
    const { version, contentDigest } = head;
    assert.equal(contentDigest.length, 64, "a real sha256 digest");

    // W profile around task create.
    const noKey = await post(`/api/admin/content-cms/packs/${PACK_ID}/tasks`, author, null, {
      kind: "author",
      cell: null,
      expectedVersion: version,
      contentDigest,
    });
    assert.equal(noKey.statusCode, 428, noKey.body);
    assert.equal(noKey.json().code, "idempotency_key_required");

    const taskKey = key();
    const taskBody = {
      kind: "author",
      cell: { skillId: "skill", gradeBand: "K", language: "en", responseMode: "tap" },
      expectedVersion: version,
      contentDigest,
    };
    const task = await post(`/api/admin/content-cms/packs/${PACK_ID}/tasks`, author, taskKey, taskBody);
    assert.equal(task.statusCode, 201, task.body);
    const taskId = task.json().id;
    const taskReplay = await post(`/api/admin/content-cms/packs/${PACK_ID}/tasks`, author, taskKey, taskBody);
    assert.equal(taskReplay.json().id, taskId, "exact replay returns the same receipt id");
    const taskConflict = await post(`/api/admin/content-cms/packs/${PACK_ID}/tasks`, author, taskKey, {
      ...taskBody,
      kind: "review",
    });
    assert.equal(taskConflict.statusCode, 409, taskConflict.body);
    assert.equal(taskConflict.json().code, "idempotency_conflict");
    // Review finding 2: the key binds the URL pack target — the SAME body and
    // key aimed at a different pack can never replay this pack's receipt.
    const crossTarget = await post(`/api/admin/content-cms/packs/${PACK_ID}-other/tasks`, author, taskKey, taskBody);
    assert.equal(crossTarget.statusCode, 409, crossTarget.body);
    assert.equal(crossTarget.json().code, "idempotency_conflict");
    assert.doesNotMatch(crossTarget.body, new RegExp(taskId), "never another target's receipt");

    // Head binding.
    const stale = await post(`/api/admin/content-cms/packs/${PACK_ID}/reviews`, reviewer, key(), {
      expectedVersion: "0.0.1",
      contentDigest,
      decision: "approved",
    });
    assert.equal(stale.statusCode, 409);
    assert.equal(stale.json().code, "stale_version");
    assert.equal(stale.json().currentVersion, version);
    const wrongDigest = await post(`/api/admin/content-cms/packs/${PACK_ID}/reviews`, reviewer, key(), {
      expectedVersion: version,
      contentDigest: "a".repeat(64),
      decision: "approved",
    });
    assert.equal(wrongDigest.statusCode, 409);
    assert.equal(wrongDigest.json().code, "digest_mismatch");

    // Separation of duties: the import-audited author cannot review.
    const selfReview = await post(`/api/admin/content-cms/packs/${PACK_ID}/reviews`, author, key(), {
      expectedVersion: version,
      contentDigest,
      decision: "approved",
      note: "looks right to me",
    });
    assert.equal(selfReview.statusCode, 403, selfReview.body);
    assert.equal(selfReview.json().code, "reviewer_is_author");

    const review = await post(`/api/admin/content-cms/packs/${PACK_ID}/reviews`, reviewer, key(), {
      expectedVersion: version,
      contentDigest,
      decision: "approved",
      note: "Reviewed the exact version",
    });
    assert.equal(review.statusCode, 201, review.body);
    const reviewId = review.json().id;

    // Publication: step-up required; reviewer cannot publish; a third actor can.
    const noStepUp = await post(
      `/api/admin/content-cms/packs/${PACK_ID}/publications`,
      publisher,
      key(),
      { expectedVersion: version, contentDigest, reviewId },
      false,
    );
    assert.equal(noStepUp.statusCode, 401, noStepUp.body);
    assert.equal(noStepUp.json().error, "step_up_required");
    const reviewerPublish = await post(
      `/api/admin/content-cms/packs/${PACK_ID}/publications`,
      reviewer,
      key(),
      { expectedVersion: version, contentDigest, reviewId },
      true,
    );
    assert.equal(reviewerPublish.statusCode, 403, reviewerPublish.body);
    assert.equal(reviewerPublish.json().code, "publisher_is_reviewer");
    const published = await post(
      `/api/admin/content-cms/packs/${PACK_ID}/publications`,
      publisher,
      key(),
      { expectedVersion: version, contentDigest, reviewId },
      true,
    );
    assert.equal(published.statusCode, 201, published.body);
    assert.ok(published.json().id);

    const wf1 = await workflow(publisher);
    const afterPublish = wf1.json();
    assert.equal(afterPublish.publication.reviewId, reviewId);
    assert.equal(afterPublish.publication.publisherId !== afterPublish.publication.reviewerId, true);
    assert.equal(afterPublish.serving.eligibility, "servable", JSON.stringify(afterPublish.serving));

    // Withdrawal quarantines the digest through the existing register.
    const shortReason = await post(
      `/api/admin/content-cms/packs/${PACK_ID}/withdrawals`,
      publisher,
      key(),
      { expectedVersion: version, contentDigest, reason: "too short", mode: "quarantine" },
      true,
    );
    assert.equal(shortReason.statusCode, 422, shortReason.body);
    const withdrawn = await post(
      `/api/admin/content-cms/packs/${PACK_ID}/withdrawals`,
      publisher,
      key(),
      { expectedVersion: version, contentDigest, reason: "Confirmed correction incident", mode: "quarantine" },
      true,
    );
    assert.equal(withdrawn.statusCode, 201, withdrawn.body);

    const wf2 = await workflow(publisher);
    assert.equal(wf2.json().serving.eligibility, "quarantined", JSON.stringify(wf2.json().serving));
    assert.ok(wf2.json().serving.quarantine?.scopeValue, "the quarantine names the digest scope");
    assert.equal(wf2.json().serving.quarantine.scopeValue, contentDigest);

    // The digest helper and the wire agree (sanity on the binding rule).
    const packRecord = await app.inject({
      method: "GET",
      url: `/api/admin/content-cms/packs/${PACK_ID}`,
      headers: { authorization: publisher.bearer },
    });
    assert.equal(computeContentDigest(packRecord.json().pack), contentDigest);

    // ── Review finding 1 (deterministic interleaving): a concurrent import
    // that lands AFTER the route's precheck but BEFORE the publish
    // transaction must abort the WHOLE publication — snapshot included. The
    // REAL in-transaction guard runs inside the REAL store.publish, bound to
    // the stale (pre-import) expectations, exactly the state the route would
    // be in when the race hits. ──────────────────────────────────────────────
    const { StaleHeadError, publicationHeadGuard } = await import("../src/routes/content-workflow.js");
    const { createPackStore } = await import("../src/lib/pack-store.js");
    const racePackId = `${PACK_ID}-race`;
    const imported2 = await post("/api/admin/content-cms/packs", author, null, { pack: makePack(racePackId) });
    assert.equal(imported2.statusCode, 201, imported2.body);
    const raceStore = createPackStore(db);
    const preRace = (await raceStore.get(racePackId))!;
    const staleExpectations = {
      packKey: racePackId,
      version: preRace.version,
      contentDigest: computeContentDigest(preRace.pack),
    };
    // The "concurrent" import: the head moves to 9.9.9 after the precheck.
    const bumped = makePack(racePackId) as any;
    bumped.version = "9.9.9";
    const { review: _r2, ...bumpContent } = bumped;
    const resealed = sealAuthoredPack(bumpContent, {
      reviewerId: "curriculum-review@aivolearning.com",
      reviewerName: "AIVO Curriculum Review Board",
      reviewedAt: (mathKFall2026 as any).publishedAt,
      standards: [...(mathKFall2026 as any).review!.standards],
      releaseNotes: "Race bump.",
    });
    const bumpRes = await post("/api/admin/content-cms/packs", author, null, { pack: resealed });
    assert.equal(bumpRes.statusCode, 201, bumpRes.body);
    await assert.rejects(
      raceStore.publish(racePackId, new Date().toISOString(), publicationHeadGuard(staleExpectations)),
      (err: any) => err instanceof StaleHeadError && err.currentVersion === "9.9.9",
      "the stale-bound publication must abort with the typed error",
    );
    // NOTHING committed: no snapshot of either version, head still a draft.
    assert.equal(await raceStore.get(`${racePackId}@${staleExpectations.version}`), null, "no stale snapshot");
    assert.equal(await raceStore.get(`${racePackId}@9.9.9`), null, "no unreviewed snapshot");
    assert.equal((await raceStore.get(racePackId))!.status, "draft", "the head never published");
  } finally {
    const { contentPacks, contentPackTasks, contentPackPublications, contentPackReviews, contentPackWithdrawals } = await import("@aivo/db");
    const { eq, like } = await import("drizzle-orm");
    await db.delete(contentPacks).where(like(contentPacks.packKey, `${PACK_ID}-race%`));
    await db.delete(contentPackWithdrawals).where(eq(contentPackWithdrawals.packKey, PACK_ID));
    await db.delete(contentPackPublications).where(eq(contentPackPublications.packKey, PACK_ID));
    await db.delete(contentPackReviews).where(eq(contentPackReviews.packKey, PACK_ID));
    await db.delete(contentPackTasks).where(eq(contentPackTasks.packKey, PACK_ID));
    await app.close();
    await closeDb(db);
  }
});
