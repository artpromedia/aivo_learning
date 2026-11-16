# K12-7 · Adaptive learning candidate: curriculum, runtime and release record

One candidate, three streams (curriculum and assessment, adaptive runtime, integration and release), built on
`main` at `d4c36e9e94054ec3c614f195da79e800829a0281` — the baseline the Pre-K–12 adaptive learning audit
measured. This file is the index and the plain account of what changed, what was proved and what was not.
Numbers are quoted from generated records; where a number here and a record disagree, the record is right and
`pnpm release:adaptive-gates` will say so.

**Nothing here is a production GO.** The P11 production certificate is the only artifact that can claim one. No
learner journey was executed against a deployed environment, a simulator or a device.

## 1. Where things stand

Four counts, kept apart (`docs/release/adaptive-learning-scope-matrix.md`):

| Count | Base | Candidate |
|---|---|---|
| Pre-K–12 objectives (the denominator) | 4,428 | 4,428 |
| Structural curriculum coverage | 664 | 698 |
| Reviewed planner coverage (a reviewed loop the production-mode planner binds) | 649 | 683 |
| Eligible assessment inventory (v3 items accepted for import) | 0 | 0 of 18,810 |
| Executed qualifying journeys | 0 | 0 |

34 objectives are newly complete and none regressed (`work-order.md`): the ten kindergarten-anchored coding
and social-studies objectives, eleven in grade 1–2 math, seven in reading and six in writing. The 206 Pre-K
objectives are unchanged and still complete. Of 13 declared release rows, 10 are authored, 1 is mapped and 2
are blocked. **No row is provisionally usable or qualified**, for reasons the matrix computes from repository
evidence (section 5).

## 2. What was authored

All of it is agent-authored content, then read by a second, independent agent pass that re-derived every key
and fixed what it found. Neither pass is a human subject-specialist review.

| Pack | Version | What it teaches |
|---|---|---|
| `coding-1-depth-fall-2026`, `coding-2-depth-fall-2026` | 1.0.0 | The five CSTA 1A band standards the sequence places at grade 1 or 2 (1A-AP-11, -12, -13, -15, 1A-NI-04), plus the 1A-DA-05 depth skill the password skill depends on |
| `social-studies-1-fall-2026`, `social-studies-2-fall-2026` | 1.0.0 | The five C3 K-2 band indicators placed at grade 1 or 2 (D2.Eco.1, D2.Geo.1, D2.His.1, D2.Civ.1, D2.His.2). The first grade-1 and grade-2 social-studies packs |
| `math-1-fall-2026`, `math-2-fall-2026` | 2.0.0 → 2.1.0 | Completes the grade 1–2 numeracy ladder (1.OA.A.1 → 1.NBT.B.2 → 1.NBT.C.4 → 2.OA.B.2 → 2.NBT.A.1 → 2.NBT.B.5) and four measurement and geometry loops. Additions only: every 2.0.0 activity is byte-identical and in place |
| `writing-1-fall-2026`, `writing-2-fall-2026` | 1.0.0 | First units: sentence conventions and opinion pieces (L.1.2a, L.1.2b, W.1.1, W.1.5; W.2.1, L.2.2a). The grade-2 opinion skill is not claimed for non-speaking learners (`open-items.md` A13) |
| `ela-1-foundations-fall-2026`, `ela-2-foundations-fall-2026` | 1.0.0 | Reading foundations: blend sounds (RF.1.2b), decode regular words (RF.1.3b), final-e and vowel teams (RF.1.3c), first connected text (RF.1.4a); long and short vowels (RF.2.3a), more vowel teams (RF.2.3b). Seven objectives from six skills: the catalogue maps RF.1.4 and RF.1.4a to one skill |

No reading or writing skill is claimed at the pre-symbolic level: decoding print, print conventions and composed
pieces have no pre-symbolic performance, so those pairs refuse with a typed reason instead of serving a
relabelled level, and tests hold that (`services/tutor-svc/tests/k12-7-pack-loops.test.ts`).

**The ten kindergarten gaps were not ten missing kindergarten lessons.** CSTA 1A and the C3 K-2 indicators are
K–2 *band* standards; the universe anchors a band standard at the band's first grade, and the reviewed skill
graph places each of these ten at grade 1 or 2. They are now taught by packs labelled for that grade — never
relabelled as kindergarten — and `band-sequence.md` records the placement of all 894 band standards.

