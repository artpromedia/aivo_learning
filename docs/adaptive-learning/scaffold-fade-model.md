# Scaffold Fade Model

Support that never fades is a ceiling; support that fades too fast is a
cliff. The scaffold model makes support a MEASURED, PERSISTED quantity that
fades slowly on demonstrated success and restores immediately on struggle —
so mastery can honestly grow from "with support" to "independent".

Implementation: `services/learning-svc/src/services/scaffold-fading.ts`.
Persistence: `brain_states.scaffold_levels` (per-skill rungs, migration `0150`).
Consumed by: the adaptive planner (`scaffoldRung` → `AccessPlan.scaffoldLevel`
via `RUNG_TO_TIER`), lesson composition
(`packages/lesson-shell/src/compose.ts` — rung → concrete supports), and the
supported-evidence classifier.

## The ladder (rungs 0–3)

| Rung | Tier | Presentation effect |
|---|---|---|
| 3 | high | worked examples, step-by-step prompts, visual models, reduced choices |
| 2 | moderate | partial examples, hints available, chunked steps |
| 1 | light | hints on request, standard steps |
| 0 | independent | grade-target expectations, no embedded supports |

## Movement rules

- **Fade slow**: a rung drops only after consecutive successful sessions at
  the current rung (evidence threshold in `scaffold-fading.ts`), one rung at
  a time. Success at rung N is evidence for N−1, never for 0 directly.
- **Restore fast**: a failed/struggling session restores the previous rung
  immediately. The cost of a wrong fade is borne by the system, not the
  learner.
- **Never below required accommodations**: accommodations with
  `required: true` (IEP / therapist / parent-sourced) are a contract — the
  fade engine cannot remove or reduce them, ever.
- Every fade and restore writes an `adaptive_explainability_events` row
  (decision, reason, audience summaries) from the lesson `complete` path
  (`lesson-shell.ts`).

## Interaction with mastery

Evidence produced at rung ≥ 2 (or with support signals in the step
observations) classifies as `mastered_with_support`, not
`mastered_independent` (`classifyMasteryOutcome`). The support level of
every evidence row is persisted (`adaptive_mastery_evidence.support_level`),
so "mastered the grade-4 standard at support level 2" is a first-class,
queryable fact — verified live on Postgres by the golden-path run.

The intended trajectory for the canonical learner:

1. Grade-4 objective at rung 3 → `mastered_with_support`;
2. successes fade the rung 3 → 2 → 1 → 0, each fade explained and persisted;
3. the same objective demonstrated at rung 0 → `mastered_independent` —
   Grade-4 material at Grade-4 expectations.

## Failure-type classification

A failed step is not one thing. The classifier distinguishes:

- **prerequisite_gap** — low ratio on a bridge skill (the gap is BELOW the
  target skill);
- **access_barrier** — low ratio accompanied by accessibility fallback
  events (the presentation failed, not the learner) — never recorded as low
  ability;
- **emerging** — partial success at the target skill (the honest middle).

## Known limits

- Fade decisions consider success/failure counts, not yet response-time or
  affect trends.
- The dynamic-assessment support prompts at baseline (hint / worked example)
  and the lesson scaffold ladder are separate mechanisms; unifying their
  prompt hierarchy is future work (gap matrix R07).


## Evidence-volume floor (R07, Oct 2026)

Thresholds now live in `@aivo/pedagogy` `PROGRESSION_POLICY`
(now `progression-policy/2`; the K-12 thresholds are unchanged and still pending owner approval, while the PreK observation rule added in version 2 — `classifyPreKEvidence`: three independent observations across two days with one transfer setting, prompted / partner-assisted never counted, `not_observed` never a failure — carries the owner's PreK approval of 2026-11-08) and are mirrored in the
brain-svc owner fold (`inbox.py`): a session with fewer than
`fadeMinItemsPerSession` (4) graded items is **insufficient** — it neither
advances nor resets the streak — and a rung fades only when the qualifying
streak also carries `fadeMinItemsAcrossStreak` (8) independent items.
Support still restores a rung immediately whatever the item count. The
ladder state gained `streakItems` (absent on legacy rows = 0).
