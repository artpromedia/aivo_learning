# Wave 2 · Cloud Coach and exploratory lessons

13 December 2026 | Design lane | D11-R1 complete in the design evidence | CX2-4 partial across platforms

## CX1-4 · D11 activity design addendum, 13 December 2026

**Owner addendum covered in design evidence.** [Start with the interactive sheets](../../../design/samples/2026-12-clean/activity-sheets/Aivo-Activity-Sheets.html) or [review 61 captures across 16 pages](../../../design/samples/2026-12-clean/activity-sheets/Aivo-Activity-Review.pdf). The [matrix](../../../design/samples/2026-12-clean/activity-sheets/activity-matrix.csv) covers 3,584 unique activity, register, load, reading and input combinations with zero blank cells. All eight activities have a design for all four registers. The [character sheet](../../../design/samples/2026-12-clean/cloud-coach/character-sheet.html#cvi) includes the one-object CVI exercise.

Started at `2623bffb11451e24d61ec6bf92041b974125c7c4`. The design commit `2296a195d846bf933add8643d8b0d0b35fcc55fd` builds on `f66e685e93d63b43a3bf219270922ee5e865cbd7`, preserving the lead’s intervening changes. The report follows in its own commit. Resolve its SHA with the integration log command below. I read DECISIONS D11, the shared rules, the lead status, the available handoff and d11-coverage. The named `evidence/d11-alignment.md` and a CX1-4 section in `handoff-codex.md` were absent on the integration branch at the reviewed revisions. I used the owner’s written addendum for CX1-4. Any additional acceptance criteria in the missing materials remain unverified.

### What changed

All paths below are under `design/samples/2026-12-clean/`. No product, workflow, catalogue, dependency, service, scoring or data changes.

| File | Evidence |
| --- | --- |
| activity-sheets/Aivo-Activity-Sheets.html | Offline, responsive sheets for choose, guided, check-in, reflect, order, manipulate, draw and speak. The register follows age or enrolled grade. Placement and access remain separately configurable. |
| activity-sheets/activity-matrix.csv | 3,584 links, including 2,688 interactive variants and 896 gated symbol variants. All 128 nonreading keyboard combinations have spoken number keys. |
| activity-sheets/README.md | Per-activity mapping, access behavior, assessment boundaries, controls and instructions to reproduce the results. |
| activity-sheets/Aivo-Activity-Review.pdf | One page per activity with all four registers, tablet overview, phone stress cases, ten locales and four CVI states. |
| activity-sheets/review.py | Rebuilds the PDF from the local samples and checks the logo source. |
| activity-sheets/matrix.py | Generates and checks the CSV and exercises each variant and its modifiers. |
| activity-sheets/matrix-results.json | Link, register, control and rendering counts. |
| activity-sheets/verify.py | Checks layout, contrast, sizes, interactions, local audio, withholding, RTL, forced colours and network isolation. |
| activity-sheets/results.json | Browser counts and measured text contrast pairs. |
| activity-sheets/verify-contract.mjs | Checks presentation fields, carriers, floors and actual planner limits against built packages. |
| activity-sheets/contract-results.json | Grade, content and plan results. |
| activity-sheets/PASSAGE.md | Source selection, coverage and limits for the longest generated high-school passage. |
| activity-sheets/passage.json | Public stimulus only, six fictional sentences and title. |
| activity-sheets/verify-passage.mjs | Enumerates the responsive reading source pool without exposing an answer. |
| activity-sheets/passage-counts.json | Counts for 61 topics and 244 generated segments. |
| cloud-coach/cvi.svg | A 903-byte still figure with one high-contrast silhouette, written as SVG geometry. |
| cloud-coach/character-sheet.html | Plain dark, white and canvas options. Help replaces the circle. The choice remains on return. |
| cloud-coach/verify.py | Checks official brand bytes, contrast, keyboard use, forced colours, stepping aside and restoration at five sizes. |
| cloud-coach/README.md | Rights, construction, background contrast and review guidance. |

### Checks and baseline

I used a partial checkout, the locally built source subset and offline Chromium 138.0.7204.0. The existing 14-tutor HTML matched base blob `c7906e56240ef65900b29274833210072e71d50d`. The new sample folder did not exist. Testing the new checks against that earlier HTML under the expected filename produced three failures before the new presentation contract was present. The original character sheet passed its original 128 checks. The extended check failed at the absent CVI file. The new lead logo check initially found that the CVI preview used a generic banner. It now has a dedicated learner header.

| Command or check | Baseline | Final |
| --- | --- | --- |
| `python matrix.py` | Missing contract, 1 failed | 3,584 row links, 12,544 grade mappings, 161,280 modifier cases and 7,168 DOM renders passed, 0 failed |
| `python verify.py` | Missing contract, 1 failed | 6,375 layouts, 48,640 target measurements, 76,590 text measurements, 800 counted assertions and 140 decoded English clips passed. Zero page errors, external requests or failures. |
| `node verify-contract.mjs` | Missing contract, 1 failed | 8 carriers, 14 grades, 42 register and content pairs, 98 target calculations and 168 plans passed, 0 failed |
| `node verify-passage.mjs` | No previous fixture | 244 generated segments, 28 distinct bodies. Exact maximum matched, 0 failures. |
| `python review.py` | No previous sheets | 16 pages, 61 captures, 0 failures. Inspected the rendered output. |
| `python ../cloud-coach/verify.py` | Extended verifier, 13 passed and 1 failed before stopping | 208 passed, 0 failed |
| Lead’s `checkEvidence` export from `scripts/ci/check-official-logo.mjs` | New gate arrived during review | Adaptive, activity and character sheets passed, 3 passed and 0 failed. The product-wide job was outside this partial checkout. |

The 390 × 844 phone supports six options, or two at 72 px. The 834 × 1112 and 1112 × 834 tablets, 1440 × 900 desktop and extra 320 × 686 phone all passed after increasing Arabic line spacing. The lowest measured learner text contrast was 6.73:1. Minimum rendered controls measured 64 px and text 18 px. The register formula remains the larger of the learner minimum and the register floor, with extra space to meet the D11 control threshold. The longest measured Sage body was 468 characters, 77 words. A separate synthetic 5,619-character case also passed. The sample uses the official 640 × 258 purple logo file unchanged on the sheets and as the PDF source. All 16 rendered pages contain the full logo.

### Requests for the lead and remaining gaps

1. Reconcile the owner’s addendum with the missing alignment file and handoff section when available. Reproduce the [commands and controls](../../../design/samples/2026-12-clean/activity-sheets/README.md) before accepting the design evidence. Keep production decisions separate.
2. The contract supports six choices, but all 42 requests for six in the current planner resolved to four. Keep six as a layout stress case pending any approved planner decision. Missing required resources pause the response. D3 stays open. Symbol rows show reserved layout space to the reviewer and a waiting state to the learner.
3. Request native parity and physical switch, gaze, screen reader, AAC and partner trials. Validate individual CVI preferences and the ten locales with learners and language reviewers. The offline samples use English audio, simulated switch and gaze, text AAC, and speech rehearsal without recording. The English reading stimulus keeps its language inside translated controls.
4. Check full production equivalents, response permissions, item freshness, evidence classification and Virtual Brain integration separately. No real submission, mastery inference, device capture, grading, learner service or automatic accommodation change was attempted.

**Predicted impact.** No change to product CI behavior, staging or Mobile E2E. The new logo checker should discover the two new learner headers and accept the official embedded image. A failure naming either header would contradict the local evidence. Existing open product header items are untouched. Of 88 workflow files, 87 still matched the audited snapshot and the changed CI file retained the same main-only push trigger. No pull request, workflow run or deployment was initiated.

## Integration record

- Started from `4e0f3c24f3b52e8e3179b0c1b4720dda9d996295` on `integration/platform-redteam-2026-12-13`.
- Product commit `2ef63b0686923c5ce5f01d990eabdce1542d66b5`, based on `4acc7f9d73cdc6ecf0d59075b93977dec077dd95`. The intervening change concerned the lead's reserve-fill diagnosis. The reporting commit follows the product commit. Resolve the report's own revision with `git log -1 --format=%H -- docs/agent-handoff/platform-redteam-2026-12-13/report-codex-wave2.md`.
- The lead opened Gate A for D1, D6 and D10. Gate B remains closed. All mobile wiring and the web input host belong to Antigravity. The original product work covers Cloud Coach. The adaptive practice follow-up below is design evidence only. CX2-1 through CX2-3 and handwritten work are separate items.
- The GitHub connector supplied pinned source files and performed an expected-head fast-forward. The workspace had a partial source tree. The 88 workflow definitions matched the reviewed blob hashes. The 21 push triggers were limited to main, release branches or version tags. No PR, workflow dispatch, staging or production action.

## What changed

**Web artwork is in the integration branch.** Twelve static, byte-identical masters now serve 39 direct placements in 26 web files. The shared guidance strip is available for the lesson host. The stage still uses the fallback path. Its CSS selects the approved SVG in supporting browsers. The old overlay and additional tutor badge remain until the host owner changes that surface.

**Mobile handoff is ready.** A deterministic generator provides the approved offline drawings to the mobile lane. No files under `apps/mobile` changed. Device captures and screen wiring are pending.

**The owner prefers exploration for practice, with structured plans honored and independent checks separate.** This clarification was received on 13 December 2026. The earlier statement applied the preference too broadly. The lead recorded D11 on 13 December 2026. Keep the problem visible and give the learner room to manipulate objects, compare alternatives and return to a previous idea. Use one short question with read-aloud, a large subject-specific workspace, a compact response or observation area and one Cloud Coach below the activity. Start with the smallest useful set of controls. A learner can work before asking for help. Avoid a persistent step counter, mandatory tour, extra confirmation for a reversible edit or a wall of locked help buttons. Retain the required submit, break, adult help, alternate input and accessibility paths. Only verified evidence can establish completion.

The [interactive review](../../../design/samples/2026-12-clean/adaptive-explore/README.md) lets a reviewer choose one skill independently for each subject. It uses fictional, local activities. Automatic placement, scoring and Virtual Brain writes remain outside that preview. Use an approved per-concept learning assignment for the challenge and the learner's presentation preferences for language, sensory load and input. An older learner working on a foundational concept should keep age-respectful presentation. Never display a placement reason, grade, diagnosis, score or answer key. Trying several possibilities, requesting a hint or moving slowly is insufficient evidence of a misconception. Keep exploration separate from an intentional answer.

## D11-R1 and all-tutor exploration, 13 December 2026

**D11-R1 complete for this prototype. SEL and Speech are P0.** The design update started at `0aff23d32ae90b14b4e583543655f73960ee4603`. The lead recorded D11 during the work. The design commit `8b6baa645cd0350b75693b37999662b60ee8ed6a` builds on `3e98f97b0896b83ca55adf072c437a7eaaf53ba5` and preserves intervening changes. The report commit follows. Use the integration log command above for its own SHA.

- [Standalone HTML](../../../design/samples/2026-12-clean/adaptive-explore/Aivo-Adaptive-Explore.html) opens on Harmony. Echo is the next subject. The sample includes the original `apps/web/public/assets/aivo-logo-purple-sm.png` bytes and English alt text in a learner header separate from the reviewer controls. It shows the six product stages, including Reflect, as orientation. Practice is open unless structured practice is selected. The two independent check examples remain protected.
- [24-page PDF](../../../design/samples/2026-12-clean/adaptive-explore/Aivo-Adaptive-Design.pdf) includes 84 browser captures and the official logo on every page. Pages 1–4 cover the priority subjects. Pages 3–18 show all 64 activities on phones. Pages 19–20 show tablet comparisons. Pages 21–24 show practice, assessment, access, the expanded phone path, landscape tablet and desktop.
- Harmony offers a voluntary check-in, a reading corner, invitations and boundaries. A learner can clear or skip a choice. Switching away clears the check-in. Echo offers word contrasts, syllables, requests and questions by pointing or listening. No recording, diagnosis or assessment of speech occurs. The 15 audio examples are synthetic and have not received specialist pronunciation review.
- Four visual presentations cover 14 grades. Each subject has four independently selectable practice activities. The learner can use five access modes plus an unknown-profile fallback. One cause-and-effect illustration per route holds the objective without grading. All data is fictional. There is no automatic assignment, mastery inference or live Virtual Brain update.

| PDF | Tutor | Subject route | Four practice choices |
| --- | --- | --- | --- |
| 3 | Harmony | SEL · `sel` | Weather check-in, Sensory choices, Joining a group, Sharing boundaries |
| 4 | Echo | Speech · `speech_language` | Sound contrasts, Syllable beats, Making a request, Clarifying a plan |
| 5 | Nova | Math · `math` | Counting, Equal groups, Ratios, Linear models |
| 6 | Sage | Reading · `reading` | Rhyming, Compound words, Inference, Compare sources |
| 7 | Sage | Writing · `writing` | Sentence parts, Vivid verbs, Tone, Write for an audience |
| 8 | Spark | Science · `science` | Light direction, Angles, Proportions, Shadow scale |
| 9 | Chrono | History · `social_studies` | Everyday objects, Change over time, Layers of evidence, Source reliability |
| 10 | Atlas | Geography · `geography` | Land and water, Compass directions, Elevation, Route trade-offs |
| 11 | Pixel | Coding · `coding` | Movement sequences, Repeat loops, Conditional rules, Route optimization |
| 12 | Forge | STEM · `stem_engineering` | Direction of rotation, Gear ratios, Idler gears, Compound gear trains |
| 13 | Cadence | Music · `music` | Steady beat, Repeating motifs, Offbeats, Chord inversions |
| 14 | Muse | Creative arts · `creative_arts` | Shape and color, Repeating patterns, Mirror composition, Rotational symmetry |
| 15 | Vigor | PE · `pe_health` | Aim a pass, Ball travel, Pass patterns, Open space |
| 16 | Lingua | Languages · `world_languages` | Market words, Quantities, Polite requests, Changing plans |
| 17 | Compass | Life skills · `life_skills` | Packing for the weather, Planning time, Picnic budget, Saving for later |
| 18 | Compass | Executive function · `executive_function` | Focus space, Memory tools, Task order, Flexible planning |

### Verification and reruns

- [README](../../../design/samples/2026-12-clean/adaptive-explore/README.md) gives the phase, access and evidence rules and identifies the illustration and voice sources. [FORMATS](../../../design/samples/2026-12-clean/adaptive-explore/FORMATS.md) maps each of the seven files under [examples](../../../design/samples/2026-12-clean/adaptive-explore/examples) to its format and version. There are three scenes, two Studio tasks and two practice projections from fictional eight-step drafts. No live generator or full server projection was exercised.
- [CHECKLIST](../../../design/samples/2026-12-clean/adaptive-explore/CHECKLIST.md) records exact rerun commands, contrast pairs, keyboard and switch order, browser coverage and known limitations. Run the following commands inside the sample directory with the prerequisites listed there.

| Command | Evidence file | Final local result |
| --- | --- | --- |
| `python check.py` | [results.json](../../../design/samples/2026-12-clean/adaptive-explore/results.json) | 16 logo views checked against the original file and hash, 8,520 layouts, 3,136 post-interaction states, 18 path cases, 84 grade and mode mappings, 184 phone control measurements. Zero failures, page errors or external requests. |
| `python check-tutors.py` | [tutors.json](../../../design/samples/2026-12-clean/adaptive-explore/tutors.json) | 5,376 grade, skill and mode renders, 64 interactions, 64 switch paths, 64 teen hints, 16 unique cause tiles, 24 visible P0 phone support targets and 175 decoded clips. Zero failures. |
| `python check-policy.py` | [policy.json](../../../design/samples/2026-12-clean/adaptive-explore/policy.json) | 1,380 structured cases, 40 independent checks and 284 held cases. All nine footer targets visible in the three reference phone views. Zero failures. |
| `python contrast.py` | [contrast.json](../../../design/samples/2026-12-clean/adaptive-explore/contrast.json) | 2,556 configurations, 56 pairs, minimum 6.39:1, text at least 18 px. Zero failures. |
| `node check-contracts.mjs` | [contracts.json](../../../design/samples/2026-12-clean/adaptive-explore/contracts.json) | Seven projections matched the HTML, 299 invalid cases rejected, 280 generated checks passed, one novel scene and 14 additional rejection checks passed. Zero failures. |
| `node check-repository.mjs` | [repository.json](../../../design/samples/2026-12-clean/adaptive-explore/repository.json) | 14 tutors across 16 verified routes, six mode mappings, 672 planner configurations, seven fixtures, 24 scene configurations, two activity plans and 16 step schemas passed with local package builds. Zero failures. |
| `python review.py` | [PDF](../../../design/samples/2026-12-clean/adaptive-explore/Aivo-Adaptive-Design.pdf) | 24 pages rendered and visually inspected, 84 browser captures, 24 official header images. Zero failures. |

**Baseline for this update.** The prior design commit `8b0b2156` and report `0aff23d3` contained five subject views. The lead reproduced the original six passing checks. On that unchanged HTML the new header test failed for lack of the official learner logo, and the tutor test failed for lack of the 14-tutor roster. Separate negative checks rejected a text substitute and changed image bytes. The 834 px pointing layout initially obscured larger controls. Letting the new scenes grow with their content resolved it. All seven commands above passed in the final run.

**Original baseline.** All six commands failed against the absent sample on the untouched base. The earlier HTML passed the two original matrices. Against that same HTML the expanded test suite rejected the missing phone toggle and missing structured practice control. The original 34 px help target was a separate product-host finding. The reviewed sample measures at least 64 × 64 CSS px. The host still needs its own implementation and device checks.

**Requests for the lead.** Reproduce the seven commands and review [D11-R1](lead-status.md). The [coverage matrix](d11-coverage.md) still applies. The 672 planner checks verify slot shape in local packages. They provide no mobile or staging journey evidence. The 64 authored activities do not expand the seven projected examples into full renderer coverage. Keep D11-R2 through R11 in their assigned lanes. The English interface, with Spanish words for practice, needs localization and RTL review. Device testing, physical switches, native AAC, eye gaze, voice, partner input and real learner usability remain open. Adults confirm access and communication needs with the learner and their plan. Any proposed changes need human review. The Virtual Brain does not assign accommodations here. D3 stays open for licensed AAC symbols. D7 and Gate B remain prerequisites for new automatic assignment and eligibility. Keep the application work in CX3-1 after its foundations. Coordinate the product phone host with the input owner. Check that teaching help or prior exposure never becomes independent evidence. These static files should have no effect on CI triggers, staging, Mobile E2E, the reserve gate or production. No workflow, service, product, mobile or decision file changed in this follow-up.

## Web evidence

Local Chromium captures of the stage region using synthetic data. The first column of images exercises the unchanged input host with the committed CSS and assets. The second uses an isolated example of the proposed mount with the actual shared component and original help handlers. Neither is a deployed route. Only the guidance strip in the example has the measured 64 px controls and 18 px copy. The old scaled activity still makes the prompt and controls too small on phones.

| Viewport | Existing stage with updated artwork | Proposed mount below the stage |
| --- | --- | --- |
| 390 × 844 | [Current](cloud-coach-wave2/current-390.png) | [Proposed](cloud-coach-wave2/390.png) |
| 834 × 1112 | [Current](cloud-coach-wave2/current-834.png) | [Proposed](cloud-coach-wave2/834.png) |
| 1440 × 1080 | [Current](cloud-coach-wave2/current-1440.png) | [Proposed](cloud-coach-wave2/1440.png) |

The master outline `#736689` measures 4.98:1 on the cool page, 5.26:1 on white and 3.54:1 on dark. On white, violet measures 7.49:1, ink 14.97:1 and blue focus 8.11:1. These numbers describe the specified solid colors. They do not certify text over a changing scene.

The owner confirmed rights under D10. The [master construction notes](../../../design/samples/2026-12-clean/cloud-coach/README.md) document the machine-assisted manual path construction from Aivo's own earlier art. This pass reused the shapes without redrawing them. Sharp rasterized the presenting master to a 640 px transparent fallback. It decreased from 472,015 to 50,526 bytes. The twelve SVGs total 44,631 bytes. The separate protection review remains with counsel.

## Verification

Counts distinguish the focused local tests from full workspace checks. No test was weakened. The new web suite on the untouched sources failed collection because the component was missing. The generator test failed on the base because the generator did not exist.

| Local command or check | Base | Product |
| --- | --- | --- |
| Vitest in an isolated web workspace, nine existing suites | 113 passed, 0 failed | 113 passed, 0 failed |
| `vitest run src/components/primitives/CloudCoachStrip.test.tsx` | 1 collection failure, 0 executed | 18 passed, 0 failed |
| `vitest run src/cloud-coach-native.test.ts` in brand | 0 passed, 1 failed | 1 passed, 0 failed |
| Strict `tsc --noEmit` scoped to the new strip and test, brand test, native adapter | New files absent | Three focused checks passed |
| `node apps/web/scripts/choice-shell-overflow.mjs` on the original CSS fixtures | 3 fixtures × 6 widths passed | 3 fixtures × 6 widths passed, no overlap or overflow in the checked layout |
| Browser harness with unchanged stage and updated assets | New artwork absent | 30 passed, 0 failed |
| Browser harness with proposed strip mount | Component absent | 30 passed, 0 failed. All retained help focus. All 15 applicable reading poses passed |
| Generated component rendered by Jest with `PLAT=ios` and `PLAT=android` | Generator absent | 31 passed on each simulated platform, 0 failed |
| `pnpm --filter @aivo/brand test`, `pnpm --filter @aivo/design-tokens test`, scoped `pnpm --filter @aivo/web test`, `pnpm --filter @aivo/web typecheck`, `pnpm --filter @aivo/platform-admin test` | Five exits 1 before collection | Same five exits 1 before collection |
| From mobile, `npm run typecheck` and `npm test` | Missing tsc, exit 127. Test command found 0 tests | Same. No mobile suite pass claimed |

The partial workspace lacks `@aivo/admin-contracts` and the mobile install. These are limitations of this environment. The focused checks used isolated dependencies with the relevant source files. jsdom logged the same canvas context and React act warnings on both runs. Browser checks exercised the actual canvas. The web scope for the package command included StageScene.choice, LessonStateScreen, DomainSurfaceSlot and CloudCoachStrip. Additional focused suites covered ScaffoldCoach, TodayTasks, LearnerStageFrame, StageAudioControls, MissionCard and LearnerStageHost. The native adapter output compared byte for byte with the tested TSX. Native rendering used React Native 0.81.5 and react-native-svg 15.12.1.

Browser checks combined 320, 390, 834, 1112 and 1440 px widths with standard, teen, quiet, RTL, combined quiet/teen/RTL and forced colors. The last five used reduced motion. RTL used English copy. The current stage also requests the old subject badge. The first local run lacked that asset. Supplying its verified original bytes cleared all 30 missing-file findings. No live learner records or network services were used.

## Requests for the lead and the web input owner

1. Have Antigravity mount `CloudCoachStrip` below the scaled artwork in `apps/web/src/components/learner/stage/StageScene.tsx` and remove the duplicate floating guide and subject face. Use `subject={tutor.subject || tutor.shellName || tutor.shell}`, `message={state.coach}`, `size={REGISTER_PROFILES[reg.register].coachPx}`, the current quiet preference and the secondary register. Use the reading pose during playback, pointing while scaffolding, hint when help is active and listening during ordinary work. Only use well-done after a verified correct verdict. Keep one live message.
2. The strip takes optional `help={{ label: t("a11yHelp"), controls }}`. Keep the host's working-phase guard, translated labels, disabled conditions and original `help(rung)` calls. Surface a single initial hint with the other supported actions on demand. Preserve switch and keyboard paths. When migrating the PNG-specific assertion in `StageScene.choice.test.tsx`, verify the exact teen path, reserved 58 px width, absence of motion and unchanged content band. Preserve every existing behavioral assertion.
3. Reflow the phone prompt and response outside the scaled scene and recheck all action sizes at 390 × 844. Keep the learner's draft when changing orientation or opening help. The prior scaled surface and its 34 px help controls do not meet the learner target. No stage input file changed in this commit.
4. Run the full packages and capture native phone and tablet evidence in the assigned lanes. Check that packaging includes the master files used by the new comparison tests. The approved native renderer needs no new dependency. No workflow or backend change is requested.

## Prediction and remaining gaps

Existing lesson submission, answer withholding and stage input behavior should be unchanged. A missing asset, broken image, animated guide, wrong quiet or teen variant, duplicate help announcement or focus loss would contradict the expected result. A raw PNG URL in the existing stage is expected until the host migration. No change to device journeys is expected before the mobile edits. No product claim about adaptive placement, handwriting recognition or the Virtual Brain follows from this change.

## Antigravity handoff · CX2-4

The web lane supplies the 12 approved drawings and a native adapter generator. Antigravity owns all changes under `apps/mobile/`, including the component, screen imports, mobile tests and device evidence. The generator checks each web SVG against the master and prints a single offline React Native component. It uses the app’s existing `react-native-svg` and requires no Metro changes.

Once the mobile lane is ready, run the following at the repository root. The first command refuses to replace an existing file. Use the second to check parity on later runs.

```sh
(set -C && node packages/brand/scripts/cloud-coach-native.mjs > apps/mobile/src/components/CloudCoachArt.tsx)
node packages/brand/scripts/cloud-coach-native.mjs | cmp - apps/mobile/src/components/CloudCoachArt.tsx
```

Import `CloudCoachArt` from `@mobile/components/CloudCoachArt`. Preserve margins and alignment on the outer view, existing labels, test IDs, focus order and handlers. The illustration is decorative and ignores touches. Pass `quiet` from the current low-stimulation or calm setting and `teen` for the secondary register when available. Quiet takes precedence, and both use 80% of the reserved side. At 48 dp or smaller the icon wins. RTL mirrors the artwork once. Keep the old PNGs while other callers depend on them.

Seven screen files contain eight placements. The following source lines are relative to `apps/mobile/src/` at `4e0f3c24`.

| File and render line | Screen state | Pose | Size in dp |
| --- | --- | --- | ---: |
| `screens/Login.tsx:443` | Choose profile | wave | 110 |
| `screens/Onboarding.tsx:586` | Review | presenting | 110 |
| `screens/Onboarding.tsx:700` | Set PIN | adult | 86 |
| `screens/Homework.tsx:1074` | Retry page capture | listening | 70 |
| `screens/Tutors.tsx:282` | Registry unavailable | presenting | 76 |
| `features/activation-v2/screens/WelcomeScreen.tsx:96` | Adult setup | adult | 96 |
| `features/activation-v2/screens/PreviewScreen.tsx:78` | Preparing preview | presenting | 110 |
| `features/activation-v2/screens/HandoffScreens.tsx:78` | Learner greeting | wave | 120 |

The first four files also have PNG imports at lines 54, 60, 42 and 32 respectively. Remove those imports after replacing both onboarding renders and the three other placements. In the lesson host, use one guide. Show `reading` on playback, `listening` during recording, `pointing` for a walkthrough, `hint` for active support, `break` for pause and `adult` for adult help. Reserve `well-done` for a confirmed correct outcome. A pose must never start a capture, send an answer or imply that ungraded work was correct.

Run the mobile typecheck and test suite. Check the 24, 32 and 48 dp icons, quiet and teen settings, large text, RTL, offline rendering and reduced motion. Confirm that VoiceOver, TalkBack and switch scanning skip decorative artwork, existing controls retain their labels, and changing pose preserves focus and the learner’s draft. Include phone and tablet screenshots with fictional data, both tablet orientations, and the list of files changed in the mobile report. Return the evidence links to the lead for the shared report.

## Product file inventory

| Path | Change |
| --- | --- |
| `apps/web/src/app/(marketing)/aivo-pad/page.tsx` | Use pointing. |
| `apps/web/src/app/(marketing)/tutors/page.tsx` | Use wave. |
| `apps/web/src/app/onboarding/baseline-adaptive/AdaptiveBaselineRunner.tsx` | Use icon, quiet, wave, adult, listening, icon, quiet, break. |
| `apps/web/src/app/onboarding/baseline/LegacyBaselineClient.tsx` | Use quiet, quiet, well-done, presenting. |
| `apps/web/src/app/onboarding/brain-review/page.tsx` | Use icon. |
| `apps/web/src/app/onboarding/create-pin/page.tsx` | Use adult. |
| `apps/web/src/app/onboarding/learner/new/page.tsx` | Use wave. |
| `apps/web/src/app/onboarding/pin-gate/PinGate.tsx` | Use adult. |
| `apps/web/src/app/parent/learners/[learnerId]/team/page.tsx` | Use adult. |
| `apps/web/src/components/assessment/choice-shell/ChoiceShell.tsx` | Use icon. |
| `apps/web/src/components/auth/AuthShell.tsx` | Use wave. |
| `apps/web/src/components/learner/HomeworkHelperClient.tsx` | Use wave. |
| `apps/web/src/components/learner/LearnerNav.tsx` | Use icon. |
| `apps/web/src/components/learner/QuizzesClient.tsx` | Use icon. |
| `apps/web/src/components/learner/StagesClient.tsx` | Use presenting with the teen variant. |
| `apps/web/src/components/learner/TutorStageClient.tsx` | Use icon, icon, icon, icon. |
| `apps/web/src/components/learner/homework-capture/screens.tsx` | Use listening. |
| `apps/web/src/components/learner/lesson-shell/BreakOverlay.tsx` | Use break. |
| `apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx` | Use presenting with quiet and teen variants while loading. |
| `apps/web/src/components/learner/regulation/RegulationHub.tsx` | Use icon. |
| `apps/web/src/components/marketing/SolutionLayout.tsx` | Use presenting. |
| `apps/web/src/components/marketing/primitives/Editorial.tsx` | Use the square wave master, stop floating and keep the optional legacy prop. |
| `apps/web/src/components/parent/ParentEncouragement.tsx` | Use well-done. |
| `apps/web/src/components/parent/views/LearnersView.tsx` | Use icon. |
| `apps/web/src/components/parent/views/SettingsView.tsx` | Use icon. |
| `apps/web/src/components/states/EmptyState.tsx` | Use presenting. |
| `apps/web/public/assets/cloud-coach/adult.svg` | Approved master, 4468 bytes |
| `apps/web/public/assets/cloud-coach/break.svg` | Approved master, 3548 bytes |
| `apps/web/public/assets/cloud-coach/hint.svg` | Approved master, 4137 bytes |
| `apps/web/public/assets/cloud-coach/icon.svg` | Approved master, 1149 bytes |
| `apps/web/public/assets/cloud-coach/listening.svg` | Approved master, 4149 bytes |
| `apps/web/public/assets/cloud-coach/pointing.svg` | Approved master, 4151 bytes |
| `apps/web/public/assets/cloud-coach/presenting.svg` | Approved master, 4025 bytes |
| `apps/web/public/assets/cloud-coach/quiet.svg` | Approved master, 3177 bytes |
| `apps/web/public/assets/cloud-coach/reading.svg` | Approved master, 5007 bytes |
| `apps/web/public/assets/cloud-coach/teen.svg` | Approved master, 2965 bytes |
| `apps/web/public/assets/cloud-coach/wave.svg` | Approved master, 4001 bytes |
| `apps/web/public/assets/cloud-coach/well-done.svg` | Approved master, 3854 bytes |
| `apps/web/public/assets/cloud-coach.png` | Transparent compatibility fallback. |
| `apps/web/src/app/globals.css` | Static treatment, RTL, teen, quiet and stage fallback. |
| `apps/web/src/components/primitives/CloudCoachStrip.tsx` | Optional help group, labeled guidance and one live message. |
| `apps/web/src/components/primitives/CloudCoachStrip.module.css` | Flexible layout, target sizes, focus and forced colors. |
| `apps/web/src/components/primitives/CloudCoachStrip.test.tsx` | Master integrity, size limits, variants, focus and guidance tests. |
| `packages/brand/scripts/cloud-coach-native.mjs` | Emit an offline native adapter to standard output. |
| `packages/brand/src/cloud-coach-native.test.ts` | Verify reproducibility and equality with approved artwork. |