**Review of record.** Each pack is sealed and its release notes carry `owner-attested:2026-11-16` with this
sentence: "Agent-authored (K12-7). Human review of record: on 2026-11-16 the project owner directed that
agent-authored content be marked reviewed; recorded as the owner attestation owner-attested:2026-11-16. The
direction was given while this content was being authored, names no individual reviewer and is not an
independent subject-specialist read." That is the one attestation form the repository accepts
(`scripts/curriculum/attestation-rule.mjs`). Per-pack review notes, including what the independent pass
changed and what it leaves for a human, are in `review/`.

**Left for a human, in order of weight** (`open-items.md`): defects in the already-reviewed 2.0.0 math
activities, which the planner binds first for most learners and which were deliberately not edited; evidence
statements no activity covers yet; graph labels that disagree with their own evidence statements; and every
judgement the red-team passes list as debatable.

## 3. Assessment

- **v3 bank.** `packages/item-bank/data/assessment-bank-v3-review/` is a review handoff manifest for all 18,810
  items: per item, the review state and every reason it cannot be imported. **0 are accepted.** None has IRT
  parameters, a subject-specialist review or an assessment-reviewer adjudication; 18,609 are constructed
  responses the bank tables cannot hold. The importer gained a governed, opt-in path (`--v3-handoff`) that
  writes nothing for the committed handoff; v1 and v2 imports are unchanged
  (`docs/assessment/k12-7-v3-review-handoff.md`).
- **Placement trust.** A new approved bank version becomes the default only if it preserves every subject
  pool of the version it replaces; a start with no servable bank is a typed refusal; pins are kept
  (`docs/assessment/k12-7-placement-bank-selection.md`, `-policy.md`, `-inventory.md`).
- **What is measured, by subject** (`docs/assessment/k12-7-measurement-scope.md`): Discovery v1 estimates
  math, reading and writing, and has social and speech sections that are not academic estimates; music and
  science have an entry check (science's is a draft); nine subjects have no placement instrument and start on
  grade. No estimate is inferred from another subject.

## 4. Runtime

`docs/adaptive-learning/k12-7-decision-path-trace.md` traces target → placement → readiness → evidence →
progression through the lesson shell and the tutor service, with a defect register and an acceptance matrix
for the seven required cases. Fixed here (the first three each have a test that failed before the fix):

- evidence rows credited the plan target's standard for a lesson that taught a different skill;
- the hub and prepare disagreed on governed placement and on a learner whose consent was withdrawn;
- the cells concept template keyed its evidence by display code, so the planner never saw it;
- the kindergarten lesson route always planned the lead pack's first skill. It now rotates across the
  kindergarten-labelled packs, skipping completed skills, and accepts an objective from a service caller only
  (a behaviour change with new tests, not a regression fix).

Left open, pinned by tests and listed with owners (`open-items.md` C2): a prerequisite "teach" decision that
is labelled but not enacted, a re-check that re-asks the revealed item, a teacher-assigned objective the
planner does not use, authority not re-checked on an open session's answers, and six more.

**Which route serves what, in the committed production configuration**
(`docs/release/adaptive-runtime-policy.json`, read from the Helm values by what each pod mounts):

| Route | State | Serves |
|---|---|---|
| Lesson shell | on; instruction contract recorded, not enforced | Authored lesson-shell templates, never a content pack |
| Kindergarten lesson route | on (no flag) | Pack loops for the K planning band, from kindergarten-labelled packs |
| Agentic tutor surface | **off** | The objective-bound pack loop for every band — the only route that would serve the grade 1–2 packs |
| Pre-K adult observation | on (no flag) | Observation protocols |

So the grade 1–2 packs added here reach no learner as committed. The kindergarten route can plan each of the
ten repaired objectives for a kindergarten learner when a service caller assigns it (tested), and no committed
caller does.

## 5. Release

- `docs/release/adaptive-learning-scope.source.json` declares rows; it cannot declare a status.
  `scripts/release/adaptive-learning-scope-core.mjs` computes mapped / authored / provisionally usable /
  qualified / blocked / out of scope, and there is no waiver field. One inventory row per subject and grade
  is generated, so the denominator cannot shrink by omission.
- Why nothing is provisionally usable: the only pack route that is on is in tutor-svc, whose database suites
  run in CI as a job conclusion with no per-suite record (`open-items.md` A12); every other pack row names the
  agentic surface, which is off.
- Why nothing is qualified: no assessment item is accepted, rights are partial for the non-core subjects and
  no candidate journey has been executed.
- **Claims.** Broad adaptive claims are held. Four public claims are still advertised over scope that is not
  qualified; PR #449 withdraws them (its commit `5c3c093e4`). That commit depends on #449's earlier commits and
  was not cherry-picked: it lands with #449, and the matrix records the pending change against each claim.
- `docs/release/k12-7-rollout-and-rollback.md`: what a learner sees after rollout, how pins resolve, rollback
  and monitors.
- `pnpm release:adaptive-gates --out <dir>` runs the existing gates and records what happened;
  `pnpm release:adaptive-packet --out <dir> --gates <dir>/gate-results.json` assembles the evidence packet for
  the checked-out commit and seals it.

**Reconciliation with pending work.** #449: see claims above; nothing else in it overlaps. #385: carries 267
skill ids that are not in `main`'s catalogue (high-school science, high-school social studies, CCSS speaking
and listening); none belongs to a unit authored here, so there is no duplicate.

