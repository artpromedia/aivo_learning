/**
 * Consent-ordered brain build (baseline → consent → clone).
 *
 * The real onboarding order completes the discovery baseline BEFORE COPPA
 * consent exists (consent is granted at brain-review), so the baseline-time
 * buildCloneIfReady always hit the consent gate and returned null — the clone
 * build was a permanent no-op. recordConsent now re-runs the gate the moment
 * consent arrives (buildCloneForConsentedLearner). This proves, on in-memory
 * PGlite with the real event bus:
 *
 *   1. baseline completed with NO consent → no clone (gate holds);
 *   2. consent granted AFTER the baseline → the clone is built exactly once,
 *      born pending_parent_review (teach gate still closed), with provenance
 *      (sourceBaselineId + confidence) recorded;
 *   3. a second consent grant does NOT double-build (idempotent);
 *   4. consent granted BEFORE any baseline → no clone yet, and the later
 *      baseline completion builds it (the pre-existing chain still owns that
 *      ordering).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import type { Actor } from "../core/rbac";
import { _resetSubscribers } from "../events/bus";
import { EVENTS } from "../events/types";
import { recordConsent } from "../services/compliance/consent";
import {
  publishBaselineCompleted,
  registerBaselineCompletedConsumer,
  buildCloneForConsentedLearner,
  functioningLevelFromBaseline,
  _resetBaselineConsumerForTests,
} from "../services/assessment/baselineEvents";

const T = "tenant-consent-build";
const LEARNER = "learner-consent-1";
const parent: Actor = { id: "parent-1", role: "parent", tenantId: T };

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  _resetSubscribers();
  _resetBaselineConsumerForTests();
  registerBaselineCompletedConsumer();
});
afterEach(() => {
  _resetSubscribers();
  _resetBaselineConsumerForTests();
});

async function clones() {
  return db
    .select()
    .from(s.brainStates)
    .where(and(eq(s.brainStates.tenantId, T), eq(s.brainStates.learnerId, LEARNER)));
}

async function completeBaseline(): Promise<string> {
  const [row] = await db
    .insert(s.learnerBaselines)
    .values({ tenantId: T, learnerId: LEARNER, score: 3, total: 4, responses: [] })
    .returning({ id: s.learnerBaselines.id });
  await publishBaselineCompleted(db, {
    tenantId: T,
    learnerId: LEARNER,
    baselineId: row.id,
    score: 3,
    total: 4,
    domainScores: { overall: 3 },
    functioningLevel: functioningLevelFromBaseline(3, 4),
  });
  return row.id;
}

describe("baseline → consent → brain build ordering", () => {
  it("baseline completion alone (no consent) does not build; consent grant then builds exactly once", async () => {
    const baselineId = await completeBaseline();
    expect(await clones()).toHaveLength(0); // COPPA gate held at baseline time

    await recordConsent(db, parent, { learnerId: LEARNER, guardianId: parent.id, method: "signed_form" });

    const built = await clones();
    expect(built).toHaveLength(1);
    // Born gated: the teach gate stays closed until the parent approves at brain-review.
    expect(built[0].approvalStatus).toBe("pending_parent_review");
    // 3/4 = 75% → STANDARD via the shared functioning-level mapping.
    expect(built[0].functioningLevel).toBe("STANDARD");
    // Provenance recorded: which baseline the profile came from. Confidence
    // is NULL — unknown — until an approved profile revision supplies a real
    // per-domain evidence-sufficiency measure (ADR 0009 §2 retired the
    // binary (baseline + anyAssessment)/2 coverage score).
    expect(built[0].sourceBaselineId).toBe(baselineId);
    expect(built[0].confidence).toBeNull();

    // The real brain.cloned announcement went out on the spine.
    const cloned = await db
      .select()
      .from(s.eventLog)
      .where(and(eq(s.eventLog.tenantId, T), eq(s.eventLog.type, EVENTS.BRAIN_CLONED)));
    expect(cloned).toHaveLength(1);
  });

  it("a second consent grant does not double-build (idempotent)", async () => {
    await completeBaseline();
    await recordConsent(db, parent, { learnerId: LEARNER, guardianId: parent.id, method: "signed_form" });
    await recordConsent(db, parent, { learnerId: LEARNER, guardianId: parent.id, method: "gov_id" });
    expect(await clones()).toHaveLength(1);
  });

  it("consent before any baseline is a no-op; the later baseline completion builds the clone", async () => {
    await recordConsent(db, parent, { learnerId: LEARNER, guardianId: parent.id, method: "signed_form" });
    expect(await clones()).toHaveLength(0); // nothing to build from yet

    const baselineId = await completeBaseline(); // consent already active → the baseline chain builds
    const built = await clones();
    expect(built).toHaveLength(1);
    expect(built[0].approvalStatus).toBe("pending_parent_review");
    expect(built[0].sourceBaselineId).toBe(baselineId);
  });

  it("records submitted-assessment ids as provenance without fabricating confidence", async () => {
    await db.insert(s.learnerAssessments).values({
      tenantId: T,
      learnerId: LEARNER,
      respondentId: parent.id,
      respondentRole: "parent",
      responses: { "comfort.math_comfort": "ongrade" },
      submitted: true,
    });
    await completeBaseline();
    await recordConsent(db, parent, { learnerId: LEARNER, guardianId: parent.id, method: "signed_form" });

    const built = await clones();
    expect(built).toHaveLength(1);
    // Ids are provenance; confidence stays null until an approved profile
    // revision provides evidence sufficiency (no binary presence average).
    expect(built[0].sourceAssessmentIds as string[]).toHaveLength(1);
    expect(built[0].confidence).toBeNull();
  });

  it("direct buildCloneForConsentedLearner returns null without a baseline and stays consent-gated", async () => {
    // No baseline, no consent → null.
    expect(await buildCloneForConsentedLearner(db, { tenantId: T, learnerId: LEARNER })).toBeNull();
    // Baseline but NO consent → still null (the COPPA gate inside buildCloneIfReady holds).
    await completeBaseline();
    expect(await buildCloneForConsentedLearner(db, { tenantId: T, learnerId: LEARNER })).toBeNull();
    expect(await clones()).toHaveLength(0);
  });

  describe("adaptive topology (no web-local baseline row)", () => {
    // The production seam: the adaptive baseline finalize writes ONLY the
    // canonical assessment-svc stores. Consent at brain-review must still
    // build the clone — this used to return null unconditionally, so
    // approveBrainClone refused with brain_clone_not_built for EVERY
    // adaptive-baseline learner ("We couldn't create the Virtual Brain").
    const realFetch = global.fetch;
    beforeEach(() => {
      process.env.ASSESSMENT_SVC_URL = "http://assessment-stub.local";
      process.env.INTERNAL_SERVICE_TOKEN = "test-internal-token";
    });
    afterEach(() => {
      global.fetch = realFetch;
      delete process.env.ASSESSMENT_SVC_URL;
      delete process.env.INTERNAL_SERVICE_TOKEN;
    });

    const stubRevision = (status: string | null) => {
      global.fetch = (async (url: RequestInfo | URL) => {
        if (String(url).includes("/profile/revisions/latest")) {
          return status
            ? new Response(JSON.stringify({ revision: { id: "rev-1", reviewStatus: status } }), { status: 200 })
            : new Response(JSON.stringify({ error: "no_revision" }), { status: 404 });
        }
        return new Response("{}", { status: 404 });
      }) as typeof fetch;
    };

    it("consent grant builds from the canonical adaptive revision (pending_review counts as completed)", async () => {
      stubRevision("pending_review");
      await recordConsent(db, parent, { learnerId: LEARNER, guardianId: parent.id, method: "signed_form" });

      const built = await clones();
      expect(built).toHaveLength(1);
      expect(built[0].approvalStatus).toBe("pending_parent_review"); // teach gate still closed
      // The canonical session lives in assessment-svc — no local baseline id
      // is fabricated; provenance is the revision pin.
      expect(built[0].sourceBaselineId).toBeNull();
    });

    it("no canonical revision either → no clone (approve still refuses honestly)", async () => {
      stubRevision(null);
      await recordConsent(db, parent, { learnerId: LEARNER, guardianId: parent.id, method: "signed_form" });
      expect(await clones()).toHaveLength(0);
    });
  });
});
