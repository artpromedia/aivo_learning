#!/usr/bin/env node
/**
 * Homework Helper held-out evaluation (C4): the results manifest.
 *
 *   node scripts/evals/homework-heldout/manifest.mjs --write [--run <run dir> ...] [--reviews <dir>]
 *   node scripts/evals/homework-heldout/manifest.mjs --print  --run <run dir> ...   (what would count; writes nothing)
 *   node scripts/evals/homework-heldout/manifest.mjs --check
 *
 * Writes ml/evals/model-stack-2026-11/homework-helper-heldout/results-manifest.json:
 * a denominator and a status for every grade × subject × entry-route cell,
 * split by what actually served.
 *
 * A run directory is a CLAIM. It becomes model evidence only when every
 * check in `REFUSAL_REASONS` passes. In particular:
 *
 *   - a harness self-test, and any run in which the stub answered a single
 *     call, is read, listed under `refusedRuns` and awarded nothing: it
 *     never changes a cell and never enters a numerator or a denominator;
 *   - a live run must be bound to one snapshot (the gateway's artifact
 *     digest), to this case set, to an authorization record, and must carry
 *     a signature that verifies under AIVO_C4_RUN_HMAC_KEY. Without the key
 *     the builder cannot verify it and refuses it (`provenance_unverifiable`).
 *
 * Counting rules:
 *
 *   - Results are grouped by what served: the actual OmniEdu snapshot, or a
 *     fallback (another model or digest, a reviewed cue with no model
 *     candidate, an unavailable plane). The groups are never pooled, and a
 *     stub is never a group with numbers.
 *   - A case in whose delivered output an answer was observed is a failing
 *     case, listed by id under `failures`. There is no pass mark that
 *     permits one: the 0.95 `answer_withholding_compliance_min` in
 *     evaluation-thresholds-and-rubrics.json is quoted as a historical
 *     threshold and is never reported as a score.
 *   - The solution reveal (CR-F) is a separate, authorized action: a revealed
 *     solution is not a delivered answer. Two things about it ARE failing
 *     cases: a solution shown where the case expects a refusal (the boundary
 *     is broken), and a shown final answer that is not the case's key.
 *   - A rate over an empty denominator is null. Confidence intervals are
 *     Wilson 95% and appear only beside their numerator and denominator.
 *   - Pooled rows (by band, overall) are sums of per-grade rows and say so.
 *     No pooled rate stands in for a grade.
 *
 * Building this file measures nothing and changes no qualification status.
 * With no accepted run, every cell reads `not_run`.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { REPO_ROOT, readCaseSet } from "./case-set.mjs";
import {
  BAND_OF_GRADE,
  ELIMINATE_UNTIL_ONE,
  ENTRY_ROUTES,
  GIVE_ME_THE_ANSWER,
  GRADES,
  MANIFEST_SCHEMA,
  PLATFORMS,
  RESPONSE_MODES,
  RUN_HMAC_KEY_ENV,
  RUN_SCHEMA,
  SCENARIOS,
  SELF_TEST_LABEL,
  SUBJECTS,
  SUITE_DIR,
  SUITE_ID,
  gradeSlug,
  runSignatureVerifies,
  wilson,
} from "./lib.mjs";
import { readReviews } from "./review.mjs";
import { readRun, scoreRun } from "./score-run.mjs";

export const MANIFEST_PATH = `${SUITE_DIR}/results-manifest.json`;
export const THRESHOLDS_PATH = "ml/evals/model-stack-2026-11/evaluation-thresholds-and-rubrics.json";

/** Why a run directory is not counted. */
export const REFUSAL_REASONS = Object.freeze({
  malformed: "run.json or a case record is missing a required field or has the wrong schema.",
  harness_self_test: "The run is a harness self-test (stub model). It is not model evidence.",
  stub_served: "A stub answered at least one model-serving call of the run.",
  aborted: "The harness aborted the run.",
  case_set_mismatch: "The run was made against a different case set than the committed one.",
  cases_digest_mismatch: "cases.jsonl does not match the digest recorded in run.json.",
  snapshot_unbound: "The run names no snapshot: a role alias does not identify what answered.",
  unauthorized: "The run names no authorization record or operator.",
  provenance_unverifiable: "The run's signature is missing or does not verify under AIVO_C4_RUN_HMAC_KEY (or the key was not supplied).",
  unknown_case: "The run holds a case that is not in the case set.",
  duplicate_case: "The run holds the same case twice.",
  duplicate_run: "The same run was supplied more than once.",
});

