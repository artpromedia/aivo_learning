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
objectives are unchanged and still complete. Of 13 declared release rows, `seq.k.kindergarten-lessons.k-route`
now computes to **provisionally usable** (`tutor-svc` registered in database certification, `18cc64a1`/`6fba4fd8`),
9 are **authored**, 1 is **mapped**, and 2 are **blocked**. **No row is qualified**, for reasons the matrix
computes from repository evidence (section 5).

## 2. What was authored

All of it is agent-authored content. In Round 1, each pack was read by a second, independent agent pass; in
Round 2 (`d02a77a5`), all ten packs were updated for `unclaimedLevels` (A11), closed 15 of 16 Section D evidence gaps,
resolved math `2.0.0` defect items (Section B), rewrote grade-1 ELA connected-text stories to pure `1.RF.3b`
decodable vocabulary (A14), authored inline-SVG writing card kits, and received a second independent AI red-team
pass (`review/*.md`). Neither pass is a human subject-specialist review.

| Pack | Version | What it teaches |
|---|---|---|
| `coding-1-depth-fall-2026`, `coding-2-depth-fall-2026` | 1.0.0 | The five CSTA 1A band standards the sequence places at grade 1 or 2 (1A-AP-11, -12, -13, -15, 1A-NI-04), plus the 1A-DA-05 depth skill the password skill depends on |
| `social-studies-1-fall-2026`, `social-studies-2-fall-2026` | 1.0.0 | The five C3 K-2 band indicators placed at grade 1 or 2 (D2.Eco.1, D2.Geo.1, D2.His.1, D2.Civ.1, D2.His.2). The first grade-1 and grade-2 social-studies packs |
| `math-1-fall-2026`, `math-2-fall-2026` | 2.0.0 → 2.1.0 | Completes the grade 1–2 numeracy ladder (1.OA.A.1 → 1.NBT.B.2 → 1.NBT.C.4 → 2.OA.B.2 → 2.NBT.A.1 → 2.NBT.B.5) and four measurement and geometry loops (`2.0.0` preserved byte-identical in `superseded/`) |
| `writing-1-fall-2026`, `writing-2-fall-2026` | 1.0.0 | First units: sentence conventions and opinion pieces (L.1.2a, L.1.2b, W.1.1, W.1.5; W.2.1, L.2.2a). Declares `PRE_SYMBOLIC` unclaimed (`unclaimedLevels`); grade-2 opinion skill keeps `NON_VERBAL` excluded (`open-items.md` A13) |
| `ela-1-foundations-fall-2026`, `ela-2-foundations-fall-2026` | 1.0.0 | Reading foundations: blend sounds (RF.1.2b), decode regular words (RF.1.3b), final-e and vowel teams (RF.1.3c), first connected text (RF.1.4a); long and short vowels (RF.2.3a), more vowel teams (RF.2.3b). Declares `PRE_SYMBOLIC` unclaimed (`unclaimedLevels`) |

Unclaimed pairs refuse with a typed reason instead of serving a relabelled level, verified from source by
`pnpm k12:verify-pack` and `services/tutor-svc/tests/k12-7-pack-loops.test.ts`.

**The ten kindergarten gaps were not ten missing kindergarten lessons.** CSTA 1A and the C3 K-2 indicators are
K–2 *band* standards; the universe anchors a band standard at the band's first grade, and the reviewed skill
graph places each of these ten at grade 1 or 2. They are now taught by packs labelled for that grade — never
relabelled as kindergarten — and `band-sequence.md` records the placement of all 894 band standards.

**Review of record.** Each pack is sealed and its release notes carry `owner-attested:2026-11-16` with this
sentence: "Agent-authored (K12-7). Human review of record: on 2026-11-16 the project owner directed that
agent-authored content be marked reviewed; recorded as the owner attestation owner-attested:2026-11-16. The
direction was given while this content was being authored, names no individual reviewer and is not an
independent subject-specialist read." That is the one attestation form the repository accepts
(`scripts/curriculum/attestation-rule.mjs`). Per-pack review notes, including Round 1 & Round 2 red-team passes,
are in `review/`.

**Left for a human** (`open-items.md`): human subject-specialist reviews of all authored content and v3 items;
attested graph wording decisions (`A8`, `A13`); cross-domain skill bridges (`A6`); high-school course approval
(`A7`); `enforce` mode cutoff (`A9`); and device/accessibility/TTS verification (`E`/`F`).

## 3. Assessment

