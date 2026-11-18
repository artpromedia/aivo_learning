# teaching-program/v1 — integration and evidence ledger

Branch `claude/new-session-qaur63`. Base: `origin/main` @ `96894810` (one commit after the
handoff pin `7d4e9773`: a web-bff checkout change that doesn't touch lessons). Recorded
2026-11-09.

This ledger keeps four states separate: **designed**, **authored**, **qualified (offline gate)**
and **executed (real code paths)**. If a row isn't marked executed, it wasn't run.

## 1. What was reproduced (I1) — source trace, not the live deployment

The deployed host, build SHA, effective flags and the recorded learner's profile were **not
available** to this run. Nothing below says what production served. The source at the pin
does explain the recording, though:

| Recording observation (156.8 s) | Source cause at the pin |
|---|---|
| Target "Understand unit fractions", current activity "Comparing fractions" | `nova.comparing-fractions.v1` declares `graphSkillIds: ["ccss-math.3.NF.A.1"]` (3.NF.A.3 has no node in the planner graph), so objective-first selection binds it as **target** for a 3.NF.A.1 learner. |
| ~15–21 s: "which bar is 1/2" before Learn | Step `n3` is a scored `mcq` in the `ready` stage. |
| ~27–39 s: static bars + prose | Step `n4`, a teach card with no stepwise model. |
| 3/6 = 1/2 with no equivalence taught | Step `n7` (challenge tier). Equivalence is never taught. |
| ~105–156 s: speaking check shows the answer | `n9.micSeed` gives the rationale, and `n4`'s chunk already states it. The scorer already records speech as participation-only (0 mastery), but `n9` is still `isCheck: true`. |
| "You already know: Equal parts…" | `lesson.already` is authored with no evidence behind it. |

**Not changed in this run (curriculum work order, owner: content):** the comparing-fractions
copy itself (the file is marked "final design intent"). These items need a reviewed content
change: drop `isCheck` from `n9` or replace it with a fresh item, evidence-gate `already`,
and teach or remove `n7`.

## 2. What was built

| Layer | Change | State |
|---|---|---|
| `packages/lesson-shell/src/teaching/` | Versioned program contract (`teaching-program/v1`): target-bound objective, PRE_K-preserving level, register kept separate from level, node graph mapped onto the six existing stages and `TASK_PURPOSES`, ordered reasoning beats (pre/action/post/why/focus/facts), items with answer fingerprints | designed + authored |
| `teaching/area-fraction.ts` | Area part/whole semantic model and invariants: equal parts, label = count, uncut whole unlabeled, same-size wholes, an honest bars fallback | executed (unit) |
| `teaching/validate.ts` | Pedagogical gate. Program: phase order, beat action ↔ state, beat continuity, reteach uses a different representation, no answer on any picture, key ↔ picture, independent item fresh by fingerprint. Realization: narration ↔ facts, no answer leaks (notation and words), theme actually used, quiet, no unevidenced "you already know", I'm-new route, shape admitted by the construct | executed (unit, positive and negative) |
| `teaching/compile.ts` | Compiles to an ordinary `LessonTemplate` / `Lesson`. Adds a public `worked-model/v1` block, a server-held `misconceptionReteach`, legacy bars or a text-scene fallback, and public `lesson.teaching` provenance | executed |
| `teaching/personalization.ts` | Realization choice from the governed decision (closed reason vocabulary); compile cache keyed by program/realization/register/language/compiler/renderer only; `realizeTeachingTemplate` | executed |
| `teaching/evidence.ts` | `teachingPracticeFor` (guided phase ⇒ guided practice) and `classifyTeachingOutcome` (exposure / participation / guided / supported / independent) | executed |
| `teaching/programs/nova-unit-fractions.ts` | The Nova vertical slice, 3.NF.A.1. Five realizations: neutral bar (all registers), trains cargo panel (child, quiet), trains rail logistics (teen, quiet), oranges sectors, apple tart | authored + qualified offline. **Not reviewed by a subject expert or by learners.** |
| `reteach.ts` | Contingent misconception branch: a different model, then a **fresh** supported item. Runs once per skill; diagnosis `misconception` | executed (unit + real route) |
| `select.ts` + `AIVO_FEATURE_TEACHING_PROGRAMS` (per tenant via `district_settings.feature_overrides`, default **OFF**) | When on (and `AIVO_KILL_TEACHING_PROGRAMS` not active), a teaching program whose canonical target is the bound skill is chosen first. When off, selection is exactly the previous rotation | executed (both states) |
| learning-svc prepare / answer | The realization is recompiled at prepare from tutor-svc's decision and a safe `teachingRealization` receipt is stored in `quality_gate_result`. Guided-phase answers are classified as guided | executed (real route + Postgres) |
| tutor-svc `POST /api/internal/tutor/lesson-personalization` | Same `resolveInterestContext` engine. Stop/pause/avoid exclude a theme; a sensory caution returns `needsQuiet` instead of deleting the interest; age is handled by register downstream | executed (unit; route boots in the DB suite) |
| web `WorkedModelView` | SVG drawn from the semantic state (never a bitmap), Back / Next / Replay, captions in sync, Hear-this-step, hatch plus color, static equivalent as the accessible name, no animation | executed (jsdom with the real compiled lessons) |
| mobile `WorkedModelViewNative` (`apps/mobile/src/components/WorkedModelViewNative.tsx`, mounted in `apps/mobile/src/components/lessonShell.tsx`) | Native `react-native-svg` renderer for `worked-model/v1` in both `demonstration` (step counter, `ModelPictureNative` bars & sectors across `plain`/`cargo_panel`/`orange`/`apple` skins, polite live-region captions, narration, `why`, Back / Next / Replay) and `stimulus` modes, with `staticEquivalent` `accessibilityLabel`; falls back to `chunks` + bars/scene only when `teachingModel` is absent | authored + wired in native lesson shell (**physical device run pending**) |

## 3. Nova acceptance case (I3) — executed rows

Two kinds of evidence: unit = `packages/lesson-shell/tests/teaching-program.test.ts`;
route = `services/learning-svc/tests/teaching-program-prepare.integration.test.ts`
(real Fastify app, real Postgres, gate on).

| Requirement | Evidence | Result |
|---|---|---|
| Start goes into explanation and model without typing | Route: welcome → check-in → explain → model, all answered with Got it | pass |
| Whole → 4 equal → 1 shaded → 1/4, narration and captions in sync, manual step/replay | Unit + web jsdom (`WorkedModelView.test.tsx`); native `WorkedModelViewNative` wired in `lessonShell.tsx` | pass (web) / wired (native) |
| Nothing scored before Learn; I'm-new route has no penalty | Unit (ready = welcome + unscored check-in); route (picked "I'm new", 0 mastery) | pass |
| Guided one-of-three gives valid feedback and is guided practice | Route: `practice: "guided"`, masteryDelta 0 | pass |
| Unequal-parts miss → different model + fresh item | Route: `replacementSteps` = `~reteach-model` (`overlay_recut`) + `~reteach-followup`, keyless on the wire; ledger diagnosis `misconception`; first error kept (`attempts: 2`) | pass |
| Fresh, never-shown independent task gets a server-scored receipt | Route: `uf-show` (1/6) first try, masteryDelta 12, no `practice` tag | pass |
| Comparing appears only as a labelled next objective | Unit: no comparison item in the lesson; `nextUp` = "Comparing unit fractions" | pass |
| "You already know" only with evidence | Unit: empty without evidence; "Equal parts" only when evidenced | pass |
| Viewing / Got it / rehearsal / "I said it" give zero mastery | Unit + route | pass |
| Hinted or shown answers never earn independent credit | Unit: hint ⇒ supported (½ ladder credit); `answerExposed` ⇒ `creditBasis: "shown"` | pass |
| Exact resume restores program, variant and cursor | Route: `resumeSessionId` re-prepare keeps trains after the decision changed to oranges | pass |
| Large text, keyboard | Web: `largeText` sizing, native buttons | partial (no viewport/screenshot run) |
| Phone/tablet/desktop viewports, real browser screenshots | — | **not executed** |
| Ask-about-step preserves cursor / chat exposure reclassifies | Existing exposure ledger (BX07) untouched; not re-proven for this lesson | **not executed** |
| Native app root (`WorkedModelViewNative` on physical iOS/Android hardware) | Renderer built & wired in `apps/mobile/src/components/WorkedModelViewNative.tsx` + `lessonShell.tsx`; Maestro physical device run pending | **device run pending** |

## 4. Profile personalization (I7 / B7)

| Row | Evidence | Result |
|---|---|---|
| Trains vs oranges learners: same objective, items, keys and purposes; different explanation, model art/shape, narration, guided, reteach | Unit + route | pass |
| Concurrent and swapped request order, no cross-learner contamination | Unit (cache) + route (2×2 learners) | pass |
| Profile revision is provenance, not cache identity; a mutated copy can't poison the cache | Unit | pass |
| Missing preference / opt-out / unqualified interest (dinosaurs) / quarantined variant ⇒ neutral, with a reason | Unit | pass |
| Older learner keeps trains as age-respectful rail logistics; sound-sensitive child gets quiet trains | Unit + learning-svc + tutor-svc | pass |
| Engine unreachable or throws ⇒ qualified neutral, `decisionStatus: unavailable`, lesson still teaches | learning-svc unit | pass |
| No learner identity in the receipt or the wire provenance | Unit + route | pass |
| Withdrawn permission / changed revision invalidating **future** realizations | Decision is re-read on every fresh prepare. No durable job cache exists to invalidate | partial |
| Theme fatigue recorded at delivery | Not recorded for teaching lessons (the decision route records no delivery) | **gap** |

## 5. Domain matrix (I4 / I9) — honest status

| Domain | Teaching program | Status |
|---|---|---|
| Math (Nova) — unit fractions, grade 3 | `nova.unit-fractions` v1 | authored, gate-qualified, executed |
| Math — every other objective, PRE_K…12 | — | not started |
| Reading / writing (Sage), science (Spark), artifact/performance domains and the other 12 domains | — | **not started.** The contract's state model is area-fraction only (`model: "area_fraction"`). Phoneme/text-evidence, causal-science and artifact models are the next schema extension (B6) |

Nobody has signed off on any domain other than this one Nova objective.

## 6. Not done / owners

- **Live content qualification** (`lesson:eval:verify`) needs the sealed live scorecard artifact, which wasn't available here. Owner: content certification.
- **Subject-expert and representative-user review** of the five realizations. Owner: curriculum.
- **AI authoring of programs/realizations** (B3/B4): not wired. Programs are hand-authored, and nothing here calls a model.
- **Durable authoring/media jobs and outages (I5)**: not built. The only outage proven is "interest engine unavailable".
- **Mobile `worked-model/v1` physical device verification**: `WorkedModelViewNative` is implemented and wired into `apps/mobile/src/components/lessonShell.tsx` (`demonstration` and `stimulus` modes); signed physical iPad/Android execution remains with mobile QA.
- **Rollout**: `AIVO_FEATURE_TEACHING_PROGRAMS` is OFF in `infra/k8s/base/enterprise/feature-flags-configmap.yaml`. A tenant override (`district_settings.feature_overrides.teachingPrograms`) opens it per cohort, and `AIVO_KILL_TEACHING_PROGRAMS` disables it immediately.
- **k12 coverage**: `3.NF.A.1` now counts as complete on all four layers. Its lesson layer is this template, which is registered but gated.

## 7. Commands run (this environment)

| Command | Discovered / passed / failed / skipped |
|---|---|
| `packages/lesson-shell`: `npx vitest run` | 57 files · 670 / 670 / 0 / 0 (baseline before changes: 56 files · 619) |
| `packages/feature-flags`: `npx vitest run` | 138 / 138 / 0 / 0 |
| `services/learning-svc`: 59 prepare-path DB suites (`tsx --test`, local Postgres 16, gate off) | 300 / 300 / 0 / 0 (first run before the gate: 23 failures, all from fixtures assuming Nova's existing rotation) |
| `services/learning-svc`: `tests/teaching-program-prepare.integration.test.ts` (gate on) | 3 / 3 / 0 / 0 |
| `services/learning-svc`: `tests/teaching-personalization.test.ts` | 6 / 6 / 0 / 0 |
| `services/tutor-svc`: `tests/teaching-lesson-personalization.test.ts` + `p4-representation-generate` (DB) | 7 / 7 / 0 / 0 |
| `apps/web`: `vitest run src/components/learner/lesson-shell/ src/components/brain/ReteachLedgerPanel.test.tsx` | 64 files · 1161 / 1161 / 0 / 0 |
| typecheck: lesson-shell, learning-svc, tutor-svc, web (after building workspace deps) | clean |
| `pnpm lesson:eval:test` | 28 / 28 |
| `pnpm subject:coverage` / `pnpm adaptive:no-bypass` | pass / pass |
| `pnpm k12:coverage:check` | pass after regenerating the committed report |
| `node scripts/ci/db-certification.mjs check-manifest` | pass (new DB suite registered) |
| `pnpm --filter @aivo/api-client api:generate` | tutor-svc spec regenerated (new internal route only) |
| `pnpm lesson:eval:verify` | **not runnable**: needs the live scorecard artifact |