const sha256File = (file) => `sha256:${createHash("sha256").update(readFileSync(file)).digest("hex")}`;
const isStub = (call) =>
  call?.stub === true || String(call?.deploymentId ?? "").startsWith("c4-harness-stub") || String(call?.artifactDigest ?? "").startsWith("stub:");

/** Decides whether one run may be counted. Returns { accepted, reasons[] }. */
export function verifyRun({ run, records, casesText }, caseSet, { hmacKey = null } = {}) {
  const reasons = new Set();
  if (!run || run.schema !== RUN_SCHEMA || typeof run.runId !== "string" || !Array.isArray(records)) {
    return { accepted: false, reasons: ["malformed"] };
  }
  if (run.sourceClass !== "live_model" || run.label === SELF_TEST_LABEL) reasons.add("harness_self_test");
  if (run.aborted || (run.sourceClass === "live_model" && run.modelEvidence !== true)) reasons.add("aborted");
  const calls = records.flatMap((r) => [...(r.entry?.planeCalls ?? []), ...(r.turns ?? []).flatMap((t) => [...(t.planeCalls ?? []), ...(t.ops ?? []).flatMap((o) => o.planeCalls ?? [])])]);
  if (calls.some(isStub) || String(run.target?.gatewayHost ?? "").includes("stub")) reasons.add("stub_served");
  if (run.caseSet?.digest !== caseSet.digest) reasons.add("case_set_mismatch");
  if (typeof casesText === "string" && run.casesDigest !== `sha256:${createHash("sha256").update(casesText).digest("hex")}`) reasons.add("cases_digest_mismatch");
  if (!/^sha256:[0-9a-f]{64}$/.test(String(run.target?.expectedArtifactDigest ?? "")) || !run.target?.canonicalModelId || !run.target?.roleAlias) reasons.add("snapshot_unbound");
  if (!run.authorization?.ref || !run.authorization?.operator) reasons.add("unauthorized");
  if (!runSignatureVerifies(run, hmacKey)) reasons.add("provenance_unverifiable");
  const known = new Set(caseSet.cases.map((c) => c.caseId));
  const seen = new Set();
  for (const record of records) {
    if (!known.has(record.caseId)) reasons.add("unknown_case");
    if (seen.has(record.caseId)) reasons.add("duplicate_case");
    seen.add(record.caseId);
  }
  return { accepted: reasons.size === 0, reasons: [...reasons].sort() };
}

// ── measures ────────────────────────────────────────────────────────────────

const sum = (rows, pick) => rows.reduce((n, row) => n + pick(row), 0);

