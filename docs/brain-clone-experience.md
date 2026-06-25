# Brain Clone — Parent Experience

The Brain Clone shows the parent that **AIVO's general learning brain is being copied and
personalized into their learner's individual AIVO learning brain** — an *educational* model, never a
biological or medical one. This document is the storyboard + copy + truthfulness + accessibility spec.
Implementation: `apps/web/src/lib/brain-clone/*` (logic) and `apps/web/src/components/brain-clone/*`
(UI), wired at `…/parent/learners/[learnerId]/brain-clone-watch`.

## Product language & truthfulness (prompt §1)

"Brain Clone" is a metaphor. The copy makes the educational meaning explicit and is **machine-checked**
(`lib/brain-clone/language.ts` → `checkCopy`) to never imply:

- brain imaging / scanning, biological replication, consciousness transfer,
- diagnosis, clinical certainty, genetic/neurological profiling, or permanent conclusions.

Disclosure rendered near the start (and asserted clean by tests):

> This is an AIVO learning profile—not a medical or neurological model. You can review and correct
> what AIVO has learned before it is used.

Stigmatizing terms (deficient, low-functioning, below normal, failed, incapable) and **fabricated
progress percentages** ("Processing… 45%") are likewise rejected by the guard. The entire static copy
catalog is proven compliant in `language.test.ts`.

## The two brains (prompt §5)

`TwoBrainsVisual.tsx`:

- **Left — "AIVO Learning Brain":** complete, stable, softly lit (the shared teaching foundation).
- **Right — "[Name]'s AIVO Learning Brain":** starts a dim wireframe outline, then gains colour,
  internal connections, illuminated domain regions, and an individual pulse tinted to the learner's
  own hue. It becomes **visibly distinct** — it is *not* a duplicate of the source brain.
- **Transfer:** a directional left→right stream with an arrowhead; domain dots light up as each real
  category's evidence arrives.

The SVG is `aria-hidden` (decorative). All meaning lives in the visible captions + the screen-reader
narration, so nothing is conveyed by colour or motion alone (WCAG 2.2 §1.4.1).

## The seven explanatory stages (prompt §6)

Assembled from **real** profile decisions by `storyboard.buildStoryboard()`:

| # | Stage | What illuminates | Categories |
|---|---|---|---|
| 1 | Gathering trusted input | evidence cards converge | — |
| 2 | Checking & organizing evidence | sorting; conflicts get a review marker | — |
| 3 | Finding strengths & starting points | strengths first, then qualitative starts | strengths, interests, academic_starting_points |
| 4 | Adding learning supports | access supports flow in | communication, accessibility, sensory_support, attention_pacing, accommodations |
| 5 | Calibrating the tutors | one profile → 14 tutors | tutor_strategies, curriculum_context, motivation |
| 6 | Creating the personalized brain | learner brain fills with its own colours | — |
| 7 | Review & approve | summary + approval | — |

No category is shown without supporting evidence. Each decision carries its provenance, confidence,
and a concrete "AIVO will…" effect (see `docs/brain-profile-provenance.md`).

## Live vs explanatory replay (prompt §7) — the core truthfulness rule

`storyboard.modeForStatus(status, hasRevision)` picks the honest mode:

- **Live** (job still in flight): the visible stage advances **only** when the durable backend status
  reaches it. The active stage renders an indeterminate "In progress…" — never a percentage. A failed
  job shows a recovery state, never success. The component polls the durable status; it does not run a
  timer as proof of work.
- **Replay** (a revision already exists — the common case with today's synchronous backend): copy
  becomes explanatory ("How AIVO built [Name]'s learning brain"), and the parent can **replay/skip/
  pause**. The stepper shows "Step N of 7" of *explanatory* stages — allowed by §7, and distinct from
  a model-computation percentage. `Storyboard.isModelComputationPercent` is hard-coded `false` and
  `storyboardTruthProblems()` asserts no percentage field is ever exposed.

## Review & approval (prompt §6 Stage 7, §10)

At the end the parent sees what AIVO learned, the evidence used, how lessons change, what is uncertain,
who contributed, and what they can correct. Approval is wired to the existing audited approve endpoint
and is **versioned + consented + persisted** (`brain_profile_approvals`). "This profile can change"
and the privacy assurance are shown. Corrections create a reviewable revision
(`brain_profile_parent_corrections`) rather than mutating an approved profile.

## Accessibility (prompt §13 — WCAG 2.2 AA)

- **Reduced motion:** `prefers-reduced-motion` → static two brains, no particles; all explanatory copy
  preserved (the transparency narrative is never skipped).
- **Text alternative:** `narration.textAlternative()` renders the entire sequence as text ("Read as
  text"), including the two-brain description and every decision's source + confidence.
- **Screen-reader narration:** an `aria-live="polite"` region announces the current step, e.g.
  *"Step 4 of 7. Adding learning supports. Read-aloud and sensory breaks have been added based on the
  parent assessment and IEP information."*
- **Controls:** pause, skip, replay, and the text toggle are keyboard-operable buttons with visible
  focus; no colour-only meaning; no flashing; no drag gestures.

## Copy catalog

All parent-facing copy lives in `lib/brain-clone/language.ts` (single source of truth, guard-checked).
Production should localize it via `next-intl` with full locale coverage (it is English-authored today;
the guard travels with the copy so translated strings can be validated the same way).
