# Curriculum Handoff — Grade-Level Teaching, Coverage, Review Packets & Crosswalks

> **Branch**: `feat/grade-curriculum-224-matrix-and-assessment` · **Base SHA**: `f5f38e83f8e7eff35950f8ea088f9ed0c96948f7`
> **Qualification Status**: `draft_pending_review` — **0** human educator reviews recorded in this branch. No agent or synthetic test fixture may attest as a qualified educator.

---

## 1. Delivered Curriculum Artifacts

| Artifact | Path | What It Contains |
| --- | --- | --- |
| 224-cell sharded curriculum & assessment registry | `docs/curriculum/grade-level-teaching-2026-11/cells/<subject>.json` (×16) + `matrix-index.json` | 14 grades (Pre-K, K, 1–12) × 16 distinct subjects (Reading ≠ Writing under Sage; Executive Function ≠ Life Skills under Compass): original worked examples, guided turns, realistic misconceptions + separate access-barrier & ambiguous routing, independent tasks (or observation/artifact/reflection protocols), fresh transfers, delayed retrieval, Assessment Form Inventories, Authoring Lineage Records with SHA-256 digests, and exact 4,428-objective Backlog Dispositions. |
| 208 adjacent grade-neighbor comparisons | `docs/curriculum/grade-level-teaching-2026-11/grade-neighbor-comparisons.json` + `.md` | Every adjacent transition (`13 × 16 = 208`) documenting escalation in vocabulary, reasoning, representation, independence, abstractness, and evidence/transfer, plus band-carryover / shared-practice credit rules and blind comparison pair IDs. |
| 224 teacher calibration review packets | `docs/curriculum/grade-level-teaching-2026-11/teacher-review-packets.md` + `review-packets/<subject>.md` (×16) | Exact grade/objective, illustrative classroom task (never attributed to a real teacher), Aivo served sequence, 5 synthetic-learner response cases (independent success, realistic misconception, assisted, ambiguous, access barrier), 8-dimension `*meets* / *revise* / *outside my scope*` rubric, specialist routing, blind neighbor pair IDs, and SHA-256 packet digests. |
| 4 new production `scored-lesson/v1` definitions (6 total) | `packages/lesson-shell/src/scored-lessons/` (`pixel-debug-boundary.ts`, `compass-replan-constraint.ts`, `nova-derivative-limit.ts`, `nova-two-sample-inference.ts`, registered in `registry.ts`) | Elementary (`sage.self-correct-with-context`, `nova.equivalent-fractions`), Middle (`pixel.debug-boundary-error` G8 Coding), High School (`compass.replan-on-constraint` G10 EF, `nova.derivative-as-limit` G11 Calculus elective, `nova.two-sample-inference` G12 AP Statistics elective). All 6 pass `validateScoredLesson()` and are registered in `docs/learning-experience/content-review-packet.md` with SHA-256 digests. |
| Serving-template fixes & Grade 7 Spark ecosystems model/rubric | `packages/lesson-shell/src/templates/nova-band.ts`, `services/learning-svc/src/services/concepts/science-ecosystems-bundle.ts` | Removed `ra5` 90° angle leak (G4), eliminated `ba2`/`ba8` repeated `x + 3 = 7` equation (G6), added `courseScope` and fresh `lf4`/`lf6`/`lf8` equations (G9–12), added bounded freshwater-pond model-construction task (`ec-model-pond-transfer`), 3 construct-equivalent accessible modes (canvas, keyboard editor, AAC statement builder), 4-criterion `ecosystem_model_rubric_v1`, and explicit `claimScopeBoundary` on `SCIENCE_ECOSYSTEMS_BUNDLE`. |
| Secondary & Pre-K crosswalks + K-support classification | `course-and-framework-crosswalks.{json,md}`, `k-supports-classification.json` | HS Math Traditional/Integrated + honest HTTP 511 CCSS Appendix A block (192 items), HS Science, NCAS HS Arts/Music, ACTFL World Languages decoupled from grade + qualified-speaker gate, CSTA 2017↔2026 crosswalk + Grade 7 Coding proposal (`csta.2-ap-13.decomposition`, attested graph untouched), MN ECIPS 2028 early-adoption Pre-K guide + 5 `aivo_local_precursor` subjects, and all 1,689 K-support strings mapped to 9 bounded canonical controls. |
| Automated anti-duplication & leakage gate | `scripts/curriculum/check-224-matrix-quality.mjs` + `scripts/curriculum/__tests__/matrix-224-quality.test.mjs` | Checks copied stems (after stripping names/numbers/grade labels), trigram Jaccard similarity, disclosure-token leakage, indistinguishable distractors, placeholders, learner-register rules, SHA-256 digest integrity, 0 fabricated approvals, and live `@aivo/lesson-shell` serving templates. |

---

## 2. Submitting Content Through the Existing Qualification Workflow

1. **Regenerate and verify digests**:
   - `pnpm --filter @aivo/learning-svc content-review:packet --check`
   - `node scripts/curriculum/build-224-matrix.mjs --check`
   - `node scripts/curriculum/check-224-matrix-quality.mjs`
2. **Route to required specialist groups** (never allow a single generalist reviewer to approve outside their credential):
   - **Subject teacher / curriculum specialist** registered for the exact `subjectKey` and grade/course (required on all scored lessons, concept bundles, and subject review packets).
   - **Special-education / access specialist (`sped_specialist`)** on all neurodiverse accommodations, AAC/keyboard model equivalents, and K-support controls.
   - **Speech-language pathologist (`speech_language_pathologist`)** on all Echo speech/communication cells and AAC vs articulation construct boundaries.
   - **Qualified target-language speaker / educator** on all Lingua World Languages cells before any key or variant leaves draft.
   - **Adapted-PE specialist** on Vigor Physical Education cells where motor execution vs movement-plan evidence is separated.
   - **Early-childhood specialist** on Pre-K MN ECIPS & `aivo_local_precursor` cells.
3. **Record decisions strictly against SHA-256 digests** in `learning_content_reviews` via the established human review workflow (`services/learning-svc`). Any edit to text, key, hint, rubric, or form produces a new digest and automatically returns the item to `draft_pending_review`.
4. **Keep disagreements visible**: When two qualified reviewers disagree on a rubric dimension, record both ratings, resolve explicitly against the stated objective descriptor, revise if needed, and re-verify against the new digest.

---

## 3. Open Curriculum Backlog & Next Dependencies

- **4,428 Pre-K–12 objectives** (24 adult objectives tracked separately outside this delivery):
  - **683** reviewed planner loops complete (**698** structural complete)
  - **133** partial loops
  - **3,612** mapping-only (**3,745** remaining open backlog)
- **Open items explicitly not closed by this PR**:
  1. **192 CCSS-HS Math Appendix A items**: Blocked upstream by HTTP 511 gate; math owner must import official text via sanctioned institutional channel.
  2. **Grade 7 Coding (`csta.2-ap-13.decomposition`)**: Proposed local progression documented in `course-and-framework-crosswalks.json`; requires CS owner + CSTA 2017↔2026 crosswalk approval before updating attested graphs.
  3. **Human reviews for 6 `scored-lesson/v1` definitions, `bundle.science.ecosystems.matter-energy`, and 224 review packets**: All remain `draft_pending_review` (`0` qualified scored teaching in production).
  4. **3,745 remaining unauthored/partial work-order objectives**: Backlog stays explicitly open; each of the 224 authored exemplar rows establishes 1 inspectable sequence only.
