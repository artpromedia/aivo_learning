# Handoff: Codex (intelligent workspace design, recognition feedback and the correction interface)

Read `README.md` in this folder first (the decision, what exists, rules H1 to H7), then `lead-status.md`, then the hard rules in `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md`. Do only the phase `lead-status.md` opens for you. Your platform samples (`design/samples/2026-12-clean/`, especially `math.html`, `math-ar.html` and `CHECKLIST.md`) are the starting point.

## Why this lane matters

The workspace is where a child decides whether writing math is worth it. Today's pad says, honestly, that Nova cannot read it, and the answer goes in elsewhere. Under LJ-D6 that pad becomes work that is turned in and seen by the child's adults, and later an owned reader will propose what the child wrote. How the proposal is shown, how a child fixes a misreading in one move, and how a broken step is pointed out without a red mark or a revealed answer decide whether this helps a learner with dysgraphia or a motor need, or shames them. "Intelligent" here means the workspace responds to the work: it shows the reading next to the line it came from, offers the right tool, and says which line to look at again. It never guesses on the child's behalf.

## Your file lane

- Phase 1: `design/samples/2026-12-handwriting/**` (static HTML and CSS, no build step, no network requests), reusing the platform samples' base styles by copy, not by editing them
- After Gate H1: `apps/web/src/components/learner/handwriting/**` and `apps/mobile/src/components/handwriting/**` (new folders: feedback, correction and step-feedback components), and the visual layer of the adult work pages `apps/web/src/app/teacher/students/[learnerId]/work/page.tsx`, `apps/web/src/app/parent/learners/[learnerId]/work/page.tsx` and `apps/web/src/components/shared/ScratchPadWorkReview.tsx`
- Message keys for your components in `apps/web/messages/*.json` and the mobile catalogue (add keys; do not reorder)

Not yours: the pad, capture, pen handling and turn-in wiring (Antigravity; Antigravity also mounts your components), services, contracts and data shapes (Devin). A component needs data the contract does not carry: write the request in your report.

## Phase 1: samples for the owner (no product code)

All samples at 390 × 844 (phone, finger), 834 × 1112 and 1112 × 834 (tablet, pen) and 1440 (desktop, mouse or pen), with an Arabic right-to-left version where named. Use the real data shapes (`packages/lesson-shell/src/work-mode.ts`, the reader result in `services/math-recognizer-svc/src/services/handwriting-provider.ts:74-90`, the confirm modes in `services/learning-svc/src/routes/scratch-pad.ts:143-149`), not invented ones. Every sample shows empty, loading, error and offline states. Follow the Gate A visual direction; if Gate A changes it, update the samples.

### HW-CX1-1 · The workspace

Extend `math.html` into a workspace for worked solutions:

- A writing area with ruled lines for several lines of working, which grows or scrolls without hiding the answer area; pen, eraser, undo, redo and clear (clear can be undone); tools that never cover the writing; a left-handed layout.
- The answer area always next to it: the labelled answer field with the format hint, the keypad, and the step's own control. Writing is never the only way to answer (H4).
- **Turn in** on `show_work` steps only, with what happens next said plainly ("Your teacher and parent will see this work"). On `scratch` steps the pad says it stays on this device (H6).
- Phase 1 copy makes no claim that anything reads the writing. Turning in is about showing work, not being read.
- States: writing, turned in, sending, offline (work kept, answer still sends), send failed (answer still sends, work retried), and the switch, eye-gaze and AAC path where the pad is optional.
- Variants: low stimulation, dyslexia font, teen register, Arabic (mathematics stays left to right inside the right-to-left layout).

### HW-CX1-2 · Recognition feedback (Phase 2 states, designed now)

