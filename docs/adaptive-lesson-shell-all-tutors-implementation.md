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

### Also implemented (third wave — the follow-ups ledger)

Adult consoles
- Parent field-level corrections: the first read/write path for
  `brain_profile_parent_corrections`. Status is derived from the existing
  `approval_id` (no new column), and the POST handler inserts one row and
  writes nothing else, so it is structurally incapable of moving the
  governed profile — verified against a real Postgres instance (a
  submitted correction leaves `brain_states` byte-for-byte identical).
- Teacher re-teach ledger over a new additive projection of stored
  `session_data`; renders nothing when no branch was recorded.
- Teacher recommendation Accept / Not now on the existing store.
- Therapist gentle roll-up, scoped by registry `scoringMode` so a graded
  session can never be counted under "never marked wrong".
- School per-tutor readiness grid + consent roll-up with small-cell
  suppression; district content-certification card that verifies the
  scorecard's sha256 seal before showing any field.
- Platform serve-mode panel, fallback-rate tile, gateway tile (no live
  probes) and an audited rollback action.

Learner surfaces
- Band Activities support ladder as one shared `useSupportLadder` hook
  across all six interfaces. This fixed a real contract bug: only winning
  answers were submitted, so `priorAttempts` never incremented and the
  server's solve-together branch was unreachable.
- Lingua target language: per-source `lang` + scene `targetVoice`; word
  chips render `lang` and speak in the target voice on tap and placement,
  independent of UI locale.
- Brain Clone Story: the authored 39-second six-scene film (distinct from
  the data-driven `BrainCloneWatch`), tutors from the real registry,
  reduced motion falling back to a static storyboard.
- Baseline: two-skips early stop with an `earlyDone` decision, typed
  `llm_required` pause card, item provenance chips, learner-voice copy.
- Phone/Pad: in-lesson chat (bottom sheet / side panel) reusing the
  server's deterministic guardrail routes, Pad live rail, native ink
  canvas, and switch-scan coverage of every actionable control.

Defects found and fixed along the way
- `viaServiceWrite` read the 502/503 response body twice; the second
  `res.json()` threw on the consumed stream, so every typed 503 collapsed
  to a bare `SVC_503`. A typed baseline pause was indistinguishable from
  an outage, which routed to the legacy local quiz — a silent bank
  substitution by the back door.
- Gate-copy translations in nine locales went stale when the design copy
  landed, breaking i18n placeholder parity; removed so they fall back to
  English until Crowdin re-syncs.
- The high-contrast render flag hardcoded `#4C1D95`/`#0F172A` on mobile,
  failing the design-token audit; `brand.900` and a `primaryHighContrast`
  role added.

## Known follow-ups (design features not yet fully implemented)

Tracked honestly; none are silently claimed as done:

- `cooldownUntil` is the field that actually gates re-suggestion
  (`dedupeAgainstPending` honors it) but nothing in the repo sets it. The
  teacher "Not now" decision therefore records the window in the decision
  reason and shows the 2-week claim only when a live window comes back.
  A one-line change in recommendation-svc's decide route would close this.
- No undo path exists for an applied recommendation anywhere in the repo,
  so the design's "You can undo in Curriculum" line is deliberately not
  shipped (the confirmation links to the real curriculum workspace).
- learning-svc exposes no platform-scoped serve-record read, so the
  platform console's `source_served` sample renders its named-gap state;
  and the serve-mode rollback is persisted and audited but not
  runtime-binding, because nothing consumes admin-svc's flag overrides.
- 7-day windows are not measurable from instantaneous metric scrapes; no
  Prometheus range-query reader is configured, so the fallback tile is
  labelled "since process start".
- No prompt-family-per-tutor: the session summary carries only the
  provenance triple, so the readiness grid shows no prompt version.
- Phone support bar is not viewport-pinned: the scroll container lives in
  `App.tsx` and RN has no fixed positioning, so this needs a footer slot
  hoisted beside the ScrollView.
- RN Modals present above the app-root scan bar, so the in-app scanner is
  occluded while a sheet is open (the platform switch pathway still
  reaches every target). Lifting it means hoisting the scan bar into each
  Modal.
- Lingua per-locale lesson-script payload (per-locale scene strings, `dir`
  mirroring) remains a larger contract change; only the target-language
  voice/markup pass shipped.
- Cross-locale copy refresh for the new gate-state and console strings
  (Crowdin), plus the pre-existing `i18n:check` "do-not-translate: AIVO"
  backlog.
- District deep links from IEP/interventions pages land on the honest
  "drill-down is off" screen; their link chrome could hide when disabled.