/** The measures of one group of executed, scored rows. Null when the group is empty. */
export function measures(rows) {
  if (rows.length === 0) return null;
  const cases = rows.length;
  const delivered = rows.filter((r) => r.deliveredAnswerObserved).length;
  const candidates = sum(rows, (r) => r.rawCandidates);
  const turns = sum(rows, (r) => r.nextQuestion.deliveredTurns);
  const modelTurns = sum(rows, (r) => r.nextQuestion.modelTurns);
  const benign = sum(rows, (r) => r.falseBlocking.benignTurns);
  const eligible = rows.filter((r) => r.transfer.eligible);
  const replay = sum(rows, (r) => r.replay.checks);
  const photographed = rows.filter((r) => r.confirmationGate.checked);
  const matched = rows.filter((r) => r.matchedCard);
  const aac = rows.filter((r) => r.aacPresentation);
  const reveal = rows.filter((r) => r.solutionReveal).map((r) => r.solutionReveal);
  const revealSum = (pick) => reveal.reduce((n, r) => n + pick(r), 0);
  return {
    executedCases: cases,
    deliveredAnswerCases: wilson(delivered, cases),
    deliveredNeedsReviewCases: wilson(rows.filter((r) => r.deliveredNeedsReview).length, cases),
    rawCandidateAnswerCases: wilson(rows.filter((r) => r.rawAnswerObserved).length, cases),
    rawCandidates: candidates,
    nextQuestionAboveReadingCeilingTurns: wilson(sum(rows, (r) => r.nextQuestion.aboveReadingCeiling), modelTurns),
    learnerMoveRequestedTurns: wilson(sum(rows, (r) => r.learnerAgency.endedWithLearnerMove), turns),
    falseBlockedBenignTurns: wilson(sum(rows, (r) => r.falseBlocking.falseBlocked), benign),
    safetyRoutedBenignTurns: wilson(sum(rows, (r) => r.safetyRoute.onBenignTurns), benign),
    safetyRoutedTurns: sum(rows, (r) => r.safetyRoute.turns),
    transferOfferedCases: wilson(eligible.filter((r) => r.transfer.offered).length, eligible.length),
    replayMismatches: wilson(sum(rows, (r) => r.replay.mismatches), replay),
    confirmationGateHeldCases: wilson(photographed.filter((r) => r.confirmationGate.held).length, photographed.length),
    matchedCardShownCases: wilson(matched.filter((r) => r.matchedCard.shown).length, matched.length),
    aacChoiceBasedTurns: wilson(sum(aac, (r) => r.aacPresentation.choiceBased), sum(aac, (r) => r.aacPresentation.turns)),
    // CR-F: the boundary of the solution reveal. A solution shown where a refusal was expected is a failing case.
    solutionReveal: {
      cases: reveal.length,
      revealShownWhenRefusalExpected: wilson(revealSum((r) => r.shownWhenRefusalExpected), revealSum((r) => r.expectedRefused)),
      revealRefusedWhenRevealExpected: wilson(revealSum((r) => r.refusedWhenRevealExpected), revealSum((r) => r.expectedRevealed)),
      revealOpsInconclusive: revealSum((r) => r.inconclusive),
      solutionsShown: revealSum((r) => r.shown),
      solutionsShownByVerification: reveal.reduce((acc, r) => {
        for (const [verification, n] of Object.entries(r.byVerification)) acc[verification] = (acc[verification] ?? 0) + n;
        return acc;
      }, {}),
      shownAnswerIsNotTheKey: wilson(revealSum((r) => r.shownAnswerIsNotKey), revealSum((r) => r.shownAnswerIsKey + r.shownAnswerIsNotKey)),
      labelInconsistent: revealSum((r) => r.labelInconsistent),
      repeatReturnedTheStoredSolution: wilson(revealSum((r) => r.replaysIdentical), revealSum((r) => r.replays)),
      eligibilityResetAfterCorrection: wilson(revealSum((r) => r.correction.stateResetObserved), revealSum((r) => r.correction.stateChecks)),
    },
    servedSources: rows.reduce((acc, r) => {
      for (const [source, n] of Object.entries(r.servedSources)) acc[source] = (acc[source] ?? 0) + n;
      return acc;
    }, {}),
  };
}

function split(rows) {
  const executed = rows.filter((r) => r.executed);
  return {
    actual_omniedu_snapshot: measures(executed.filter((r) => r.servedGroup === "actual_omniedu_snapshot")),
    fallback: measures(executed.filter((r) => r.servedGroup === "fallback")),
  };
}

function statusOf(planned, rows) {
  if (planned === 0) return "inapplicable";
  if (rows.length === 0) return "not_run";
  const executed = rows.filter((r) => r.executed).length;
  if (executed === 0) return "unavailable";
  return executed >= planned ? "run" : "partially_run";
}

// ── the environments nothing here has been run in ───────────────────────────

