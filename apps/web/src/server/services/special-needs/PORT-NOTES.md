# PORT-NOTES — Special Needs interventions (S4)

Builds `design_handoff_aivo_lms/designs/SpecialNeeds.dc.html` (Dyslexia · SLP · EF · SEL) on the
in-app backend, learner-facing.

## Source
Domain LOGIC ported from `aivo-agentic-ai-platform/services/api-gateway/app/services/`:
`dyslexia_intervention.py` (Orton-Gillingham scope/sequence, VAKT, Elkonin), `articulation_service.py`
(phoneme/trial model), EF chunking (`specialized-support-svc/app/adhd`), and SEL emotion vocabulary.

## What changed in translation
- Python → TS service `services/special-needs/service.ts`, persistence on Drizzle (migration `0005`):
  `ef_plans` (chunked task, per-step done), `slp_trials` (trial-by-trial scores), `sel_checkins`
  (self-reported emotion). Dyslexia attempts update `brain_states.mastery_levels.reading` directly.
- **Wiring into the platform:** a correct dyslexia blend raises reading mastery toward the **80% gate**
  and publishes `brain.mastery.updated`; an SLP trial ≥80 nudges the **IEP speech goal** pct; EF toggles
  persist; SEL logs an emotion with a dignity-first response. Every action is tenant-scoped + audited.

## Access model (learner-safe)
New `learn:participate` permission. `canParticipate` gates: a **learner reaches only their own**
session (`actor.id === learnerId`); parents/caregivers via `guardianIds`; staff/admin tenant-scoped.
Cross-learner and cross-tenant access are denied (tested).

## Accessibility / dignity
Reduced-motion honored (`motion-safe:`); all controls are real `<button>`s with `aria-pressed` /
`aria-live` (switch-scan + eye-gaze map to focus+activate; keyboard works natively). No timers, no
punitive states; SEL is **self-report only — no computer vision** (per the audit's reality-check).

## Deferred seams (documented, not stubbed-in-UI)
- **SLP scoring** has no real ASR wired yet, and the practice UI captures no audio to send one even
  once `speech-eval-svc` is configured (`SPEECH_EVAL_SVC_URL`). `scoringAvailable()` in `service.ts`
  gates on both being true — it is false today, so `recordSlp` refuses to fabricate a score instead
  of reusing the deterministic stand-in this used to compute (`scoreSpeech()`, removed — closing the
  Day-One speech-evidence honesty gap). The trial-by-trial store + IEP feed are wired and unchanged
  for when a real score exists; `SlpPanel` (client) hides the mic/"My turn" action and renders an
  honest "not available yet" state whenever `scoringAvailable` is false.
- Dyslexia ships the L3 `/sh/` lesson; the broader OG scope/sequence breadth and timed-fluency (L4–L5)
  extend the same `dyslexiaSession` content model.
- Eye-gaze/switch hardware mapping is at the input layer (focus+activate); pressure-stylus is N/A here.

## Tests
`__tests__/special-needs.test.ts` and `__tests__/slp-articulation.test.ts` cover: all-four sessions,
dyslexia mastery gate (+ incorrect no-op), SLP trial recording honestly refuses (no fabricated score,
no `slp_trials` row) with `scoringAvailable:false`, EF toggle persists (single plan reused), SEL logs
+ message, learner-self + cross-tenant scope, and the SLP detail read composing correctly from
directly-seeded trial data (developmental norm + cueing/error classification).
