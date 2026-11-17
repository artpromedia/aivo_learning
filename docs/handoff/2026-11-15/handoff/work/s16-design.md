# S16 design (rev 2): a browser journey that reaches and finishes all 168 studio kinds (incl. the 2 pinned Nova studios) on real services

Checkout: /home/user/aivo-s16 @ 1245a23d7 (branch burn/s16). Nothing in the repo was modified while this design was written.
This revision answers the adversarial review point by point (§0). Every finding was checked against the code; all 14 hold, wholly or in part, and the design changed for each.

"170 studios" means the 168 checklist rows in `docs/teaching-studios/studio-kind-checklist.json`. The two pinned studios are the rows `nova:finance_ledger` (`ccss-math.7.RP.A.3`, grade 7) and `nova:logic_graph` (`ccss-math.HSF.BF.A.2`, grade 9). Each is walked once, as its row, and named as pinned in the evidence (§5).

---

## 0. Review findings and what changed

| # | Finding | Verdict | Change |
|---|---|---|---|
| 1 | learning-svc does not boot with `NODE_ENV=production` in this stack | **Holds.** `sessions.ts:103-110`, `content-generator.ts:4-19` (AI_SVC_URL, BRAIN_SVC_URL, INTERNAL_AI_TOKEN), `curriculum-version-client.ts:27-34` (CURRICULUM_SVC_URL, also missed by the reviewer), `lib/tenant.ts:20-24` (INTERNAL_SERVICE_TOKEN), `index.ts:300-305` + `realtime/bus.ts:150-161` (NATS). `boot-env.ts:15-21` lists exactly these as the import-time guards. | learning-svc stays in **production mode** (production also changes what is served: `lesson-explanations.ts:58` and `concepts/registry.ts:133` deny draft content only in production). The job gains a `nats:2.10-alpine` service (the same image `ci.yml:2994` uses), per-run random `INTERNAL_SERVICE_TOKEN`/`INTERNAL_AI_TOKEN`, and the three peer URLs set to a closed local port. Lane B's first deliverable is a boot proof (§4.2). |
| 2 | "First visible and enabled action wins" livelocks | **Holds.** Verified in harmony/echo/lingua (choices never disabled, `*-guided-next` only renders when correct), atlas/chrono (choices before Continue), muse/cadence create (`setSaved(false)` on every option click), vigor apply. | Replaced by a **stage-keyed driver** (§3): one script per (family, stage), each step waits on a deterministic condition, and a choice index is tried once before its advance control is checked. |
| 3 | Authored route table came from a bridge-less simulation | **Holds.** I re-ran the reviewer's probe (`scratchpad/br.mjs`): with direct-prerequisite bridges, `atlas:atlas_data_layers` via `aivo.geography.3.choose-garden-site` serves `atlas.studio-practice.atlas_decision_matrix.v1` (bridge). All other non-practice rows keep their kind. | That row moves to `ncge.std1.elem` at grade 3. The committed `authored-routes.json` is **written by lane B's probe against the real prepare route**, not by a simulation, and the probe is a hard prerequisite of lanes C, D, E (§1.2, §7). |
| 4 | Proposed YAML does not parse | **Holds** (`": "` in an unquoted name; `${{ }}` in a flow mapping). | Step name quoted, block-style env (§4.4). Lane E's pin test parses e2e.yml with the same YAML loader the existing pin test uses. |
| 5 | `mountedKind === servedKind` is a tautology; host can mount on a null render | **Holds** (the host attribute would come from the same payload; `harmony/index.tsx:28-30`, `echo/index.tsx:20` return null). | The host wrapper is **dropped**. Mounted identity comes from the renderer: the owner tutor's root test id, a kind-bearing scene element where the renderer has one, and the studio's own sessionStorage cursor for the served teach step id (§2, §3.1). |
| 6 | Evidence can be forged and goes stale | **Holds.** | The workflow attests `kinds.json` (`actions/attest-build-provenance`), a separate 90-day evidence artifact is uploaded, `apply` verifies run/job/head/artifact digest through the GitHub API, the record carries source-tree digests that the unit-job gate recomputes (drift fails and names the rows), and a CI check verifies attestation and ancestry of the record's commit (§5, §6). |
| 7 | K rows walk a path production K learners may not take | **Holds.** `page.tsx` sends every plain launch (with `graphSkillId`) through `KStageSwitch`; production web has `TUTOR_SVC_URL` (`infra/k8s/web/base/svc-urls-configmap.yaml:58`). There are **86** K rows (the earlier "85" was wrong). | Every K evidence entry carries `kStage: "bypassed: tutor-svc absent"`. Whether K rows may flip is **owner decision D5, with no default**; `apply` refuses to run until the decision is supplied (§6.1, §9). |
| 8 | Per-kind results lost on failure; no sampler; no fail-fast | **Holds.** | `run.sh` captures rc, writes `kinds.json` first, asserts last, exits rc; the step has the sampler and `/usr/bin/time`, pinned; per-test stack health probe plus Playwright `maxFailures` (§4.3, §4.4). |
| 9 | Lane dependencies wrong | **Holds.** | Lanes are now B → C → D → E, with E (CI wiring) last so no merge leaves CI pointing at missing files (§7). |
| 10 | Flake budget unrealistic with retries 0 | **Holds.** | Waits are condition-driven only; two full local passes (336 walks) are required before the hosted dispatch; combining attempts is owner decision D3 (§3.4, §9). |
| 11 | Inherited env can switch things back on | **Holds.** | learning-svc gets an allowlisted env (no `...process.env`); web deletes a denylist and both launchers assert at boot, and the summary records it (§4.2). |
| 12 | number_line history seed names wrong values | **Holds.** | Seed uses `tutor_sku = 'ADDON_TUTOR_MATH'` (`TUTOR_KEY_TO_SKU.nova`, `packages/billing-entitlements/src/tutors.ts:66,147`), `status = 'COMPLETED'`, `session_data.lessonShell.templateId` (read through `shellOf`, `lesson-shell.ts:728-731`, query at `:2563-2580`) (§1.3). |
| 13 | Owner decisions implemented as defaults | **Holds.** | `apply` takes an owner-written decisions file and hard-codes no prose. Test ids in five studios are no longer needed: the driver locates unlabeled controls by role and the `messages/en.json` key the component uses, so the item ships **no product change**. Ids remain an optional later hardening (D6) (§2, §9). |
| 14 | Minor inaccuracies | **Holds.** | Atlas/Chrono Continue enables after any pick and the driver treats them as "ungated" (§3.2). The `api` project `testIgnore` entry is dropped (`testDir` is `./tests`). The rate-limit risk is dropped (the BFF learning proxy and learning-svc have no limiter). Prepare-route citations corrected: recency query `lesson-shell.ts:2563-2580`, selection about `:3150-3240`. |

---

## 1. Serving a named kind: deterministic, one learner per row, no back door

No test-only product switch is added. Two product paths do the work:
- **Learner URL** `/learner/stage/<tutor>?graphSkillId=<skillId>`. The page passes `graphSkillId` to `LessonShellClient` (`apps/web/src/app/learner/(app)/stage/[tutorId]/page.tsx:83`), which forwards it as `objectiveGraphSkillId` to prepare (`apps/web/src/lib/api/lesson-shell.ts:337-344`, path `/api/learning/lesson-shell/prepare` through the BFF).
- **The real learning-svc prepare route** `services/learning-svc/src/routes/lesson-shell.ts` (recent-session read `:2563-2580`; selection around `:3150-3240`; practice branch `packages/lesson-shell/src/select.ts:228-254`; objective target pick `select.ts:188-221`).

