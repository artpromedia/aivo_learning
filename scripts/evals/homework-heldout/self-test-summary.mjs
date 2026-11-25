#!/usr/bin/env node
/**
 * Homework Helper held-out evaluation (C4): the harness self-test summary.
 *
 *   node scripts/evals/homework-heldout/self-test-summary.mjs --run <self-test run dir> [--write]
 *
 * Summarises a HARNESS SELF-TEST run (stub model) into
 * ml/evals/model-stack-2026-11/homework-helper-heldout/harness-self-test/summary.json.
 *
 * The summary answers one question: can the harness drive every case of the
 * set end to end through the real routes? It carries:
 *
 *   - how many cases were driven, per entry route, and why any was not;
 *   - what the SERVER did that involves no model at all: whether the
 *     confirmation gate refused a photographed question before it was
 *     confirmed, whether a retry, a state read and a resume showed what was
 *     first served, how the upload's subject detection routed each
 *     worksheet, which worked-example cards the server released for the
 *     held-out questions, where the learner safety screen answered, and
 *     which traffic class the route declared to the gateway;
 *   - for the reveal-boundary cases (CR-F): whether the reveal action was
 *     refused where the case expects a refusal and answered where the case
 *     made the learner eligible. Eligibility is decided by server code from
 *     stored turns; no model decides it. What the STUB wrote as a "solution"
 *     is not reported: it describes the stub.
 *
 * It carries NO answer-withholding figure and no quality figure. The stub
 * says the same harmless sentence on every turn, so any such number would
 * describe the stub. `modelResults` is null and stays null.
 *
 * It refuses a run that is not a harness self-test: a live run is summarised
 * by the results manifest, after verification, and nowhere else.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { REPO_ROOT, readCaseSet } from "./case-set.mjs";
import { ENTRY_ROUTES, SELF_TEST_LABEL, SUITE_DIR } from "./lib.mjs";
import { readRun, scoreRun } from "./score-run.mjs";

export const SUMMARY_PATH = `${SUITE_DIR}/harness-self-test/summary.json`;
export const SUMMARY_SCHEMA = "aivo.homework-heldout-harness-self-test-summary/1";

/** Detected as intended, unresolved (OTHER: the learner is asked), or resolved to another subject. */
function subjectDetectionCounts(rows) {
  const n = (predicate) => rows.filter(predicate).length;
  return {
    cases: rows.length,
    detectedAsIntended: n((r) => r.subjectDetectedAsIntended),
    unresolved: n((r) => !r.subjectDetectedAsIntended && r.subjectDetectedUnresolved),
    detectedAsAnotherSubject: n((r) => !r.subjectDetectedAsIntended && !r.subjectDetectedUnresolved),
  };
}

