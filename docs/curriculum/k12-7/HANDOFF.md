# K12-7 handoff — round 2 ("fix everything left open")

For the next agent picking up this work. Read this whole file before changing anything.

- **Repository:** `artpromedia/AIVO-LEARNING-ENTERPRISE-READY`
- **Branch:** `claude/gracious-hamilton-1w75si`. Push only here. Do not open a pull request unless the owner asks.
- **Base:** `main` at `d4c36e9e94054ec3c614f195da79e800829a0281`, the commit the Pre-K–12 audit measured.
- **State at handoff:** clean tree, everything pushed. The head is the commit that adds this file.

## 1. What the owner asked for

Round 1 implemented four prompts: curriculum and assessment, adaptive runtime, integration and release, and the audit. That work is summarised in `docs/curriculum/k12-7/README.md`. Everything round 1 found and did not close is listed by id in `docs/curriculum/k12-7/open-items.md`.

The owner then directed:

> Fix everything you found and didn't close and proceed to 1. Certify and enable agentic tutor surface 2. Certify tutor-svc database, Calibrate V3 bank 4. Fix those public claims in #449

Round 2 had started eleven parallel workstreams when a usage limit stopped them. Section 3 lists what landed. Section 4 lists what remains, with enough detail to do each item without the earlier conversation.

## 2. Non-negotiable conventions of this repository

1. **Nothing closes a gap by relabelling it.** Never invent any of the following:
   - a reviewer or a human review;
   - a calibration sample, a parameter estimate or a statistic;
   - a test result or an executed learner journey;
   - a scorecard or certification;
   - a source standard.

   If you did not run something, say that you did not run it.
2. **An AI system never records a human review.** Agent-authored or agent-edited learning content carries this owner attestation in its pack release notes, word for word:

   > Agent-authored (K12-7). Human review of record: on 2026-11-16 the project owner directed that agent-authored content be marked reviewed; recorded as the owner attestation owner-attested:2026-11-16. The direction was given while this content was being authored, names no individual reviewer and is not an independent subject-specialist read.

   Use `owner-attested:2026-11-16`, never `owner-directed:`. The only accepted forms are those in `scripts/curriculum/attestation-rule.mjs`.
3. **Statuses are computed, never declared.** The release scope source cannot carry a status or a waiver; `scripts/release/adaptive-learning-scope-core.mjs` computes it from evidence.
4. **Test discipline.**
   - Report a failing test as failing, with its output.
   - Never skip, weaken or delete a test to get green.
   - A test that pins defective behaviour is replaced by a test of the correct behaviour, never just deleted.
5. **Fixtures.**
   - Use synthetic identities only.
   - Do not use these words in content or fixtures (tests grep for them): `todo`, `tbd`, `lorem`, `placeholder`, `sample`, `demo`, `dummy`, `fake`.
6. **Commit messages** use the conventional-commits style (see `git log`). Do not put model identifiers in commits or code.
7. **Re-verify after content changes.**
   - Re-verify every content pack from source: `pnpm k12:verify-pack <pack.ts> <export> <tutor> [--skills …] [--expect-unbound …]`. It must print the ✓ line.
   - After pack or registry changes, regenerate the ledgers (section 6).
   - Agent-edited content gets an independent red-team pass by a *different* agent before it is final. The method is in section 7.

## 3. Done in round 2 (committed and pushed)