The fixture is only state the product already reads: Postgres rows in a CI-only database and a sealed learner cookie minted with the stack's per-run secret.

### 1.1 Kind → request table (`e2e/studio-journeys/kind-routes.ts`)

Exports 168 rows `{tutor, kind, skillId, grade, prior?, pinned?}`:

**128 practice rows**, computed at runtime from `STUDIO_PRACTICE_MANIFEST` (`packages/lesson-shell/src/templates/studio-practice-manifest.ts`), never copied: `skillId = row.skillId`, `grade = row.gradeBand` with `PRE_K → K`. This includes both pinned rows (`pinned: true` on `nova:finance_ledger`, `nova:logic_graph`). The reviewer and `services/learning-svc/tests/studio-practice-prepare.integration.test.ts:180-243` confirm this request serves the row's kind as target, with real planner bridges.

**40 authored rows**, read from the committed `e2e/studio-journeys/authored-routes.json`. Candidate values (from the backend map, corrected by the review); lane B's probe (§1.4) is the authority and writes the committed file:

| tutor | kind | skillId | grade | expected template |
|---|---|---|---|---|
| atlas | atlas_grid_map | aivo.geography.K.build-room-model | K | atlas.stage-handoff.v1 |
| atlas | atlas_data_layers | **ncge.std1.elem** | 3 | atlas.continents-and-oceans.v1 (target) |
| atlas | atlas_place_sort | prek.geography.place | K | atlas.stage-handoff.v1 |
| cadence | pulse_grid | ncas.music.k2.perform.steady_beat | K | cadence.all-tutors.v1 |
| cadence | rhythm_grid | aivo.music.K.create-sound-pattern | K | cadence.copy-the-beat.v1 |
| cadence | motif_workshop | ncas.music.depth.2.improvise-patterns | 2 | cadence.eight-count-beat.v1 |
| chrono | chrono-timeline | aivo.social-studies.K.celebration-match | K | chrono.stage-handoff.v1 |
| chrono | chrono-source-inquiry | aivo.social-studies.3.bank-savings-grow | 3 | chrono.life-long-ago-vs-today.v1 |
| chrono | chrono-civic-process | prek.social-studies.community-role | K | chrono.stage-handoff.v1 |
| compass | compass_routine_sequence | aivo.executive-function.K.check-off-each-step | K | compass.stage-handoff.v1 |
| compass | compass_check_revise | executive-function.5.monitor | 5 | compass.study-plan-builder.v1 |
| echo | conversation_map | prek.speech.take-turn | K | echo.stage-handoff.v1 |
| echo | sound_contrast | aivo.speech.k.gentle-voice-start | K | echo.the-s-sound.v1 |
| forge | forge_design_cycle | aivo.engineering.k.copy-structure-model | K | forge.stage-handoff.v1 |
| harmony | feeling_explorer | casel.k2.self_awareness.feelings | K | harmony.stage-handoff.v1 |
| harmony | support_menu | aivo.sel.k.ask-break-with-card | K | harmony.big-feelings-small-steps.v1 |
| lingua | lingua_lexical_map | actfl.world-languages.2.communication | 2 | lingua.cat-drinks-milk.v1 |
| lingua | lingua_register_roleplay | actfl.world-languages.K.communication | K | lingua.greetings-in-spanish.v1 |
| muse | composition_canvas | aivo.art.K.build-shape-picture | K | muse.shapes-become-animals.v1 |
| muse | paint_layers | prek.creative-arts.explore-material | K | muse.shapes-become-animals.v1 |
| nova | fraction_area | ccss-math.3.G.A.1 | 3 | nova.comparing-fractions.v1 |
| nova | number_line | ccss-math.3.NF.A.1 | 3 | nova.fractions-number-line.v1 (needs `prior`, §1.3) |
| nova | angle | ccss-math.4.MD.C.5 | 4 | nova.right-angles.v1 |
| nova | balance | ccss-math.6.EE.A.1 | 6 | nova.balance-equations.v1 |
| nova | coordinate | ccss-math.5.G.A.1 | 5 | nova.coordinate-plane.v1 |
| nova | linear_function | **ccss-math.HSF.BF.A.1** | **10** | nova.linear-functions.v1 (target) |
| nova | count_bond | aivo.math.prek.compare-length-directly | K | nova.stage-handoff.v1 |
| pixel | command_grid | aivo.coding.prek.activate-cause-effect-toy | K | pixel.putting-steps-in-order.v1 |
| pixel | block_events | csta.1A.AP.10 | K | pixel.all-tutors.v1 |
| pixel | debug_test | csta.1B-AP-08.revision | 3 | pixel.fix-the-bug-square.v1 |
| sage | sound_boxes | aivo.reading.prek.answer-by-pointing | K | sage.stage-handoff.v1 |
| sage | word_meaning | aivo.writing.3.home-row-typing | 3 | sage.words-and-their-meanings.v1 |
| sage | text_evidence | prek.ela.listen-respond | K | sage.stage-handoff.v1 |
| spark | fair_test | prek.science.observe | K | spark.stage-handoff.v1 |
| spark | particle_matter | aivo.science.k.ask-with-question-card | K | spark.sink-or-float-lab.v1 |
| spark | force_motion | ngss.K-PS2-1 | K | spark.stage-handoff.v1 |
| spark | life_process | aivo.science.3.claim-because-evidence | 3 | spark.what-plants-need.v1 |
| vigor | movement_pathway | aivo.physical-education.k.buckle-helmet-first | K | vigor.move-and-freeze.v1 |
| vigor | balance_base | shape.k2.s1.balance | K | vigor.all-tutors.v1 |
| vigor | effort_planner | aivo.physical-education.3.compare-pulse-numbers | 3 | vigor.march-at-your-pace.v1 |

Kindergarten rows (grade K, incl. PRE_K practice rows): **86**. The table's `(tutor, kind)` set must equal the checklist rows in both directions (lane D's gate, §6.2).

Each committed row records `{tutor, kind, skillId, grade, prior?, templateId, binding, teachStepIndex, probedAt, probeCommit}`: the probe's observed values, so the table cannot drift silently from the route.

### 1.2 Why the table is now trusted

The earlier table came from `selectLesson(..., bridgeSkills: [])`. The real route builds contract bridges from `adaptivePlan.prerequisiteBridge`; for a fresh learner the planner marks `targetNeedsDiagnosis` and up to two direct prerequisites become in-lesson probes (`packages/pedagogy/src/adaptive/prerequisite-walk.ts:306-309`), and `select.ts:228-254` serves a practice lesson for a bridge with no grade filter. So **no simulation is authoritative**: lane B's probe (§1.4) sends the exact HTTP request the browser sends, through the web BFF, to the real learning-svc, for all 168 rows, and writes `authored-routes.json` from what was served. A row whose served kind differs from the requested kind fails the probe; it is never re-attributed. Lanes C, D and E start only after the probe passes 168/168 locally.

### 1.3 Seed: one learner (one family) per row, 168 families

`e2e/studio-journeys/seed.ts` (a copy of the shape in `services/learning-svc/tests/studio-practice-prepare.integration.test.ts:50-68`; not exported from tests, not added to `packages/db`) creates, in one transaction, per row:
- a B2C_FAMILY tenant, a parent and a child in `users`;
- `learners.gradeLevel = grade`;
- `brain_states` approved, `curriculumAlignment {grade_band, delivery_level} = grade`, `functioningLevelProfile STANDARD`;
- `learner_profiles` (`baseline_completed_at` defaults to now);
- a premium `subscriptions` row (one learner per tenant, so the tenant plan covers it; `packages/entitlement-runtime/src/learner-plan.ts:139-149`);
- `learner_adaptive_profiles` approved, `enrolledGrade = targetCurriculumGrade = grade`.