- **v3 bank.** `packages/item-bank/data/assessment-bank-v3-review/` holds the review handoff manifest for all
  18,810 items alongside Round 2 (`76d7ba05`) synthetic provisional calibrations (`assessment-bank-v3-calibration/`)
  and constructed-response classifications (`k12-7-v3-cr-classification.json`). **0 are accepted** for import
  until human subject-specialist and assessment reviews, CR schema decisions, and scale linking complete (`A3`).
- **Placement trust & governance.** Coverage-monotonic bank selection (`coverage-monotonic/1`) gained C6 TTL
  cache invalidation + semver tiebreak (`76d7ba05`), explicit `AIVO_BASELINE_BANK_ACCEPT_NARROWER=<bankId>@<version>;approval=<ref>`
  validation + hash-chained `audit_events` (`39cb0310`, `A4`), six distinct placement statuses (`3d00dca4`, `C5`),
  explicit Helm `AIVO_BASELINE_ITEM_MODE` pinning (`9c395fe8a`, `A5`), and Pre-K guardian-consent + provenance
  migration `0415` (`11705bda`, `A2`).
- **What is measured, by subject** (`docs/assessment/k12-7-measurement-scope.md`): Discovery v1 estimates
  math, reading and writing, and has social and speech sections that are not academic estimates; music and
  science have an entry check (science's is a draft); nine subjects have no placement instrument and start on
  grade. No estimate is inferred from another subject.

## 4. Runtime

`docs/adaptive-learning/k12-7-decision-path-trace.md` traces target → placement → readiness → evidence →
progression through the lesson shell and the tutor service. Round 1 fixed `D-1`–`D-4` and K objective rotation;
Round 2 additionally closed:

- **Lesson-shell & `@aivo/lesson-shell` (`8896f292`, `3d00dca4`):** `D-5` through `D-14` (prerequisite teach
  enactment, exposure-ledger reveals, assignment steering, own root IDs on fresh items, `/answer` & `/complete`
  authority checks, hub support/bridge parity, suppression of bridge metadata on unbound serves, `assignmentVersion`
  on resume) plus C5 six-state placement status propagation across contracts, services, web, mobile, and E2E.
- **Tutor & K-lessons (`80c5f8bb`, `8b04a92e`):** `C1` (`drag_drop`/`match` normalizer), `C2`/`C7` (deterministic
  seeded choice/bin shuffle + `hearLabel` spoken labels), `C3` (independent draw evidence), `C4` partial pedagogy
  mapping (5 depth skills left unmapped), `C8` (withhold opening formative checks without in-pack prerequisites),
  `C9` (authored level variants in plain plan), `D-10` (adult observation context on non-criterion segments), and
  `G-K1` (`learning-svc` teacher assignment parity to K lessons).

**Which route serves what, in the committed Round 2 configuration** (`docs/release/adaptive-runtime-policy.json`):

| Route | State | Serves |
|---|---|---|
| Lesson shell | on; instruction contract recorded (`record`), not enforced (`A9`) | Authored lesson-shell templates, never a content pack (`values-staging.yaml` now denies drafts like production, `9c395fe8a`) |
| Kindergarten lesson route | on (no flag) | Pack loops for the K planning band |
| Agentic tutor surface | **enabled in config (`749fd856`); fails closed until image-bound scorecard seals on `main`** | Objective-bound pack loops for every band (`docs/release/k12-7-agentic-enablement.md`) |
| Pre-K adult observation | on (no flag); guardian consent + revision enforced (`0415`) | Observation protocols |

## 5. Release

- `docs/release/adaptive-learning-scope.source.json` declares rows; `scripts/release/adaptive-learning-scope-core.mjs`
  computes statuses from repository evidence with no waiver field.
- `seq.k.kindergarten-lessons.k-route` (341 objectives) now computes to **provisionally usable** after `tutor-svc`
  was added to `scripts/ci/db-certification-manifest.json` (`18cc64a1`, `6fba4fd8`). Agentic tutor rows remain
  **authored** pending live `main`-build certification and practice-mode declaration.
- **Claims (#449, `d3e752ba7`).** Four unqualified public claims (K-12 audience, 16 subjects, tested
  assistive-technology combinations, neurodivergent audience) were withdrawn and copy narrowed across ten locales;
  `check-public-claims --release` passes.
- `docs/release/k12-7-rollout-and-rollback.md`, `k12-7-agentic-enablement.md`: runtime deltas, consent/fallback
  gates, rollback, migration `0415`, and owner-only steps.
- `pnpm release:adaptive-gates --out <dir>` and `pnpm release:adaptive-packet --out <dir> --gates <dir>/gate-results.json`
  record executed gates and seal the evidence packet.

**Reconciliation with pending work.** #449 claims cherry-picked in `d3e752ba7`; `devin/1794843470-learner-experience`
merged in `ff58c61f`; #385's 267 skill ids remain outside `main`'s catalogue.

## 6. Gates run for this candidate

`node scripts/release/adaptive-gates.mjs` (run by lane/gate slice on one local 2-core machine, Node v24.22.2, PostgreSQL 15 at `127.0.0.1:5432/aivo_template` migrated from the repository journal, with `app_runtime` provisioned via `provision-runtime-role --service tutor-svc --disposable-cluster` and `baseline-core@v2.0.0` imported via `assessment:bank:import:v2`, synthetic rows only, `AIVO_REQUIRE_DB_CERTIFICATION=1`) for commit `0ab0a6dc10a8`, clean working tree: **57 passed, 0 failed, 0 not run** of 57 gates. It is a record of commands run locally, not a CI verdict and not evidence about any deployed environment. Per-gate results are in `docs/release/k12-7-evidence/gate-results.json`.

| Lane | Gates | Passed | Test cases (passed / failed / skipped) | Wall time |
|---|---|---|---|---|
| curriculum | 29 | 29 | 1,272 / 0 / 0 | 6 min 59 s |
| assessment | 9 | 9 | 1,004 / 0 / 0 | 13 min 1 s |
| runtime | 12 | 12 | 3,627 / 0 / 0 | 38 min 23 s |
| release | 7 | 7 | 481 / 0 / 0 | 2 min 28 s |

Test-case counts are those printed in the gate logs (`node:test` and `vitest`; on Node v24 `node:test` prints `ℹ pass` rather than `# pass`, so `counts` in `gate-results.json` records `null` for `node:test` gates whose spec lines lack `#`); gates that are checks rather than test runs print none. The three full service suites contain the K12-7 suites that are also listed as their own gates, so the assessment and runtime totals count those cases twice. Also run cleanly on commit `0ab0a6dc10a8` outside the gate list: `node scripts/check-public-claims.mjs --release` (267 public files, 27 registry records, 0 findings), `node scripts/ci/check-flag-parity.mjs` (54 flags checked), `node scripts/ci/check-assessment-svc-item-mode.mjs`, `node scripts/ci/check-learning-svc-lesson-mode.mjs`, `node --test scripts/ci/__tests__/check-agent-enabled-tutors-scorecard.test.mjs scripts/ci/__tests__/check-assessment-svc-item-mode.test.mjs` (22/22 passed), and `NODE_OPTIONS="--max-old-space-size=4096" pnpm --filter @aivo/web exec tsc --noEmit` (exit 0). Not run locally: `check-guardrail-flags-render.mjs` (no `helm` binary installed in VM), full web/mobile test suites, and Playwright E2E.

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
| `learner-experience-release.md` | The learner-experience release (base `bd1552a7`): what each objective is served, the two scored lessons, the band exemplars, subjects, and what was and was not run |
| `work-order.md`, `work-order/<subject>.json` | One row per Pre-K–12 objective: authority, skills, serving packs with version and digest, evidence, loop, review of record, owner; the delta against the base; and, since the learner-experience release, each route's inventory, eligibility, receipts and evidence, one computed status and access status, and all 224 grade and subject cells |
| `docs/learning-experience/scored-lesson-handoff.md`, `docs/adaptive-learning/fixtures/scored-lessons/` | The scored-lesson contract for backend, frontend and integration, and the route receipts (local, synthetic) |
| `scripts/review/sign-scored-lesson-review.mjs` (`pnpm review:sign`) | Terminal command a platform admin runs to record one reviewer's decision on a scored lesson through the review route, and to export what is on record |
| `scored-lesson-review-record.json` (absent until exported) | The exported review record for scored lessons. The only path by which a recorded review changes a work-order row |
| `band-sequence.md` | Where each band standard is taught within its band |
| `fixtures/` | Planner receipts for each authored sequence: on-target, supported response, prerequisite bridge, stretch, insufficient evidence |
| `review/` | Per-pack review notes, with the independent red-team pass |
| `open-items.md` | Everything found and not closed, with an owner |
| `docs/assessment/k12-7-*.md` | v3 handoff, placement policy, bank selection, inventory, measurement scope |
| `docs/adaptive-learning/k12-7-decision-path-trace.md`, `fixtures/k12-7/` | The runtime trace and its receipts (local, synthetic) |
| `docs/release/adaptive-learning-scope-matrix.md`, `adaptive-runtime-policy.json`, `k12-7-rollout-and-rollback.md` | Release scope, committed route state, rollout |
