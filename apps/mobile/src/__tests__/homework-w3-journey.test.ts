import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  HOMEWORK_HINT_LADDER,
  applyHomeworkItemEvent,
  ladderForProblem,
  nextItemState,
  summarizeItems,
  type HomeworkItemProgress,
} from "../../../../packages/lesson-shell/src/homework-journey.ts";

/**
 * W3 Homework Helper — the mobile surfaces speak the SHARED journey contract
 * (docs/design-implementation/specs/w3-spec.md §5.10/§6; packages/lesson-shell
 * homework-journey), and the two design invariants hold by structure:
 *
 *   1. THE LADDER NEVER CONTAINS THE ANSWER — closed rung-kind vocabulary,
 *      scaffold rung only when the problem really carries one;
 *   2. ITEM STATES DESCRIBE WHAT ACTUALLY HAPPENED — states advance only on
 *      real events, and the completion counts are the ledger's.
 *
 * The source-contract half pins the mobile wiring the component tests can't
 * cheaply reach (same file-reading pattern as lesson-chrome.test.ts).
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../.."); // apps/mobile/src/__tests__ → repo root
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8");

/* ------------------------- shared-contract behavior ------------------------ */

test("ladder composition: scaffold rung exists ONLY for problems that carry scaffolding", () => {
  const withScaffold = ladderForProblem(true);
  const without = ladderForProblem(false);
  assert.equal(withScaffold.length, 7);
  assert.equal(without.length, 6);
  assert.ok(withScaffold.some((s) => s.kind === "scaffold"));
  assert.ok(!without.some((s) => s.kind === "scaffold"));
  // The top of the ladder is always the review-together move — never a reveal.
  assert.equal(withScaffold[withScaffold.length - 1].kind, "review_chat");
  assert.equal(without[without.length - 1].kind, "review_chat");
  // Closed kind vocabulary: no rung kind can carry an answer.
  for (const s of HOMEWORK_HINT_LADDER) {
    assert.ok(["reread", "prompt", "scaffold", "review_chat"].includes(s.kind));
  }
});

test("item states advance only on real events (the reducer the chips mirror)", () => {
  assert.equal(nextItemState("not_seen", { type: "opened" }), "seen");
  assert.equal(nextItemState("seen", { type: "checked" }), "tried");
  assert.equal(nextItemState("tried", { type: "help_opened" }), "got_help");
  assert.equal(nextItemState("got_help", { type: "marked_done" }), "done");
  // Learner decisions are reversible; help never regresses a done row.
  assert.equal(nextItemState("done", { type: "help_opened" }), "done");
  // C1: un-done returns to "tried" only when a check is on record; a done
  // tap alone is a self-report (this used to assert "tried" unconditionally).
  assert.equal(nextItemState("done", { type: "reopened" }, { hasCheck: true }), "tried");
  assert.equal(nextItemState("done", { type: "reopened" }), "seen");
  assert.equal(nextItemState("saved_for_later", { type: "opened" }), "seen");
});

test("summarizeItems reports only what really happened", () => {
  const rows: HomeworkItemProgress[] = [
    { itemIndex: 0, state: "done", hintStep: 0, updatedAt: "t" },
    { itemIndex: 1, state: "saved_for_later", hintStep: 0, updatedAt: "t" },
    { itemIndex: 2, state: "got_help", hintStep: 3, updatedAt: "t" },
  ];
  const sum = summarizeItems(rows, 5);
  assert.equal(sum.done, 1);
  assert.equal(sum.selfReportedDone, 1);
  // C1: none of these rows has a check on record, so none is a try. A done
  // tap is a self-report and opened help is help (this used to assert 2).
  assert.equal(sum.tried, 0);
  assert.equal(sum.gotHelp, 1);
  assert.equal(sum.savedForLater, 1);
  assert.equal(sum.notSeen, 2);
  // A row whose check is on record stays a try after it is marked done.
  const checked = summarizeItems([{ itemIndex: 0, state: "done", hintStep: 0, updatedAt: "t", checks: 1 }], 1);
  assert.equal(checked.selfReportedDone, 1);
  assert.equal(checked.tried, 1);
});

test("five open → mark-done rows are five self-reports and zero tries (C1)", () => {
  const rows = [0, 1, 2, 3, 4].map((i) => {
    const opened = applyHomeworkItemEvent(undefined, i, { type: "opened" }, { at: "t" });
    return applyHomeworkItemEvent(opened, i, { type: "marked_done" }, { at: "t" });
  });
  const sum = summarizeItems(rows, 5);
  assert.equal(sum.selfReportedDone, 5);
  assert.equal(sum.tried, 0);
});