**number_line history.** Its family also gets one `lesson_sessions` row: `tutor_sku = 'ADDON_TUTOR_MATH'`, `status = 'COMPLETED'`, `session_data = {"lessonShell": {"templateId": "nova.comparing-fractions.v1"}}`, `completed_at = now() - 1 day`, `mastery_after = NULL`, mode lesson, and whatever other NOT NULL columns `packages/db/src/schema/learning.ts:~40-80` requires (lane B copies them from the schema). `pick()` (`select.ts:193-194`) then skips comparing-fractions and serves `nova.fractions-number-line.v1` as target. This row also makes `recent.length > 0`, which flips `hasPriorTutorEvidence`/`hasEvidence` (`lesson-shell.ts:3218, 3302`); the reviewer's trace and lane B's probe both cover the request with that history.

Why per-row results are deterministic and independent: every learner is fresh (except the deliberate number_line history); no in-flight session (no resume offer); target `validated` because learner grade equals skill grade; flags pinned (§4.2).

### 1.4 The prepare probe (`e2e/studio-journeys/probe-prepare.mjs`, lane B)

For each of the 168 rows: `POST <web>/api/bff/learning/api/learning/lesson-shell/prepare` with the row's sealed cookie and body `{tutorSlug, mode: "lesson", objectiveGraphSkillId: skillId}` (the same body the client sends; lane B copies the field set from `lib/api/lesson-shell.ts:330-344`). Pass iff status 200, `status: "ready"`, exactly one teach step with `teaching.domain`/`teaching.model.kind` whose `teachingSegmentOwner()` (`packages/lesson-shell/src/teaching-segment.ts`) equals `{tutor, kind}`, and for practice rows `templateId` is the manifest's template. `--write` writes `authored-routes.json` (authored rows only) from the observed values. The probe abandons each session afterwards only if the product offers a way; otherwise the browser walk uses a **second, fresh seed** (the launcher re-seeds per run; the probe runs against its own DB name `aivo_studio_probe_*` so walks never see a probe session).

---

## 2. Product DOM: no change; how the journey identifies what mounted

The journey ships **no product change**: no host wrapper, no `data-model-kind`, no new test ids. Identification of the mounted studio comes from what the renderer itself renders.

### 2.1 Renderer identity (expected per owner tutor)

`teachingStudioOwner(domain)` (`apps/web/src/components/learner/lesson-shell/teaching/domains/registry.ts`) gives the tutor; the tutor gives the renderer. Lane C keeps this map in `e2e/studio-journeys/renderers.ts`:

| owner tutor | root test id | kind-bearing scene element (must equal row kind when present) | renderer marker (must be present) |
|---|---|---|---|
| nova, kind ≠ fraction_area | `teaching-studio` | `[data-testid=math-scene-view][data-kind]` (`MathSceneView.tsx:283`) | same |
| nova fraction_area | `teaching-studio` | none | `[data-testid^=teaching-choice-part-]` in guided |
| sage | `teaching-studio` | `[data-testid=sage-scene-view][data-kind]` | same |
| spark | `teaching-studio` | none | SparkStateView element (lane C picks a stable test id or structural marker in its first walk) |
| forge | `teaching-studio` | none | `[data-testid^=forge-]` |
| pixel | `teaching-studio` | none | `[data-testid^=pixel-]` |
| muse | `teaching-studio` | none | `[data-testid^=muse-]` or create stage |
| compass | `compass-studio` | none | root |
| cadence | `cadence-studio` | `[data-testid=cadence-<kind>]` (`CadenceStateView.tsx:58`) | same |
| vigor | `vigor-studio` | `[data-testid=vigor-scene-<kind>]` (`VigorScene.tsx:52`) | same |
| chrono | `chrono-studio` | none | root |
| atlas | `atlas-studio` | `[data-kind]` under root (`atlas/Scene.tsx:23`) | same |
| echo | `echo-studio` | none | root |
| lingua | `lingua-studio` | none | root |
| harmony | `harmony-studio` | `[data-testid=harmony-scene][data-kind]` (`HarmonySceneView.tsx:89`) | same |

**Reached** (§3.3) requires: (a) the expected root is visible; (b) where a kind-bearing element exists, the set of `data-kind` values (or the kind suffix of the test id) seen under the root during the walk is exactly `{row kind}`, and is non-empty; (c) the sessionStorage key `aivo.teaching.<sessionId>.<teachStepId>` (`StepActivity.tsx:219`) exists and parses with a `stage`, where `sessionId` and `teachStepId` come from the prepare response. (c) proves the studio mounted for the served teach step: only a mounted studio writes that key (all 14 studios do, e.g. `MathSceneStudio.tsx` effect, `cadence/CadenceStudio.tsx:16`, `vigor/VigorStudio.tsx:53`). A renderer that returns null (Harmony/Echo for an unknown kind) fails (a) and (c).

These are reads of existing DOM and storage, recorded as `renderer: {root, sceneKinds, marker, cursorKey}`; the served kind (`servedKind`, from the wire) is recorded separately, so the two are independent observations.

### 2.2 Locating controls without copy dependence

Controls with a test id are located by it. Five studios (chrono, atlas, echo, lingua, harmony) render some stage controls without ids. For those, the driver uses `root.getByRole("button", { name, exact: true })` where `name` is **resolved at test time from `apps/web/messages/en.json`** by the key and namespace the component uses (`useTranslations(...)` in that file). The browser context is pinned to `locale: "en-US"`. No English string is written in the test. If a key's text contains ICU placeholders the driver does not use it (none of the keys below do; lane C asserts that when loading).

---

## 3. Driving each renderer family to done like a learner

### 3.1 The walk (`e2e/studio-journeys/walk.ts`)

1. New context per row: `reducedMotion: "reduce"`, `locale: "en-US"`, the row's cookie. Record every request.
2. `goto(/learner/stage/<tutor>?graphSkillId=<skillId>)`.
3. Await the BFF prepare response; assert as in §1.4; keep `sessionId`, `teachStepId`, `servedKind`, `templateId`, `binding`.
4. Assert `lesson-shell-root` mounts (a K-stage mount fails the row). A resume offer fails the row. Click `lesson-start`.
5. Walk shell steps before the teach step with the ported `stepShell` (`e2e/tests/ui/teaching-studio-journey.ui.spec.ts:77-99`) until the expected root (§2.1) is visible.
6. Check **reached** (§2.1).
7. Run the stage-keyed family driver (§3.2) until the done control is clicked.
8. Await the answer POST `/api/bff/learning/api/learning/lesson-shell/<sessionId>/answer` whose body has `acknowledged: true` for `teachStepId`; require 2xx. Then `lesson-next` visible; click it; require the root detached and the step counter changed.
9. Throughout: zero requests to `/api/lesson-shell/` (the web-local mirror), exactly one prepare, no uncaught page error. Console errors are recorded, not failed.

**Stage source.** `readStage()` = `JSON.parse(sessionStorage[cursorKey]).stage` (uniform across all 14 studios; Echo/Lingua/Harmony have no `data-stage`).

**Deterministic waits only.** No sleeps, no polled budgets. Each driver step waits on one of:
- `waitForStageChange(prev)`: `page.waitForFunction` on the cursor's `stage` differing from `prev` (cap 10 s, failure = row failed at `prev`);
- `settle()`: after a click, `page.evaluate` resolving after two `requestAnimationFrame`s, then a single read of the control state (React commits discrete-event updates synchronously, so this observes the post-click DOM);
- a specific network response (prepare, answer).