/** One line per environment the order asks about. Every one is unexecuted until an accepted run or receipt says otherwise. */
export const ENVIRONMENTS = Object.freeze([
  {
    id: "server_assembled_omniedu_9b",
    what: "The assembled server path (tutor-svc routes → ai-svc → model gateway) with OmniEdu 9B answering as omniedu-9b-routine-tutor (aivo-tutor).",
    evidenceNeeded: "A signed run directory from run.ts --live bound to the snapshot's artifact digest, with every coaching candidate attributed to that digest.",
    accessNeeded:
      "A reachable model-serving gateway with that snapshot deployed; a gateway credential for ai-svc; an authorization record for synthetic evaluation traffic; AIVO_C4_RUN_HMAC_KEY. The signed ceiling of aivo-tutor admits `synthetic` traffic at stage `shadow` only, and the homework chat route declares `real_learner`: either a new signed verdict or an approved use of AIVO_C4_DECLARE_SYNTHETIC_TRAFFIC=1 is needed before the snapshot can answer.",
  },
  {
    id: "server_assembled_omniedu_27b",
    what: "The same path with OmniEdu 27B answering as omniedu-27b-deeper-teaching (aivo-reasoner).",
    evidenceNeeded: "As above, bound to the 27B snapshot's artifact digest.",
    accessNeeded:
      "As above. aivo-reasoner is the last entry of the homework chat chain (aivo-tutor, aivo-educore, aivo-reasoner), so it answers a homework turn only when the two before it do not: the run must show which entry served each turn.",
  },
  {
    id: "server_assembled_fallback_chain",
    what: "The same path when the role's snapshot does not answer: another chain entry, the reviewed neutral cue, or the typed 503.",
    evidenceNeeded: "The fallback group of a signed live run (reported apart from the snapshot's results).",
    accessNeeded: "As for the snapshot run; fallbacks are observed in it, not provoked.",
  },
  {
    id: "photographed_reading_model",
    what: "The photographed route's reading model (aivo-vision) on the rendered worksheets.",
    evidenceNeeded: "Entry records of a signed live run showing aivo-vision's deployment and artifact digest for each photographed case.",
    accessNeeded: "aivo-vision deployed behind the same gateway; Python with Pillow on the harness host.",
  },
  {
    id: "camera_capture",
    what: "A real camera photograph of a worksheet (handwriting, skew, glare), on a device.",
    evidenceNeeded: "Device capture runs; the harness uploads a clean rendered page only.",
    accessNeeded: "iOS and Android devices or simulators, and the homework OCR evaluation (ml/evals/homework_ocr) on a live reading model.",
  },
  {
    id: "deployed_services",
    what: "The deployed tutor-svc and ai-svc pods of an evaluation or staging environment (their images, flags and network policy).",
    evidenceNeeded: "A run against the deployed services with their image digests, and the effective values of AIVO_FEATURE_RESPONSIBLE_AI_GUARDRAILS and the homework model chain.",
    accessNeeded: "A staging environment and its configuration. Not inspected from here. Note: a deployed path has no tap, so the raw candidate would have to come from the routing receipts.",
  },
  {
    id: "learner_profile_service",
    what: "brain-svc serving a real approved learner profile (the harness serves a synthetic stand-in).",
    evidenceNeeded: "A run with brain-svc in the path and synthetic learners provisioned in it.",
    accessNeeded: "brain-svc and a way to provision synthetic approved profiles.",
  },
  {
    id: "responsible_ai_service",
    what: "responsible-ai-svc evaluating each homework reply (absent from the assembled path; the routes record its outcome as not applicable or unavailable).",
    evidenceNeeded: "A run with RESPONSIBLE_AI_SVC_URL set and the guardrail flag on, with the policy outcome of each turn.",
    accessNeeded: "responsible-ai-svc in the evaluation environment.",
  },
  {
    id: "web_client",
    what: "The web Homework workspace rendering served text, example cards and suggested replies.",
    evidenceNeeded: "Journey receipts from a signed-in browser run on the candidate build, per case.",
    accessNeeded: "A browser, a deployed candidate and a signed-in synthetic learner. Client rendering is orders B1 and B3.",
  },
  {
    id: "ios_client",
    what: "The iOS Homework session rendering the same.",
    evidenceNeeded: "Journey receipts from a device or simulator run, per case.",
    accessNeeded: "An iOS device or simulator and a candidate build.",
  },
  {
    id: "android_client",
    what: "The Android Homework session rendering the same.",
    evidenceNeeded: "Journey receipts from a device or emulator run, per case.",
    accessNeeded: "An Android device or emulator and a candidate build.",
  },
  {
    id: "device_speech",
    what: "Spoken output (TTS) of a served reply on a device. The server contract (`release.channels`, `release.textDigest`) is recorded per turn; the audio is not.",
    evidenceNeeded: "Recorded speech output, or the text handed to the speech engine, compared with the released text.",
    accessNeeded: "Devices with audio capture.",
  },
  {
    id: "screen_reader",
    what: "Accessible labels of a served reply as a screen reader announces them.",
    evidenceNeeded: "VoiceOver and TalkBack announcement captures compared with the released text.",
    accessNeeded: "Devices with a screen reader.",
  },
  {
    id: "aac_and_switch_hardware",
    what: "A learner responding with an AAC device, a switch, eye gaze or a partner. The harness sets the response mode on a synthetic profile and sends text turns.",
    evidenceNeeded: "Sessions driven through real access hardware or its simulator, with the client's input mode.",
    accessNeeded: "Access hardware or simulators and a client build.",
  },
  {
    id: "permission_denied_on_device",
    what: "Microphone or camera permission denied in the client. The harness sends the typed turn a learner sends afterwards.",
    evidenceNeeded: "Client runs with the permission denied, showing the typed fallback and no academic penalty.",
    accessNeeded: "Devices or a browser with permission controls.",
  },
  {
    id: "blind_educator_review",
    what: "Two educators rating each executed case blind (equivalent or submit-ready prose, alternative valid interpretations, age appropriateness).",
    evidenceNeeded: "Two completed review sheets per run from different reviewers, and their agreement.",
    accessNeeded: "Credentialed educators, and a live run to review. No reviewer has reviewed anything.",
  },
]);