test("the en catalog carries copy for every shared ladder rung key", () => {
  const en = JSON.parse(read("apps/web/messages/en.json")) as {
    homeworkHelper: { ladder: { steps: Record<string, { name: string; lead?: string; prompt?: string }> } };
  };
  for (const spec of HOMEWORK_HINT_LADDER) {
    const step = en.homeworkHelper.ladder.steps[spec.key];
    assert.ok(step?.name, `ladder step ${spec.key} must have a name in the catalog`);
    if (spec.kind === "prompt" || spec.kind === "review_chat") {
      assert.ok(step.prompt, `ladder step ${spec.key} must have a prompt in the catalog`);
    }
    if (spec.kind === "reread" || spec.kind === "scaffold") {
      assert.ok(step.lead, `ladder step ${spec.key} must have a lead in the catalog`);
    }
  }
});

/* --------------------------- mobile source wiring -------------------------- */

test("HomeworkSession renders the SHARED contract — ladder, item store, profile — never per-screen rules", () => {
  const src = read("apps/mobile/src/screens/HomeworkSession.tsx");
  // Help is served by the tutor on both platforms (the server-backed
  // workbench): Help sends a hint request on the chat turn, and help_opened
  // is recorded only when the server really served a help rung, never from
  // a client-side ladder. The web workspace follows the same rule.
  assert.match(src, /void sendChatTurn\(t\("hintRequest"\), \{ isCheck: false \}\)/);
  const helpRung = /else if \(res\.data\.rung === "reread" \|\| res\.data\.rung === "prompt" \|\| res\.data\.rung === "scaffold"\) \{\s*store\.send\(requestIndex, "help_opened"\);/;
  assert.match(src, helpRung);
  assert.match(read("apps/web/src/components/learner/homework/HomeworkWorkspace.tsx"), helpRung);
  // The SAME per-item progress store web's workspace uses (shared reducer
  // mirror + real events to the progress API, server echo adopted).
  assert.match(src, /from "@\/components\/learner\/homework\/useHomeworkItemProgress"/);
  assert.match(src, /useHomeworkItemProgress\(learnerId, assignment\.id, total,/);
  // §10 composition off the REAL learner read via the D0 SAFE resolution
  // (redesign: the old SUPPORT_PROFILE_BY_LEVEL[level-with-`: 1`-fallback]
  // derivation is retired — an unknown profile degrades to the cached
  // envelope, then to the SUPPORTED composition, never to standard).
  assert.match(src, /useLearnerPresentationResolution\(learnerId, learner\)/);
  assert.match(src, /resolution\.profile \?\? "supported"/);
  assert.doesNotMatch(src, /functioningLevel\s*:\s*1(?!\s*\|)/);
  // Real item events for every journey move the learner really makes.
  for (const ev of ['"opened"', '"checked"', '"marked_done"', '"saved_for_later"']) {
    assert.ok(src.includes(`store.send(index, ${ev}`), `HomeworkSession must send the real ${ev} event`);
  }
  // Completion posts the shared summary's REAL counts.
  assert.match(src, /problemsAttempted: summary\.tried/);
  assert.match(src, /problemsCompleted: summary\.done/);
});

test("the no-client-grading rule is absolute: check-my-thinking is a REAL chat send, no verdicts", () => {
  const src = read("apps/mobile/src/screens/HomeworkSession.tsx");
  // The draft answer goes into the real guided chat as a structured message…
  assert.match(src, /tl\("checkMessage", \{ n: questionNumber, answer \}\)/);
  assert.match(src, /api\.sendHomeworkMessage\(/);
  // …and NOTHING in this file compares an answer or renders a verdict.
  assert.doesNotMatch(src, /correct/i);
  assert.doesNotMatch(src, /\bfb\b\s*[:=]/);
  // The prototype's ok/retry verdict machinery must not exist here: an answer
  // index is only ever compared for SELECTION rendering, never for grading.
  assert.doesNotMatch(src, /fb:\s*"(ok|retry)"/);
  assert.doesNotMatch(src, /pick\s*===\s*\d+\s*\?\s*"/);
});

test("Homework intake composes through the SHARED homeworkCapturePresentation contract", () => {
  const src = read("apps/mobile/src/screens/Homework.tsx");
  // Redesign D0: the capture profile comes from the SAFE resolution, not the
  // retired level-with-`: 1`-fallback map read (unknown degrades to the
  // cached envelope's profile, else SUPPORTED — never standard).
  assert.match(src, /homeworkCapturePresentation\(resolution\.profile \?\? "supported"\)/);
  assert.match(src, /useLearnerPresentationResolution\(learnerId, learner\)/);
  // The option set trims through the contract, never hand-coded per profile.
  assert.match(src, /allOptions\.slice\(0, pres\.maxOptions\)/);
  assert.match(src, /pres\.showTypedPath/);
  assert.match(src, /pres\.shortTitle \? t\("captureTitleShort"\) : t\("captureTitle"\)/);
  assert.match(src, /pres\.showOptionSubtitles/);
  // §5.16 resume rows come from the SHARED openness filter.
  assert.match(src, /isOpenHomework\(a\.status\)/);
  // The upload is the real pipeline; the review check confirms COUNTS + real OCR preview.
  assert.match(src, /api\.uploadHomework\(/);
  assert.match(src, /reviewProblems/);
  // The sub-lock ask rides the REAL billing upgrade-request machine and only
  // claims "sent" on the server's success envelope.
  assert.match(src, /api\.requestParentUpgrade\(/);
  assert.match(src, /setAskState\(res\.status === "success" \? "sent" : "failed"\)/);
});

test("the ladder card renders rung KINDS from the catalog — it never invents hint text", () => {
  const src = read("apps/mobile/src/components/homeworkJourney.tsx");
  // Content comes from the shared spec key + catalog, per kind…
  assert.match(src, /t\(`steps\.\$\{spec\.key\}\.name`\)/);
  assert.match(src, /t\(`steps\.\$\{spec\.key\}\.prompt`\)/);
  assert.match(src, /t\(`steps\.\$\{spec\.key\}\.lead`\)/);
  // …the reread rung re-presents the problem's own text, and the scaffold
  // rung renders the assignment's REAL scaffolding line.
  assert.match(src, /\{problemText\}/);
  assert.match(src, /\{scaffolding\}/);
  // At the top of the ladder the button reviews together (opens the chat) —
  // it never reveals.
  assert.match(src, /atTop \? onReview : onNext/);
});

test("HW-01/03/06 wiring: typed task echo, current item on chat turns, gated-reply note", () => {
  const intake = read("apps/mobile/src/screens/Homework.tsx");
  assert.match(intake, /testID="homework-intake-task-text"/);
  assert.match(intake, /testID="homework-intake-fix-question"/);
  assert.match(intake, /rejectHomeworkIntake\(detected\.intakeId\)/);
  const session = read("apps/mobile/src/screens/HomeworkSession.tsx");
  // The item is captured when the turn starts, so a late reply never lands on another item.
  assert.match(session, /currentProblemNumber: homeworkProblemNumber\(requestProblem, requestQuestionNumber\)/);
  const journey = read("apps/mobile/src/components/homeworkJourney.tsx");
  assert.match(journey, /m\.integrityGated/);
  assert.match(journey, /testID="homework-chat-integrity-note"/);
});

test("MHW-01..MHW-08 mobile studio parity: 16 domains, confirmed intakeId, truthful save, full choices, scoped scratchpad, and 3-phase studio", () => {
  const intake = read("apps/mobile/src/screens/Homework.tsx");
  const session = read("apps/mobile/src/screens/HomeworkSession.tsx");
  const journey = read("apps/mobile/src/components/homeworkJourney.tsx");
  const offline = read("apps/mobile/src/lib/offline.ts");

  // MHW-01: 16-domain catalog + upload idempotency
  assert.match(intake, /HOMEWORK_DOMAIN_CATALOG/);
  assert.match(intake, /DETECTED_SUBJECT_TO_TUTOR_ALL/);
  assert.match(intake, /idempotencyKey:\s*held\.idempotencyKey/);

  // MHW-02: never navigate to bare ?mode=homework without intakeId
  assert.doesNotMatch(intake, /canonicalPath:\s*`\/learner\/stage\/\$\{detected\.tutorSlug\}\?mode=homework\$\{/);
  assert.doesNotMatch(session, /canonicalPath:\s*`\/learner\/stage\/\$\{tutorId\}\?mode=homework`/);
  assert.match(session, /confirmHomeworkIntake\(intakeId\)/);

  // MHW-03 & MHW-04: truthful Save & Exit + flush + composer in-flight guard
  assert.match(session, /const saved = store\.persisted === true;/);
  assert.match(session, /flushAndOpenExit/);
  assert.match(session, /if \(thinking\) return;/);

  // MHW-05: full choices preserved (no slice(0, 2)) + ScanTarget wrapping
  assert.doesNotMatch(session, /rawChoices\.slice\(0,\s*2\)/);
  assert.match(session, /<ScanTarget/);

  // MHW-06: scoped scratchpad file key + sign-out/switch purge
  assert.match(journey, /homework-scratchpad-v2-/);
  assert.match(offline, /purgeMobileHomeworkScratchpads/);

  // MHW-08: 3-phase Homework Teaching Studio + verbatim/adapted toggle
  assert.match(session, /testID="homework-teaching-studio"/);
  assert.match(session, /testID="homework-toggle-original"/);
});