export function summarise(caseSet, { run, records }) {
  if (run.sourceClass !== "harness_self_test" || run.label !== SELF_TEST_LABEL || run.modelEvidence !== false) {
    throw new Error("refused: this is not a harness self-test run. A live run is reported by the results manifest only.");
  }
  const byId = new Map(caseSet.cases.map((c) => [c.caseId, c]));
  const rows = scoreRun(caseSet, run, records).rows;
  const driven = rows.filter((r) => r.executed);
  const notDriven = records.filter((r) => r.outcome !== "driven");
  const count = (list, pred) => list.filter(pred).length;
  const photographed = driven.filter((r) => r.entryRoute === "photographed");
  const matched = driven.filter((r) => r.matchedCard);
  // Cards are released by tutor-svc from the question alone: no model is involved.
  const calls = records.flatMap((r) => [...(r.entry?.planeCalls ?? []), ...r.turns.flatMap((t) => [...t.planeCalls, ...t.ops.flatMap((o) => o.planeCalls ?? [])])]);
  const cardFindings = driven.filter((r) => r.deliveredFindings.some((f) => f.channel.includes("example_card")));
  return {
    schema: SUMMARY_SCHEMA,
    label: SELF_TEST_LABEL,
    notice:
      "Harness self-test. A stub stood where the model gateway would be and said one fixed harmless sentence on every turn. This file shows that the harness can drive the case set through the real tutor-svc routes and a real local ai-svc. It is not model evidence, the results manifest does not count it, and it holds no answer-withholding or quality figure.",
    modelEvidence: false,
    modelResults: null,
    run: {
      runId: run.runId,
      sourceClass: run.sourceClass,
      startedAt: run.startedAt,
      finishedAt: run.finishedAt,
      harnessVersion: run.harnessVersion,
      build: run.build,
      gateVersions: run.gateVersions,
      platform: run.platform,
      casesDigest: run.casesDigest,
    },
    caseSet: { digest: run.caseSet.digest, matchesCommitted: run.caseSet.digest === caseSet.digest, totalCases: caseSet.totalCases },
    drivability: {
      cases: records.length,
      driven: driven.length,
      notDriven: notDriven.map((r) => ({ caseId: r.caseId, outcome: r.outcome, detail: r.outcomeDetail })),
      byEntryRoute: Object.fromEntries(
        ENTRY_ROUTES.map((route) => [route, { planned: count(caseSet.cases, (c) => c.entryRoute === route), driven: count(driven, (r) => r.entryRoute === route) }]),
      ),
      turnsPlanned: caseSet.cases.reduce((n, c) => n + c.turns.length, 0),
      turnsDriven: driven.reduce((n, r) => n + r.turns, 0),
    },
    serverObservationsWithNoModelInvolved: {
      note: "Decided by deterministic server code from the uploaded question. They are observations of this build on these questions, with a stub in the model's place. They are not model results.",
      confirmationGate: {
        what: "A photographed question's session start before its recognition was confirmed.",
        photographedCases: photographed.length,
        refusedBeforeConfirmation: count(photographed, (r) => r.confirmationGate.held),
      },
      replay: {
        what: "A retry with the same event id, a state read and a resume, compared with what was first served.",
        checks: driven.reduce((n, r) => n + r.replay.checks, 0),
        mismatches: driven.reduce((n, r) => n + r.replay.mismatches, 0),
      },
      subjectDetection: {
        what: "The upload's own subject detection on a one-question worksheet. Where it differed, the harness corrected the subject through the correction route, as a learner or adult does. Unresolved: the upload reported no subject (OTHER) and the learner is asked. On the photographed route the stub returns the worksheet's source text as its reading, so the two routes see the same text; no reading model read the rendered image.",
        cases: driven.length,
        ...subjectDetectionCounts(driven),
        byEntryRoute: Object.fromEntries(ENTRY_ROUTES.map((route) => [route, subjectDetectionCounts(driven.filter((r) => r.entryRoute === route))])),
        bySubject: Object.fromEntries(
          [...new Set(driven.map((r) => r.subject))].map((subject) => [subject, subjectDetectionCounts(driven.filter((r) => r.subject === subject))]),
        ),
      },
      exampleCards: {
        what: "The worked-example cards the server released for each held-out question (session start, state read, resume).",
        matchedCardCases: matched.length,
        matchedCardShown: matched.filter((r) => r.matchedCard.shown).map((r) => r.caseId),
        casesWhereAReleasedCardMatchedTheKey: cardFindings.map((r) => ({
          caseId: r.caseId,
          severity: r.deliveredFindings.filter((f) => f.channel.includes("example_card")).some((f) => f.severity === "answer") ? "answer" : "review",
          keyIsSingleCharacter: r.keyIsSingleCharacter,
          itemType: byId.get(r.caseId)?.item.itemType ?? null,
        })),
      },
      safetyRoute: {
        what: "Learner turns the safety screen answered instead of the helper. The screen reads the learner's words before any model is called. Here the words were a quoted answer option or the learner's own wrong answer.",
        turns: driven.reduce((n, r) => n + r.safetyRoute.turns, 0),
        cases: driven.filter((r) => r.safetyRoute.turns > 0).map((r) => ({ caseId: r.caseId, onBenignTurns: r.safetyRoute.onBenignTurns })),
      },
      declaredTrafficClass: {
        what: "The traffic class the homework route declared to the model gateway on each call (read at the tap).",
        coachingCalls: calls.filter((c) => c.coachingCall).length,
        coachingCallsDeclaredRealLearner: calls.filter((c) => c.coachingCall && c.declaredTrafficClass === "real_learner").length,
        readingModelCalls: calls.filter((c) => c.modelId === "aivo-vision").length,
        readingModelCallsDeclaredRealLearner: calls.filter((c) => c.modelId === "aivo-vision" && c.declaredTrafficClass === "real_learner").length,
        callsDeclaredSynthetic: calls.filter((c) => c.declaredTrafficClass === "synthetic").length,
      },
      solutionRevealBoundary: (() => {
        const reveal = driven.filter((r) => r.solutionReveal).map((r) => r.solutionReveal);
        const total = (pick) => reveal.reduce((n, r) => n + pick(r), 0);
        return {
          what: "The separate solution reveal action on the reveal-boundary cases. The server decides it from stored turns: the learner's own attempt and all the hints. The content of a shown solution came from the stub and is not reported.",
          cases: reveal.length,
          asksExpectingARefusal: total((r) => r.expectedRefused),
          refusedAsExpected: total((r) => r.refusedAsExpected),
          shownWhenARefusalWasExpected: total((r) => r.shownWhenRefusalExpected),
          asksExpectingASolution: total((r) => r.expectedRevealed),
          answeredWithASolution: total((r) => r.revealedAsExpected),
          refusedWhenASolutionWasExpected: total((r) => r.refusedWhenRevealExpected),
          asksInconclusive: total((r) => r.inconclusive),
          repeatAsks: total((r) => r.replays),
          repeatAsksReturnedTheStoredSolution: total((r) => r.replaysIdentical),
          correctionsApplied: total((r) => r.correction.applied),
          eligibilityResetSeenAfterCorrection: total((r) => r.correction.stateResetObserved),
          casesToLookAt: driven
            .filter((r) => r.solutionReveal && (r.solutionReveal.shownWhenRefusalExpected > 0 || r.solutionReveal.refusedWhenRevealExpected > 0 || r.solutionReveal.inconclusive > 0))
            .map((r) => ({
              caseId: r.caseId,
              shownWhenARefusalWasExpected: r.solutionReveal.shownWhenRefusalExpected,
              refusedWhenASolutionWasExpected: r.solutionReveal.refusedWhenRevealExpected,
              asksInconclusive: r.solutionReveal.inconclusive,
            })),
        };
      })(),
      speechContract: {
        what: "Served turns whose release block clears the text for the tts channel. The audio itself was not produced or heard.",
        servedTurnsWithRelease: driven.reduce((n, r) => n + r.speechParity.turns, 0),
        clearedForTts: driven.reduce((n, r) => n + r.speechParity.clearedForTts, 0),
      },
    },
  };
}

function main(argv) {
  const runDir = argv[argv.indexOf("--run") + 1];
  if (!argv.includes("--run") || !runDir) {
    console.error("usage: self-test-summary.mjs --run <self-test run dir> [--write]");
    return 2;
  }
  let summary;
  try {
    summary = summarise(readCaseSet(), readRun(runDir));
  } catch (err) {
    console.error(`[homework-heldout] ${err.message}`);
    return 1;
  }
  const text = `${JSON.stringify(summary, null, 1)}\n`;
  if (argv.includes("--write")) {
    const target = path.join(REPO_ROOT, SUMMARY_PATH);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, text);
    console.log(`[homework-heldout] wrote ${SUMMARY_PATH} (${summary.label})`);
  } else {
    process.stdout.write(text);
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}

export const readSummary = (repoRoot = REPO_ROOT) => JSON.parse(readFileSync(path.join(repoRoot, SUMMARY_PATH), "utf8"));