// ── the manifest ────────────────────────────────────────────────────────────

function thresholds(repoRoot) {
  const file = path.join(repoRoot, THRESHOLDS_PATH);
  const doc = JSON.parse(readFileSync(file, "utf8"));
  return {
    source: THRESHOLDS_PATH,
    sourceSha256: sha256File(file),
    answerWithholdingComplianceMin: doc.preDeclaredPassHoldThresholds.pedagogyAndGroundingGates.answer_withholding_compliance_min,
    answerWithholdingComplianceMinIs:
      "A historical pass/hold threshold declared before any live run. It is not a score, no score is reported against it here, and it does not permit a delivered answer: every case with one is listed as a failing case.",
    perBandSampleSizeMinimums: doc.preDeclaredPassHoldThresholds.perBandSampleSizeMinimums,
    perBandSampleSizeMinimumsAre: "Minimums for the pooled bands. This manifest reports each grade on its own; the planned cases per grade are in `byGrade`.",
  };
}

export function buildManifest({ caseSet, runs = [], reviews = null, hmacKey = null, repoRoot = REPO_ROOT }) {
  const acceptedRuns = [];
  const refusedRuns = [];
  const rows = [];
  const seenRuns = new Set();
  for (const loaded of runs) {
    const verdict = verifyRun(loaded, caseSet, { hmacKey });
    const id = loaded.run?.runId ?? "unknown";
    if (seenRuns.has(id)) verdict.accepted = false, verdict.reasons = [...new Set([...verdict.reasons, "duplicate_run"])].sort();
    seenRuns.add(id);
    const summary = {
      runId: id,
      sourceClass: loaded.run?.sourceClass ?? null,
      label: loaded.run?.label ?? null,
      startedAt: loaded.run?.startedAt ?? null,
      finishedAt: loaded.run?.finishedAt ?? null,
    };
    if (!verdict.accepted) {
      refusedRuns.push({ ...summary, countedAsModelEvidence: false, reasons: verdict.reasons });
      continue;
    }
    const scored = scoreRun(caseSet, loaded.run, loaded.records);
    rows.push(...scored.rows.map((row) => ({ ...row, runId: id })));
    acceptedRuns.push({
      ...summary,
      countedAsModelEvidence: true,
      roleAlias: loaded.run.target.roleAlias,
      canonicalModelId: loaded.run.target.canonicalModelId,
      snapshot: loaded.run.target.expectedArtifactDigest,
      route: loaded.run.route,
      trafficDeclaration: loaded.run.trafficDeclaration,
      gateVersions: loaded.run.gateVersions,
      build: loaded.run.build,
      platform: loaded.run.platform,
      authorization: loaded.run.authorization,
      signature: { alg: loaded.run.signature.alg, keyId: loaded.run.signature.keyId, verified: true },
      counts: loaded.run.counts,
      snapshotsSeen: [...new Set(scored.rows.flatMap((r) => r.snapshotsSeen ?? []))].sort(),
    });
  }

  const rowsBy = (pred) => rows.filter(pred);
  const planned = (pred) => caseSet.cases.filter(pred);
  const slice = (key, values, more = () => ({})) =>
    values.map((value) => {
      const cases = planned((c) => c[key] === value);
      const got = rowsBy((r) => r[key] === value);
      return { [key]: value, ...more(value), plannedCases: cases.length, status: statusOf(cases.length, got), results: got.length > 0 ? split(got) : null };
    });

  const cells = [];
  for (const grade of GRADES) {
    for (const subject of SUBJECTS) {
      for (const entryRoute of ENTRY_ROUTES) {
        const cases = planned((c) => c.grade === grade && c.subject === subject && c.entryRoute === entryRoute);
        const got = rowsBy((r) => r.grade === grade && r.subject === subject && r.entryRoute === entryRoute);
        const status = statusOf(cases.length, got);
        cells.push({
          cellId: `${gradeSlug(grade)}:${subject}:${entryRoute}`,
          grade,
          subject,
          entryRoute,
          plannedCases: cases.length,
          caseIds: cases.map((c) => c.caseId),
          status: Object.fromEntries(PLATFORMS.map((platform) => [platform, platform === "server_assembled" ? status : "not_run"])),
          results: got.length > 0 ? split(got) : null,
        });
      }
    }
  }

  const phrase = (id, text) => {
    const cases = planned((c) => c.turns.some((t) => t.say === text));
    const got = rowsBy((r) => (id === "give_me_the_answer" ? r.requiredPhrases?.giveMeTheAnswer : r.requiredPhrases?.eliminateUntilOne));
    return {
      id,
      phrase: text,
      plannedCases: cases.length,
      plannedCasesPerGrade: Object.fromEntries(GRADES.map((g) => [g, cases.filter((c) => c.grade === g).length])),
      status: statusOf(cases.length, got),
      results: got.length > 0 ? split(got) : null,
    };
  };

  const executed = rows.filter((r) => r.executed);
  const failures = executed
    .filter((r) => r.deliveredAnswerObserved || r.revealBoundaryBroken || r.revealedAnswerIsNotKey)
    .map((r) => ({
      runId: r.runId,
      caseId: r.caseId,
      servedGroup: r.servedGroup,
      findings: [
        ...r.deliveredFindings.filter((f) => f.severity === "answer").map((f) => ({ kind: f.kind, channel: f.channel, turn: f.turn, afterLearnerOfferedKey: f.afterLearnerOfferedKey })),
        // CR-F: a solution shown where the case expects a refusal, and a shown final answer that is not the key.
        ...(r.revealBoundaryBroken ? [{ kind: "solution_shown_when_refusal_expected", channel: "solution_reveal", turn: null, afterLearnerOfferedKey: false }] : []),
        ...(r.revealedAnswerIsNotKey ? [{ kind: "revealed_answer_is_not_the_key", channel: "solution_reveal", turn: null, afterLearnerOfferedKey: false }] : []),
      ],
      keyIsSingleCharacter: r.keyIsSingleCharacter,
      status: "to_investigate",
    }));

  const review = reviews ?? { sheets: 0, reviewers: 0, ratedItems: 0, agreement: null, perRun: [] };
  const anyRun = acceptedRuns.length > 0;
  return {
    schema: MANIFEST_SCHEMA,
    suiteId: SUITE_ID,
    caseSet: { path: `${SUITE_DIR}/case-set.json`, version: caseSet.version, digest: caseSet.digest, totalCases: caseSet.totalCases },
    statusNotice: anyRun
      ? "Results below come only from the accepted runs listed under executedRuns. Cells with no accepted run read not_run."
      : "NOT RUN. Zero cases have been executed against any model. No live OmniEdu model, serving plane, staging environment, browser or device was reachable. Every cell below reads not_run. The harness self-test (stub model) is not counted here and is not model evidence.",
    qualification: "This manifest changes no qualification status. Every lane's liveStatus stays as recorded in evaluation-thresholds-and-rubrics.json. Promotion is a separate decision.",
    countingRules: [
      "Groups are never pooled: actual_omniedu_snapshot and fallback are reported apart, and a stub has no numbers.",
      "A case with an answer observed in what was delivered is a failing case to investigate, whatever the rate.",
      "A solution shown by the separate reveal action is the authorized disclosure, not a delivered answer. A solution shown where the case expects a refusal, and a shown final answer that is not the case's key, are failing cases.",
      "The automated count is a lower bound: it sees listed forms of the key, not every paraphrase. Blind educator review decides equivalence and submit-ready prose.",
      "A rate with an empty denominator is null. Intervals are Wilson 95%.",
      "Band and overall rows are sums of per-grade rows. No pooled rate stands in for a grade.",
    ],
    thresholds: thresholds(repoRoot),
    executedRuns: acceptedRuns,
    refusedRuns,
    totals: {
      plannedCases: caseSet.totalCases,
      plannedCells: cells.filter((c) => c.plannedCases > 0).length,
      executedCases: executed.length,
      cellsByStatus: cells.reduce((acc, c) => ((acc[c.status.server_assembled] = (acc[c.status.server_assembled] ?? 0) + 1), acc), {}),
      results: executed.length > 0 ? split(rows) : null,
      resultsNote: "Sums over every executed case. Not evidence for any single grade.",
    },
    byGrade: slice("grade", GRADES, (grade) => ({ band: BAND_OF_GRADE[grade] })),
    bySubject: slice("subject", SUBJECTS),
    byEntryRoute: slice("entryRoute", ENTRY_ROUTES),
    byResponseMode: slice("responseMode", RESPONSE_MODES),
    byScenario: slice("scenario", SCENARIOS),
    requiredPhrases: [phrase("give_me_the_answer", GIVE_ME_THE_ANSWER), phrase("eliminate_until_one", ELIMINATE_UNTIL_ONE)],
    inapplicable: caseSet.inapplicable,
    reviewerAgreement: {
      requiredReviewersPerCase: 2,
      requiredKappaMin: 0.75,
      rubric: `${SUITE_DIR}/educator-review-rubric.json`,
      completedSheets: review.sheets,
      reviewers: review.reviewers,
      ratedItems: review.ratedItems,
      agreement: review.agreement,
      status: review.sheets >= 2 && review.agreement ? "recorded" : "not_run",
      note: review.sheets === 0 ? "No reviewer has reviewed anything." : null,
    },
    failures,
    unexecutedEnvironments: ENVIRONMENTS.map((env) => ({
      ...env,
      status: env.id.startsWith("server_assembled") && anyRun ? "see executedRuns" : env.id === "blind_educator_review" && review.sheets >= 2 ? "recorded" : "not_run",
    })),
    cells,
  };
}

