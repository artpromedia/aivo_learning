# Wave 2 · Cloud Coach and exploratory lessons

13 December 2026 | Design lane | CX2-4 partial across platforms

## Integration record

- Started from `4e0f3c24f3b52e8e3179b0c1b4720dda9d996295` on `integration/platform-redteam-2026-12-13`.
- Product commit `2ef63b0686923c5ce5f01d990eabdce1542d66b5`, based on `4acc7f9d73cdc6ecf0d59075b93977dec077dd95`. The intervening change concerned the lead's reserve-fill diagnosis. The reporting commit follows the product commit. Resolve the report's own revision with `git log -1 --format=%H -- docs/agent-handoff/platform-redteam-2026-12-13/report-codex-wave2.md`.
- The lead opened Gate A for D1, D6 and D10. Gate B remains closed. All mobile wiring and the web input host belong to Antigravity. The original product work covers Cloud Coach. The adaptive practice follow-up below is design evidence only. CX2-1 through CX2-3 and handwritten work are separate items.
- The GitHub connector supplied pinned source files and performed an expected-head fast-forward. The workspace had a partial source tree. The 88 workflow definitions matched the reviewed blob hashes. The 21 push triggers were limited to main, release branches or version tags. No PR, workflow dispatch, staging or production action.

## What changed

**Web artwork is in the integration branch.** Twelve static, byte-identical masters now serve 39 direct placements in 26 web files. The shared guidance strip is available for the lesson host. The stage still uses the fallback path. Its CSS selects the approved SVG in supporting browsers. The old overlay and additional tutor badge remain until the host owner changes that surface.

**Mobile handoff is ready.** A deterministic generator provides the approved offline drawings to the mobile lane. No files under `apps/mobile` changed. Device captures and screen wiring are pending.

**The owner prefers exploration for practice, with structured plans honored and independent checks separate.** This clarification was received on 13 December 2026. The earlier statement applied the preference too broadly. The lead owns the formal D11 decision. Keep the problem visible and give the learner room to manipulate objects, compare alternatives and return to a previous idea. Use one short question with read-aloud, a large subject-specific workspace, a compact response or observation area and one Cloud Coach below the activity. Start with the smallest useful set of controls. A learner can work before asking for help. Avoid a persistent step counter, mandatory tour, extra confirmation for a reversible edit or a wall of locked help buttons. Retain the required submit, break, adult help, alternate input and accessibility paths. Only verified evidence can establish completion.

The [interactive review](../../../design/samples/2026-12-clean/adaptive-explore/README.md) lets a reviewer choose one skill independently for each subject. It uses fictional, local activities. Automatic placement, scoring and Virtual Brain writes remain outside that preview. Use an approved per-concept learning assignment for the challenge and the learner's presentation preferences for language, sensory load and input. An older learner working on a foundational concept should keep age-respectful presentation. Never display a placement reason, grade, diagnosis, score or answer key. Trying several possibilities, requesting a hint or moving slowly is insufficient evidence of a misconception. Keep exploration separate from an intentional answer.

| Subject | Learner can start anywhere | Examples of variation by skill |
| --- | --- | --- |
| Math | Tap explorers in any order, group and ungroup them | Counting, equal groups, ratios |
| Reading | Try a lantern to inspect a sound, word or clue | Rhyme, compound words, inference |
| Science | Move the sun or change the pole and inspect the shadow | Direction, sun angle, proportions |
| Writing | Revise a phrase and see its effect on a harbor scene | Sentence parts, vivid verbs, tone |
| Music | Change a beat and play or watch the pattern | Steady beat, repeating motifs, offbeats |

## Adaptive practice evidence, 13 December 2026

**Design evidence complete. Product rollout pending.** The review began at `6b14a94be05bea2c7308d539bd554b7dfff0c54b`. It incorporates the intervening branch changes through `9a351dd53b424f25b72a75c2e205a8ae062bb40c` without changing them. The design commit is `8b0b2156b9a66b39e314ee96098d73de05d77335`. The reporting commit follows it. Resolve its own SHA with the log command in the integration record above.

