# D7 web handoff · 17 December 2026

Branch `codex/611-d7-web` is based on `origin/claude/611-switch-on` at `9a4b012b`, including the
lead's older-server fallback. All 31 planner tags have a web renderer. The client now offers both
D7 capabilities in a browser with a complete catalogue. The server still selects the session.
**Before enabling V2, verify generation and scoring on the server.** The client fixtures exercise
the actual web controls and their submitted answers. They cannot establish full server delivery.

| Commit | Change |
| --- | --- |
| `b88c4a62` | Template coverage, keyboard and switch controls, drafts and answer tests |
| `e5407779` | Six beats in both lesson layouts, first/then support and ten translations |
| `781ee268` | Paired declaration on web, with the native return and non-DOM guard unchanged |

The documentation commit contains this report. The API fallback, native code, Subjects, stage
routes, server, shared contracts, flags, overlays, workflows and baselines are unchanged here.

## What the learner sees

The shared `slotToV2Beat` gives the order and current beat. An inserted reteach uses its original
slot. Both layouts and first/then prompts use **Start, Watch, Together, My turn, Practice, Show**.
The prototype calls the extra step Practice. All six keys live under `learner.lesson.beats` in
ar, de, en, es, fr, hi, ja, ko, pt and zh. No locale was left with an English placeholder. A V1
lesson keeps its phases, stage labels and step count even on a capable browser. Muse's unscored
s7 shows the saved response without points, mastery or a verified-score badge.

## Template coverage

`src/lib/lesson-shell/v2Renderers.ts` checks the shared catalogue. The tests enumerate the 11
retained V1 tags and the 15 new and five revised planner-enabled tags from the package. They
exclude the nine disabled tags and remove each supported entry in turn to check the guard.
`V2Catalogue.test.tsx` separately submits every carrier through `GeneratedActivityWorkspace`.
The Studio column describes the corresponding controls in `GeneratedStudioWorkspace` when the
server supplies that action and the activity reference.

| Template | Generated work | Studio |
| --- | --- | --- |
| `choose-answer@1` | Single choice | Mark |
| `work-it-together@1` | Guided choice | Mark |
| `find-the-evidence@1` | Sentence choice | Mark |
| `predict-first@1` | Unscored prediction | Mark |
| `read-the-results@1` | Result choice | Mark |
| `look-back@1` | Unscored reflection | Mark |
| `sort-into-groups@1` | Per-item group | GroupedBoard |
| `build-the-model@1` | Per-item placement | GroupedBoard |
| `put-in-order@1` | Ordered items | Order |
| `draw-to-show@1` | Unscored description | Sketch and caption |
| `explain-your-thinking@1` | Unscored frame or AAC | Compose |
| `split-into-parts@1` | V2Placement cut boundaries | V2Placement board or V2Model numeric cuts |
| `share-out@1` | V2Placement bins and counts | V2Placement board |
| `place-on-a-line@1` | V2Placement labelled ticks | V2Placement board or V2Model numeric scale |
| `highlight-in-passage@1` | V2Placement phrase targets | V2Passage ranges for mark, V2Placement for board |
| `act-in-scene@1` | Unscored reflection | Mark |
| `run-the-steps@1` | V2Sequence step and replay | V2Sequence order |
| `fix-the-bug@1` | V2Placement command replacement and trace | V2Placement board |
| `echo-the-rhythm@1` | V2Sequence timed visual replay | V2Sequence order |
| `find-on-map@1` | V2Placement named locations | V2Placement named zones or coordinate grid |
| `plan-a-route@1` | V2Sequence route order | V2Sequence order |
| `test-and-improve@1` | V2Placement before and after trials | V2Placement board |
| `listen-and-say@1` | Unscored frame or AAC | Compose |
| `move-along@1` | Unscored reflection | Mark |
| `make-and-describe@1` | Unscored description, including Muse s7 | Sketch and caption |
| `teach-it-back@1` | Unscored frame or AAC | Compose |
| `sort-into-groups@2` | Per-item group | GroupedBoard |
| `put-in-order@2` | Ordered items | Order |
| `predict-first@2` | Unscored prediction | Mark |
| `read-the-results@2` | Result choice | Mark |
| `look-back@2` | Unscored reflection | Mark |