- **Reading…** with a visible limit: after the wait you set, the step moves on to the normal input without an error.
- **The proposal,** rendered as mathematics (a stacked fraction, not `3/4` in code), next to the line it came from, asking "Is this what you wrote?". Confidence never appears as a number. A low-confidence reading asks the same question more softly and offers alternatives when the reader gives them.
- **No reading** and **reader off**: "Couldn't read it. Type your answer or use the keypad." Never words that blame the writing (H3).
- Nothing about correctness appears before the learner confirms (H2).

### HW-CX1-3 · Correcting a reading

One sample per confirm mode, so the learner can always fix a misreading in one step:

| Learner action | Mode |
| --- | --- |
| "Yes, that's it" | `confirm_interpreted` |
| Edit the proposal in the math field with the keypad | `correct_text` |
| Type the answer instead | `typed_fallback` |
| Answer with switch scanning | `switch_fallback` |
| Write it again | `rewrite_ink` |

Also design tap-a-symbol correction for when the reader returns per-symbol boxes (Devin's HW-DV2-1 adds them as optional); whole-field editing must work without them. Screen readers hear the proposal as spoken mathematics ("three fourths") and the confirmed answer in a live region afterwards. Draw the switch-scan order. Learner targets at least 64 px.

### HW-CX1-4 · Step feedback (Phase 3 states, designed now)

From Devin's `work-analysis/1`: a marker on the first line that does not follow ("Look again at line 2"), a hint drawn from the misconception catalogue that never reveals the answer or the corrected line, an acknowledgement when the learner fixes it, and nothing at all for `unchecked` lines. No red crosses, no scores shown to the learner.

### HW-CX1-5 · Adult review of handwritten work

The teacher and parent work pages: the work as written, the step prompt, the learner's confirmed answer, the reading and whether the learner corrected it (Phase 2), the verdict, supported or independent, line notes (Phase 3), and a retention line ("Kept until …", from HW-D2). No raw-stroke download unless HW-D2 allows it.

### HW-CX1-6 · Checklist and report

Add the handwriting checks to a `CHECKLIST.md` in the new folder and pass every sample against it: contrast pairs listed, 64 px learner and 44 px adult targets, writing area height on a 390 × 844 phone stated and justified, tools reachable without covering the writing in both handednesses, keyboard and switch order drawn, right-to-left mirrors the layout but not the mathematics, no colour-only status, no hover-only control, nothing in the samples reads or sends a drawing. Write `report-codex-handwriting-phase1.md` in this folder with screenshots at each width. The lead publishes a private preview for the owner at Gate H1.

## Phase 1b: build (after Gate H1)

- **HW-CX2-1** Web feedback and correction components in `apps/web/src/components/learner/handwriting/**`, driven only by the reader result and the confirm modes, with i18n in all ten locales and tests for forced colours, right-to-left, keyboard, focus and accessible names. They render "reader off" correctly before any reader exists.
- **HW-CX2-2** Native counterparts in `apps/mobile/src/components/handwriting/**`, same props and tests.
- **HW-CX2-3** The adult work pages on the new components. Data changes the pages need are Devin's; list them.

## Phase 2 and 3

- **HW-CX3-1** Adjust the correction components to real proposals from the qualified reader (alternatives, per-symbol boxes if the contract has them), with the lead's staging screenshots.
- **HW-CX3-2** Build the step feedback from HW-CX1-4, only where Gate H3 allows it.

## Verification

- Samples: open each file locally at every width; run the automated contrast and target-size check you used for the platform samples and paste the results into the checklist.
- Phase 1b onward: `pnpm --filter @aivo/web test` for touched files, `pnpm --filter @aivo/web typecheck`, `pnpm --filter @aivo/web i18n:check`, `cd apps/mobile && npm run typecheck && npm test`.

## What a correct Phase 1 predicts

- The owner can approve the workspace, the feedback and the correction flow from the samples alone.
- In every sample, a learner can answer without writing, can fix a misreading in one step, and never sees a claim that their writing is unreadable.
- The phone workspace keeps the answer area visible while writing.
