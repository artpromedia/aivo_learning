# Completeness critic: four-area Discovery work (P01–P07 and D01)

Checked at HEAD 604a413a0. I edited no files. The only execution was read-only probes: node scripts over the checked-in v2 bank JSON and a numeric SGD simulation.

## A. Spot-checks of the most load-bearing claims (14)

| # | Claim (slice) | Verdict | Evidence |
|---|---|---|---|
| S1 | For Grade 7, the selection pool excludes G4/G5 (P01 B2) | **CONFIRMED** | `assessment-bank-db.ts:232-249`. A probe over the v2 JSON gives a 12-item pool for math and reading of 6×G7 + 6×G6. Writing draws G7/G6/G8. SEL draws G6/G5/G4, with 9 SEL items in the window. |
| S2 | The finalizer uses stale state read before the lock (P01) | **CONFIRMED, and worse than stated** | `persisted = row.state` (`baseline-finalizer.ts:268`) feeds `finalizeServerSession` (`:269-276`) before the transaction starts. The `FOR UPDATE` at `:316-323` selects only `finalizedAt`. `:619` spreads `row.state`. Neither the route (`baseline-run.ts:1273-1297`) nor the finalizer has a status or phase guard. P01's fix ("re-read before the :612 spread") is not enough. The fix must re-read the state under the lock and recompute, or return 409 when `updatedAt`/`servedCount` changed. |
| S3 | Delivery policy is relative while the bank θ scale is absolute (P02) | **CONFIRMED** | `delivery-level.ts:148` sets boundaries of [0.4, −0.3, −1.0] as offsets from enrolled (`:162-171`). The authored b in v2 sits on an absolute ladder (`bank.calibration.note`: b = (grade−4)·0.55), and it is used as-is apart from the ±3 clamp (`baseline-difficulty.ts:61-66`). Math 5.5 ability gives θ = 0.825 → delivery 7. **The review's headline example cannot be produced even with a perfect estimator.** |
| S4 | P02's "persist the seed" step is described as benign | **WRONG, cross-slice** | Simulation of 6 wrong answers (b = 1.65/1.1, a = 1.2, c = 0.2, K = 0.4, same gradient as `index.ts:506-513`). Seed 0 (today, `index.ts:1062`) → θ −0.40 → band 5. Seed 1.65 (P02 steps 2–3) → θ +0.45 → **band 7**. Adding P01's G5–G3 ladder still gives −0.02 → band 6. So P02 steps 2–3 must not ship without delivery-policy/2 (P02's "optional" step 9) or an equivalent prior decision. |
| S5 | The latest-10 query returns 404 (P03 B8) | **CONFIRMED** | `family-learning-profile.ts:186-197`: `.limit(10)` then `.find(approved)`, and a miss returns 404 `no_profile_revision`. |
| S6 | Tutor and homework chat always use "12" (P04) | **CONFIRMED** | `generate.py:316-320`; `homework.py:252,263`. brain-svc returns `SELECT * FROM brain_states` camel-cased (`brain.py:610/617`). The schema has only `curriculumAlignment` (`packages/db/src/schema/brain.ts:45`) and no top-level `delivery_level`. `tutor-svc/lib/brain.ts:37-41` re-cases only top-level keys. `homework.py:224` truncates to `tutor_system[:500]`. |
| S7 | A learner token can read raw revisions (P05) | **CONFIRMED (static)** | `learner-access.ts:45` returns true for LEARNER self. `learner-adaptive-profile.ts:55-68` never refuses LEARNER. |
| S8 | The supported level is always a heuristic; exact grade is a whole band (P06-web, B5) | **CONFIRMED** | `adaptive-profile-writer.ts:141-146` (confidence ramp) and `:162-190` (`supported = bandAbove`, always non-null). `grade-precision.ts:190-192` (exact = `cut.grade`, a GradeBand clamped to enrolled). |
| S9 | The materializer test is red (P07) | **CONFIRMED (static)** | The test at `:497-503` posts `/api/iep/parse` with no auth header and expects 410. `iep.ts:208-212` has `preHandler: authenticate`, so it returns 401. |
| S10 | Rebuilds do not use the pinned bank (P01) | **CONFIRMED, plus an extra defect** | `assessment-bank-db.ts:77` caches per bankId. `:82` orders by `desc(version)` on a **varchar**, so `v10.0.0` sorts below `v2.0.0`. The pinned-load fix must also use semver ordering. |
| S11 | A recommendation can promote a pending synthesis (P03) | **CONFIRMED** | `apply-persistence.ts:236-241` takes the latest revision of any status as the base. `:631-632` copies `base.synthesisProfile` into a row with `reviewStatus: "approved"`. |
| S12 | "SEL = unsupported for grades ≥ 7" (P01, approach §9) | **WRONG** | Grades 7–9 have G4–G6 SEL items within ±3; Grade 7 has 9. None are in window only for g ≥ 10, which is what P01's own test (b) says. Serving G4 SEL items to a Grade 9 learner is a construct/age decision, not "unsupported". |
| S13 | The next migration is 0296 | **CONFIRMED** | Journal has 296 entries; the last is idx 295, `when` 1788000200061. No 029[6-9] file exists on origin/main. |
| S14 | assessment-svc is outside DB certification; debts expire | **CONFIRMED** | The manifest lists family, iep, web, learning and integration only. 20 `expires: "2026-09-30"` debts would turn required `verify` red from 2026-10-01. That fix is needed within days and no slice owns it. |

**New defects found while checking (in no map):**
- **N-A. The care-team brain summary reads an arbitrary row.** `apps/web/src/app/api/team/learners/[learnerId]/brain-summary/route.ts:88-92` selects `brain_states` by tenant and learner with `.limit(1)`, no ORDER BY and no approval filter. `brain_states` holds multiple versions per learner. Once P06 mounts `RoleScopedPlacementSummary` (governing revision) above `TeamBrainSection`, one page shows two different revisions. P05/P06 should own this.
- **N-B. Lesson-shell adaptation ignores the ELA θ and misreads the scale.** `packages/lesson-shell/src/adaptation.ts:132-139` maps reading to familyKey `'ela'`, and `:203` reads `subject_thetas['ela']`. Stored keys are raw (`'reading'`), so the ELA θ is never used. The `bandFromMastery` thresholds (`:141-147`, −1/−0.25/1) sit on the absolute ladder: an on-level G7 learner (θ ≈ 1.65) is `above_grade` and a G4-level learner is `on_grade`. The Python mirror is `brain-svc adaptation_profile.py:308`. P02 calls this "P04 scope", but the P04 map omits it.
- **N-C. Legacy SEL/Speech bands survive.** `curriculum-alignment.ts:111` merges prior `delivery_levels`, so legacy `social`/`speech` academic bands remain after P02 stops writing them. P04's `resolveGradeTargets`-based operational band would keep using them for Harmony/Echo. No slice defines a purge or ignore rule.

## B. Cross-slice conflicts and duplicated plans

1. **Migration 0296 is claimed four times:** P01 (`0296_discovery_coverage_blueprint`), P02 (`0296_subject_measurement_lineage`), P03 (`0296_p03_profile_truth_four_area`) and P04 (`0296_p04_instructional_context_provenance`); P05 also claims it optionally. `_journal.json` and `down/destructive-exports.json` will conflict textually. See §E for the allocation.
2. **The area vocabulary is defined four times:**
   - P01: `contracts/src/discovery.ts` `DISCOVERY_AREA_KEYS` / `DISCOVERY_AREA_SUBJECTS`
   - P04: `contracts/src/instructional-context.ts` `BASELINE_AREAS` plus its own subject→area map
   - P03: `baselineAreaFor()` in `@aivo/scoring`
   - D01/P06: `DISCOVERY_AREA_ORDER` and `CoverageState` in web `family-learning-profile.v2.ts`

   Web does not depend on `@aivo/scoring`, so P03's location cannot serve clients.
3. **`learner_adaptive_profiles.discovery_coverage` is specified twice, incompatibly.**
   - P01: `jsonb NULL` (NULL = legacy). Areas are an array of exactly 4. It carries `coverageBlueprintId/Version/Hash`.
   - P03: `jsonb NOT NULL DEFAULT '{}'`. Areas are an object map `{math, ela{subdomains}, speech, sel}`. It carries `blueprintVersion` only.
   - The D01 wire uses an array plus `blueprintVersion`.
   - Resolution: P03's migration owns the column, uses P01's shape (array, NULL = legacy), and maps `coverage_blueprint_version` to wire `blueprintVersion`.
4. **Three evidence-sufficiency evaluators with two spellings.**
   - P01 `evaluateDiscoveryCoverage`: sufficient when the stop is `se_below_threshold` or `placement_stable`.
   - P02 `assessEvidenceSufficiency`: provisional when SE > 0.5, a bound is hit, or fewer than 2 skills. It uses `'unmeasured'`.
   - Existing synthesizer: `evidenceSufficiency.level` uses `'not_assessed'` (`pedagogy/adaptive/types.ts:205`).
   - P04 uses `'not_assessed'`.
   - A `placement_stable` stop with SE 0.8 would be "Sufficient evidence" in the coverage chip but "provisional" on the placement.
   - Resolution: one evaluator in `@aivo/scoring` (P02) with `not_assessed` spelling. P01 layers only the workflow states on top (not_started / assessing / inaccessible / unsupported / deferred).
5. **Precision and estimate shapes are defined five ways:**
   - P02 `MeasurementClaim.kind`: point / range / policy_band / unmeasured
   - P03 `precision.kind`: point / band / legacy_uncalibrated / unmeasured, plus placement `estimate{theta, standardError, …}`
   - P04 `academic.estimate{value, scale, calibrationArtifactId}` and `precision` point / band / unknown
   - D01 `estimate{uncertainty, independentCount, supportedCount, evidenceCount}` and Precision point / band / none
   - **Hard conflict:** P06-web's `precisionFor` labels a point from the string `exactGradeEquivalent`, while P02 fills `exactGradeEquivalent` only for integer claims. So 5.5 can never render.
   - Resolution: persist P02's `measurement` (server-only, keeps θ). P03's projector emits the wire `estimate` as `{value, lower, upper, resolution, unit, independentCount, supportedCount, evidenceCount}` plus `calibrationArtifact`, taken from `claim`. Add `legacy_uncalibrated` to the claim kinds. θ and logit SE never go on the family wire.
6. **`supportedEvidence` shapes differ.** P02 has `{kind, attempted, helped, promptTypes[], helpedDifficulties[]}`; D01 has `{condition: string}`. The projector must map `promptTypes` to catalog condition keys.
7. **`assessed_at`** is added by both P02 and P03. P03 should own it; drop it from P02.
8. **The governing-revision selector exists in three places:**
   - P03 `services/assessment-svc/src/services/profile-revision-selector.ts`
   - P04 `packages/db/src/governed-profile.ts`
   - P05 cites "P03's `resolveGoverningRevision`"

   tutor-svc, recommendation-svc and learning-svc need it too, so it belongs in `@aivo/db`.
9. **The family-view projection is refactored twice.** P03 creates `family-profile-projection.ts` (`projectFamilyLearningProfile`). P05 creates `lib/profile-projections.ts` (`projectFamilyView` and `projectCareTeamView`). Both edit `family-learning-profile.ts:111-139` and `:186-263`. Resolution: P03 owns one module and P05 adds the care-team projector to it, deriving areas from P03's `projectDiscovery`.
10. **`resolveGradePrecision` no_theta is handled inconsistently.** P02 rewrites its semantics, `grade-precision.test.ts:100/112`, and the caller at `family-learning-profile.ts:117`. P03 says to leave the function and test alone and only remove that caller. Order: P03 removes the caller first, then P02 changes the resolver.
11. **Legacy coverage inference is defined three ways:**
    - P03 server `legacy_inferred`: subdomain `provisional` when a placement exists, with no ELA roll-up rule.
    - P06-web client `legacyAreaTiles`: ELA reading-only is `insufficient` with a two-part detail.
    - Handoff 28 #1: "presence only".

    One rule should live in contracts and be used by the server; the client falls back to it only for 1.0 servers.
12. **The `communicationProfile` key has a shape collision.** P03 reuses it for measured Speech and moves the adult-reported shape to `reportedCommunication`. P06-web wants a new key. The handoff reuses it. This needs one decision before contracts ship.
13. **P05's care-team ELA area** is "ela ← ela, fallback reading". The `'ela'` key is never persisted (`delivery-level.ts:189`), and reading alone is not ELA. This violates P03's and P06's rule.
14. **Cache identity differs.** P05 uses `learnerId + revisionId + authorization.fingerprint`. D01 says `grantVersion`. The P06-native cache entry `{accountId, learnerId, revisionId, profileVersion}` has no fingerprint, so a narrowed grant still hits the cache.
15. **Care-team role parameter.** P05 uses `?role=` validated server-side; P06-web says derive it from auth. Reconcile as: optional disambiguator, never widens, echoed as `dto.role`. P05's `OmittedGroup` adds `clinical_supports`, which `team.v2.ts` lacks.
16. **Duplicate fixes:**
    - Raw-key `nObs` bug (`baseline-finalizer.ts:499/511`, confirmed): P01 and P02 both fix it. Assign to P02.
    - `baseline-finalizer.ts:610-620`: P01 fixes the stale state, P03 fixes the `completedAt` overwrite. Do both in one PR with S2's full fix.
    - Difficulty clamp and prior: P01 defers to P02, and P02 never mentions `MAX_ABS_DIFFICULTY`. No owner.
17. **The same finalize functions are edited by three slices:** P01 `finalizeDiscoveryBundle`, P02 `finalizeServerSession` kernel, P03 writer and finalizer. P02 has one `priorTheta` per RunSession, but P01 gives each section its own run, so a per-section seed contract is needed.
18. **Contract version collisions and governance.** P01, P02 and P04 each add modules and each would bump `@aivo/aivo-intelligence-contracts` to 1.6.0. `CONTRACT_FREEZE_V1.md:74-80` requires additive changes with one minor bump each, and only P04 mentions this.
19. **Finalize object verifier.** `packages/db/scripts/verify-finalize-objects.mjs` `FINALIZE_TABLES` (`:35`) must list the new finalize-written columns from P01 and P03 as well. Only P02 plans to update it.
20. **Authorization for new baseline endpoints.** P05 step 6 rebuilds `canAccessLearner` for baseline-run writes without a LEARNER-self branch. P01 adds learner-facing `/pause` and `/discovery` endpoints. P05 must keep learner self on start/respond/finalize/pause/discovery and define a learner-safe discovery projection.
21. **i18n namespace.** P06-web renames the fragment to `learner.discoveryAdventure.*`. That is the legacy chapters product (`learner-baseline.ts:700-1230`). Use `learner.discoveryProgress.*`.
22. **Science and social-studies placements.**
    - P02 keeps them tagged `out_of_blueprint`.
    - P01's discovery-v1 never administers them.
    - P03 carries them forward.
    - P04 treats them as `not_applicable`.

    One decision should be recorded in the contracts document.

## C. Review requirements not covered by any map

**P01**
- **Speech and SEL construct validity is unowned end to end.** P01 defers interpretation to P02, P02 defers the sections to P01/P03, and P03 adds `speech_profile`/`sel_profile` "filled by P02". Nothing yet provides:
  - a non-MCQ task type or scoring (`scoreResponse` is MCQ-only, `baseline-bank.ts:363`)
  - a rubric schema or measure registry (D01 `measure{id, version, kind}`)
  - ingestion of governed SLP evidence (therapist evidence via `baseline_requirements`) into coverage
  - an AAC or non-speaking response path in the runner
  - a consumer for SEL `sel_evidence` responses or caregiver/teacher SEL observations
- **Served-item provenance is not published.** `baseline_generated_items` exists, but no projection is defined, and `bank_version` is an integer ordinal.
- **Language paths.** `content_language` is proposed, but nothing supplies the learner's language, so `unsupported` for language cannot be computed.
- **Native learner UX.** The native learner DiscoveryProgress (D01 1l) and the mobile section/pause UI copy are unsliced.

**P02**
- "Speech/SEL use their declared measures": no measure contract exists in any map.
- "Broad ability not capped by enrollment": the `MAX_ABS_DIFFICULTY=3` clamp (74 v2 items flattened) and the prior of 3.3–3.5 for grades 10–12 are unowned.
- Delivery-policy/2 is a prerequisite (S3, S4), not optional.

**P03**
- The typed Speech/SEL sections have no producer.
- "All API consumers resolve the same governing revision" misses web BC-08 (N-A) and brain-svc `/tutor-adaptation`, which reads the latest brain state (`adaptation.py:47-50`) and which lesson-shell calls first.

**P04**
- Lesson-shell adaptation, both the TS and Python versions (N-B).
- Legacy `delivery_levels.social`/`speech` (N-C).
- The educationally reviewed evaluation set has no owner.
- identity-svc grade change leaves per-subject `delivery_levels` stale (`enrollment-alignment.ts:49-68`; P02 N6); no owner.

**P05**
- Clearing on child or grant change: native clears only on 401/403 and sign-out.
- "Every read/export": the web BC-08 route and family-svc `reports-recs.ts` reads were not assessed.
- The learner-token leak on the raw routes appears only as a P05 open question, not a committed step.

**P06**
- The native care-team summary (teacher/therapist `BrainInsights`, caregiver `ParentBrain`) is unsliced.
- Handoff Session F is unmapped: axe, VoiceOver/TalkBack scripts, visual baselines.
- "Real service-backed journey tests" for UI exist only as deployed-only items.

**P07**
- C1, C2, C4 and C5 each have a Speech/SEL half, and all of those halves depend on the unowned Speech/SEL producer.
- Journey-manifest debts expire 2026-09-30 (S14).

**Cross-cutting**
- The legacy `/api/assessments/learner/discovery/*/complete` route is live, not flag-gated, and writes `delivery_levels` labelled `baseline_theta`. P02 only relabels it and P01 asks an open question. No slice retires it or excludes it from coverage.

## D. Map claims that need correcting

- **P01:** SEL "unsupported ≥ 7" (S12). The finalizer fix is too narrow (S2). "Latest approved" is actually lexical ordering (S10).
- **P02:** Seeding is not a benign "placements will move" change (S4). The policy-v2 fix must ship together with it.
- **P03:** `discovery_coverage` `'{}'` default and object-map shape (§B3). The placement `estimate{theta, standardError}` duplicates P02's `measurement` and would put logits on the wire.
- **P05:** ELA falls back to reading (§B13).
- **P06-web:** Point-from-string cannot render 5.5 (§B5). The `discoveryAdventure` namespace (§B21). Also, "TeamBrainSection renders real data" is true, but that data comes from an arbitrary brain row (N-A).
- **Handoff 28 #5:** "degraded copy until P05" is outdated.

## E. Recommended shared contract and dependency order

**Contract home: `packages/aivo-intelligence-contracts`, one additive 1.6.0 PR.** Nearly every consumer can import it: assessment-svc, tutor-svc, learning-svc, recommendation-svc, web, db and lesson-shell depend on it; mobile maps it to `src` via `tsconfig` paths; Python gets it through `schemas:generate`. The `index` stays zero-dependency for React Native; zod goes in `./schema`. brain-svc (Python) and ai-svc get only the generated JSON schemas plus pydantic twins.

Modules:
- `src/discovery.ts` (from P01's spec): area keys and order, ELA subdomains, area→SubjectId map, coverage states and reasons, bundle statuses, and `DiscoveryBundleCoverage` (areas = array of exactly 4), plus the single legacy-inference rule. It replaces P04's `BASELINE_AREAS`, P03's `baselineAreaFor`, and the web v2 local types, which become re-exports.
- `src/subject-measurement.ts` (P02): `SubjectMeasurement`, `MeasurementClaim` (+ `legacy_uncalibrated`), `CalibrationArtifactRef{id, key, version, digest, scope}`, `EvidenceSufficiencyLevel` with the `not_assessed` spelling, `SupportedEvidence`.
- `src/learner-profile-sections.ts` (new, needs an owner): `CommunicationMeasureProfile`, `SelProfile`, `MeasureRef`.
- `src/family-profile.ts` (P03 and P05): the 2.0 wire additions and `RoleScopedPlacementSummary` with `OmittedGroup` including `clinical_supports`.
- `src/instructional-context.ts` (P04): imports the modules above.

Logic stays out of contracts:
- `@aivo/scoring`: sufficiency evaluator, claim resolver, operational band, staleness constant.
- `@aivo/pedagogy`: instructional-context resolver.
- `@aivo/db`: `governed-profile.ts` selector and the `learner-policy/` engine.
- assessment-svc: coverage blueprint, coverage evaluator, and one profile-projection module.

**Order:**
0. Four PRs in parallel, now:
   - **P07-infra:** db-gate helper, the 27 suites, the materializer test fix, bank-insufficient isolation, the assessment-svc certification leg.
   - **Journey debts** before 2026-10-01.
   - **Contracts 1.6.0.**
   - **P03 steps 1–2** (no schema): the `@aivo/db` selector and the legacy-band fix.
1. Three tracks, gated on step 0:
   - **P05**, which needs the selector.
   - **P02 pure kernel and scoring**, with no seeding change yet, plus the delivery-policy/2 decision.
   - **P01-a**: blueprint, readiness, inventory CLI, pinned and semver-correct `loadFrozenBank`.
2. Migrations in merge order (each needs its own `when` > 1788000200061, a down file, a destructive-exports entry and a finalize-objects update):
   - **0296 P03:** `assessed_at`, `assessment_started_at`, `source_baseline_session_id`, `measured_from_revision_id`, `discovery_coverage` NULL, `uq_lap_baseline_session`, a declaration of the existing `uq_learner_adaptive_profiles_version`, and the governing partial index (absorbing P05's optional index).
   - **0297 P01:** session coverage and blueprint columns, `paused_at`, `breaks_taken`, dedupe plus the one-in-progress unique index, bank-item `measure`/`response_modes`/`content_language`/`rubric`.
   - **0298 P02:** `measurement_scale_artifacts`, `estimator_version`, `measurement_lineage`, `learner_profiles.subject_estimates`.
   - **0299 P04:** `reading_demand` and the fingerprints.
   - `speech_profile`/`sel_profile` come with the Speech/SEL producer PR, not as empty placeholders.

   Then, in this order:
   - P02 finalize/writer, shipped with seed plus policy/2 together.
   - P01-b sections and pause, calling P02's `estimateSubjects` and evaluator per section.
   - One finalizer PR covering S2, `completedAt` and `nObs`.
   - P03 steps 3–6 (carry-forward, 2.0 projector).
3. Downstream:
   - **P04** (plus N-B and N-C).
   - **P06:** Session A after contracts, B/C after the P03 projector, D after A, E after P05's care-team view.
   - **The Speech/SEL producer:** needs an owner; it gates P07 C1/C2/C4/C5.
4. P07 cases land with each PR. After that: the real-service journey, the deployed bank inventory and the calibration artifact.

Files:
- /home/user/AIVO-LEARNING-ENTERPRISE-READY/services/assessment-svc/src/services/baseline-finalizer.ts
- /home/user/AIVO-LEARNING-ENTERPRISE-READY/services/assessment-svc/src/services/assessment-bank-db.ts
- /home/user/AIVO-LEARNING-ENTERPRISE-READY/packages/scoring/src/delivery-level.ts
- /home/user/AIVO-LEARNING-ENTERPRISE-READY/packages/lesson-shell/src/adaptation.ts
- /home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/web/src/app/api/team/learners/[learnerId]/brain-summary/route.ts
- /home/user/AIVO-LEARNING-ENTERPRISE-READY/services/assessment-svc/src/services/curriculum-alignment.ts
- /home/user/AIVO-LEARNING-ENTERPRISE-READY/packages/aivo-intelligence-contracts/src/index.ts
- /home/user/AIVO-LEARNING-ENTERPRISE-READY/packages/db/scripts/verify-finalize-objects.mjs