The new controls use the existing switch registration, named buttons, visible focus and live status.
Work keeps the served item, source and target indices or Studio IDs. The existing draft revision
and submission paths carry the answer. The browser never infers the correct answer or a score.

## Follow-up for the lead

1. **Project the session version.** The stored pin is absent from the current client lesson.
   The web reader respects an explicit lesson version first, then a projected Studio task contract,
   then a V2-only enabled activity tag when there is no Studio task. A V2 session with only V1 tags
   and no Studio task is indistinguishable from V1 and keeps V1 chrome. The per-step generated
   activity envelope can still say v1. Please expose the existing pin on prepare and resume.
2. **Check realization before rollout.** `planLessonActivitiesV2` starts from the V1 plan, substitutes
   from five manipulation tags to cap selections and uses `make-and-describe@1` for Muse s7.
   In `services/ai-svc/src/ai_svc/services/lesson_shell_activities.py`, V2 plan validation recognizes
   tags that the example and prompt builders still look up in the V1 `TEMPLATES` map. In
   `packages/lesson-shell/src/generated-activity.ts`, `getActivityTemplate` checks the V1 list and
   `STUDIO_ACTION_BY_TEMPLATE` has only the original IDs. Verify new tags survive realization,
   validation and projection with an activity reference, labelled options, starter and binding.
   In particular, reconcile Muse's reflect slot with the drawing template's unscored binding.
3. **Check scoring with stored keys.** In `packages/lesson-shell/src/work-evidence.ts`,
   `approvedActivityScorer` uses that V1 lookup. `studioKeyedResponse` accepts board placements for
   the existing grouped templates only. `services/learning-svc/src/services/work-evidence.ts`
   can return `scorer_unavailable` for a keyed activity. Verify new placements, numeric values,
   phrase spans and sequences against server-held keys. Keep Muse s7 at zero mastery change.

| Interaction | Data the richer prototype needs |
| --- | --- |
| Line, cuts and sharing | Supply ordered tick, cut and bin labels or per-marker numeric bounds and step. Physical fraction geometry, whole size and equal-part rules cannot be recovered from zone names. |
| Passage | Supply ordered phrase IDs or labelled targets. A scene places each marker on one phrase. Mark stores a flat set of IDs, so adjacent ranges merge into one undo group after resume. |
| Map and route | Supply dimensions, landmarks, positions, start, goal, obstacles and movement rules for spatial routing. Today's route is an order response. Map cells use the supplied board size. |
| Run and fix | Supply executable step semantics and state for simulation. The web control replays the chosen order or steps through supplied replacement commands. |
| Rhythm | Supply the reference audio, beat lengths and tempo for a timed comparison. Each repeated beat needs its own ID. Current replay is visual and ordered. |
| Test and improve | Supply loads, capacities, units, readings and a test rule to show measured outcomes. Two local layout snapshots support comparison. Only the final placements persist. |
| Prediction and results | Send the pictured zones, object, readings and units as learner-safe content. Selection responses alone describe no experiment. |
| Act, move, listen, teach and make | Use the catalogue's reflection, composition and drawing alternatives. Observation, recording and authored media need explicit server support and existing permissions. |

## Local verification

Node 22.22.1 and pnpm 10.26.1. Installed offline from the frozen lockfile with scripts disabled.
The package build completed 62/62 tasks with 37 cache hits. No existing assertion was replaced,
loosened or disabled.

### Requested checks

| Command | Result |
| --- | --- |
| `pnpm exec tsc --noEmit -p .` in apps/web | Two passes with 0 errors each, including all final changes |
| `pnpm exec vitest run src/components/learner src/lib/lesson-shell src/i18n src/lib/api/__tests__/d7-experience-capability-fallback.test.ts --minWorkers=1 --maxWorkers=2` in apps/web | 4,607 passed in 289 files, 0 failed in 699.98 s. Includes 6 API fallback tests. |
| `node scripts/i18n-audit.mjs` | 0 findings, 0 missing, empty, English-identical or seeded. The generated count-only matrix diff was left out of the branch. |
| `node scripts/check-language-surface-copy.mjs` | 0 findings and 0 failures across 33 tracked folders, 973 recorded strings |
| `node scripts/ci/check-design-ratchets.mjs` | First run had 1 failure from missing generated brand tokens, 269 of 476 recorded colours. Rebuilt 1 package with `pnpm --filter ./packages/brand run build`. Rerun passed with 1,041 focus utilities in 57 folders and 4,408 raw colours in 70 folders. No ledger edits. |

