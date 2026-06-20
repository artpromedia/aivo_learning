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
- **SLP scoring** is behind `scoreSpeech()` — a deterministic stand-in. The real ASR
  (`services/speech-eval-svc`) plugs in behind the same function; the trial-by-trial store + IEP
  feed are already real.
- Dyslexia ships the L3 `/sh/` lesson; the broader OG scope/sequence breadth and timed-fluency (L4–L5)
  extend the same `dyslexiaSession` content model.
- Eye-gaze/switch hardware mapping is at the input layer (focus+activate); pressure-stylus is N/A here.

## Tests
`__tests__/special-needs.test.ts` (7): all-four sessions, dyslexia mastery gate (+ incorrect no-op),
SLP trial improves + persists, EF toggle persists (single plan reused), SEL logs + message,
learner-self + cross-tenant scope. `tsc` clean · `next lint` clean · full web suite **147 green**.
