import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  classifySubmitResult,
  submittedDisplay,
  firstMissingStep,
  missingIdsForSection,
  isBaselinePrereqIncomplete,
  type ResultShape,
  type SubmitResponseShape,
} from "../lib/assessmentSubmission.ts";
import {
  AssessmentSubmitOutbox,
  type KeyValueStore,
} from "../lib/assessmentSubmitOutbox.ts";
import {
  ASSESSMENT_SECTIONS,
  answerKey,
  readAnswer,
} from "../../../web/src/lib/assessment/instrument.ts";

/**
 * Mobile submission truth (task phase 4 MOBILE; defects M-01/D1-D9).
 *
 * The old AssessmentForm called onComplete() straight after the LAST section
 * PATCH — no review, no attestation, no api.submitAssessment — so the mobile
 * "thank you, shared with the AIVO team" panel showed for assessments the
 * server still considered DRAFTS, and baseline readiness never saw them. It
 * also kept local answers keyed by BARE question id, so `mode` collided
 * between the communicationMode and deviceInteraction sections and a saved
 * draft rehydrated wrong.
 *
 * The RN component harness is dep-gated (jest-expo — see jest.config.cjs), so
 * these tests pin the contract the same way the other node:test suites do:
 * the pure decision layer (lib/assessmentSubmission, lib/assessmentSubmitOutbox)
 * is exercised directly, and the component wiring is pinned with static
 * source-contract assertions (contract.test.ts style).
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../.."); // apps/mobile/src/__tests__ → repo root
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8");

const formSrc = read("apps/mobile/src/components/AssessmentForm.tsx");
const baselineSrc = read("apps/mobile/src/screens/Baseline.tsx");
const assessmentScreenSrc = read("apps/mobile/src/screens/Assessment.tsx");
const onboardingSrc = read("apps/mobile/src/screens/Onboarding.tsx");
const appSrc = read("apps/mobile/App.tsx");
const en = JSON.parse(read("apps/web/messages/en.json"));

const SECTION_KEYS = ASSESSMENT_SECTIONS.map((s) => s.key);

/** Slice `src` between two markers (both must exist), for scoped assertions. */
function between(src: string, from: string, to: string): string {
  const a = src.indexOf(from);
  const b = src.indexOf(to, a + from.length);
  assert.ok(a >= 0, `marker not found: ${from}`);
  assert.ok(b > a, `marker not found after ${from}: ${to}`);
  return src.slice(a, b);
}

// ─────────────────────────────────────────────────────────────────────────────
// (a) The final section save must NOT submit or complete the flow.
// ─────────────────────────────────────────────────────────────────────────────

