/**
 * Cross-domain learning transfer — the transfer-trial intake on real
 * Postgres (main_brain_findings, migration 0388).
 *
 *   - a target success creates ONE learner-scoped `transfer_hypothesis`
 *     finding (supported_provisional, early-evidence limitation);
 *   - a redelivered trial is a replay; independent target failures are kept
 *     as conflicts and can reject the hypothesis;
 *   - the existing F1 evidence-correction route supersedes it when its
 *     source evidence is corrected, and a late redelivery never recreates it;
 *   - a trial citing retracted source evidence is refused;
 *   - another tenant's/learner's row is never touched;
 *   - the route refuses a non-service caller.
 *
 * Synthetic ids only. Requires DATABASE_URL; skipped otherwise.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import Fastify from "fastify";
import { and, eq } from "drizzle-orm";
import { applyTransferTrial, parseTransferTrial, registerInternalTransferTrialRoutes, type TransferTrialInput } from "../routes/internal-transfer-trials.js";
import { applyEvidenceCorrection } from "../routes/internal-evidence-corrections.js";

const DATABASE_URL = process.env.DATABASE_URL;
const describeDb = DATABASE_URL ? describe : describe.skip;

describeDb("transfer-trial intake (real Postgres)", () => {
  let db: any;
  let closeDb: any;
  let schema: any;
  const tenantId = randomUUID();
  const learnerId = randomUUID();
  const otherLearner = randomUUID();

  beforeAll(async () => {
    schema = await import("@aivo/db");
    db = schema.createDb(DATABASE_URL!);
    closeDb = schema.closeDb;
  });
  afterAll(async () => {
    if (db) await closeDb?.(db);
  });

  const trial = (n: number, outcome: TransferTrialInput["outcome"], over: Partial<TransferTrialInput> = {}): TransferTrialInput => ({
    trialId: `sess-${n}:XD-FIXTURE`,
    sessionId: randomUUID(),
    tenantId,
    learnerId,
    relationId: "XD-FIXTURE",
    relationVersion: 1,
    sourceSkillId: "ccss.ela.3.rl.2",
    targetSkillId: "ngss.3-ls1-1",
    targetSubject: "science",
    sourceEvidenceIds: ["src-sess:step:a", "src-sess:step:b"],
    outcome,
    targetEvidenceIds: [`target-${n}:step:show`],
    context: { supports: [], responseMethod: "tap", instructionLanguage: "en" },
    at: new Date().toISOString(),
    ...over,
  });
  const rowsFor = (lid: string) =>
    db.select().from(schema.mainBrainFindings).where(and(eq(schema.mainBrainFindings.learnerId, lid), eq(schema.mainBrainFindings.findingType, "transfer_hypothesis")));

  it("a target success creates one provisional hypothesis finding; a replay changes nothing", async () => {
    const first = await applyTransferTrial(db, trial(1, "independent_success"));
    expect(first).toMatchObject({ applied: true, status: "supported_provisional" });
    const again = await applyTransferTrial(db, trial(1, "independent_success"));
    expect(again).toMatchObject({ applied: false, reason: "replay" });
    const rows = await rowsFor(learnerId);
    expect(rows).toHaveLength(1);
    const row = rows[0];
    expect(row).toMatchObject({ status: "open", subjectKey: "science", skillId: "ngss.3-ls1-1", modelVersion: "transfer-hypothesis/v1" });
    expect(row.evidenceIds).toEqual(["src-sess:step:a", "src-sess:step:b", "target-1:step:show"]);
    expect(row.currentState.hypothesis.supportingTrials).toBe(1);
    expect(row.explanation.parent).toMatch(/does not show the strategy caused learning/);
    expect(row.evidenceSufficiency).toBe("insufficient");
  });

  it("independent failures are kept as conflicts and reject the hypothesis", async () => {
    await applyTransferTrial(db, trial(2, "independent_failure"));
    await applyTransferTrial(db, trial(3, "independent_failure"));
    const res = await applyTransferTrial(db, trial(4, "supported_only"));
    expect(res).toMatchObject({ applied: true, status: "rejected" });
    const [row] = await rowsFor(learnerId);
    expect(row.conflicts.map((c: any) => c.trialId)).toEqual(["sess-2:XD-FIXTURE", "sess-3:XD-FIXTURE"]);
    expect(row.currentState.hypothesis.trials).toHaveLength(4);
  });

  it("an evidence correction supersedes it; a late redelivery never recreates it", async () => {
    const corr = await applyEvidenceCorrection(db, {
      incidentId: randomUUID(),
      incidentKey: "FIXTURE-incident",
      learnerId,
      tenantId,
      eventIds: ["src-sess:step:a"],
    });
    expect(corr.findingsSuperseded).toBe(1);
    const late = await applyTransferTrial(db, trial(3, "independent_failure"));
    expect(late).toMatchObject({ applied: false, reason: "replay" });
    const rows = await rowsFor(learnerId);
    expect(rows.map((r: any) => r.status)).toEqual(["superseded"]);
  });

  it("a trial citing retracted source evidence is refused", async () => {
    const [incident] = await db
      .insert(schema.learningCorrectionIncidents)
      .values({
        incidentKey: `FIXTURE-${randomUUID()}`,
        kind: "content_version",
        affectedRef: {},
        servingWindowStart: new Date(),
        reason: "FIXTURE: retract a synthetic source answer",
        openedBy: "fixture",
        openedByRole: "platform_admin",
      })
      .returning();
    await db.insert(schema.evidenceAdjudications).values({
      incidentId: incident.id,
      tenantId,
      learnerId: otherLearner,
      evidenceKind: "lesson_step",
      evidenceRef: "other-src:step:a",
      adjudication: "retract",
      reason: "FIXTURE",
      actorId: "fixture",
      actorRole: "platform_admin",
      authority: "platform_admin",
    });
    const res = await applyTransferTrial(db, trial(9, "independent_success", { learnerId: otherLearner, sourceEvidenceIds: ["other-src:step:a"] }));
    expect(res).toMatchObject({ applied: false, reason: "source_evidence_retracted" });
    expect(await rowsFor(otherLearner)).toHaveLength(0);
  });

  it("is tenant- and learner-scoped: another learner's trial never touches this learner's rows", async () => {
    const other = randomUUID();
    await applyTransferTrial(db, trial(20, "independent_success", { learnerId: other }));
    expect(await rowsFor(other)).toHaveLength(1);
    expect((await rowsFor(learnerId)).map((r: any) => r.status)).toEqual(["superseded"]);
  });

  it("validates input and refuses a non-service caller", async () => {
    expect(parseTransferTrial({ ...trial(1, "independent_success"), outcome: "mastered" } as never)).toMatch(/outcome must be/);
    expect(parseTransferTrial({ ...trial(1, "independent_success"), learnerId: "nope" } as never)).toMatch(/uuids/);
    const app = Fastify();
    registerInternalTransferTrialRoutes(app, db);
    const res = await app.inject({ method: "POST", url: "/api/recommendations/internal/transfer-trials", payload: trial(30, "independent_success") });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it("a folded trial posted by learning-svc appends one audit event; a replay appends none", async () => {
    const auditLearner = randomUUID();
    const app = Fastify();
    app.addHook("onRequest", async (req) => {
      (req as any).enterpriseContext = { actorRole: "service", serviceName: "learning-svc" };
    });
    registerInternalTransferTrialRoutes(app, db);
    const payload = trial(40, "independent_success", { learnerId: auditLearner });
    const post = () => app.inject({ method: "POST", url: "/api/recommendations/internal/transfer-trials", payload });
    const first = await post();
    expect(first.statusCode).toBe(200);
    const { findingId } = first.json();
    expect((await post()).json()).toMatchObject({ applied: false, reason: "replay" });
    await app.close();
    const events = await db
      .select()
      .from(schema.auditEvents)
      .where(and(eq(schema.auditEvents.eventType, "TRANSFER_TRIAL_RECORDED"), eq(schema.auditEvents.resourceId, findingId)));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ tenantId, resourceType: "main_brain_finding" });
    expect(events[0].details).toMatchObject({ learnerId: auditLearner, trialId: payload.trialId, outcome: "independent_success", callerService: "learning-svc" });
  });
});
