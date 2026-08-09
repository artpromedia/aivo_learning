# Adaptive Lesson Shell — All-Tutors Design Package Implementation

Implementation record for the `Lesson_shell_architecture_review` design
package (design sources of truth: `Adaptive Lesson Shell - All Tutors /
Phone / Pad.dc.html`, `Adult & Admin Console.dc.html`, `Baseline
Warm-up.dc.html`, `Band Activities 6-12.dc.html`, `Adaptive Engine
Spec.dc.html`, `all-tutors-data.js`, engineer handoff
`design_handoff/README.md`; package synced from this repo 2026-08-09).

Branch: `claude/prompt-design-implementation-0cgeey`.

## Implemented in this increment

### Content (design copy verbatim)

- `@aivo/content-pack/lessons` — new module carrying the design package's
  per-tutor lesson meta, teach chunks/vocab, guided + show items
  (`guidedShow`), shared check-in/reflect chips and the six-stage plan copy.
- `packages/lesson-shell/src/templates/all-tutors.ts` — one
  `<tutor>.all-tutors.v1` six-stage template per tutor (Ready → Learn →
  Guided → Practice(signature scene) → Show(1.5×, free first hint) →
  Reflect), registered in the template store for all 14 tutors.
- Homework `guided-support.v2` — the design's refreshed Understand →
  Connect → Solve(check) → Prove → Plan script; v1 stays registered as the
  rollback target (`HOMEWORK_TEMPLATE` flips back by reordering).
- Scene-spec growth: `answer.choice.reduced` (reducedChoices subsets),
  `code.grid` (board geometry — Pixel 4×4, start [0,3], goal [2,1]),
  `pads[]` voices (drum 180 / clap 420 / bell 880), `cards[]` check-in
  cards (Harmony weather set). Seeds updated accordingly.
- Gate-state copy in `apps/web/messages/en.json` updated to the design
  `states` map (other locales follow via the Crowdin pipeline; the
  component keeps passing `{tutor}` for not-yet-resynced catalogs).

### Mechanics (design contract §3–§6)

- Credit ladder: authored deltas 8 / Show 12; solve-together quarter
  credit; gentle tutors (Echo, Vigor, Harmony) land speak/move as
  `accepted` — half-weight, a star, never a correctness verdict.
- Gate priority now matches the design order (`learner_inactive →
  missing_brain → baseline_required → empty_curriculum →
  subscription_needed → weekly_limit_reached → tutor_unavailable`) in both
  runtimes (learning-svc and the web BFF store).
- Resume window anchors to the pause (`pausedAt ?? clockAt`), not the
  session start.
- Events: `stage_started` emitted at every stage boundary (server-owned so
  all surfaces match); miss #1's auto-revealed hint logs
  `scaffold_applied · auto_hint`.
- Render profile grew `reducedMotion`, `highContrast`, `switchScan`
  (defaulted false; brain-svc Python derivation kept in parity), consumed
  by the web shell (scanner enable, identity-token transform, calm-motion
  class) and passed through on mobile.
- Design constants: TTS rate 0.92 (web + mobile), AAC scan default 1.5 s,
  learner-control hit-target floor 44 px.

### Tests

- `packages/lesson-shell/tests/all-tutors-acceptance.test.ts` pins the
  README §10 spot checks (six stages in order, Nova 3-star clean run, Muse
  zero mastery delta, gentle Echo speak, solve-together quarter credit,
  homework v2 shape, 1.5× Show weight).
- Golden-run harness extended to answer scene-backed steps through the
  scene answer rule (placement/echo/goal).

### Also implemented (second wave)

- Web offline continuity: durable shell-event outbox (idempotent on
  `sessionId+clientEventId`, FIFO drain on reconnect), offline banner with
  prototype copy, completion auto-retry on reconnect.
- Deterministic chat routes server-side: homework answer-seeking guardrail
  (references the step's authored hint, never the answer) and the crisis
  safety route (model bypassed; guardrail-review + audit machinery
  notified) — pinned by a 30-test suite.
- `/learner/baseline` learner-context warm-up entry (reusing the adaptive
  runner); gate CTA rerouted.
- Completion overlay meter label + confidence line + story chips; shelf
  promise lines + Homework help entry card; stage wrong-drop coach toast +
  auto-hint; roadmap plan copy aligned.
- District per-learner drill-down default-OFF as a tenant privacy setting,
  enforced in the console UI **and** at the identity-svc learner-detail
  route (fail closed).
- Stage renderers consume the new scene payloads (code grid geometry, pad
  voices, reduced choice subsets) with jsdom suites.
- Mobile parity: switchScan flag → scanner, offline banner, completion
  confidence line, native stage_* event emission, speak "Hear it first" +
  honest typed fallback, Pad AAC quick-words strip, phone bottom support
  bar + more-sheet.

## Known follow-ups (design features not yet fully implemented)

Tracked from the gap analysis; none are silently claimed as done:

- Adult console: parent field-level correction UI (`correction under
  review`), teacher re-teach ledger drill-in, teacher recommendation
  accept/dismiss with re-suggest suppression, school per-tutor readiness
  grid + consent roll-up, platform serve-mode/authored-fallback/gateway
  tiles with audited rollback, district content-certification card,
  therapist goal-aligned gentle roll-up.
- Phone/Pad: in-lesson chat sheet/panel, Pad live rail (Today's plan / Key
  words / brain line), full switch-scan coverage of every actionable
  control, native ink canvas (currently a fallback card), viewport-pinned
  phone support bar (scroll container lives outside the lesson surface).
- Baseline runner comps polish: typed `llm_required` pause card, item
  provenance chips, two-skips-in-a-row early stop, learner-voice copy for
  runner-owned intro/done beats.
- Band Activities 6–12 renderer ladder (auto-hint/solve-together inside
  the band interfaces); Lingua lesson-script locale payload + RTL
  mirroring + target-language voice; Brain Clone Story film surface.
- Cross-locale copy refresh for the new gate-state strings (Crowdin).
- District deep links from IEP/interventions pages land on the honest
  "drill-down is off" screen; their link chrome could hide when disabled.