test("(a) advance() saves a section and steps forward — it never submits and never calls onComplete", () => {
  const advance = between(formSrc, "const advance = async ()", "// ── Review");
  assert.match(advance, /api\.patchAssessmentSection\(/, "advance must save via the section PATCH");
  assert.ok(!advance.includes("submitAssessment"), "advance must not submit");
  assert.ok(!advance.includes("onComplete"), "advance must not complete the flow");
  // After the last section, advance lands on the REVIEW step (step + 1 ===
  // reviewStep === stepKeys.length; the parent flow's education-context step
  // is included in stepKeys) — there is no branch that skips review.
  assert.match(advance, /setStep\(step \+ 1\)/);
  assert.match(formSrc, /const reviewStep = stepKeys\.length/);
});

test("(a) onComplete is only reachable from the submitted panel's CTA", () => {
  // Every onPress={onComplete} lives in the `if (ack)` panels, which render
  // only after acceptAck() — i.e. after a durable server acknowledgement.
  const beforeAck = between(formSrc, "export function AssessmentForm", "if (ack) {");
  assert.ok(!/onPress=\{onComplete\}/.test(beforeAck), "no onComplete CTA before the ack panels");
  const panels = between(formSrc, "if (ack) {", "// ── Queued offline");
  assert.match(panels, /onPress=\{onComplete\}/);
});

// ─────────────────────────────────────────────────────────────────────────────
// (b) Submit is called exactly once, with the respondent relationship.
// ─────────────────────────────────────────────────────────────────────────────

test("(b) exactly one api.submitAssessment call site, carrying { relationship: respondentRole }", () => {
  const calls = formSrc.match(/api\.submitAssessment\(/g) ?? [];
  assert.equal(calls.length, 1, "exactly one submit call site");
  assert.match(formSrc, /api\.submitAssessment\(learnerId, \{ relationship: respondentRole \}\)/);
  // Double-submit guard + attestation gate on the one path that submits.
  const doSubmit = between(formSrc, "const doSubmit", "if (loaded.status");
  assert.match(doSubmit, /if \(!attested \|\| submitting\) return/);
});

test("(b) retries reuse the SAME submission — the retry path is doSubmit again, never a second flow", () => {
  // The failure state renders t("submitFailed") and the SUBMIT CTA stays wired
  // to doSubmit; there is no alternate submit endpoint or duplicated call.
  assert.match(formSrc, /t\("submitFailed"\)/);
  assert.match(formSrc, /onPress=\{\(\) => \{ void doSubmit\(\); \}\}/);
});

test("(b) classifySubmitResult maps the envelope faithfully (no fake success)", () => {
  const ok = (syncStatus: string): ResultShape<SubmitResponseShape> => ({
    status: "success",
    data: { submitted: true, syncStatus },
  });
  assert.deepEqual(classifySubmitResult(ok("synced"), SECTION_KEYS), { kind: "submitted", syncStatus: "synced" });
  assert.deepEqual(classifySubmitResult(ok("sync_pending"), SECTION_KEYS), { kind: "submitted", syncStatus: "sync_pending" });
  // 422 INCOMPLETE with missing[] → incomplete + first missing section step.
  const incomplete: ResultShape<SubmitResponseShape> = {
    status: "error",
    error: {
      code: "INCOMPLETE",
      message: "Some required questions are unanswered.",
      missing: ["deviceInteraction.mode", "responseMethod.method"],
      ref: "AIVO-422-INCOMPLETE",
    },
  };
  const out = classifySubmitResult(incomplete, SECTION_KEYS);
  assert.equal(out.kind, "incomplete");
  if (out.kind === "incomplete") {
    assert.equal(out.firstMissingStep, SECTION_KEYS.indexOf("deviceInteraction"));
    assert.deepEqual(missingIdsForSection(out.missing, "deviceInteraction"), ["mode"]);
  }
  // Offline: the fetch never reached the server.
  assert.deepEqual(
    classifySubmitResult({ status: "error", error: { code: "NETWORK", message: "Network error" } }, SECTION_KEYS),
    { kind: "offline" },
  );
  // Anything else is an honest failure.
  assert.deepEqual(
    classifySubmitResult({ status: "error", error: { code: "SVC_500", message: "boom" } }, SECTION_KEYS),
    { kind: "failed" },
  );
  // A success envelope with no data must NOT be treated as submitted.
  assert.deepEqual(classifySubmitResult({ status: "success" }, SECTION_KEYS), { kind: "failed" });
});

test("(b) firstMissingStep tolerates unknown keys and empty lists", () => {
  assert.equal(firstMissingStep([], SECTION_KEYS), -1);
  assert.equal(firstMissingStep(["nonexistent.key"], SECTION_KEYS), -1);
  assert.equal(firstMissingStep(["nonexistent.key", "communicationMode.mode"], SECTION_KEYS), SECTION_KEYS.indexOf("communicationMode"));
});

// ─────────────────────────────────────────────────────────────────────────────
// (c) The success panel requires syncStatus === "synced".
// ─────────────────────────────────────────────────────────────────────────────

test("(c) only 'synced' earns the completed display — every other status is pending", () => {
  assert.equal(submittedDisplay("synced"), "completed");
  assert.equal(submittedDisplay("sync_pending"), "sync_pending");
  assert.equal(submittedDisplay("sync_failed"), "sync_pending");
  assert.equal(submittedDisplay("submitted"), "sync_pending");
  assert.equal(submittedDisplay(""), "sync_pending");
});

test("(c) the green panel copy is only in the completed branch and says shared-with-team", () => {
  const panels = between(formSrc, "if (ack) {", "// ── Queued offline");
  const completedBranch = between(panels, 'if (display === "completed")', "// Durably accepted but still syncing");
  assert.match(completedBranch, /submittedSyncedBody/);
  const pendingBranch = panels.slice(panels.indexOf("// Durably accepted but still syncing"));
  assert.ok(!pendingBranch.includes("submittedSyncedBody"), "pending branch must not show the success copy");
  assert.equal(
    en.mobile.components.assessmentForm.submittedSyncedBody,
    "Your assessment for {name} has been shared with the Aivo team. It helps tailor their learning.",
  );
});

test("(c) the Assessment screen no longer owns a local thank-you — the canonical panel lives in the form", () => {
  assert.ok(!assessmentScreenSrc.includes("useState"), "screen holds no local done state");
  assert.ok(!/thankYou/.test(assessmentScreenSrc), "screen renders no local thank-you panel");
  assert.match(assessmentScreenSrc, /respondentRole=\{respondentRole\}/);
  assert.match(assessmentScreenSrc, /detail\?\.assessRole \?\? role/, "invite role wins, session role is the fallback");
});

// ─────────────────────────────────────────────────────────────────────────────
// (d) sync_pending shows the honest amber pending state, not success.
// ─────────────────────────────────────────────────────────────────────────────

test("(d) the pending branch renders 'Submitted — syncing' with a manual check-again (no infinite spinner)", () => {
  const panels = between(formSrc, "if (ack) {", "// ── Queued offline");
  assert.match(panels, /syncPendingTitle/);
  assert.match(panels, /t\("checkAgain"\)/);
  assert.equal(en.mobile.components.assessmentForm.syncPendingTitle, "Submitted — syncing");
  assert.match(en.mobile.components.assessmentForm.syncPendingBody, /doesn.t count/i);
  // check-again re-fetches the canonical assessment state.
  const check = between(formSrc, "const checkAgain", "// One automatic follow-up");
  assert.match(check, /api\.getOrCreateParentAssessment\(learnerId\)/);
});

test("(d) an offline submit is queued durably and shown as pending — never success", () => {
  const doSubmit = between(formSrc, "const doSubmit", "if (loaded.status");
  assert.match(doSubmit, /assessmentSubmitOutbox\.enqueue\(\{ learnerId, relationship: respondentRole \}\)/);
  assert.match(doSubmit, /setQueued\(true\)/);
  // The queued panel has no onComplete escape and no success copy.
  const queuedPanel = between(formSrc, "if (queued) {", "const isReview");
  assert.ok(!queuedPanel.includes("onComplete"), "queued state cannot advance the flow");
  assert.ok(!queuedPanel.includes("submittedSyncedBody"));
  assert.match(queuedPanel, /queuedTitle/);
  // Reconnect retry via the existing AppState foreground pattern.
  assert.match(formSrc, /AppState\.addEventListener\("change"/);
  assert.match(en.mobile.components.assessmentForm.queuedBody, /doesn.t count until it.s confirmed/i);
  // P04: the promise is exactly what the owner-scoped queue does — it is sent
  // when the device is online AND the account that queued it is signed in.
  assert.match(en.mobile.components.assessmentForm.queuedBody, /back online and signed in/);
});

test("(d) P04: an owner-scoped AssessmentSubmitOutbox shows and sends ONLY the signed-in account's submit, and keeps it across sign-out", async () => {
  const bag = new Map<string, string>();
  const store: KeyValueStore = {
    async getItem(k) { return bag.has(k) ? (bag.get(k) as string) : null; },
    async setItem(k, v) { bag.set(k, v); },
    async removeItem(k) { bag.delete(k); },
  };
  let account: string | null = "parent-a";
  const outbox = new AssessmentSubmitOutbox(store, undefined, undefined, { accountScope: () => account });
  await outbox.enqueue({ learnerId: "kid", relationship: "parent" });
  assert.equal((await outbox.list())[0].accountId, "parent-a");

  const sent: string[] = [];
  const okFetch = (async (_url: string, init: RequestInit) => {
    sent.push((init.headers as Record<string, string>).Authorization);
    return { status: 200 } as Response;
  }) as unknown as typeof fetch;

  // Signed out: invisible and never sent; sign-out keeps the owned entry.
  account = null;
  assert.equal(await outbox.pending("kid"), null);
  assert.equal(await outbox.purgeForSignOut("parent-a"), 1);
  assert.deepEqual(await outbox.flush({ fetchFn: okFetch, apiBase: "https://api.test", authHeader: "Bearer none" }), { sent: 0, kept: 1, deadLettered: 0 });
  // A co-parent on the same device queues their own submit for the same child.
  account = "parent-b";
  assert.equal(await outbox.pending("kid"), null, "another account's queued submit is never shown");
  await outbox.enqueue({ learnerId: "kid", relationship: "caregiver" });
  assert.equal((await outbox.list()).length, 2, "one entry per (account, learner)");
  await outbox.flush({ fetchFn: okFetch, apiBase: "https://api.test", authHeader: "Bearer b" });
  assert.deepEqual(sent, ["Bearer b"]);
  // The original account returns: its own submit goes under its own token.
  account = "parent-a";
  assert.equal((await outbox.pending("kid"))?.relationship, "parent");
  await outbox.flush({ fetchFn: okFetch, apiBase: "https://api.test", authHeader: "Bearer a" });
  assert.deepEqual(sent, ["Bearer b", "Bearer a"]);
  assert.deepEqual(await outbox.list(), []);
});

test("(d) AssessmentSubmitOutbox: durable, idempotent per learner, honest flush semantics", async () => {
  const bag = new Map<string, string>();
  const store: KeyValueStore = {
    async getItem(k) { return bag.has(k) ? (bag.get(k) as string) : null; },
    async setItem(k, v) { bag.set(k, v); },
    async removeItem(k) { bag.delete(k); },
  };
  const outbox = new AssessmentSubmitOutbox(store);

  await outbox.enqueue({ learnerId: "l1", relationship: "caregiver" });
  await outbox.enqueue({ learnerId: "l1", relationship: "caregiver" }); // de-dupes
  await outbox.enqueue({ learnerId: "l2", relationship: "teacher" });
  assert.equal((await outbox.list()).length, 2);
  assert.equal((await outbox.pending("l1"))?.relationship, "caregiver");

  // Offline flush: everything survives (durable across app restarts by store).
  const offline = await outbox.flush({
    fetchFn: (async () => { throw new Error("offline"); }) as unknown as typeof fetch,
    apiBase: "https://api.test",
    authHeader: "Bearer t",
  });
  assert.deepEqual(offline, { sent: 0, kept: 2, deadLettered: 0 });

  // Online flush: POSTs the real submit endpoint with the queued relationship,
  // and only a 2xx removes an entry.
  const calls: Array<{ url: string; body: unknown; auth: string | undefined }> = [];
  const okFetch = (async (url: string, init: RequestInit) => {
    calls.push({
      url,
      body: JSON.parse(String(init.body)),
      auth: (init.headers as Record<string, string>).Authorization,
    });
    return { status: 200 } as Response;
  }) as unknown as typeof fetch;
  const sentRes = await outbox.flush({ fetchFn: okFetch, apiBase: "https://api.test", authHeader: "Bearer t" });
  assert.deepEqual(sentRes, { sent: 2, kept: 0, deadLettered: 0 });
  assert.equal(calls[0].url, "https://api.test/api/assessments/l1/submit");
  assert.deepEqual(calls[0].body, { relationship: "caregiver" });
  assert.equal(calls[0].auth, "Bearer t");
  assert.equal(await outbox.pending("l1"), null);

  // Permanent 4xx dead-letters after maxAttempts instead of wedging the queue.
  await outbox.enqueue({ learnerId: "l3", relationship: "therapist" });
  const forbidden = (async () => ({ status: 403 }) as Response) as unknown as typeof fetch;
  const first = await outbox.flush({ fetchFn: forbidden, apiBase: "https://api.test", maxAttempts: 2 });
  assert.deepEqual(first, { sent: 0, kept: 1, deadLettered: 0 });
  const second = await outbox.flush({ fetchFn: forbidden, apiBase: "https://api.test", maxAttempts: 2 });
  assert.deepEqual(second, { sent: 0, kept: 0, deadLettered: 1 });
  assert.equal((await outbox.deadLetters())[0].learnerId, "l3");
});

// ─────────────────────────────────────────────────────────────────────────────
// (e) Namespaced answer keys — regression for the cross-section `mode` collision.
// ─────────────────────────────────────────────────────────────────────────────

test("(e) bare ids are NOT unique across sections; answerKey disambiguates them", () => {
  const bareIds = ASSESSMENT_SECTIONS.flatMap((s) => s.questions.map((q) => q.id));
  assert.ok(new Set(bareIds).size < bareIds.length, "the shared instrument really has colliding bare ids");
  assert.notEqual(answerKey("communicationMode", "mode"), answerKey("deviceInteraction", "mode"));
  // readAnswer resolves the namespaced key first, with bare-id legacy fallback.
  const answers = { "communicationMode.mode": "verbal", "deviceInteraction.mode": "eye_gaze" };
  assert.equal(readAnswer(answers, "communicationMode", "mode"), "verbal");
  assert.equal(readAnswer(answers, "deviceInteraction", "mode"), "eye_gaze");
  assert.equal(readAnswer({ mode: "legacy" }, "communicationMode", "mode"), "legacy");
});

test("(e) AssessmentForm writes with answerKey and reads with readAnswer — no bare-keyed state", () => {
  assert.match(formSrc, /const k = answerKey\(section\.key, q\.id\)/, "writes use the namespaced key");
  assert.match(formSrc, /readAnswer\(answers, sec(tion)?\.key, q\.id\)/, "reads resolve via readAnswer");
  // The old collision pattern must be gone: no direct bare-id indexing of the
  // answers bag anywhere in the component.
  assert.ok(!/answers\[q\.id\]/.test(formSrc), "no bare answers[q.id] access");
  assert.ok(!/\{ \.\.\.prev, \[q\.id\]:/.test(formSrc), "no bare-keyed setAnswers writes");
});

// ─────────────────────────────────────────────────────────────────────────────
// (f) Baseline start 409 → neutral child-safe waiting state.
// ─────────────────────────────────────────────────────────────────────────────

test("(f) isBaselinePrereqIncomplete detects the 409 through the shared transport envelope", () => {
  // viaServiceWrite surfaces a non-ok body as SVC_<status> + message from
  // body.error + details = the whole body (lib/api/wire/transport.ts).
  const viaTransport = {
    code: "SVC_409",
    message: "baseline_prerequisites_incomplete",
    ref: "AIVO-SVC-409",
    details: {
      error: "baseline_prerequisites_incomplete",
      code: "baseline_prerequisites_incomplete",
      readiness: { canStart: false },
    },
  };
  assert.equal(isBaselinePrereqIncomplete(viaTransport), true);
  // details-only marker (message shaped differently) still detects.
  assert.equal(
    isBaselinePrereqIncomplete({ code: "SVC_409", message: "conflict", details: { code: "baseline_prerequisites_incomplete" } }),
    true,
  );
  // verbatim envelope (code passed straight through) detects too.
  assert.equal(isBaselinePrereqIncomplete({ code: "baseline_prerequisites_incomplete", message: "x" }), true);
  // Other 409s / errors do NOT masquerade as the waiting state.
  assert.equal(isBaselinePrereqIncomplete({ code: "SVC_409", message: "response_rejected" }), false);
  assert.equal(isBaselinePrereqIncomplete({ code: "SERVICE_UNREACHABLE", message: "down" }), false);
  assert.equal(isBaselinePrereqIncomplete(undefined), false);
  assert.equal(isBaselinePrereqIncomplete(null), false);
});

test("(f) Baseline maps the prerequisite 409 to the waiting phase with a refresh", () => {
  assert.match(baselineSrc, /isBaselinePrereqIncomplete\(r\.error\)/);
  assert.match(baselineSrc, /setPhase\("waiting"\)/);
  const waiting = between(baselineSrc, 'if (phase === "waiting")', 'if (phase === "error")');
  assert.match(waiting, /t\("waitingTitle"\)/);
  assert.match(waiting, /t\("waitingBody"\)/);
  assert.match(waiting, /onPress=\{start\}/, "refresh re-checks the gate");
  // No scored items and no error styling in the waiting branch.
  assert.ok(!waiting.includes("choices"), "waiting renders no items");
});

test("(f) waiting copy is the mandated child-safe wording and never blames or names adults", () => {
  const copy = en.mobile.pages.baseline;
  assert.equal(copy.waitingTitle, "A grown-up is getting your learning adventure ready!");
  assert.match(copy.waitingBody, /^You haven't done anything wrong\./);
  const all = `${copy.waitingTitle} ${copy.waitingBody} ${copy.waitingRefresh}`.toLowerCase();
  for (const blame of ["mom", "dad", "parent", "teacher", "therapist", "caregiver", "late", "fault", "blame", "waiting on"]) {
    assert.ok(!all.includes(blame), `waiting copy must not include "${blame}"`);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Wiring: invite role threading + onboarding gate + attestation + i18n keys.
// ─────────────────────────────────────────────────────────────────────────────

test("App.tsx routes signed-in invitations through SignedInAdultInvitation without discarding role context", () => {
  assert.ok(!appSrc.includes("(_r, learner)"), "the accepted role must not be thrown away");
  assert.match(appSrc, /<SignedInAdultInvitation[\s\S]*token=\{pendingInviteToken\}/);
});

test("Onboarding gates the post-assessment phase behind the form's explicit submit tail", () => {
  assert.match(onboardingSrc, /respondentRole=\{role\}/);
  // Web-sequence parity: the submit tail advances to the CONTRIBUTORS station
  // for every family (it used to jump to the baseline whenever readiness
  // allowed, which skipped the invite step on the default path), still
  // exclusively from AssessmentForm's onComplete — a section save never advances.
  assert.match(onboardingSrc, /onComplete=\{\(\) => advance\("contributors", learnerId\)\}/);
  assert.ok(!/"baseline" : "contributors"/.test(onboardingSrc), "readiness must not skip the contributor station");
  // No other call site flips the phase past the assessment.
  assert.ok(!/setPhase\("contributors"\)/.test(onboardingSrc), "contributors must only be reached via the durable advance()");
});

test("attestation is a checkbox with role-appropriate wording, required before submit", () => {
  assert.match(formSrc, /accessibilityRole="checkbox"/);
  assert.match(formSrc, /disabled=\{!attested \|\| submitting\}/);
  const f = en.mobile.components.assessmentForm;
  for (const k of ["attestationParent", "attestationCaregiver", "attestationTeacher", "attestationTherapist", "attestationGeneric"]) {
    assert.equal(typeof f[k], "string");
    assert.match(f[k], /\{name\}/);
  }
  assert.match(f.attestationParent, /my own experience/i);
  assert.match(f.attestationTeacher, /classroom/i);
});

test("every new assessmentForm string is in the shared en catalog (no hardcoded copy)", () => {
  const f = en.mobile.components.assessmentForm;
  for (const k of [
    "review", "reviewEyebrow", "reviewTitle", "reviewSub", "reviewAnswered", "edit", "editSectionA11y",
    "submit", "submitting", "submitFailed", "incomplete", "submittedTitle", "submittedSyncedBody",
    "syncPendingTitle", "syncPendingBadge", "syncPendingBody", "checkAgain", "checking",
    "queuedTitle", "queuedBadge", "queuedBody", "sendNow", "yourLearner",
  ]) {
    assert.equal(typeof f[k], "string", `mobile.components.assessmentForm.${k} missing`);
    assert.ok(f[k].length > 0);
  }
});

test("review step lists sections with answered counts and per-section jump links", () => {
  const review = between(formSrc, "if (isReview)", "// ── Section questionnaire");
  assert.match(review, /SECTIONS\.map\(\(sec, i\)/);
  assert.match(review, /answeredCount\(sec\)/);
  // Jump links honor the education-context offset in the parent flow.
  assert.match(review, /onPress=\{\(\) => setStep\(hasEdu \? i \+ 1 : i\)\}/, "jump link edits that section");
  assert.match(review, /reviewAnswered/);
});