**Never clicked:** "all steps"/`teaching-show-all`/`*-all`; any skip (`teaching-skip`, `cadence-skip`, `vigor-skip`, `echo-skip`, "skip to turn", "skip together", "skip practice"); play/pause/replay/back/hear; `teaching-use-plain` and theme/variant pickers; watch again; scene-internal controls; Echo's `<details>` practice. Each script names its controls explicitly, scoped to the root, so nothing else can be a candidate.

Loop bound: at most 30 stage transitions per walk; exceeding it fails the row with the stage trail.

### 3.2 Stage scripts per family (`e2e/studio-journeys/drivers.ts`)

Notation: `T(x)` = test id `x`; `M(ns.key)` = button by `en.json` name (§2.2); "player" = click the next control while it is visible, then the turn control, then `waitForStageChange`.

**Choice policies.**
- *Gated* (the advance control is disabled or absent until the right pick): for `i = 0..n-1`: if choice `i` is disabled/`aria-disabled`, skip; click it once; `settle()`; if the advance control is now present and enabled, click it and `waitForStageChange`; else continue to `i+1`. No answer key is read. Exhausting choices fails the row.
- *Ungated* (Atlas, Chrono: Continue/Finish enables after any pick, `atlas/index.tsx:105`, `chrono/index.tsx` Continue `disabled={!response …}`): click choice 0 once, `settle()`, click Continue. Recorded as `pickPolicy: "first-choice (studio advances on any pick)"`.

**Claims.** Click the "yes"/"agree" control **once**, `settle()`, then the reteach control (enabled or rendered after any answer), `waitForStageChange`.

**Create/apply.** Pick the first option **once**; then save (if the family has one) and wait for the next control to enable; click next.