The full suite logged jsdom canvas warnings and React list-key warnings in existing surfaces.

### Focused runs

Each entry lists successive Vitest runs as **passed / failed**. Counts overlap between runs.
Files are under `apps/web/src`. These tests use local fixtures with keyed IDs, saved revisions,
accessible names, keyboard interaction and switch activation.

| Suite | Runs and reason for repeat |
| --- | --- |
| clientCapabilities + v2Renderers | 7/1 plus 1 uncollected suite before the renderer module existed |
| v2Renderers | 1/32 with only V1 registered, then 33/0 |
| V2Placement | 0/24, 0/26 with additional cases, 26/0, then 26/1 for narrow-screen focus |
| V2Model | 1/8, 0/9 with stricter bounds, 9/0, 9/1 for a decimal scale crossing zero, 10/0, 10/1 for focus, 11/0 |
| V2Passage | 0/5, 5/0 |
| V2Sequence | 0/13, 13/0, 13/2 for pending edits and focus, 15/0 |
| V2Catalogue | 21/10 using the base workspace via a temporary local loader, then 37/0 including the six older-server fallback cases |
| V2Placement + V2Model + V2Catalogue | 69/0 after the focus fixes |
| d7-beats | 0/30 with an incomplete choice fixture, 2/30 after correcting it and adding coverage, then 32/0 |
| server-enum-keys | 91/2 for dynamic message lookups. Changed the new code to use static beat keys and retained the existing stage lookup. |
| d7-beats + server-enum-keys + b67-regulation-supports + LessonShellStageGaps + LessonHeader | 140/0 |
| clientCapabilities + v2Renderers + older-server fallback | 47/0 with both web keys on |
| API capability and lesson-shell suites | 76/0 in 8 files, including legacy prepare, refusals and recovery |

ESLint passed the beats files twice (5 each), model three times (2 each), passage twice (2 each)
and sequences twice (2 each). The combined run on all 21 changed TypeScript files had 0 errors
and 2 existing hook dependency warnings in the draft effects of the two generated workspaces.
Isolated model compilation first lacked the Next CSS declaration (1 error) and then passed both
files with Next globals. Two pure CSS module compilation checks passed, one file each.

### Browser and accessibility checks

- Seven scratch server-rendered fixture runs passed 12, 28, 8, 12, 4, 8 and 28 cases respectively.
  Two harness launches were retried for an empty style argument and an empty fixture directory.
  Initial Chromium checks of 48, 112 and 32 layouts found 4, 4 and 22 obscured focus positions.
  The model and placement controls now reveal the full focus ring.
- Final English and Arabic fixtures passed all 112 layouts at widths 390, 834, 1112 and 1440 px.
  All 856 controls were at least 72 × 72 px. All 664 enabled buttons showed keyboard focus,
  including 472 new widget buttons with a 3 px ring. The real stage frame and header passed
  36 layouts without clipped labels or overlap.
- Across 25 widths from 320 to 464 px, 1,000 numeric and 4,200 placement focus positions passed.
  The seven-zone placement check covered eight fixtures and 84 Tab stops at 390 px. The static
  placement buttons were enabled to model the state after picking a piece.
- The 28 mobile axe scans recorded 458 rule passes and 0 violations. Arabic beat contrast was
  inconclusive in 14 scans. Computed ratios in a representative Arabic fixture were 6.55:1 and
  14.18:1 for the current beat. Four mobile frame scans had no violations or incomplete checks.

These browser checks used static markup and local CSS. No hydrated end-to-end session, live account,
physical switch, screen-reader device, native suite, server suite or deployment was exercised.
No pull request, Actions, staging or production activity.
