# Seven learner-facing activity examples

Each JSON file contains one fictional activity as it reaches the display adapter. The HTML embeds identical data so it works offline. The two lesson drafts in the repository test each have eight steps. Only one practice activity per draft reaches this preview.

| Example | Source and step kind | What the component renders |
| --- | --- | --- |
| [p0 · Shell collection](examples/p0-shells.json) | SceneSpec v1 projected to `ClientSceneSpec`, `manipulate` with variant `bin` | Select shells, then try a numeric `choice`. |
| [p1 · Weather clues](examples/p1-weather.json) | `mcq`, `choose-answer` v1, projected `aivo.studio-task.v2` | Mark observations and select an inference. |
| [p2 · Plant growth](examples/p2-plants.json) | SceneSpec v1 projected to `ClientSceneSpec`, `manipulate` with variant `bin` | Compare heights and try a numeric `choice`. |
| [p3 · Wind and verbs](examples/p3-wind.json) | `mcq`, `choose-answer` v1, projected `aivo.studio-task.v2` | Mark clues and try a verb in the sentence. |
| [p4 · Build a band](examples/p4-band.json) | SceneSpec v1 projected to `ClientSceneSpec`, `manipulate` with variant `bin` | Place or remove instruments, using `placement`. |
| [p5 · A letter by sea](examples/p5-letter.json) | `s5`, `practice`, `order`, `generated-activity/v1`, `put-in-order` v1 | `order` action. Select two events to exchange their positions. |
| [p6 · Shadows on the trail](examples/p6-shadows.json) | `s5`, `practice`, `speak`, `generated-activity/v1`, `explain-your-thinking` v1 | `compose` action. Use the typed path with optional sentence starters. No microphone access. |

## How the subject designs relate to generated lessons

The [subject table](README.md) lists four authored interactions per route. The HTML routes these by a local skill choice, not by inferring the lesson goal from the tutor. The 64 designs are separate from these seven projected examples. No new template, grading rule or serving contract is introduced.

The [repository test](check-repository.mjs) compares every sample route with `ALL_16_SUBJECT_CHECK_ROUTING` and the six UI modes with `domainLevelForMode`. It then calls the existing planner for each route, grade and planner access class. All 672 configurations retained the target and grade band, two practice slots and one distinct independent check. The inputs use fictional subject names as objective text. The planner consumes the tutor slug and objective, not a canonical subject parameter. This verifies plan shape only. It does not exercise 672 deployed journeys or certify the availability of a renderer.

The planner accepts `PK` for Pre-K. The reviewer uses `PRE_K`. The planner bands are K–5, 6–8 and 9–12. The preview uses four presentation bands and six UI settings, including an unknown profile. Planner classes are `standard`, `reduced_choices` and `aac_first`. No implicit one-to-one conversion is assumed.

For SEL, a skipped check-in or a private preference cannot become evidence of mastery. For Speech, playing a model or pointing to text provides no evidence of vocal production. If a generated lesson requires a different modality or a specific assessment, the host must use its approved equivalent or preserve the draft and request support. A different objective must never be substituted. See the lead’s [D11 coverage matrix](../../../../docs/agent-handoff/platform-redteam-2026-12-13/d11-coverage.md) for the remaining renderer work.

## Where each format applies

- **Scenes.** The schema names the source format SceneSpec v1. The client payload has no version field. This sample supports one bin, two to four text items and either placement or two to three numeric choices between 0 and 99. It excludes reduced choice sets. A host must preserve approved accommodations and route unsupported inputs to an appropriate renderer.
- **Studio.** The schema uses `contract = aivo.studio-task.v2` and `version = 1`. The latter refers to the activity template. Both standalone `mark` examples were derived from synthetic `s7` slots at stage `show` with role `independent_check`. Each JSON carries only the Studio task. The task alone cannot determine phase, coaching permission or independent credit. Its `evidence` value of `review` sets a ceiling. In a real lesson, read the authoritative step and support policy before offering coaching or accepting work.
- **Generated activities.** Each practice step includes its `aivo.studio-task.v2` and `learner-work/v1` starter. The reading example uses a placement operation and a keyed response contract. The science example uses two typed frames and an unscored response contract. Each refers to a separate fresh `s7` check. Its transfer prompt and identifier stay out of the practice display. The presence of a voice, AAC, switch or partner mode in a contract does not establish that its end-to-end input path is implemented.
- **Scope.** A different prompt, set of labels and options can reuse one supported renderer. Other actions and versions require separate validation. An adapter can check a projection's shape but cannot establish that its source is trusted or its content is appropriate. Keep generation, approval, support accounting, scoring and learner records outside the prototype.

## Reproduce from this folder

Use a recent Node release with `structuredClone`. The standalone check requires only built-in modules. It reads the two adapter blocks in the checked-in HTML as code, compares their projections with all seven JSON files, exercises invalid inputs and tries a previously unseen scene.

```sh
node check-contracts.mjs
```

For the repository check, use the existing workspace installation and package builds. From the repository root the handoff build is `pnpm turbo build --filter="./packages/*"`. Then run this command from the sample folder.

```sh
node check-repository.mjs
```

The repository check finds the root four directories above the sample. For a separate checkout, set `AIVO_REPO_ROOT` to its root. The test uses existing compiled modules from `packages/content-pack`, `packages/stage-engine` and `packages/lesson-shell`. Both scripts exit nonzero on failure and print counts only on success.

- `validateSceneSpec` and `projectSceneForClient` reproduce three client scenes. The test enumerates eight selection combinations per scene through the real Stage reducer, checks snapshots, then removes the selections.
- `deriveStepActivity`, `deriveStudioTasks`, `studioTaskProblems` and `learnerStudioTask` rebuild the two mark tasks. Rotating the keyed choice in the test must leave the projected material unchanged.
- `planLessonActivities`, `realizeGeneratedLesson`, `stepSchema.parse` and `checkGeneratedActivities` validate two locally authored activity plans. The test selects permitted top-level fields explicitly and applies `projectActivityForClient` and `learnerStudioTask`. It does not invoke the complete server-side `projectStepForClient` path or run a live generator.

The repository test contains synthetic authoring inputs. Keep that script in the test context. Distribute only the standalone HTML for learner-facing design review.