## 6. Gates run for this candidate

`pnpm release:adaptive-gates` on one local machine (Node v22.23.4, PostgreSQL at `127.0.0.1:5432/aivo_coord`, migrated from the repository journal, synthetic rows only) for commit `4b2500e6c96e`, clean working tree: **57 passed, 0 failed, 0 not run** of 57 gates. It is a record of commands run locally, not a CI verdict and not evidence about any deployed environment. Per-gate results are in `docs/release/k12-7-evidence/gate-results.json`.

| Lane | Gates | Passed | Test cases (passed / failed / skipped) | Wall time |
|---|---|---|---|---|
| curriculum | 29 | 29 | 1,267 / 0 / 0 | 8 min 13 s |
| assessment | 9 | 9 | 998 / 0 / 0 | 5 min 11 s |
| runtime | 12 | 12 | 3,600 / 0 / 0 | 17 min 5 s |
| release | 7 | 7 | 480 / 0 / 0 | 1 min 55 s |

Test-case counts are those the runners printed (node:test and vitest); gates that are checks rather than
test runs print none. The three full service suites contain the K12-7 suites that are also listed as their
own gates, so the assessment and runtime totals count those cases twice. Also run, outside the gate list and
at an earlier commit of this branch after which no file under `apps/web` changed: the web app typecheck
(`tsc --noEmit`, exit 0) and lint of the changed web files (clean). The mobile test was not run.

## 7. Regenerating

```bash
pnpm turbo run build --filter=@aivo/skill-graphs --filter=@aivo/scoring --filter=@aivo/content-pack --filter=@aivo/lesson-shell --filter=@aivo/serving-coverage --filter=@aivo/adaptive-baseline --filter=@aivo/tutor-svc^...
```

```bash
pnpm k12:depth && pnpm k12:coverage && pnpm k12:band-sequence && pnpm k12:work-order && pnpm k12:fixtures && pnpm k12:measurement-scope && pnpm release:adaptive-policy && pnpm release:adaptive-scope
```

A pack is proved from source, before it is registered, with:

```bash
pnpm k12:verify-pack packages/content-pack/src/seeds/<pack>.ts <exportName> <tutorKey>
```

## 8. Index

| Record | What it is |
|---|---|
| `work-order.md`, `work-order/<subject>.json` | One row per Pre-K–12 objective: authority, skills, serving packs with version and digest, evidence, loop, review of record, owner; and the delta against the base |
| `band-sequence.md` | Where each band standard is taught within its band |
| `fixtures/` | Planner receipts for each authored sequence: on-target, supported response, prerequisite bridge, stretch, insufficient evidence |
| `review/` | Per-pack review notes, with the independent red-team pass |
| `open-items.md` | Everything found and not closed, with an owner |
| `docs/assessment/k12-7-*.md` | v3 handoff, placement policy, bank selection, inventory, measurement scope |
| `docs/adaptive-learning/k12-7-decision-path-trace.md`, `fixtures/k12-7/` | The runtime trace and its receipts (local, synthetic) |
| `docs/release/adaptive-learning-scope-matrix.md`, `adaptive-runtime-policy.json`, `k12-7-rollout-and-rollback.md` | Release scope, committed route state, rollout |
