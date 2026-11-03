# Band model: five vocabularies, one mapping (P0 proposal)

Owner decisions applied: **register follows the learner's age band; content follows instructional level** (decision 2). **Pre-K to 5 has two densities**: Pre-K to 2 (pre-readers: audio first, picture choices, fewer items, larger targets) and 3 to 5 (readers) (decision 3).

## 1. The five vocabularies today
| # | Vocabulary | Values | Defined at | Used for |
|---|---|---|---|---|
| 1 | Stage / SceneSpec band | `k5`, `6-8`, `9-12` | `packages/content-pack/src/scene-spec.ts:54` | Scene content band **and** (today) Stage register and motion |
| 2 | Learner presentation age band | `prek2`, `g35`, `g68`, `g912` | `packages/learner-ui/src/presentation/safeUnknown.ts:62` | Lesson-shell chrome presentation |
| 3 | Capability catalogue grade band | `K-2`, `3-5`, `6-8`, `9-12` | `packages/content-pack/src/domain-capabilities.ts:60` | Product/capability metadata (every entry claims all four) |
| 4 | Scratch-pad age tier | `K_2`, `3_5`, `6_8`, `9_12` | `packages/scratch-pad/src/coverage-matrix.ts:26`, mapper `packages/scratch-pad/src/grade-band.ts:10` | Scratch-pad template availability |
| 5 | Skill-graph grade | `PRE_K`, `K`, `1`..`12`, `ADULT` | `packages/skill-graphs/src/types.ts:69` | Skill placement / instructional level |

## 2. How they map (canonical table)
| Skill-graph grade (5) | Age band (2) — **register/density** | Catalogue (3) | Scratch pad (4) | SceneSpec content band (1) |
|---|---|---|---|---|
| `PRE_K`, `K`, `1`, `2` | `prek2` — Pre-K to 2 density (pre-reader) | `K-2` | `K_2` | `k5` |
| `3`, `4`, `5` | `g35` — 3 to 5 density (reader) | `3-5` | `3_5` | `k5` |
| `6`, `7`, `8` | `g68` | `6-8` | `6_8` | `6-8` |
| `9`..`12` | `g912` | `9-12` | `9_12` | `9-12` |
| `ADULT` (18-21 transition) | `g912` (to confirm with owner: adult register) | — | `9_12` | `9-12` |

Gaps in today's mappers:
- SceneSpec `k5` collapses the two Pre-K to 5 densities; it cannot express decision 3.
- `learnerAgeBandFromGradeBand` (`safeUnknown.ts:357`) maps only catalogue strings and returns `null` otherwise; callers default differently (native `TutorStage.tsx:308` uses `resolution.ageBand ?? "g35"`).
- `gradeBandToAgeTier` (`grade-band.ts:10`) maps skill-graph grades and falls back to `3_5` for unknown input.
- No mapper exists from age band → Stage register; Stage reads `scene.band` directly.

## 3. Where each decision happens today
| Decision | Web | Native |
|---|---|---|
| Stage register / motion | `apps/web/src/components/learner/stage/StageScene.tsx:232` `resolveMotionFlags({ …, band: scene.band })`; `:1005` coach width `scene.band === "9-12" ? 58 : 96` | `apps/mobile/src/components/stage/StageSceneNative.tsx:594` `scene.band !== "9-12"` gates bob |
| Motion budget rules | `packages/stage-engine/src/motion.ts:22` (`band: SceneBand`), quiet 9-12 register | same module |
| Band activity (flagship) chosen | `apps/web/src/components/learner/stage/band/index.tsx` by `scene.bandActivity.kind` | `apps/mobile/src/components/stage/band/BandActivityNative.tsx:62` |
| Lesson-shell chrome presentation | `LessonShellClient.tsx:365` `lessonShellPresentation(mode, presentationHandle.ageBand, …)` via `apps/web/src/hooks/useLearnerPresentation.ts` — **age-based already** | `apps/mobile/src/screens/TutorStage.tsx:306-310` — age-based, default `g35` |
| Domain-task surfaces | none: `apps/web/src/components/learner/lesson-shell/domain/*.tsx` take no band | none: `apps/mobile/src/components/lessonShellDomain*.tsx` |
| Scratch-pad template availability | `packages/scratch-pad/src/grade-band.ts:10`, `activity-request.ts` | same package |
| Content / skill level | skill-graph `gradeBand` per skill; SceneSpec `band` per scene | same |

Result: inside one lesson the shell chrome can be in the learner's age register while the Stage scene in the middle of it is in the content band's register.

## 4. Target architecture (P1 A)
One zero-dependency module importable by web and React Native — proposed `packages/learner-ui/src/presentation/band.ts` (the existing zero-dependency presentation module; confirm at Gate A):
```ts
export type AgeBand = "prek2" | "g35" | "g68" | "g912";          // register + density
export type ContentBand = "k5" | "6-8" | "9-12";                  // SceneSpec content band (unchanged)
export function ageBandFromGrade(grade: SkillGrade | number | null): AgeBand | null;
export function ageBandFromCatalogue(band: "K-2" | "3-5" | "6-8" | "9-12"): AgeBand;
export function contentBandFromGrade(grade: SkillGrade): ContentBand;
export function scratchPadTier(age: AgeBand): "K_2" | "3_5" | "6_8" | "9_12";
export function resolveRegister(input: { learnerAge: AgeBand | null; contentBand: ContentBand }): {
  register: AgeBand;   // from learner age; falls back to a content-derived band only when age is unknown, and says so
  content: ContentBand; // always the scene/skill band
};
```
Rules:
1. Register (type scale, target size, density, motion and celebration budget, coach size) = learner age band. Unknown age → one documented fallback, logged, not a silent `g35`.
2. Content = instructional level (`scene.band`, skill grade). `scene.band` stays as is and stops driving register.
3. `resolveMotionFlags` takes the register, not `SceneBand`.
4. All existing mappers (`learnerAgeBandFromGradeBand`, `gradeBandToAgeTier`, native `?? "g35"`) become thin re-exports or are deleted; P1 acceptance "no other band-mapping logic remains in learner code" is checked by a grep in `check-design-system.mjs`.
5. Register tokens per age band in `packages/design-tokens/tokens.json` (additive), matching `docs/stage-implementation/GROUNDRULES.md` (K-5 concrete ≥64px targets, full celebration; 6-8 structured; 9-12 studio, 58px coach, no bob, ≤10 particles), with Pre-K to 2 and 3 to 5 split per decision 3.
6. Functioning level (`packages/level-transforms`) is orthogonal: register × level = 4 × 5 render variants per pattern.

Outside the handed-over P1 paths: `packages/stage-engine/src/motion.ts` (register input), `apps/web/src/hooks/useLearnerPresentation.ts`, `apps/mobile/src/screens/TutorStage.tsx`, `packages/scratch-pad/src/grade-band.ts`. See `findings.md` §Ownership.