| Family (kinds) | model / reteach (player) | guided / fresh | misconception | create / apply / practice | done |
|---|---|---|---|---|---|
| **N** nova scene (32): `MathSceneStudio` | `T(teaching-next)`* then `T(teaching-your-turn)` | gated: `T(teaching-choice-<i>)` → `T(teaching-guided-next)` (choices disable after the right pick) | `T(teaching-claim-yes)` → `T(teaching-reteach)` | — | `T(teaching-done)` |
| **F** nova `fraction_area` (1): `TeachingStudio` GuidedPick | same as N | gated, toggle variant: click `T(teaching-choice-part-<i>)`, click `T(teaching-check)`, `settle()`; if `T(teaching-guided-next)` present click it; else click part `i` again (un-toggle) and try `i+1` | `T(teaching-claim-yes)` → `T(teaching-reteach)` | — | `T(teaching-done)` |
| **S** sage (10) | same as N | choice tasks: gated as N. Draft tasks (`T(teaching-draft-panel)` present): fill `T(teaching-draft-input)` with a fixed short sentence, then `T(teaching-guided-next)` (enabled for drafts) | as N | — | `T(teaching-done)` |
| **P** spark (14), forge (4), pixel (14) | same as N | gated as N | as N | — | `T(teaching-done)` |
| **U** muse (14) | same as N | gated as N (fresh → `create`) | as N | create: first `[data-testid^=muse-create-]:not([data-testid=muse-create-next])` once → `T(muse-save)` → wait `T(muse-create-next)` enabled → click | `T(teaching-done)` |
| **C** compass (6) | same as N | gated, radio: `T(teaching-choice-<i>)`, locked by `aria-disabled="true"` → `T(teaching-guided-next)` | `T(teaching-claim-0)` → `T(teaching-reteach)` | apply: `T(compass-apply-0)` once → `T(compass-apply-next)` | `T(teaching-done)` |
| **K** cadence (15) | `T(cadence-next)`* then `T(cadence-turn)` | gated: `T(cadence-choice-<i>)` → `T(cadence-task-next)` | `T(cadence-yes)` → `T(cadence-reteach)` | create: first `[data-testid^=cadence-create-]:not([data-testid=cadence-create-next])` once → `T(cadence-save)` → `T(cadence-create-next)` | `T(cadence-done)` |
| **V** vigor (8) | `T(vigor-next)` repeatedly (it changes stage on the last beat) | gated: `T(vigor-choice-<i>)` → `T(vigor-task-next)` | `T(vigor-yes)` → `T(vigor-reteach)` | apply: first `[data-testid^=vigor-apply-]:not([data-testid=vigor-apply-next])` once → `T(vigor-apply-next)` | `T(vigor-done)` |
| **H** chrono (7) | `T(chrono-next)`* then `T(chrono-turn)` | ungated: `T(chrono-choice)` nth 0 → guided: `M(chrono.continue)`; **fresh: `M(chrono.finish)`, which also calls `onDone`** | `M(chrono.agree)` → `M(chrono.reteach)` | — | (done in fresh; the done stage's Finish is never needed) |
| **A** atlas (11) | the player's forward button: `M(atlas.next)`, or on the last beat `M(atlas.guided)` (model) / `M(atlas.fresh)` (reteach) | ungated: first button of the `role=group` named `M`-text `atlas.choices` → `M(atlas.continue)` | `M(atlas.yes)` → `M(atlas.reteach)` | — | `M(atlas.done)` |
| **E** echo (10), lingua (10) | `T(<p>-next)` repeatedly (changes stage on the last beat) | gated, choices never disable: `T(<p>-choice-<i>)` once each; `T(<p>-guided-next)` renders only when right | `M(teaching.yesItIs)` → `M(teaching.showWhy)` | — | `M(teaching.readyToPractice)` |
| **R** harmony (12) | `T(harmony-next)` repeatedly | gated as E: `T(harmony-choice-<i>)` → `T(harmony-guided-next)` | `M(harmony.yes)` → `M(harmony.showWhy)` | practice (only if the stage is `practice`): `M(harmony.finishPractice)` | `M(harmony.continue)` |

`*` = click while visible. Namespaces: `teaching` = `learner.lesson.teaching`; `<tutor>` = `learner.lesson.teaching.domains.<tutor>`; lane C confirms each key from the component source (`t`/`useTranslations` in that file) and fails loading if a key is missing from `en.json`.

Totals: N 32 + F 1 + S 10 + P 32 + U 14 + C 6 + K 15 + V 8 + H 7 + A 11 + E 20 + R 12 = 168.

### 3.3 Result per row

- **reached**: prepare served the row's kind as asserted in §1.4, **and** §2.1 (a)-(c) hold.
- **finished**: reached, and
  - the stage trail starts at `model`, includes `guided`, ends at `done`; if `misconception` occurs then `reteach` and `fresh` follow; muse/cadence include `create`, compass/vigor `apply`; chrono ends `fresh → done` with the ack;
  - the acknowledge POST for `teachStepId` returned 2xx;
  - `lesson-next` appeared; after clicking it the root detached and the step counter advanced;
  - zero mirror requests; no uncaught page error.
- **failed**: anything else, recorded with the stage and the control it was waiting on.
- **not-run**: the spec never executed the row (abort, §4.3).

Only `finished` counts as journey-tested. `test.skip`/`test.fixme` are forbidden; `assert-journeys-ran --strict-execution` treats a skip as a failure.

### 3.4 Flake budget

At a 1 % per-walk flake rate, P(168 green) ≈ 18 %. The design therefore removes timing from the walk (§3.1) rather than adding retries (`retries: 0`, which `--strict-execution` requires). Before the hosted dispatch, lane C must show **two consecutive full local passes, 336/336 finished**, on the production build and production-mode learning-svc, and report per-walk p50/p95. Whether a second hosted attempt of the same commit may be combined with the first is owner decision D3.

---

## 4. The stack, and where it runs

### 4.1 Location

New steps at the end of the existing `authority-stacks` job (`.github/workflows/e2e.yml:868`), after "Public enquiry form → platform lead queue" and before the upload step. It reuses the job's single production build (`e2e.yml:921-946`: heap 5120 MB, `NEXT_BUILD_CACHE=off`, `NEXT_BUILD_TARGET=server`, `NEXT_DIST_DIR=.next-public-enquiry`, `/usr/bin/time`, `free -m`). No second build, nothing runs during the build, no dev server, one stack at a time (the earlier stacks are torn down).

Job-level changes (lane E):
- `services.nats: { image: nats:2.10-alpine, ports: ["4222:4222"] }` (about 20 MB RSS);
- job `permissions: { contents: read, id-token: write, attestations: write }` (for §5.3; the workflow default stays `contents: read`).

### 4.2 Launcher (`e2e/studio-journeys/launcher.ts`, lane B)

Modelled on `e2e/fullstack/launcher.ts`, which it does not edit (its text is pinned by `scripts/ci/__tests__/e2e-authority-stacks.test.mjs`).
- **Databases**: `ensureDatabase(PG_BASE, "aivo_studio_services")` and `"aivo_studio_web"` (`packages/db/src/cert-stack-helpers.ts`), both migrated with the full journal as `e2e/fullstack/launcher.ts:168-180` does. Postgres on 55432 and Redis are the job's.
- **Seed**: `seed.ts` (§1.3).
- **Secrets**: `INTERNAL_SERVICE_TOKEN`, `INTERNAL_AI_TOKEN`, `COOKIE_SECRET` = 32 random bytes hex each, per run (production boot rejects weak/placeholder secrets via `@aivo/security` `assertBootEnv`).
- **learning-svc** via `tsx` on `services/learning-svc/src/index.ts`, port 3511, with an **allowlisted env** (no `...process.env`; only `PATH`, `HOME`, `TMPDIR` are copied):
  - `NODE_ENV=production`, `PORT=3511`, `DATABASE_URL` = services DB, `JWT_KEY_DIR` = the job's per-run keypair, `REDIS_URL`
  - `NATS_URL=nats://127.0.0.1:4222`
  - `INTERNAL_SERVICE_TOKEN`, `INTERNAL_AI_TOKEN` (per run)
  - `AI_SVC_URL`, `BRAIN_SVC_URL`, `CURRICULUM_SVC_URL`, `ASSESSMENT_SVC_URL` = `http://127.0.0.1:9` (closed port: every peer call is refused, as the integration test exercises)
  - `AIVO_LESSON_SCRIPT_MODE=authored_only`, `AIVO_FEATURE_STUDIO_PRACTICE_LESSONS=true`, `AIVO_FEATURE_TASK_SUPPORT_BINDING=false`
  - not set: `AIVO_FEATURE_GENERATED_LESSONS`, `AIVO_ALLOW_UNGATED_TUTORS`, `AIVO_DRAFT_*` (production default = deny), `LEARNING_TEST_MODE`, `FIXTURE_AUTH_TOKEN`.
- **web**: `next start` from `apps/web` (port 3510) with `{...process.env, DATABASE_URL: webDb, NODE_ENV: "production", COOKIE_SECRET, AUTH_SECRET: COOKIE_SECRET, JWT_PRIVATE_KEY, LEARNING_SVC_URL: "http://127.0.0.1:3511"}` and then **deletes** `AIVO_WEB_LOCAL_LESSON_SHELL`, `AIVO_ALLOW_UNGATED_TUTORS`, `TUTOR_SVC_URL`, `AIVO_FEATURE_GENERATED_LESSONS`. If the learner layout needs identity-svc, the launcher boots it exactly as the fullstack launcher does; that is the only extra service, decided by lane B's local run and recorded.
- **Boot assertions** (fail before any test): the denylisted keys are absent from both children's env; `GET :3511/health` and `GET :3510/api/health` are 200 (180 s cap for web). The launcher writes `e2e/.studio-journeys/stack.json` `{learningSvc: {nodeEnv, nats: true, flags}, web: {nodeEnv, deletedKeys, identitySvc: bool}, tutorSvc: "absent"}`, copied into `kinds.json` (§5.1).
- **runtime.json** (`e2e/.studio-journeys/runtime.json`): per row `{tutor, kind, skillId, grade, pinned, learnerId, tenantId, cookie}`. The cookie is sealed with `{userId: learnerId, role: "learner", tenantId}`, matching PIN login (`apps/web/src/lib/auth/actions.ts:676`); the BFF mints a LEARNER stand-in bearer (`lib/services/auth.ts:87-147`), accepted by learning-svc as self (`lib/tenant.ts:286-294`).

Lane B's **first** deliverable is the boot proof: learning-svc reaches `listening` in production mode with exactly this env on a local NATS. Any further production-only requirement found is added with a valid per-run value, listed in `stack.json`, and written back into this section by the lane.

### 4.3 Playwright config (`e2e/playwright.studio-journeys.config.ts`, lane B)

`testDir: "./studio-journeys"`, `testMatch: "studio-kinds.spec.ts"`, `workers: Number(process.env.STUDIO_WORKERS ?? 1)`, `retries: 0`, `timeout: 90_000`, **`maxFailures: 5`**, reporters `json` → `$JOURNEY_RESULTS_FILE` and `line`, shard from `--shard` if passed. The spec's `beforeEach` probes `:3511/health` and `:3510/api/health` with a 5 s timeout and fails the row with "stack down" on error, so a dead service costs at most 5 short failures before the run aborts, and the upload still happens within budget. Rows not executed are reported by `write-kind-results` as `not-run`.

### 4.4 The workflow step (lane E)

```yaml
      - name: "Studio kinds: every tutor studio reached and finished in a browser (real services, production web, no skips)"
        env:
          NEXT_DIST_DIR: .next-public-enquiry
          JOURNEY_RESULTS_FILE: ${{ runner.temp }}/journeys/studio-kinds.report.json
          STUDIO_EVIDENCE_DIR: ${{ runner.temp }}/studio-kinds-evidence
          GH_TOKEN: ${{ github.token }}
        run: |
          mkdir -p "${RUNNER_TEMP}/journeys" "${STUDIO_EVIDENCE_DIR}"
          free -m
          ( while sleep 15; do
              echo "[memory] $(date -u +%H:%M:%S) $(free -m | awk '/^Mem:/{printf "used=%sMB available=%sMB", $3, $7} /^Swap:/{printf " swap-used=%sMB", $3}') largest: $(ps -eo rss=,comm= --sort=-rss | head -1 | awk '{printf "%s %s kB", $2, $1}')"
            done ) &
          sampler=$!
          set +e
          if [ -x /usr/bin/time ]; then
            /usr/bin/time -f 'studio kinds journey: %e s; its largest process peaked at %M kB' \
              bash e2e/studio-journeys/run.sh
          else
            bash e2e/studio-journeys/run.sh
          fi
          lane_exit=$?
          kill "${sampler}" 2>/dev/null
          set -e
          free -m
          exit "${lane_exit}"

      - name: Attest the studio-kinds result file (provenance for the checklist record)
        uses: actions/attest-build-provenance@v2   # pinned to a commit SHA by lane E
        with:
          subject-path: ${{ runner.temp }}/studio-kinds-evidence/studio-kinds.kinds.json

      - name: Upload the studio-kinds evidence (90 days)
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: studio-kinds-evidence-${{ github.sha }}-${{ github.run_attempt }}
          path: ${{ runner.temp }}/studio-kinds-evidence
          retention-days: 90
          if-no-files-found: error
```

The existing upload step gains `e2e/.studio-journeys/*.log` and `e2e/.studio-journeys/stack.json`.

`e2e/studio-journeys/run.sh` (lane E), `set -uo pipefail`, `trap teardown EXIT`:
1. `node scripts/ci/studio-journey-evidence.mjs verify-committed` (§6.3): verifies the **committed** claim before booting; on failure records rc and continues, so this run's evidence is still produced.
2. Boot the launcher (background inside run.sh, like `e2e/fullstack/run.sh`), wait for its ready file.
3. `npx playwright test -c e2e/playwright.studio-journeys.config.ts`; `rc=$?`.
4. **Always** `node e2e/studio-journeys/write-kind-results.mjs` → `$STUDIO_EVIDENCE_DIR/studio-kinds.kinds.json` (+ copy of the report and `stack.json`); `wrc=$?`.
5. Last: `node scripts/ci/assert-journeys-ran.mjs "$JOURNEY_RESULTS_FILE" --expect e2e/fixtures/studio-kinds.expected.json --lane studio-kinds --strict-execution --runner-exit "$rc" --summary-out "$STUDIO_EVIDENCE_DIR/studio-kinds.summary.json"`; `arc=$?`.
6. Exit non-zero if any of verify, `rc`, `wrc`, `arc` is non-zero.

Because the attest step runs only after a green studio step, a red run produces evidence but no attestation, and `apply` refuses it.

### 4.5 Budget

Measured (run 43708297835): job 10.9 min; next-server RSS 1.15-1.17 GB; system used 3.1-4.0 GB of 7.9 GB. Estimated, not measured: boot/migrate/seed 1.5 min; 8-20 s per walk → 22-56 min serial; job 35-70 min of its 90. NATS adds ~20 MB. Memory is not the constraint (one `next start`, one tsx service, one Chromium ≈ 2.5-3.5 GB); 2-core CPU is. If the hosted p95 per walk exceeds 25 s, move the steps to a separate `studio-kinds` job with a 2-entry `--shard` matrix (each entry builds once, alone) and merge the two summaries before asserting; the spec already reads the shard from the CLI, so that is a workflow-only change. Not built now.

### 4.6 Pins to keep green and extend (lane E)

`scripts/ci/__tests__/e2e-authority-stacks.test.mjs` keeps: exactly one `pnpm --filter @aivo/web build`; every stack step after it; no `next dev`; no backgrounded line except `done ) &`; no `continue-on-error`, no job `if:`; order fullstack < probe < enquiry. **Added assertions**: the studio-kinds step is after enquiry and runs `bash e2e/studio-journeys/run.sh`; it has `echo "[memory]` and `/usr/bin/time -f '...%M kB'`; the attest step follows it with `subject-path` ending `studio-kinds.kinds.json`; the 90-day evidence upload exists; the job has the `nats` service and `id-token: write`/`attestations: write`; `run.sh` contains `write-kind-results` **before** `assert-journeys-ran`, `--strict-execution`, `--runner-exit`, and `verify-committed`; the playwright config has `retries: 0` and `maxFailures`. The test also parses e2e.yml (guarding finding 4). `scripts/ci/__tests__/e2e-heavy-isolation.test.mjs` stays green because the spec lives in `e2e/studio-journeys/`, not `e2e/tests/ui/`. `e2e/tsconfig.json` includes `studio-journeys/**/*.ts`; `e2e/typecheck-guards.mjs` lists the launcher in `TSX_LAUNCHERS` (it uses `import.meta`). No `playwright.config.ts` change (its `testDir` is `./tests`).

---

## 5. Evidence

### 5.1 Per-run result file `studio-kinds.kinds.json` (written by lane C's `write-kind-results.mjs`)

```json
{
  "schema": "aivo.studio-kind-journeys/v2",
  "run": { "provider": "github-actions", "repository": "artpromedia/AIVO-LEARNING-ENTERPRISE-READY",
           "workflow": ".github/workflows/e2e.yml", "job": "authority-stacks",
           "runId": "…", "attempt": 1, "event": "workflow_dispatch", "ref": "refs/heads/burn/s16",
           "checkoutSha": "…", "reportSha256": "…" },
  "stack": { "learningSvc": { "nodeEnv": "production", "nats": true, "peerUrls": "refused",
             "flags": { "AIVO_LESSON_SCRIPT_MODE": "authored_only", "AIVO_FEATURE_STUDIO_PRACTICE_LESSONS": "true",
                        "AIVO_FEATURE_TASK_SUPPORT_BINDING": "false" } },
             "web": { "nodeEnv": "production", "build": "next start", "deletedKeys": ["AIVO_WEB_LOCAL_LESSON_SHELL","AIVO_ALLOW_UNGATED_TUTORS","TUTOR_SVC_URL","AIVO_FEATURE_GENERATED_LESSONS"], "identitySvc": false },
             "tutorSvc": "absent", "browser": "chromium", "locale": "en-US", "reducedMotion": "reduce" },
  "digests": { "shared": "sha256:…", "tutors": { "nova": "sha256:…", "…": "…" } },
  "pinned": ["nova:finance_ledger", "nova:logic_graph"],
  "kinds": [ {
    "id": "studio-kinds.spec.ts::nova finance_ledger", "tutor": "nova", "model_kind": "finance_ledger",
    "skillId": "ccss-math.7.RP.A.3", "grade": "7", "pinned": true, "prior": null,
    "served": { "templateId": "nova.studio-practice.finance_ledger.v1", "binding": "target", "kind": "finance_ledger", "teachStepId": "…" },
    "renderer": { "root": "teaching-studio", "sceneKinds": ["finance_ledger"], "marker": "math-scene-view", "cursorKey": true },
    "stages": ["model","guided","misconception","reteach","fresh","done"], "pickPolicy": "trial-in-order",
    "ack": { "status": 200 }, "handedBack": true, "mirrorRequests": 0, "kStage": null,
    "result": "finished", "durationMs": 14210, "failure": null } ]
}
```

- `run` is copied from the gate's `--summary-out` `execution` block (`scripts/ci/journey-execution.mjs`); per-row fields come from the spec via `testInfo.attach("studio-kind", json)`.
- `kStage` is `"bypassed: tutor-svc absent"` for every grade-K row (86), else null.
- `digests` are computed by lane D's `scripts/ci/studio-journey-digests.mjs` (§6.2) at the checkout.
- `write-kind-results` fails (non-zero) if any expected row is missing, if a row's `renderer.root` disagrees with §2.1 for its owner tutor, or if `sceneKinds` contains anything but the row kind.

### 5.2 Committed record

`docs/teaching-studios/journey-runs/web-<runId>-<attempt>.json` = the attested `kinds.json`, byte for byte, plus a sibling `web-<runId>-<attempt>.provenance.json`:
```json
{ "kindsSha256": "…", "artifact": { "name": "studio-kinds-evidence-<sha>-<attempt>", "id": 123, "digest": "sha256:…" },
  "attestation": { "verified": true, "verifiedAt": "…", "signerWorkflow": ".github/workflows/e2e.yml", "bundle": "web-<runId>-<attempt>.sigstore.json" },
  "job": { "conclusion": "success", "headSha": "…" }, "decisions": "docs/teaching-studios/journey-runs/decisions.json" }
```
The Sigstore bundle downloaded by `gh attestation download` is committed next to it, so the attestation can be re-verified after the artifact expires.

### 5.3 Producing the record (`scripts/ci/studio-journey-evidence.mjs apply`, lane D)

`apply --run <runId> --attempt <n> --decisions docs/teaching-studios/journey-runs/decisions.json` (needs `gh` auth) refuses unless all hold:
1. `gh api` run/attempt exists in this repository, workflow `e2e.yml`, job `authority-stacks` concluded `success`, `head_sha == kinds.run.checkoutSha`;
2. the `studio-kinds-evidence-*` artifact is downloaded by id; its `kinds.json` sha256 matches the attestation subject;
3. `gh attestation verify <kinds.json> --repo <repo> --signer-workflow .github/workflows/e2e.yml` passes;
4. `checkoutSha` is an ancestor of local `HEAD` (`git merge-base --is-ancestor`);
5. the recorded `digests` equal the digests recomputed at `HEAD` (no drift since the run);
6. the decisions file exists and validates (§9); every row is `finished` unless `decisions.allowPartial` is true; K rows flip only if `decisions.kRows === "flip-with-qualifier"`;
7. if `decisions.combineAttempts` is true, several `--run` pairs may be given, all with the same `checkoutSha`; each row takes the run where it finished.

It then writes the record, provenance and bundle, and rewrites the checklist (§6.1) using the decisions file's prose, verbatim. The flow is: merge lanes B-E with the checklist untouched → dispatch e2e on burn/s16 → owner writes `decisions.json` → `apply` → one commit with record, provenance, bundle, decisions and checklist, naming the run.

`demote --tutors <t,…>|--all` (lane D) sets those rows back to `owner-attested:2026-11-14`, removes their evidence entries and recounts the summary: the cheap remedy when a source change invalidates a claim and no re-run is wanted.

---

## 6. The checklist change and its gate

### 6.1 Checklist change (made only by `apply`)

- `rows[].web_journey` → `"journey-tested"` for each finished row allowed by the decisions file; others keep `owner-attested:2026-11-14`.
- `journey_evidence.web`: one entry per tested row: `{tutor, model_kind, run: "github-actions:<runId>/<attempt>", commit: "<checkoutSha>", result: "finished", record: "docs/teaching-studios/journey-runs/web-<runId>-<attempt>.json"}`, plus `pinned: true` on the two pinned rows and `kStage: "bypassed: tutor-svc absent"` on K rows.
- `summary.web_journey` recounted in its existing key order.
- `note` and `studio_kind_attestation.limits` replaced by `decisions.noteText` / `decisions.limitsText`. `apply` validates (does not author) the text: it must still match `/not journey evidence/`, keep the full "nova logic_graph and finance_ledger are approved as kinds. …" sentence, not contain "no learner can open them", not contain "no browser or device journey has been run" or "journey_evidence stays empty", and, if any K row flips, mention the bypassed K stage.
- Unchanged: `kinds_sha256`, `reviewer`, `scope`, `tutor_kind_count`, every `native_journey`, `journey_evidence.native = []`, `summary.native_journey`.

### 6.2 Static gate (unit job): `packages/lesson-shell/tests/studio-kind-journey-evidence.test.ts` (lane D)

1. **Coverage.** The ids in `e2e/fixtures/studio-kinds.expected.json` equal `studio-kinds.spec.ts::<tutor> <model_kind>` for the 168 checklist rows, both directions, no duplicates; `authored-routes.json` ∪ manifest rows cover exactly the checklist rows. A new kind fails until spec and table cover it.
2. **Evidence per claim.** Each `journey-tested` row has exactly one `journey_evidence.web` entry whose record file and provenance exist; record `run.runId/attempt/checkoutSha` equal the entry; `sha256(record) == provenance.kindsSha256`; the record lists the row `finished`, `served.kind == model_kind`, `renderer.root` equals the §2.1 root for the owner tutor, `sceneKinds ⊆ {model_kind}` (non-empty for the kind-bearing renderers), `ack.status` 2xx, `mirrorRequests == 0`, `stack.learningSvc.nodeEnv == "production"`, `stack.web.nodeEnv == "production"`.
3. **No drift.** For each tested row, the record's `digests.shared` and `digests.tutors[<tutor>]` equal the digests recomputed now. On mismatch the test fails, names the rows and says: "re-run the studio journey and `apply`, or `studio-journey-evidence.mjs demote --tutors …`".
4. **No orphans.** No evidence for an untested row; no `(tutor, model_kind)` twice.
5. **Pinned.** If the pinned rows are tested, their entries carry `pinned: true` and their record rows `pinned: true`.
6. **K rows.** Any tested K row carries `kStage: "bypassed: tutor-svc absent"` in entry and record; `decisions.json` exists and says `kRows: "flip-with-qualifier"`.
7. **Native unchanged.** `journey_evidence.native == []`; every `native_journey` equals the attestation reviewer value.

**Digest scope** (`scripts/ci/studio-journey-digests.mjs`, shared by `write-kind-results`, `apply` and the test; sorted relative paths, `*.test.*`, `__tests__`, `fixtures` excluded; sha256 over `path\0content\0`):
- `shared`: `apps/web/src/components/learner/lesson-shell/StepActivity.tsx`, `…/lesson-shell/teaching/*.tsx` (top level), `…/teaching/scenes/**`, `…/teaching/domains/registry.ts`; `packages/lesson-shell/src/{select.ts,compose.ts,studio-practice.ts,teaching-segment.ts,teaching-generators.ts,teaching-topic-generators.ts,teaching-runtime.ts}`, `packages/lesson-shell/src/teaching/**`, `packages/lesson-shell/src/templates/{index,all-tutors,handoff,studio-practice-manifest}.ts`;
- per tutor `t`: `…/teaching/domains/<t>/**`, `packages/lesson-shell/src/templates/<t>.ts` (nova also `nova-band.ts`, `nova-teaching.ts`).

A shared-scope change therefore invalidates all claims; a tutor-scope change only that tutor's rows. This forces the claim to follow the code, at the cost that such PRs must either re-run or demote (owner decision D7 can relax this).

**Existing tests (lane D)**, written to pass both before the flip (all owner-attested, evidence empty) and after:
- `packages/lesson-shell/tests/studio-kind-checklist.test.ts`: replace "journey_evidence equals empty" and "web summary 0/168/0" (about lines 170-173) with "summary equals recount" and "native stays 0/168/0"; rebase the planted negatives (about 189/191/201-208) on `native_journey` or a stripped copy so they fail for the right reason whatever row 0's web state is.
- `apps/web/src/components/learner/lesson-shell/teaching/domains/studioKindChecklist.test.ts:24-44` and `services/learning-svc/tests/studio-practice-copy-attestation.test.ts:300-317`: allow `"journey-tested"` for `web_journey` only when a matching evidence entry exists; native unchanged.

### 6.3 Network gate in CI: `verify-committed` (lane D script, called by lane E's run.sh)

For each committed record: `gh attestation verify --bundle <committed bundle> <record> --repo <repo> --signer-workflow .github/workflows/e2e.yml`, and `gh api repos/<repo>/compare/<record.checkoutSha>...<GITHUB_SHA>` returns `ahead` or `identical` (ancestry, without needing a deep clone). With no committed records it checks nothing and exits 0 (true before the flip). It runs in `authority-stacks`, which is not a required check (D1), so forgery is caught on every e2e run but blocks merges only if D1 makes the job required; staleness is caught in the required unit job by §6.2.3.

---

## 7. Lanes (disjoint file ownership; order B → C → D → E)

**Lane B: stack, route table, probe** (depends on nothing)
- Owns: `e2e/studio-journeys/{launcher.ts,seed.ts,kind-routes.ts,authored-routes.json,probe-prepare.mjs,renderers.ts}`, `e2e/playwright.studio-journeys.config.ts`, the `studio-journeys` entries in `e2e/tsconfig.json` and `e2e/typecheck-guards.mjs`.
- Implements §1, §2.1 (the map only), §4.2, §4.3.
- Proves locally (Postgres 16 on 55432, Redis, `nats:2.10-alpine` on 4222, one production web build made alone with the measured env, learning-svc via tsx in production mode): (1) boot proof (§4.2); (2) `probe-prepare.mjs` passes 168/168 and `--write` produces `authored-routes.json`, incl. `atlas_data_layers` via `ncge.std1.elem`, `number_line` with its history row, `linear_function` at grade 10, both pinned rows as target; (3) whether identity-svc is needed.
- Tests: `cd e2e && npx tsc -p tsconfig.json --noEmit`, `node e2e/typecheck-guards.mjs`, a `node --test` unit for `kind-routes.ts` (168 rows, 128 from the manifest, PRE_K→K, pinned flags, 86 K rows).

**Lane C: spec, driver, result file** (depends on B)
- Owns: `e2e/studio-journeys/{studio-kinds.spec.ts,walk.ts,drivers.ts,messages.ts,write-kind-results.mjs}`, `e2e/fixtures/studio-kinds.expected.json`.
- Implements §2.2, §3, §5.1.
- Proves locally on B's stack: first one walk per family (N, F, S with a choice task and with a draft task, P×3, U, C, K, V, H, A, E×2, R with and without `practice`), then two consecutive full passes 336/336 with p50/p95; `assert-journeys-ran` passes on the report; a deliberately killed learning-svc aborts after ≤5 failures and `write-kind-results` still writes 168 rows (`not-run` for the rest).

**Lane D: evidence tools and gate** (depends on B and C: reads `authored-routes.json`, `kind-routes.ts`, `studio-kinds.expected.json`, `renderers.ts`)
- Owns: `scripts/ci/studio-journey-evidence.mjs` (`apply`, `verify-committed`, `demote`), `scripts/ci/studio-journey-digests.mjs`, `scripts/ci/__tests__/studio-journey-evidence.test.mjs`, `packages/lesson-shell/tests/studio-kind-journey-evidence.test.ts` and `packages/lesson-shell/tests/fixtures/studio-journeys/**`, the edits to the three existing checklist tests (§6.2), and the decisions-file JSON schema `docs/teaching-studios/journey-runs/decisions.schema.json` (not the decisions file).
- Implements §5.2, §5.3, §6.
- Tests: the four suites pass on the current checklist; a fixture record run through `apply --offline-fixture` (API and attestation steps stubbed only in the unit test, never in the CLI path) into a temp copy passes the gate; each negative fixture fails with a precise message: missing kind, run-id mismatch, orphan entry, native evidence present, `renderer.root` wrong, `sceneKinds` foreign kind, digest drift, K row without `kStage`, prose without `/not journey evidence/`, `apply` without decisions.

**Lane E: CI wiring** (depends on B, C, D)
- Owns: `.github/workflows/e2e.yml` (authority-stacks job: nats service, permissions, the three steps, upload paths), `e2e/studio-journeys/run.sh`, additions to `scripts/ci/__tests__/e2e-authority-stacks.test.mjs`.
- Implements §4.1, §4.4, §4.6.
- Tests: `node --test scripts/ci/__tests__/e2e-authority-stacks.test.mjs scripts/ci/__tests__/e2e-heavy-isolation.test.mjs`; e2e.yml parses; `run.sh` locally end to end on B's stack (verify-committed with no records exits 0; red run still writes kinds.json; exit code is the max).

**After the merge (not a lane):** one hosted dispatch on burn/s16; read §8; the owner writes `decisions.json`; `apply`; one commit; full unit suite green.

---

## 8. What only a hosted run proves, and what to read

From run `<id>`, job `authority-stacks`:
1. "Build the production web app": still one build; `/usr/bin/time` peak ≈ 6.2 GB; nothing else running.
2. "Studio kinds…": `assert-journeys-ran` verdict 168 expected / 168 passed / 0 failed / 0 missing / 0 skipped, strict OK; the step's `/usr/bin/time` line and `[memory]` samples (< ~5 GB used); job total vs 90 min.
3. "Attest…": succeeded (if it fails on plan grounds, see Unknowns).
4. Artifact `studio-kinds-evidence-<sha>-<attempt>`: `studio-kinds.summary.json` `execution.checkoutSha` = run head; `kinds.json` has 168 rows `finished`, `stack.learningSvc.nodeEnv: production`, both pinned rows, 86 rows with `kStage`; `durationMs` p50/p95 (p95 > 25 s → sharding, §4.5).
5. `e2e/.studio-journeys/launcher.log`: every prepare 200, no mirror route, learning-svc connected to NATS.
6. The unit job on the same commit is green (pins, gate before the flip).

Only the hosted run proves hosted timing on 2 cores, attestation availability, and the binding of evidence to a GitHub run.

---

## 9. Owner decisions (blocking where stated; nothing below is implemented as a default)

`apply` reads them from `docs/teaching-studios/journey-runs/decisions.json` (schema by lane D, written by the owner):
```json
{ "decidedBy": "…", "decidedAt": "YYYY-MM-DD",
  "noteText": "…", "limitsText": "…",
  "kRows": "flip-with-qualifier | hold",
  "allowPartial": false, "combineAttempts": false }
```
- **D1 Required check.** Should `authority-stacks` join `scripts/ci/candidate-evidence-policy.json` `e2e-api-ui.requiredJobs`? Until it does, a forged record is caught on every e2e run but does not block merges; staleness is blocked by the unit job regardless. (Not blocking for this item.)
- **D2 Wording** of `note` and `studio_kind_attestation.limits` (`noteText`, `limitsText`). Blocking `apply`.
- **D3 Partial results and combining attempts** (`allowPartial`, `combineAttempts`). Blocking `apply`.
- **D4 Where it runs**: a step in authority-stacks (built) vs its own sharded job (only if timing forces it).
- **D5 K rows** (`kRows`). The 86 K rows are walked with tutor-svc absent, so `KStageSwitch` falls back to the lesson shell; production web has `TUTOR_SVC_URL`, so eligible K learners there get `KStageClient`. `flip-with-qualifier` marks them journey-tested with `kStage: "bypassed: tutor-svc absent"` and requires the limits text to say so; `hold` keeps them owner-attested. Blocking `apply`; no default.
- **D6 Test ids** in chrono/atlas/echo/lingua/harmony: optional later hardening; the journey does not need them (§2.2).
- **D7 Drift policy**: digest drift fails the unit job (built, per review). The owner may instead accept per-tutor demotion only on a release branch; changing it is a gate edit.
- **D8 Attestation permissions**: the job gains `id-token: write`/`attestations: write`. If the owner refuses, `apply` steps 2-3 fall back to the API-verified artifact digest (90-day artifact), and §6.3 checks run/job/head only after expiry.

---

## Unknowns (to be settled by lanes, not guessed)

- Whether learning-svc's production boot needs anything beyond §4.2 (e.g. `assertBootEnv` rules on `DATABASE_URL` or `REDIS_URL` shape). Lane B's boot proof settles it.
- Whether artifact attestations are available for this private repository's plan. The first hosted run settles it; D8 is the fallback.
- Whether the learner layout needs identity-svc (lane B).
- A stable marker for the Spark renderer (lane C; recorded `marker: null` if none, relying on root + cursor key).
- Hosted per-walk timing (§4.5).

## Chosen not to build

- No product change at all: no host wrapper, no `data-*` on roots, no new test ids, no answer-key attribute, no flag/route/seed endpoint.
- No simulation-derived route table; the probe writes it.
- No mirror changes; no `objectiveGraphSkillId` in the mirror.
- No native/Maestro journeys; `native_journey` stays as it is.
- No edits to the fullstack launcher or its run.sh; no change to `e2e/playwright.config.ts`.
- No second web build, no matrix sharding until measured, no retries.
- No reuse of `e2e/tests/ui/teaching-studio-journey.ui.spec.ts` (it stays in its ui-journeys lane).
- No per-tutor learner pooling: 168 independent learners.
- No walk beyond the step after the studio.
