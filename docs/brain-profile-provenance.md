# Brain Profile — Provenance, Confidence & Conflicts

Every conclusion shown during or after the Brain Clone retains its source. An AIVO inference is never
displayed as though it came from a human or a direct observation. When sources disagree, AIVO records
the conflict, lowers confidence, and adopts the safer access configuration. Implementation:
`apps/web/src/lib/brain-clone/provenance.ts` (+ `provenance.test.ts`); durable storage in migration
`0134` (`brain_profile_sources`, `brain_profile_decisions`, `brain_profile_evidence`,
`brain_profile_conflicts`).

## Source types & chips (prompt §8)

| `SourceType` | Chip label | Inference? |
|---|---|---|
| `parent_report` | From parent assessment | no |
| `caregiver_report` | Reported by caregiver | no |
| `teacher_report` | Reported by teacher | no |
| `therapist_report` | Recommended by therapist | no |
| `learner_baseline` | Observed during baseline | no |
| `lesson_observation` | Observed during lessons | no |
| `iep_document` | From IEP | no |
| `support_plan` | From support plan | no |
| `accessibility_preference` | Accessibility preference you set | no |
| `curriculum_context` | From curriculum context | no |
| `system_inference` | **AIVO inference** | yes |

## Inference integrity (the guard)

`inferenceIntegrityProblems(decision)` / `assertInferenceIntegrity(decision)` enforce:

1. A decision marked as an inference may **not** list a human/observed source.
2. A decision backed **only** by `system_inference` **must** be marked as an inference.
3. A source's chip label must match its `SourceType` (no relabeling an inference as a human source).

`buildStoryboard()` runs this guard on every decision and **refuses to render** dishonest provenance.

## Confidence (prompt §8, §9)

`deriveConfidence(sources)` — mirrors the LMS three-level rule:

| Evidence | Confidence |
|---|---|
| ≥ 2 independent human/observed sources | `high` |
| exactly 1 human/observed source | `medium` |
| only an AIVO inference / nothing | `needs_more_evidence` |

`needs_more_evidence` is **surfaced**, never hidden. An unresolved conflict drops confidence one notch
(`lowerConfidence`). Confidence is shown as a **text label** ("High confidence", "Early signal",
"Needs more evidence"), never colour-only.

## Conflicts (prompt §9)

`detectConflicts(signals, firstName)` turns disagreeing signals into recorded `Conflict`s. AIVO does
not silently pick a winner:

1. record the conflict (`brain_profile_conflicts`),
2. lower confidence in the affected conclusion,
3. adopt the safer (more supportive) configuration (`resolution = "safer_option"`),
4. surface it in parent review,
5. request more evidence where appropriate.

Parent copy:

> We received different information about this area. AIVO will start with the more supportive option
> and continue learning from [Name]'s experience.

Examples handled: parent reports sustained attention vs. baseline shows short endurance; teacher
reports independent reading vs. learner needed read-aloud; caregiver vs. therapist communication mode.

## Contributors (prompt §3)

`summarizeContributors(decisions)` counts **only authorized, submitted** human/observed/document
sources — inferences are never counted, and a source that was not submitted is never shown as a
contributor. This backs the "Built from N sources" readiness panel and the post-clone "Who contributed"
summary.

## Today's provenance vs. the durable model

The enterprise `BrainProfile` does not yet carry a per-decision evidence trail, so
`lib/brain-clone/adapt.ts` assigns **honest, conservative** provenance when rendering:

- strengths / starting points → `learner_baseline` (+ `parent_report` corroboration),
- supports → `parent_report` (+ `iep_document` when an IEP is on file),
- tutor persona → **explicitly `system_inference`** (never attributed to a person).

The `0134` tables are the durable home for real provenance: as `brain-svc` populates
`brain_profile_sources / _decisions / _evidence / _conflicts` during the build, the adapter is
replaced by a direct read — the UI contract (chips, confidence, conflicts) is unchanged.

## Privacy (prompt §14)

Provenance reads are tenant- and learner-scoped and audited (FERPA), mirroring
`services/brain/clone.ts`. Raw assessment answers and diagnoses must not appear in analytics/telemetry;
share artifacts must not expose sensitive profile data or the learner surname unless explicitly
approved. These constraints are tracked in the production-readiness report.
