/**
 * FAMILY ADAPTIVE-LEARNING GOLDEN JOURNEY — real services, real Postgres.
 *
 * The release-blocking end-to-end proof of the whole family journey, driven
 * over the SAME real HTTP contracts the web app's BFF calls — the repo's
 * real-service E2E identity harness (baseline-stack: seeded users + RS256
 * JWTs the services themselves verify), never mocked success envelopes:
 *
 *   parent → Grade-6 learner → primary parent assessment → second parent
 *   invited + REQUIRED (member-specific) → teacher invited → both complete
 *   their own instruments → safe sample IEP uploaded through the hardened
 *   pipeline → claims reviewed → canonical official evidence → readiness
 *   cites the exact rows → server-authoritative baseline with honest
 *   source-mode disclosure → deterministic responses → Grade-6 target with
 *   below-grade reading access (honest BAND, no validated cut scores) →
 *   canonical profile revision → guardian acknowledges THAT revision →
 *   brain approval pinned to it → ELA lesson pinning the revision with
 *   measured readability → care-team evidence → ONE recommendation seen by
 *   parent AND teacher → parent accepts → NEW revision → next lesson pins
 *   it.
 *
 * Stack: assessment-svc, family-svc, data-governance-svc, comms-svc,
 * brain-svc (python), learning-svc, recommendation-svc — one shared
 * Postgres 16, bank v2 (human-review-approved, K-12) imported so every
 * subject clears the per-subject theta evidence floor at Grade 6.
 *
 * Run:  npm run test:golden-journey   (playwright.golden.config.ts)
 */
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  startBaselineStack,
  seedTenant,
  seedUser,
  seedLearner,
  seedPremiumPlan,
  INTERNAL_SERVICE_TOKEN,
  type BaselineStack,
  type SeededUser,
} from "../utils/baseline-stack/client";

const STACK_ENABLED = process.env.E2E_GOLDEN_STACK === "1";

let stack: BaselineStack;

interface HttpResult {
  status: number;
  json: any;
}

async function http(
  method: string,
  url: string,
  opts: { token?: string; serviceToken?: string; headers?: Record<string, string>; body?: unknown } = {},
): Promise<HttpResult> {
  const res = await fetch(url, {
    method,
    headers: {
      ...(opts.body !== undefined ? { "content-type": "application/json" } : {}),
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.serviceToken ? { "x-service-token": opts.serviceToken } : {}),
      ...(opts.headers ?? {}),
    },
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON */
  }
  return { status: res.status, json };
}

const A = () => stack.assessmentUrl;
const F = () => stack.familyUrl;
const L = () => stack.learningUrl!;
const R = () => stack.recommendationUrl!;