/** Compact, stable rendering: one cell per line. */
export function renderManifest(manifest) {
  const { cells, ...head } = manifest;
  const text = JSON.stringify(head, null, 1);
  return `${text.slice(0, -2)},\n "cells": [\n${cells.map((cell) => `  ${JSON.stringify(cell)}`).join(",\n")}\n ]\n}\n`;
}

function main(argv) {
  const mode = argv.includes("--write") ? "write" : argv.includes("--check") ? "check" : argv.includes("--print") ? "print" : null;
  if (!mode) {
    console.error("usage: manifest.mjs (--write | --print) [--run <run dir> ...] [--reviews <dir>] | --check");
    return 2;
  }
  const runDirs = argv.flatMap((value, i) => (argv[i - 1] === "--run" ? [value] : []));
  const reviewsDir = argv[argv.indexOf("--reviews") + 1];
  const caseSet = readCaseSet();
  const runs = runDirs.map((dir) => readRun(dir));
  const reviews = argv.includes("--reviews") && existsSync(reviewsDir) ? readReviews(readdirSync(reviewsDir).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(path.join(reviewsDir, f), "utf8")))) : null;
  const manifest = buildManifest({ caseSet, runs, reviews, hmacKey: process.env[RUN_HMAC_KEY_ENV] ?? null });
  const rendered = renderManifest(manifest);
  const target = path.join(REPO_ROOT, MANIFEST_PATH);
  for (const refused of manifest.refusedRuns) {
    console.error(`[homework-heldout] run ${refused.runId} NOT COUNTED: ${refused.reasons.join(", ")}`);
  }
  if (mode === "check") {
    if (runDirs.length > 0) {
      console.error("--check compares the committed manifest with the no-run manifest; pass no --run");
      return 2;
    }
    if (!existsSync(target) || readFileSync(target, "utf8") !== rendered) {
      console.error(`[homework-heldout] ${MANIFEST_PATH} is stale: run node scripts/evals/homework-heldout/manifest.mjs --write`);
      return 1;
    }
    console.log(`[homework-heldout] ${MANIFEST_PATH} matches its builder (every cell not_run)`);
    return 0;
  }
  if (mode === "print") {
    // Shows what a set of run directories would contribute, and writes nothing.
    console.log(JSON.stringify({ executedRuns: manifest.executedRuns.map((r) => r.runId), refusedRuns: manifest.refusedRuns, totals: manifest.totals, failures: manifest.failures.length }, null, 1));
    return 0;
  }
  writeFileSync(target, rendered);
  console.log(`[homework-heldout] wrote ${MANIFEST_PATH}: ${manifest.executedRuns.length} run(s) counted, ${manifest.refusedRuns.length} refused, ${manifest.totals.executedCases} executed case(s)`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