- [Standalone HTML](../../../design/samples/2026-12-clean/adaptive-explore/Aivo-Adaptive-Explore.html) and [eight-page PDF](../../../design/samples/2026-12-clean/adaptive-explore/Aivo-Adaptive-Design.pdf) show exploration, a plan preference for one cue at a time, and a separate independent check with reversible local confirmation. Page 6 shows three complete 390 × 844 layouts. Page 7 shows the expanded phone path and a 1440 px desktop view. Pages 1 to 3 show 834 × 1112 and 1112 × 834 tablets.
- [README](../../../design/samples/2026-12-clean/adaptive-explore/README.md) gives the phase, access and evidence rules and identifies the illustration and voice sources. [FORMATS](../../../design/samples/2026-12-clean/adaptive-explore/FORMATS.md) maps each of the seven files under [examples](../../../design/samples/2026-12-clean/adaptive-explore/examples) to its format and version. There are three scenes, two Studio tasks and two practice projections from fictional eight-step drafts. No live generator or full server projection was exercised.
- [CHECKLIST](../../../design/samples/2026-12-clean/adaptive-explore/CHECKLIST.md) records exact rerun commands, contrast pairs, keyboard and switch order, browser coverage and known limitations. Run the following commands inside the sample directory with the prerequisites listed there.

| Command | Evidence file | Final local result |
| --- | --- | --- |
| `python check.py` | [results.json](../../../design/samples/2026-12-clean/adaptive-explore/results.json) | 2,760 layouts, 3,136 post-interaction states, 18 path cases, 84 grade and mode mappings, 184 phone control measurements. Zero failures, page errors or external requests. |
| `python check-policy.py` | [policy.json](../../../design/samples/2026-12-clean/adaptive-explore/policy.json) | 420 structured cases, 40 independent checks and 92 held cases. All nine footer targets visible in the three reference phone views. Zero failures. |
| `python contrast.py` | [contrast.json](../../../design/samples/2026-12-clean/adaptive-explore/contrast.json) | 828 configurations, 36 pairs, minimum 6.39:1, text at least 18 px. Zero failures. |
| `node check-contracts.mjs` | [contracts.json](../../../design/samples/2026-12-clean/adaptive-explore/contracts.json) | Seven projections matched the HTML, 299 invalid cases rejected, 280 generated checks passed, one novel scene and 14 additional rejection checks passed. Zero failures. |
| `node check-repository.mjs` | [repository.json](../../../design/samples/2026-12-clean/adaptive-explore/repository.json) | Seven fixtures, 24 scene configurations, two activity plans and 16 step schemas passed with local package builds. Zero failures. |
| `python review.py` | [PDF](../../../design/samples/2026-12-clean/adaptive-explore/Aivo-Adaptive-Design.pdf) | Eight pages rendered, 15 embedded captures inspected. Zero failures. |

**Baseline.** All six commands failed against the absent sample on the untouched base. The earlier HTML passed the two original matrices. Against that same HTML the expanded test suite rejected the missing phone toggle and missing structured practice control. The original 34 px help target was a separate product-host finding. The reviewed sample measures at least 64 × 64 CSS px. The host still needs its own implementation and device checks.

**Requests for the lead.** Record the owner’s practice preference under D11. Adults confirm access and communication needs with the learner and their plan. Any proposed changes need human review. The Virtual Brain does not assign accommodations here. D3 stays open for licensed AAC symbols. D7 and Gate B remain prerequisites for new automatic assignment and eligibility. Keep the application work in CX3-1 after its foundations. Coordinate the product phone host with the input owner. Check that teaching help or prior exposure never becomes independent evidence. These static files should have no effect on CI triggers, staging, Mobile E2E, the reserve gate or production. No workflow, service, product, mobile or decision file changed in this follow-up.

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