/** Test-only sidecar seam: on-demand drains of the services' real outboxes. */
async function sidecar(route: string, body: unknown): Promise<any> {
  const res = await fetch(`${stack.sidecarUrl}${route}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`sidecar ${route} failed (${res.status}): ${JSON.stringify(json)}`);
  return json;
}

const gradeNum = (g: string | null | undefined): number =>
  g === "K" ? 0 : Number.parseInt(String(g ?? ""), 10);

async function readiness(learnerId: string, token: string): Promise<any> {
  const res = await http("GET", `${A()}/api/assessments/baseline/${learnerId}/readiness`, { token });
  expect(res.status, JSON.stringify(res.json)).toBe(200);
  return res.json;
}

async function putRequirements(learnerId: string, token: string, requirements: unknown[]): Promise<any> {
  const res = await http("PUT", `${A()}/api/assessments/baseline/${learnerId}/requirements`, {
    token,
    body: { requirements },
  });
  expect(res.status, JSON.stringify(res.json)).toBe(200);
  return res.json;
}

/** Drop null/undefined keys — the saga OMITS absent fields (the route's
 *  Ajv would otherwise coerce explicit nulls to "" and break uuid casts). */
const compactSpec = (row: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null && v !== undefined));

/** Current parent-managed requirement slice → PUT spec shape (saga semantics). */
async function parentSlice(learnerId: string, token: string): Promise<any[]> {
  const res = await http("GET", `${A()}/api/assessments/baseline/${learnerId}/requirements`, { token });
  expect(res.status, JSON.stringify(res.json)).toBe(200);
  return (res.json.requirements as any[])
    .filter((r) => r.source === "parent")
    .map((r) =>
      compactSpec({
        evidenceType: r.evidenceType,
        relationshipRole: r.relationshipRole,
        relationshipId: r.relationshipId,
        assessorUserId: r.assessorUserId,
        requirementScope: r.requirementScope ?? "member_specific",
        discipline: r.discipline,
        subject: r.subject,
        required: r.required !== false,
        dueAt: r.dueAt ? new Date(r.dueAt).toISOString() : undefined,
        waiverAllowed: r.waiverAllowed !== false,
      }),
    );
}

async function submitParentAssessment(learnerId: string, token: string, overrides: Record<string, unknown> = {}): Promise<any> {
  const res = await http("POST", `${A()}/api/assessments/parent`, {
    token,
    body: {
      learnerId,
      communicationMode: "verbal",
      deviceInteraction: "independent",
      responseMethod: "touch_select",
      ...overrides,
    },
  });
  expect(res.status, JSON.stringify(res.json)).toBe(200);
  return res.json.assessment;
}

interface Family {
  tenantId: string;
  parent: SeededUser;
  parentToken: string;
  learnerId: string;
}

async function newFamily(gradeLevel = "6"): Promise<Family> {
  const tenantId = await seedTenant(stack, "golden-e2e");
  const parent = await seedUser(stack, tenantId, "PARENT", "Golden Parent");
  const learnerId = await seedLearner(stack, tenantId, parent.id, "Golden Learner", gradeLevel);
  await seedPremiumPlan(stack, learnerId, tenantId, parent.id);
  const parentToken = await stack.signJwt({ sub: parent.id, role: "PARENT", tenantId, email: parent.email });
  return { tenantId, parent, parentToken, learnerId };
}

/** Bank answer keys by item key (served ids ARE bank item keys) via the sidecar. */
async function bankAnswerKeys(): Promise<Map<string, { subject: string; answerKey: string }>> {
  const rows = await stack.sql<{ item_key: string; subject: string; answer_key: string }>(
    `SELECT i.item_key, i.subject, i.answer_key
       FROM assessment_bank_items i
       JOIN assessment_bank_versions v ON v.id = i.bank_version_id
      WHERE v.bank_id = 'baseline-core'
      ORDER BY v.version`,
  );
  const map = new Map<string, { subject: string; answerKey: string }>();
  for (const r of rows) map.set(r.item_key, { subject: r.subject, answerKey: r.answer_key });
  return map;
}

function wrongChoice(item: any, answerKey: string): string {
  const other = (item.choices as Array<{ id: string }>).find((c) => c.id !== answerKey);
  return other?.id ?? answerKey;
}

/**
 * Deterministic responder: literacy subjects (reading/writing) answered WRONG
 * in the independent phase (below-grade reading access), everything else
 * answered RIGHT (at-grade math access). Supported-retest servings are
 * answered RIGHT — the teach-prompt-retest success that yields a supported
 * boost. Answer keys come from the server-held bank via the sidecar; the
 * WIRE never exposes them (that is the point of reading them out-of-band).
 */
/**
 * Guardian child-data-collection consent through the shared dgov ledger's
 * internal upsert — the same production sync seam G1 uses. Since BD-1 (#397)
 * baseline /start fails closed with guardian_consent_required without it.
 */
async function grantGuardianConsent(fam: { learnerId: string; tenantId: string; parent: { id: string } }): Promise<void> {
  const consent = await http("POST", `${stack.dgovUrl}/api/data-governance/internal/consents`, {
    serviceToken: INTERNAL_SERVICE_TOKEN,
    body: {
      subjectId: fam.learnerId,
      consentTypes: ["child_data_collection"],
      granted: true,
      tenantId: fam.tenantId,
      actorId: fam.parent.id,
      actorRole: "parent",
      source: "golden_journey_onboarding",
    },
  });
  expect([200, 201], JSON.stringify(consent.json)).toContain(consent.status);
}

async function runDeterministicBaseline(
  learnerId: string,
  token: string,
  keys: Map<string, { subject: string; answerKey: string }>,
): Promise<{ sessionId: string; startBody: any; finalize: any }> {
  const start = await http("POST", `${A()}/api/baseline/${learnerId}/start`, { token, body: {} });
  expect(start.status, JSON.stringify(start.json)).toBe(200);
  const sessionId = start.json.sessionId as string;
  let item = start.json.item;
  let done = start.json.done as boolean;
  let guard = 0;
  while (!done && item && guard++ < 400) {
    const known = keys.get(item.servedActivityId);
    expect(known, `bank key for served item ${item.servedActivityId}`).toBeTruthy();
    const supported = item.support != null;
    const literacy = known!.subject === "reading" || known!.subject === "writing";
    const answer = supported || !literacy ? known!.answerKey : wrongChoice(item, known!.answerKey);
    const r = await http("POST", `${A()}/api/baseline/${learnerId}/respond`, {
      token,
      body: {
        sessionId,
        servedActivityId: item.servedActivityId,
        ...(item.servedItemId ? { servedItemId: item.servedItemId } : {}),
        response: answer,
        responseTimeMs: 1100,
        ...(supported ? { supported: true } : {}),
      },
    });
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    item = r.json.item;
    done = r.json.done;
  }
  const finalize = await http("POST", `${A()}/api/baseline/${learnerId}/finalize`, {
    token,
    body: { sessionId },
  });
  expect(finalize.status, JSON.stringify(finalize.json)).toBe(200);
  return { sessionId, startBody: start.json, finalize: finalize.json };
}

// ─────────────────────────────────────────────────────────────────────────────

test.describe("family adaptive-learning golden journey — real services", () => {
  test.skip(
    !STACK_ENABLED,
    "real-service golden-journey spec — run via `npm run test:golden-journey` (playwright.golden.config.ts)",
  );

  test.beforeAll(async () => {
    test.setTimeout(420_000);
    stack = await startBaselineStack({
      goldenJourney: true,
      aiStub: true,
      extraEnv: {
        E2E_BANK: "v2",
        // Generation on, with authored lessons still preferred when one is
        // bound (same setup as the learning-loop lane). Sage's authored
        // lessons stop at grade 3, and the baseline's item draw is seeded per
        // session, so about half the runs plan a grade 4-6 skill with no
        // authored lesson; with generation off that is a typed
        // no_lesson_for_grade refusal and G1 failed intermittently. The
        // launcher's local ai-svc double serves those cells. No hosted model
        // is reachable from this stack.
        AIVO_LESSON_SCRIPT_MODE: "llm_preferred",
      },
    });
  });

  test.afterAll(async () => {
    if (stack) await stack.stop();
  });

  test("G1: the full journey — second parent to recommendation-pinned lesson", async () => {
    test.setTimeout(300_000);
    const fam = await newFamily("6");

    // ── 2. Guardian child-data-collection consent lands in the shared dgov
    // ledger via the internal upsert (the production sync seam; the brain
    // clone worker's consent gate reads this exact table).
    const consent = await http("POST", `${stack.dgovUrl}/api/data-governance/internal/consents`, {
      serviceToken: INTERNAL_SERVICE_TOKEN,
      body: {
        subjectId: fam.learnerId,
        consentTypes: ["child_data_collection"],
        granted: true,
        tenantId: fam.tenantId,
        actorId: fam.parent.id,
        actorRole: "parent",
        source: "golden_journey_onboarding",
      },
    });
    expect([200, 201], JSON.stringify(consent.json)).toContain(consent.status);

    // ── 3. Primary parent assessment ────────────────────────────────────────
    await submitParentAssessment(fam.learnerId, fam.parentToken);

    // ── 4. Second parent invited (canonical parent seat) + REQUIRED ────────
    const coParent = await seedUser(stack, fam.tenantId, "PARENT", "Golden CoParent");
    const invite = await http("POST", `${F()}/api/learners/${fam.learnerId}/team/parents/invite`, {
      token: fam.parentToken,
      body: { email: coParent.email, relationship: "parent" },
    });
    expect([200, 201], JSON.stringify(invite.json)).toContain(invite.status);
    expect(invite.json.status).toBe("ACCEPTED"); // existing user ⇒ auto-accept
    const coParentSeatId = invite.json.id as string;

    const slice = await parentSlice(fam.learnerId, fam.parentToken);
    slice.push(
      compactSpec({
        evidenceType: "parent_assessment",
        relationshipRole: "parent",
        relationshipId: coParentSeatId,
        assessorUserId: coParent.id,
        requirementScope: "member_specific",
        required: true,
        waiverAllowed: true,
      }),
    );
    await putRequirements(fam.learnerId, fam.parentToken, slice);

    // The required second-parent leg BLOCKS the baseline until their OWN
    // submission lands (negative golden: required parent invite pending).
    let view = await readiness(fam.learnerId, fam.parentToken);
    expect(view.canStart).toBe(false);
    const coParentEntry = view.required.find(
      (e: any) => e.evidenceType === "parent_assessment" && e.member?.id === coParent.id,
    );
    expect(coParentEntry, JSON.stringify(view.required)).toBeTruthy();

    // The PRIMARY parent's own (already completed) assessment cannot satisfy
    // the member-specific co-parent requirement — only that guardian's own
    // requirement-grade submission can.
    expect(coParentEntry.completionStatus).not.toBe("completed");

    // ── 5-6. Teacher invited (optional); both complete their instruments ───
    const teacher = await seedUser(stack, fam.tenantId, "TEACHER", "Golden Teacher");
    const teacherInvite = await http("POST", `${F()}/api/learners/${fam.learnerId}/team/teachers/invite`, {
      token: fam.parentToken,
      body: { email: teacher.email },
    });
    expect([200, 201]).toContain(teacherInvite.status);
    const teacherToken = await stack.signJwt({
      sub: teacher.id,
      role: "TEACHER",
      tenantId: fam.tenantId,
      email: teacher.email,
    });
    const coParentToken = await stack.signJwt({
      sub: coParent.id,
      role: "PARENT",
      tenantId: fam.tenantId,
      email: coParent.email,
    });

    // Co-parent submits their OWN parent instrument (authorized by the seat).
    await submitParentAssessment(fam.learnerId, coParentToken, {
      communicationMode: "verbal",
      attentionSpan: "variable",
    });
    const teacherRes = await http("POST", `${A()}/api/assessments/teacher`, {
      token: teacherToken,
      body: {
        learnerId: fam.learnerId,
        instrumentVersion: "teacher-v2",
        observations: "Strong reasoning aloud; stamina dips on long passages.",
        strengths: ["patterns", "verbal reasoning"],
      },
    });
    expect(teacherRes.status, JSON.stringify(teacherRes.json)).toBe(200);

    view = await readiness(fam.learnerId, fam.parentToken);
    const coParentDone = view.required.find(
      (e: any) => e.evidenceType === "parent_assessment" && e.member?.id === coParent.id,
    );
    expect(coParentDone.completionStatus).toBe("completed");

    // ── 7-8. Safe sample IEP through the hardened pipeline + human review ──
    const pdf = readFileSync(path.join(__dirname, "..", "fixtures", "iep", "sample-iep.pdf"));
    const form = new FormData();
    form.append("file", new Blob([pdf], { type: "application/pdf" }), "sample-iep.pdf");
    form.append("learnerId", fam.learnerId);
    form.append("retentionMode", "retain_30d");
    const upload = await fetch(`${A()}/api/iep/documents`, {
      method: "POST",
      headers: { authorization: `Bearer ${fam.parentToken}` },
      body: form,
    });
    const uploadJson: any = await upload.json();
    expect(upload.status, JSON.stringify(uploadJson)).toBe(200);
    expect(uploadJson.document?.extractionStatus, JSON.stringify(uploadJson.document)).toBe(
      "complete",
    );
    const ingestionId = uploadJson.ingestion?.id as string;
    expect(ingestionId).toBeTruthy();

    const ingestion = await http("GET", `${A()}/api/iep/ingestions/${ingestionId}`, {
      token: fam.parentToken,
    });
    expect(ingestion.status).toBe(200);
    const items = ingestion.json.items as any[];
    expect(items.length, JSON.stringify(ingestion.json)).toBeGreaterThan(0);

    // Guardian reviews every claim: accept all but the last, reject that one
    // (rejected history is preserved as evidence, never discarded).
    for (let i = 0; i < items.length; i++) {
      const decision = i === items.length - 1 && items.length > 1 ? "rejected" : "accepted";
      const d = await http(
        "POST",
        `${A()}/api/iep/ingestions/${ingestionId}/items/${items[i].id}/decision`,
        { token: fam.parentToken, body: { decision } },
      );
      expect(d.status, JSON.stringify(d.json)).toBe(200);
    }

    // Require the official record BEFORE finalize — the requirement blocks.
    const withDoc = await parentSlice(fam.learnerId, fam.parentToken);
    withDoc.push(
      compactSpec({
        evidenceType: "iep_document",
        requirementScope: "role_any",
        required: true,
        waiverAllowed: true,
      }),
    );
    await putRequirements(fam.learnerId, fam.parentToken, withDoc);
    view = await readiness(fam.learnerId, fam.parentToken);
    expect(view.canStart).toBe(false);
    expect(view.blockers.some((b: any) => b.code === "required_document_missing")).toBe(true);

    const finalizeIngestion = await http("POST", `${A()}/api/iep/ingestions/${ingestionId}/finalize`, {
      token: fam.parentToken,
      body: {},
    });
    expect(finalizeIngestion.status, JSON.stringify(finalizeIngestion.json)).toBe(200);
    const official = finalizeIngestion.json.officialEvidence;
    expect(official.inserted, JSON.stringify(official)).toBeGreaterThan(0);
    if (items.length > 1) expect(official.rejected).toBeGreaterThan(0);
    expect(official.bundleSnapshotId).toBeTruthy();

    // Idempotent replay: a retried finalize inserts nothing new.
    const replay = await http("POST", `${A()}/api/iep/ingestions/${ingestionId}/finalize`, {
      token: fam.parentToken,
      body: {},
    });
    expect(replay.status).toBe(200);
    expect(replay.json.officialEvidence.inserted).toBe(0);

    // ── 9. Readiness cites the exact evidence rows ─────────────────────────
    view = await readiness(fam.learnerId, fam.parentToken);
    expect(view.canStart, JSON.stringify(view.blockers)).toBe(true);
    const docEntry = view.required.find((e: any) => e.evidenceType === "iep_document");
    expect(docEntry.completionStatus).toBe("completed");
    const officialRows = await stack.sql<{ id: string; verification_status: string }>(
      `SELECT id, verification_status FROM assessment_evidence
        WHERE learner_id = $1 AND contributor_role = 'official' AND evidence_kind = 'official_iep_504'`,
      [fam.learnerId],
    );
    // Rejected reviews are ALSO materialized (as verification_status
    // "rejected" history rows) and count in `inserted` — the live bundle is
    // the non-rejected remainder.
    expect(officialRows.filter((r) => r.verification_status !== "rejected").length).toBe(
      official.inserted - official.rejected,
    );
    expect(officialRows.filter((r) => r.verification_status === "rejected").length).toBe(
      official.rejected,
    );

    // ── 10-12. Baseline: honest disclosure + deterministic responses ───────
    const keys = await bankAnswerKeys();
    const run = await runDeterministicBaseline(fam.learnerId, fam.parentToken, keys);

    // Source-mode disclosure (step 11): the session pool is the reviewed
    // bank, and the reason personalization did not run is disclosed — the UI
    // may not claim "AI-personalized baseline" against this record.
    expect(run.startBody.personalization?.poolSource).toBe("reviewed_bank");
    expect(run.startBody.personalization?.scoredSource).toBe("reviewed_bank");
    expect(run.startBody.personalization?.fallbackReason).toBe("uncalibrated_pool_not_enabled");
    expect(run.startBody.item?.sourceMode).toBe("reviewed_bank");

    // ── 13. Canonical profile revision from the learner's own responses ───
    const fin = run.finalize;
    expect(fin.adaptiveProfileVersion).toBeGreaterThanOrEqual(1);
    expect(fin.adaptiveProfileId).toBeTruthy();
    const revisionId = fin.adaptiveProfileId as string;
    // Per-subject calibration flags: no validated cut scores are registered,
    // so every subject reports an honest BAND — never an exact-grade label.
    expect(fin.subjectPlacements?.reading?.calibration).toBe("band");
    expect(fin.subjectPlacements?.reading?.exactGradeEquivalent).toBeNull();
    expect(String(fin.subjectPlacements?.reading?.bandLabel)).toMatch(/^(K|\d+)(-\d+)?$/);
    expect(fin.subjectPlacements?.math?.calibration).toBe("band");

    // ── 14. Family view serves the EXACT governing revision ────────────────
    const familyView = await http(
      "GET",
      `${A()}/api/assessments/learner/${fam.learnerId}/profile/family-view`,
      { token: fam.parentToken },
    );
    expect(familyView.status, JSON.stringify(familyView.json)).toBe(200);
    const fv = familyView.json;
    expect(fv.revisionId).toBe(revisionId);
    expect(fv.exactEnrolledGrade).toBe("6");
    expect(fv.normalizedAssessmentBand).toBe("6");
    expect(fv.targetCurriculumGrade).toBe("6");
    expect(fv.guardianReviewStatus).toBe("pending");
    expect(fv.professionalReviewStatus).toBe("not_required");
    const reading = fv.academicPlacements.find((p: any) => p.subjectKey === "reading");
    expect(reading, JSON.stringify(fv.academicPlacements)).toBeTruthy();
    // Grade-6 target preserved; independent reading access measured BELOW it.
    expect(reading.targetGrade).toBe("6");
    expect(gradeNum(reading.currentIndependentLevel)).toBeLessThan(6);
    expect(reading.calibration).toBe("band");
    const math = fv.academicPlacements.find((p: any) => p.subjectKey === "math");
    expect(math.targetGrade).toBe("6");
    expect(gradeNum(math.currentIndependentLevel)).toBe(6);

    // ── 15. Guardian acknowledges the exact revision ───────────────────────
    const ack = await http(
      "POST",
      `${A()}/api/assessments/learner/${fam.learnerId}/profile/revisions/${revisionId}/acknowledge`,
      { token: fam.parentToken, body: { decision: "approved", note: "Reviewed with Jordan" } },
    );
    expect(ack.status, JSON.stringify(ack.json)).toBe(200);
    expect(ack.json.guardianReviewStatus).toBe("acknowledged");

    // ── 16. Brain built + approved, PINNED to the revision ─────────────────
    // Finalize committed a QUEUED brain_clone_jobs row transactionally; the
    // drain delivers the readiness events, then one synchronous worker pass
    // (the loop is disabled in this stack for determinism) claims the job and
    // BUILDS the brain state — the identical code path production's poller
    // runs.
    const drain = await stack.drainAssessmentOutbox();
    expect(drain.delivered).toBeGreaterThan(0);
    const pass = await http("POST", `${stack.brainUrl}/api/brain/internal/clone-jobs/run-pass`, {
      serviceToken: INTERNAL_SERVICE_TOKEN,
      body: {},
    });
    expect(pass.status, JSON.stringify(pass.json)).toBe(200);
    expect(pass.json.stats.claimed, JSON.stringify(pass.json)).toBeGreaterThan(0);
    const approve = await http("POST", `${stack.brainUrl}/api/brain/${fam.learnerId}/approve`, {
      serviceToken: INTERNAL_SERVICE_TOKEN,
      body: { consent_given: true, rai_acknowledged: true, consent_version: "e2e-1" },
    });
    expect(approve.status, JSON.stringify(approve.json)).toBe(200);
    const brainRows = await stack.sql<{ approval_status: string; learning_profile_revision_id: string | null }>(
      `SELECT approval_status, learning_profile_revision_id FROM brain_states
        WHERE learner_id = $1 ORDER BY version DESC LIMIT 1`,
      [fam.learnerId],
    );
    expect(brainRows[0].approval_status).toBe("approved");
    expect(brainRows[0].learning_profile_revision_id).toBe(revisionId);

    // ── 17. ELA lesson: Grade-6 target, adapted reading demand, pinned ─────
    const prepare = await http("POST", `${L()}/api/learning/lesson-shell/prepare`, {
      token: fam.parentToken,
      body: { learnerId: fam.learnerId, tutorSlug: "sage", mode: "lesson" },
    });
    expect(prepare.status, JSON.stringify(prepare.json).slice(0, 800)).toBe(200);
    // The payload is in the message so a refusal names its typed reason.
    expect(["ready", "resume"], JSON.stringify(prepare.json).slice(0, 800)).toContain(prepare.json.status);
    const planRows = await stack.sql<any>(
      `SELECT profile_revision_id, profile_version, target_standard, reading_demand,
              actual_readability, content_source
         FROM adaptive_lesson_plans
        WHERE learner_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [fam.learnerId],
    );
    expect(planRows.length).toBe(1);
    const plan = planRows[0];
    // The lesson pins the EXACT acknowledged revision.
    expect(plan.profile_revision_id).toBe(revisionId);
    expect(Number(plan.profile_version)).toBe(fin.adaptiveProfileVersion);
    const target = typeof plan.target_standard === "string" ? JSON.parse(plan.target_standard) : plan.target_standard;
    expect(String(target.targetGrade ?? target.grade ?? "")).toContain("6");
    // Reading demand adapted BELOW the target; measured readability recorded.
    expect(plan.reading_demand).toBeTruthy();
    expect(gradeNum(plan.reading_demand)).toBeLessThanOrEqual(6);
    expect(plan.actual_readability).not.toBeNull();
    expect(["authored", "authored_variant", "authored_fallback", "generated"]).toContain(plan.content_source);

    // ── 18. Care-team signals alone never raise delivery (VD9) ─────────────
    // An upward delivery raise needs independent evidence from at least two
    // COMPLETED lesson sessions on the signalled skills. These grade-6
    // mastery signals have none behind them, so the candidates route must
    // propose no delivery change (the positive raise, from real sessions, is
    // the learning-loop lane's).
    const signals = ["rl.6.1", "rl.6.2", "rl.6.3"].map((skill, i) => ({
      source: "lesson",
      metric: "mastery_signal",
      value: 0.74 + i * 0.02,
      summary: `Mastery moved on ccss-ela.6.${skill}`,
      metadata: {
        skillId: `ccss-ela.6.${skill}`,
        subjectId: "reading",
        subjectKey: "reading",
        before: 0.5,
        after: 0.74 + i * 0.02,
        levelBefore: "approaching",
        levelAfter: "on_grade_level",
        confidence: 0.82,
      },
    }));
    const gen = await http("POST", `${R()}/api/recommendations/candidates`, {
      headers: {
        "x-service-token": INTERNAL_SERVICE_TOKEN,
        "x-internal-service": "learning-svc",
        "x-aivo-audience": "recommendation-svc",
      },
      body: {
        learnerId: fam.learnerId,
        signals,
        currentProfile: {
          gradeBand: "6",
          deliveryLevels: { reading: String(reading.currentIndependentLevel) },
          deliveryLevel: String(reading.currentIndependentLevel),
        },
      },
    });
    expect(gen.status, JSON.stringify(gen.json).slice(0, 600)).toBe(200);
    expect(
      (gen.json.recommendations as any[]).filter((r) => r.type === "delivery_level_change"),
      JSON.stringify(gen.json.recommendations),
    ).toEqual([]);

    // ── 19. The baseline's reading placement → ONE recommendation, two
    // audiences. The baseline measured reading access below the grade-6
    // target and queued a parent-consent placement recommendation for it.
    const pending = await http("GET", `${R()}/api/recommendations/learner/${fam.learnerId}?status=PENDING`, {
      token: fam.parentToken,
    });
    expect(pending.status, JSON.stringify(pending.json).slice(0, 600)).toBe(200);
    const rec = (pending.json.recommendations as any[]).find(
      (r) =>
        r.type === "delivery_level_change" &&
        (r.proposedValue?.subjectKey ?? r.proposedValue?.subjectId) === "reading",
    );
    expect(rec, JSON.stringify((pending.json.recommendations as any[]).map((r) => ({ type: r.type, title: r.title, proposedValue: r.proposedValue })))).toBeTruthy();

    // Parent and teacher see the SAME recommendation with audience copy.
    const parentList = await http("GET", `${R()}/api/recommendations/learner/${fam.learnerId}?status=PENDING`, {
      token: fam.parentToken,
    });
    expect(parentList.status).toBe(200);
    const parentRec = (parentList.json.recommendations as any[]).find((r) => r.id === rec.id);
    expect(parentRec).toBeTruthy();
    expect(parentRec.parentSummary).toBeTruthy();
    const teacherList = await http("GET", `${R()}/api/recommendations/learner/${fam.learnerId}?status=PENDING`, {
      token: teacherToken,
    });
    expect(teacherList.status).toBe(200);
    const teacherRec = (teacherList.json.recommendations as any[]).find((r) => r.id === rec.id);
    expect(teacherRec, "teacher sees the same recommendation").toBeTruthy();

    // ── 20-21. Accept → NEW revision → next lesson pins it ─────────────────
    const accept = await http("POST", `${R()}/api/recommendations/${rec.id}/accept`, {
      token: fam.parentToken,
      body: {},
    });
    expect(accept.status, JSON.stringify(accept.json)).toBe(200);
    // A placement recommendation reaches brain-svc as a typed owner command
    // through recommendation-svc's outbox (CC-08); the stack boots with jobs
    // off, so the outbox is drained here the way production's worker does.
    expect(["APPLYING", "APPLIED"]).toContain(accept.json.recommendation.status);
    const recDrain = await sidecar("/drain-recommendation-outbox", {});
    const applied = await http("GET", `${R()}/api/recommendations/learner/${fam.learnerId}?status=APPLIED`, {
      token: fam.parentToken,
    });
    expect(applied.status).toBe(200);
    expect(
      (applied.json.recommendations as any[]).some((r) => r.id === rec.id),
      `accepted placement not applied after the outbox drain: ${JSON.stringify(recDrain)}`,
    ).toBe(true);
    const newRevRows = await stack.sql<{ id: string; profile_version: number; revision_reason: string }>(
      `SELECT id, profile_version, revision_reason FROM learner_adaptive_profiles
        WHERE learner_id = $1 ORDER BY profile_version DESC LIMIT 1`,
      [fam.learnerId],
    );
    expect(newRevRows[0].profile_version).toBe(fin.adaptiveProfileVersion + 1);
    expect(newRevRows[0].revision_reason).toBe("recommendation_effect");
    const newRevisionId = newRevRows[0].id;

    const prepare2 = await http("POST", `${L()}/api/learning/lesson-shell/prepare`, {
      token: fam.parentToken,
      body: { learnerId: fam.learnerId, tutorSlug: "sage", mode: "lesson", startFresh: true },
    });
    expect(prepare2.status, JSON.stringify(prepare2.json).slice(0, 500)).toBe(200);
    const planRows2 = await stack.sql<any>(
      `SELECT profile_revision_id FROM adaptive_lesson_plans
        WHERE learner_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [fam.learnerId],
    );
    expect(planRows2[0].profile_revision_id).toBe(newRevisionId);
  });

  // ═══════════════════════════════════════════════════════════════════════
  // Negative golden scenarios
  // ═══════════════════════════════════════════════════════════════════════

  test("G2: duplicate parent invite is idempotent; a second co-parent seat never duplicates", async () => {
    const fam = await newFamily("6");
    const coParent = await seedUser(stack, fam.tenantId, "PARENT", "Dup CoParent");
    const first = await http("POST", `${F()}/api/learners/${fam.learnerId}/team/parents/invite`, {
      token: fam.parentToken,
      body: { email: coParent.email },
    });
    expect([200, 201]).toContain(first.status);
    const again = await http("POST", `${F()}/api/learners/${fam.learnerId}/team/parents/invite`, {
      token: fam.parentToken,
      body: { email: coParent.email },
    });
    expect(again.status).toBe(200);
    expect(again.json.idempotent).toBe(true);
    const seats = await stack.sql<{ n: number }>(
      `SELECT count(*)::int AS n FROM learner_parents
        WHERE learner_id = $1 AND user_id = $2 AND status IN ('PENDING','ACCEPTED','ACTIVE')`,
      [fam.learnerId, coParent.id],
    );
    expect(Number(seats[0].n)).toBe(1);
  });

  test("G3: structurally unsafe documents are rejected before storage", async () => {
    const fam = await newFamily("6");
    for (const [file, expectedStatus, code] of [
      ["unsafe-active-content.pdf", 422, "pdf_active_content"],
      ["encrypted.pdf", 422, "pdf_encrypted"],
      ["not-a-pdf.pdf", 415, "magic_mismatch"],
    ] as const) {
      const bytes = readFileSync(path.join(__dirname, "..", "fixtures", "iep", file));
      const form = new FormData();
      form.append("file", new Blob([bytes], { type: "application/pdf" }), file);
      form.append("learnerId", fam.learnerId);
      const res = await fetch(`${A()}/api/iep/documents`, {
        method: "POST",
        headers: { authorization: `Bearer ${fam.parentToken}` },
        body: form,
      });
      const json: any = await res.json();
      expect(res.status, `${file}: ${JSON.stringify(json)}`).toBe(expectedStatus);
      expect(json.code).toBe(code);
    }
  });

  test("G4: legacy AI-parse IEP routes are retired (410) and cannot move placement", async () => {
    const fam = await newFamily("6");
    const res = await http("POST", `${A()}/api/iep/parse`, {
      token: fam.parentToken,
      body: {
        learnerId: fam.learnerId,
        documentText: "recommendedFunctioningLevel: INTENSIVE",
      },
    });
    expect(res.status).toBe(410);
    expect(res.json.error).toBe("gone");
    const learnerRows = await stack.sql<{ functioning_level: string }>(
      `SELECT functioning_level FROM learners WHERE id = $1`,
      [fam.learnerId],
    );
    expect(learnerRows[0].functioning_level).toBe("STANDARD");
  });

  test("G5: duplicate baseline finalize replays idempotently", async () => {
    const fam = await newFamily("6");
    // Consent is a precondition here, not the subject (G1 covers it).
    await grantGuardianConsent(fam);
    await submitParentAssessment(fam.learnerId, fam.parentToken);
    const keys = await bankAnswerKeys();
    const run = await runDeterministicBaseline(fam.learnerId, fam.parentToken, keys);
    const again = await http("POST", `${A()}/api/baseline/${fam.learnerId}/finalize`, {
      token: fam.parentToken,
      body: { sessionId: run.sessionId },
    });
    expect(again.status).toBe(200);
    expect(again.json.alreadyFinalized).toBe(true);
    expect(again.json.adaptiveProfileVersion).toBe(run.finalize.adaptiveProfileVersion);
  });

  test("G6: a superseded revision cannot be acknowledged (typed 409 with the current identity)", async () => {
    const fam = await newFamily("6");
    // Consent is a precondition here, not the subject (G1 covers it).
    await grantGuardianConsent(fam);
    await submitParentAssessment(fam.learnerId, fam.parentToken);
    const keys = await bankAnswerKeys();
    const run = await runDeterministicBaseline(fam.learnerId, fam.parentToken, keys);
    const rev1 = run.finalize.adaptiveProfileId as string;
    // A rebaseline appends v2; acknowledging v1 afterward must refuse.
    await stack.sql(
      `UPDATE learner_profiles SET rebaseline_requested_at = now() WHERE learner_id = $1`,
      [fam.learnerId],
    );
    const run2 = await runDeterministicBaseline(fam.learnerId, fam.parentToken, keys);
    expect(run2.finalize.adaptiveProfileVersion).toBe(run.finalize.adaptiveProfileVersion + 1);
    const stale = await http(
      "POST",
      `${A()}/api/assessments/learner/${fam.learnerId}/profile/revisions/${rev1}/acknowledge`,
      { token: fam.parentToken, body: { decision: "approved" } },
    );
    expect(stale.status).toBe(409);
    expect(stale.json.error).toBe("revision_superseded");
    expect(stale.json.currentRevisionId).toBe(run2.finalize.adaptiveProfileId);
  });
});