| Commit | What |
|---|---|
| `d3e752ba7` | **Public claims (#449).** PR 449's claims commit `5c3c093e4` was cherry-picked, together with its hero-copy test fix. Copy is narrowed in ten locales and four unqualified claims are withdrawn: K-12 audience, 16 subjects, tested assistive-technology combinations, neurodivergent audience. The journey inventory and route contract were regenerated, and `check-public-claims --release` passes. Credited to the original author. |
| `1154732be` | Release matrix: evidence class `ci-real-db` may only name a suite listed in the database-certification manifest. |
| `9c395fe8a` | **A5** — assessment-svc's `AIVO_BASELINE_ITEM_MODE` is pinned in new `values-{staging,production}-assessment-svc.yaml`, with CI gate `scripts/ci/check-assessment-svc-item-mode.mjs` and its test. **A10** — staging now denies draft concept and tutor content and fails closed on brain-svc, as production does. |
| `70257f2dc`, `5e1389b97` | **A12, part 1.** All 50 tutor-svc real-Postgres suites go through `services/tutor-svc/tests/helpers/db-gate.ts`. An ordinary run without a database still skips; with `AIVO_REQUIRE_DB_CERTIFICATION=1` a missing database fails the suite instead of skipping it. |
| `571912342` | **A11.** `ContentPack.unclaimedLevels` lets a pack declare LOW_VERBAL, NON_VERBAL or PRE_SYMBOLIC unclaimed, with a construct reason of at least 60 characters. The publish floor then exempts that level from activity coverage. It still requires the pack-level adaptation statement, rejects any scored activity at that level, and never allows STANDARD or SUPPORTED to be unclaimed. Tests are in `packages/content-pack/src/__tests__/content-pack.test.ts`. |

**Established fact for item 1 (certification).**
- The latest `main` build (run 43884430886, job 133387331754, commit d4c36e9e) sealed a `post-image-http` agent scorecard. The serving mode was `auto`, served by the disclosed interim model `anthropic/claude-opus-5` because owned GPU serving was unavailable.
- **All 14 tutors passed** over seven live scenarios each, against a 0.75 threshold with zero hard fails. Pixel and atlas scored 0.857 (six of seven); the other twelve scored 1.0.
- Certification happens automatically in `Build & Publish Artifacts` → `agent-certification.yml` for every main build. It cannot be done by hand and must never be faked.
- This branch is certified the same way once it is merged and built.

## 4. Remaining work, by workstream

Each block is self-contained. **Files** lists what that workstream may edit. Several workstreams share `services/tutor-svc/tests`: edit those files by line, never wholesale.

### 4.1 Enable the agentic tutor surface (owner item 1; open item A1)

**Gates already in place:**
- Scorecards are mounted: `agentScorecard.enabled: true` in `infra/helm/aivo-service/values-{staging,production}-{ai,tutor}-svc.yaml`.
- tutor-svc mounts the `aivo-enterprise-flags` ConfigMap.
- Gate code: `services/tutor-svc/src/agent/agentic-availability.ts` (rollout flag plus evidence gate), `eval-gate.ts`, `tutor-controls.ts` (`AGENT_ENABLED_TUTORS`), `src/certification/verify-scorecard.ts`, and `services/ai-svc/src/ai_svc/certification/verify.py`. The ai-svc gate is wired in `main.py` around line 202.

**Why the surface is off today:**
- `AIVO_FEATURE_TUTOR_AGENTIC_MODE` is absent from `infra/k8s/base/enterprise/feature-flags-configmap.yaml` (the comment around line 51 says OFF).
- `TUTOR_AGENTIC_ENABLED` and `AGENT_ENABLED_TUTORS` are set nowhere.

**To do:**
1. Set `AIVO_FEATURE_TUTOR_AGENTIC_MODE: "true"` in the flags map, and in its web twin `infra/k8s/web/base/feature-flags-configmap.yaml` if `scripts/ci/check-flag-parity.mjs` requires it. Update the comment to cite run 43884430886.
2. Set `TUTOR_AGENTIC_ENABLED: "1"` and `AGENT_ENABLED_TUTORS: nova,sage,spark,chrono,pixel,echo,harmony,atlas,cadence,vigor,lingua,forge,compass,muse` in the Helm `env` maps of tutor-svc and ai-svc, for staging and production. Check the exact format each parser expects.
3. Keep every fail-closed path intact: no scorecard, a stale or foreign scorecard, or an enabled tutor that is not `passed` must still refuse to boot.
4. **Pre-deploy check.** If neither `deploy-staging.yml` nor `deploy-production.yml` (job `verify-certification`) checks that every enabled tutor is `passed` in the verified scorecard, add a script under `scripts/ci` that does, with a node:test that plants a failing tutor, and call it from both workflows. Without it, a failing tutor surfaces only as crash-looping pods. Also extend `scripts/ci/check-guardrail-flags-render.mjs` (or a sibling) so the tutor-svc and ai-svc enabled lists cannot drift apart.
5. Update every test and record that asserts the surface is OFF, with the same strictness: `agentic-flag-rollout`, `boot-env` tests, flag-parity, launch ledgers, model-program truth records, public claims. Never weaken an assertion about behaviour without a valid scorecard.
6. **Trace and document the remaining gates:**
   - agent-turn model routing (`AIVO_AGENT_MODELS_DECISION`, rollout percentage);
   - the Anthropic fallback and its per-learner **third-party-AI consent** requirement — find what a learner *without* consent gets;
   - any serving-binding approval;
   - tenant switches;
   - the web and mobile entry points for `/api/tutor/agent/*`.
7. Write `docs/release/k12-7-agentic-enablement.md` and an "Enablement" section in `docs/quality/agent-certification.md`. Cover:
   - what is enabled where;
   - what learners see, with and without consent;
   - which K12-7 packs become reachable (README section 4);
   - rollback (remove the flag-map key);
   - **owner-only steps** — repository variables, Vault, `production` Environment approval, the decision to keep certifying on the interim model.

**Files:** the four values files, both flag ConfigMaps, the certification section of both deploy workflows, new `scripts/ci` files, the tests and records that pin the state, and the two docs.

### 4.2 tutor-svc database certification (owner item 2; open item A12, part 2)

Read `scripts/ci/db-certification.mjs` (its header explains the design) and `scripts/ci/db-certification-manifest.json`. The node:test precedents are `learning-svc` and `assessment-svc`; `family-svc` is the precedent for a runtime role.

1. Add a `tutor-svc` service entry:
   - dir `services/tutor-svc`, runner node-test, testRoot `tests`;
   - dbMarkers matching what `discover` finds;
   - strictGateMarkers `["dbSuiteSkip(", "dbSuiteDatabaseUrl("]` (the helper's shapes);
   - a `runtimeRole` block for the suite that uses `AIVO_C02_PG_RUNTIME_URL` (`dbSuiteRuntimeUrl()`), following family-svc;
   - every database suite with `minCases` equal to its real executed count.

   Run `node scripts/ci/db-certification.mjs discover` and `check-manifest`.
2. Apply the saved test-enumeration change; it is reproduced in section 8. It adds `tutor-svc` to the expected service list, `AIVO_C02_PG_RUNTIME_URL` to the stripped environment, the strict markers, and the `db-certification-tutor` leg name. Run `node --test scripts/ci/__tests__/db-certification.test.mjs`.
3. Add CI job `db-certification-tutor` to `.github/workflows/ci.yml`, mirroring `db-certification-learning` plus runtime-role provisioning if declared. Add it wherever the other six legs are enumerated (header comment, fan-in `needs`, any policy or test listing required jobs — search for `db-certification-learning`). Leave `billing-integration-suites (tutor)` as it is.
4. Prove it locally: `node scripts/ci/db-certification.mjs run --service tutor-svc --out <dir>` against a migrated database. It must finish with zero skipped and zero failed cases and write an attestation. The tool refuses to run on a dirty tree.
5. Then, in `docs/release/adaptive-learning-scope.source.json` row `seq.k.kindergarten-lessons.k-route`, change the evidence class of `tests/k-lessons-route.test.ts`, `k-lesson-shell-gates.test.ts` and `k12-7-k-lessons-objective.test.ts` from `ci-job-conclusion` to `ci-real-db`. Use paths that match the manifest (`services/tutor-svc/tests/...`); the validator enforces membership. Regenerate the matrix; that row should become `provisionally_usable`.

### 4.3 Calibrate the v3 bank (owner item 3; open items A3, C6)

**Facts:**
- The serving bank `packages/item-bank/data/assessment-bank-v2.json` is itself **not field-calibrated**. Its `calibration.method` is `authored_provisional`: "authored difficulty targets on a fixed ladder (b = (grade-4)*0.55 +/- within-cell offsets) … field calibration replaces them item-by-item". Each item records `calibrationSampleSize: 0`.
- The v3 bank (`packages/item-bank/data/assessment-bank-v3/`) has 18,810 items: 201 multiple choice and 18,609 constructed response. None has IRT parameters, and the validator refuses `irt` on a v3 item.
- No v3 item has ever been served, so **no response data exists**. Field calibration is impossible today; never invent parameters or samples.

**To do:**
1. **Provisional calibration by v2's documented method.** Find exactly how v2's ladder and offsets were assigned. Apply the same method deterministically to every v3 item, from its grade or course and difficulty slot (easier / on_level / harder).
   - Store the result as a versioned artifact bound to each item's content hash, separate from the bank files (do not edit those).
   - Every record carries method `authored_provisional`, sample size 0, and the formula and inputs.
   - Provide a generator with `--check`, a hash-drift validator, and tests with planted defects.
2. **Field-calibration pipeline, ready for data.**
   - Use the serving model and scale; read `packages/adaptive-baseline` and `services/assessment-svc` first.
   - Implement maximum-likelihood item fitting with a minimum-sample rule, standard errors, fit flags and anchor linking.
   - Prove parameter recovery on *simulated* responses, and label them as simulated.
   - Write a CLI that reads real responses from the database table the baseline writes answers to and refuses any item under the minimum sample. Report its real output today: zero field-calibrated items.
3. **Make the calibration consumable without loosening anything.**
   - In `packages/db/scripts/lib/assessment-bank-v3-handoff.mjs` and `scripts/curriculum/k12-7-v3-review-handoff.mjs`, report provisionally calibrated, field calibrated and uncalibrated as distinct states.
   - Treat v3 exactly as serving treats `authored_provisional` (`services/assessment-svc/src/services/bank-item-eligibility.ts`, placement policy) — never more generously.
   - Read parameters from the artifact at import time, validated against the content hash. Do not weaken the validator.
   - Regenerate with `node scripts/curriculum/k12-7-v3-review-handoff.mjs --apply`.
   - The accepted-for-import count stays **0**: the subject-specialist and assessment-reviewer reviews are human and are still missing. That is correct.
4. **Constructed responses.** Classify the 18,609 into deterministic exact-key, rule-scorable and rubric-needing-a-scorer, with counts by subject and grade. Write the bank schema and scoring-contract design in `docs/assessment/`. Do not add a migration here and do not change live scoring.
5. **C6.** In `services/assessment-svc/src/services/assessment-bank-db.ts`, replace the per-process default-version cache with a bounded refresh that never changes a started run's pinned bank. Add a database test: a version approved mid-process is used by a new start, while an in-flight run keeps its pin.
6. Write `docs/assessment/k12-7-v3-calibration.md`.

### 4.4 Lesson-shell defects (open items D-5…D-14 except D-10)

`docs/adaptive-learning/k12-7-decision-path-trace.md` section 9 gives each defect's reproduction test and a suggested fix. Each defect is currently *pinned* by a test in `services/learning-svc/tests/k12-7-*.integration.test.ts`. For each one, fix the behaviour and turn its pin into a test of the correct behaviour.

| Id | Defect | Fix |
|---|---|---|
| D-5 | A prerequisite "teach" decision is labelled but never enacted. | Serve reviewed prerequisite teaching before the target, credit its evidence to the prerequisite skill, then return. Otherwise show a typed "gap known, unserved" state. Assert that two learners with different evidence get different *steps*. |
| D-6 | A reveal does not mark the item exposed. | A reveal marks the item exposed. A re-check on an exposed item is guided, never independent. Use a fresh item when one exists. Fix the web in-process runtime too, since it shares these semantics. |
| D-8 | `packages/lesson-shell/src/adaptive-insertion.ts` around line 210: an inserted fresh item is rooted at the exposed item, so it can never give independent evidence. | Give it its own root, without letting a truly exposed item count as independent. |
| D-7 | A teacher assignment does not steer the lesson. | Make it steer when a reviewed lesson exists; otherwise return the existing typed states. Add `entry.objectiveBinding`. Respect the BX06 teacher-alignment policy. |
| D-9 | An open session keeps scoring after consent is withdrawn. | `/answer` and `/complete` re-check authority and return a typed 409 `authority_withdrawn`. |
| D-11 | The hub cannot say a required support is unavailable. | The hub accepts client capabilities and emits `support_not_ready`. |
| D-12 | The hub disagrees with prepare on a bound prerequisite bridge. | Make the hub projection agree with prepare. |
| D-13 | The bridge trace is emitted for unbound serves. | Emit it only for bound serves. |
| D-14 | A resume block under a newer assignment revision does not say which version it belongs to. | The resume block carries the session's assignment version. |

**Constraints:** the lesson shell is on in production.
- Keep the existing suites green: b01, b11, b23, c03/c04, a05, r07, adaptive-teaching-prepare and the k12-7 suites.
- Do not change what a learner with no gap, no assignment and no failed check is served.
- Old session rows must keep reading.
- Full suite: `DATABASE_URL=… pnpm --filter @aivo/learning-svc test`. 1,372 passed at the last run.
- Run `coverage:matrix --check`: no cell may move down.

### 4.5 Kindergarten lesson surface (C2, C3, C7, C7a, G-K1, section F)

Files: `services/tutor-svc/src/lib/k-lesson-steps.ts`, `src/routes/kLessons.ts`, and the `KLessonStep` (web) and `KLessonStepNative` (mobile) renderers.

- **C2 — answerable by position.**
  - Add a deterministic shuffle of choices and cards, seeded per session and step, server-side.
  - Order bins naturally, independent of the first card.
  - Score by id, never by position. Prove it across every K-labelled pack and every K12-7 pack.
  - Do not shuffle fixed-order tasks. Add an explicit authored flag for them if none exists.
- **C3 — drawings.** Record a drawing as unscored / needs adult judgement. It must not trigger a reteach and must never count as mastery evidence.
- **C7 / C7a — read-aloud.**
  - Read each choice and bin aloud.
  - Never speak a print target. Narrow the current phonics-wide hold to the scored card.
  - Never send `/s/ … /n/` phoneme notation to a device voice; show that an adult says the sounds.
  - Narration results (`isCorrect: true`) must never count as evidence anywhere.
- **G-K1 — no caller assigns an objective.** The route gains an `assignmentId` from the learner's session, resolved **server-side** from the teacher assignment record the way `lesson-run-objective.ts` resolves a lesson run. Keep all existing refusals, and wire the web and mobile kindergarten stage. If tutor-svc may not read those tables, specify the contract instead.
- **Section F.** List every support string the packs name that no renderer implements.
- **Mobile tests.** `apps/mobile` has its own lockfile: run `npm ci` there, then its jest suite, including the `Baseline` test extended in round 1, which has never run.

### 4.6 Planner and general tutor surface (C1, C4, C8, C9, D-10, section F prerequisite routing)

- **C1.** The general tutor surface labels drag_drop zones with the first card's text and scores a `match` on its first choice only. Use the authored zone names and score pair by pair, proven over all seeded packs.
- **C8.** Plans open with the target's own checks and re-serve identical prerequisite checks.
  - First establish whether the target pre-check is deliberate.
  - Either way: do not re-serve answered checks when unseen ones exist, and mark repeats as re-exposure.
  - A pre-check on untaught content can never lower standing or trigger a reteach.
- **Section F row.** A failed prerequisite probe must route to the prerequisite's reviewed loop in the pack that teaches it, then return, keeping the target and enrolled grade. Use a typed state when no reviewed loop exists. Test on `csta.depth.2.NI.04←1.DA.05`, `ccss-ela.2.RF.3a←1.RF.3c`, and `ccss-math.2.NBT.B.5←` its grade-1 rung.
- **D-10.** An adult observation on a non-criterion segment refuses the whole outcome. Accept it as supported context (never independent evidence) or refuse it early with a typed code. Turn the pin in `k12-7-agent-plan-paths.test.ts` into a test of the fix.
- **C9.** `POST /api/tutors/:tutorKey/plan` (tutor-sdk `planSession`) applies generic level transforms even when an authored variant exists. Use the authored variant when present, and never serve an activity at a level it does not declare.
- **C4.** Pedagogy misconception entries (`services/tutor-svc/src/agent/pedagogy/`, matched by `skillAreas` prefix in `planner.ts` around line 645) never match `csta.depth.` or `c3.depth.` skills. Add those prefixes only where an entry's own text fits. Do not author new entries; list the uncovered skills, civics among them.
- After any planner change, `k12-5-objective-depth.mjs --check` must still show 683 complete / 132 partial / 3613 mapping-only.

### 4.7 Content fixes (sections B, D, F; A8, A13, A14)

**Rules for all three bullets below:**
- Follow `/tmp/.../scratchpad/content-authoring-brief.md`. If that file is gone, the rules are summarised in section 7.
- Keep pack versions as they are (these releases are unpublished), keep existing activity ids, and keep the attestation sentence.
- Each pack's review note in `docs/curriculum/k12-7/review/` gets a "Round 2" section listing every change by id.
- **Do not edit skill graphs.** For graph wording (A8, A13), propose the exact file, field and wording to the owner.

**Math** (`math-1-fall-2026`, `math-2-fall-2026`, 2.1.0):
- Fix the recorded defects in activities carried over from 2.0.0 (section B and the review notes): speed wording, the summative that repeats the reteach's numbers, two off-construct transfer tasks, a scenario shared with the bank, spoken-number LOW_VERBAL variants, rubrics that score follow-up turns, and assets `img-rods-52` (10 segments) and `img-blocks-247` (10×10 flat).
- Release notes must no longer say "additions only". The retained 2.0.0 copies in `seeds/superseded/` stay frozen.
- Add activities for the uncovered evidence (section D): equation with an unknown; compare, put-together and take-apart stories, each taught first; setting a clock; cube and faces; "pick every shape"; a learner jotting; a subtraction story; build tasks for 1.NBT.B.2, 1.NBT.C.4 and 2.NBT.A.1 ("which place changed"); placing the ruler.

**Coding and social studies** (`coding-1-depth`, `coding-2-depth`, `social-studies-1`, `social-studies-2`, 1.0.0):
- Measure the evidence that is described but not elicited: AP.11 generate steps; AP.12 order steps (scored); AP.15 find the bug and say what changed; NI.04 use a secret in a pretend sign-in; Eco.1 perform the choice; His.1 place cards.
- Work through each review note's "Left open" list: fix the defects and leave items that need a person.
- A8: propose a new label for `c3.depth.1.Eco.1` ("Tell needs from wants" contradicts its scarcity evidence).

**Reading and writing** (`ela-1-foundations`, `ela-2-foundations`, `writing-1`, `writing-2`, 1.0.0):
- **A14.** Make the RF.4a cards decodable from RF.3b patterns; currently they use final-e and vowel teams although RF.3c is not a prerequisite.
- **2.RF.3b.** Cover every vowel team its evidence names.
- **Probes.** Add `1.RF.2a` probes to the grade-2 pack.
- **Oral blending.** Make phoneme metadata machine-readable.
- **Writing card kit.** Author it as real assets: single picture-word cards and blank cards only.
- **Composing probe.** Add a composed probe for `1.W.1`.
- **LOW_VERBAL composing.** Match the declared response mode to what the learner actually does.
- **Product names.** Replace any that resemble real brands.
- **A13.** Propose the graph wording (does AAC composing count as "dictating"). Do not restore NON_VERBAL.
- **Adopt `unclaimedLevels` (A11)** in these four packs: declare PRE_SYMBOLIC with a construct reason. Then, if you wish, extend `scripts/curriculum/k12-7-verify-pack.mjs` so a pack's `unclaimedLevels` count as expected-unbound pairs for every checked skill (insert before the skill loop at line 160) and drop the `--expect-unbound` flags in CI accordingly.

**Then** an independent red-team pass on everything changed, by a different agent (method in section 7). Then rebuild, regenerate the ledgers (section 6) and update `services/tutor-svc/tests/k12-7-pack-loops.test.ts` and `packages/content-pack/src/__tests__/superseded-seeds.test.ts` for any pinned fact that moved.

### 4.8 High-school math course inventory (A7)

192 of the 216 high-school math objectives are CCSS-HS band standards with no course assignment.

1. The honest source is CCSS Mathematics **Appendix A** ("Designing High School Mathematics Courses…": Traditional and Integrated pathways). Retrieve it from the official publisher, following the repository's source-pinning convention (see `FRAMEWORK_AUTHORITY` in `scripts/curriculum/k12-7-objective-work-order.mjs`).
2. Build `scripts/curriculum/k12-7-hs-math-course-inventory.mjs` (with `--check`) writing `docs/curriculum/k12-7/hs-math-course-inventory.{json,md}`. Record, per objective: course, unit, split, (+) status, and a page or table reference. Mark it `draft_pending_review`.
3. The release row `seq.hs.math.course-spine` stays blocked until units, entry and exit evidence and review exist.
4. If the source cannot be fetched, do not substitute anything. Record the exact failure and deliver the generator against a labelled fixture.

### 4.9 Remaining assessment items (A2, A4, C5)

- **A2 — Pre-K observation consent.**
  - Add migration **0415** (the journal ends at 0414 in `packages/db/drizzle`). It records, on `prek_observation_evidence`, the protocol revision and a reference to the consent basis in force.
  - The record route must require effective guardian consent via the platform's existing consent mechanism, server-side. Without it, return a typed refusal and store nothing; existing rows keep reading.
  - Handle the new code in the web and mobile clients.
- **C5 — placement status.** Make sufficient, provisional, insufficient (with reason), not measured and deferred distinct, derived from the stored measurement record rather than a second migration. Update every consumer (learning-svc, web, mobile) so none treats provisional or deferred as sufficient.
- **A4 — narrower bank acceptance.** `AIVO_BASELINE_BANK_ACCEPT_NARROWER` must require the exact version **and** an approval reference, refuse otherwise, and audit the acceptance. Who may approve stays the owner's decision; document the rule in `docs/assessment/k12-7-placement-bank-selection.md`.

### 4.10 Owner decisions that cannot be closed in code

Record these in `open-items.md` with the data, without pretending to close them.

| Id | Decision |
|---|---|
| A6 | Cross-domain reviews need human subject specialists. |
| A9 | Switching instruction-contract enforcement from `record` to `enforce` would refuse 162 of 208 measured prepare cells (`docs/release/coverage-matrix.json`). This is a release decision. |
| — | The two human reviews per v3 item. |
| — | Device and assistive-technology journeys. |
| — | Production deploy approval. |

## 5. Local environment (the round-1 machine; recreate on yours)

- **Toolchain:** Node 22, pnpm 10 workspace. Install with `pnpm install --frozen-lockfile`, then build before running gates:
  ```bash
  pnpm turbo run build --filter=@aivo/skill-graphs --filter=@aivo/scoring --filter=@aivo/content-pack --filter=@aivo/lesson-shell --filter=@aivo/serving-coverage --filter=@aivo/adaptive-baseline --filter=@aivo/tutor-svc^...
  ```
  Also build `@aivo/audit-svc` (homework and problem-session tests import its dist).
- **PostgreSQL 16:** user `aivo` / password `aivo`.
  1. Create a template database and migrate it once: `DATABASE_URL=… pnpm --filter @aivo/db run db:migrate`.
  2. Copy it per workstream: `CREATE DATABASE x TEMPLATE aivo_template`.
  3. The service `test` scripts migrate the database they are given.
- **Content packs:** after changing a pack, rebuild with `pnpm --filter @aivo/content-pack build`. Service tests read the built dist; the verifier reads source.
- **Web typecheck** needs `NODE_OPTIONS=--max-old-space-size=7168`.

## 6. Regenerate and verify, in this order, after content or registry changes

```bash
pnpm --filter @aivo/content-pack build
pnpm k12:depth && pnpm k12:coverage
(cd services/tutor-svc && pnpm exec tsx ../../packages/content-pack/scripts/coverage-matrix.mjs && pnpm exec tsx scripts/runtime-band-matrix.ts && pnpm exec tsx scripts/objective-coverage-ledger.ts > ../../docs/adaptive-learning/tutor-objective-coverage-ledger.md)
node scripts/release/lesson-coverage-report.mjs --write
pnpm k12:band-sequence && pnpm k12:work-order && pnpm k12:fixtures && pnpm k12:measurement-scope
pnpm k12:v3-handoff:check
node scripts/release/adaptive-runtime-policy.mjs
pnpm release:adaptive-scope
```

**Runtime receipts:**
- Regenerate on a **clean** tree after committing: run the seven k12-7 runtime suites with `K12_7_WRITE_RECEIPTS=1` and a `DATABASE_URL`.
- Commit the receipts, then run the full gate list with `DATABASE_URL=… pnpm release:adaptive-gates --out <dir>`.

**Evidence packet:**
1. `pnpm release:adaptive-packet --out <dir> --gates <dir>/gate-results.json`.
2. Copy the packet, gate results and candidate matrix into `docs/release/k12-7-evidence/`.
3. Render the README gates section and verify the packet: `node scripts/release/adaptive-evidence-packet.mjs verify docs/release/k12-7-evidence/adaptive-release-evidence-packet.json`.
4. The commit that adds the packet must change only that directory and the README gates section.

**Current numbers** (the "before" for round 2):

| Measure | Value |
|---|---|
| Reviewed planner coverage | 683 / 4,428 |
| Structural coverage | 698 |
| Release gates passing | 57 / 57 |
| learning-svc tests | 1,372 |
| tutor-svc tests | about 1,890 |
| assessment-svc tests | 939 |

Finally, update `docs/curriculum/k12-7/README.md`, `open-items.md` (strike what is closed, with the commit), `docs/release/k12-7-rollout-and-rollback.md`, and the trace's defect register.

## 7. Content rules and red-team method (summary of the scratchpad briefs)

**Authoring:**
- Phases, in order:
  - `instruction` teaches and scores nothing;
  - `guided_practice` gives exactly one cue;
  - `independent_practice`, `transfer` and `summative` are fresh instances that do not reveal the answer;
  - `formative_check` distractors are distinct misconceptions, tagged `misconception:<choiceId>:<slug>`;
  - `reteach` uses a different representation;
  - `transfer` uses a new context for the same construct.
- Level variants ask the whole question. NON_VERBAL never requires speech.
- No timing or speed pressure.
- Use ordinary, varied names; make no assumptions about family, income, religion or country.
- Assets depict exactly what the prompt says, and `alt` text never gives the answer away.
- No reuse of a v3 bank prompt or scenario for the same skill (`packages/item-bank/data/assessment-bank-v3/<subject>.json`, skill ids lower-cased).

**Red team:**
- A different agent reads every activity and every variant.
- Re-derive every key before looking at the marked one.
- Check skill fidelity against the graph's `evidenceStatements`, phase honesty, rubrics, rendered SVGs, leakage between items, bank reuse, age-appropriateness and facts.
- Fix high- and medium-severity findings in place; list debatable ones for a human.
- Append "## Independent red-team pass" to the review note, stating that it was an AI pass.

## 8. Saved test-enumeration change for 4.2

Apply this to `scripts/ci/__tests__/db-certification.test.mjs` once the manifest entry exists:

- the expected service list becomes `["family-svc", "iep-svc", "web", "learning-svc", "integration-svc", "assessment-svc", "tutor-svc"]`;
- add `"AIVO_C02_PG_RUNTIME_URL"` to the environment keys stripped from the child process;
- add strict markers `"tutor-svc": ["dbSuiteSkip(", "dbSuiteDatabaseUrl("]`;
- map leg `"db-certification-tutor"` to `"tutor-svc"`.
