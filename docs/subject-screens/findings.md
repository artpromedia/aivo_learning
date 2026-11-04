# P0 findings: starting findings confirmed / corrected

## Revisions
- Audited tree: `4734b0db8dc5f615755f9ef226673633cbb7a6c4` + `combined-lead.patch` (uncommitted; approved R1-R7 redesign incl. emoji→Lucide pass). Line numbers below refer to this tree unless marked "base".
- Current `origin/main`: `7714c218ac1997ae3329110adec2d7ef5bac8e32`.
- `git log --oneline 4734b0db8..origin/main -- apps/web/src/components/learner/stage apps/web/src/components/learner/lesson-shell apps/mobile/src/components/stage packages/content-pack packages/lesson-shell packages/learner-ui packages/scratch-pad packages/skill-graphs packages/level-transforms` → **no commits**. The two commits on main since the base (`7714c218a`, `0522d205f`) touch auth cooldown and an e2e calendar test only. **No finding changes.**

## Verdicts
| # | Finding | Verdict |
|---|---|---|
| 1 | 42 cells, 6 flagships, 25 mocks, rest = all-tutor scenes | **Confirmed**, with a precision note |
| 2 | 34 K-5 scenes (no Pre-K, K-2 grades), 12 band scenes; 6-8 only Nova/Sage (+Forge angle); 9-12 only Nova | **Confirmed**, with a count note |
| 3 | Function grapher linear only vs "linear and quadratic" | **Confirmed** |
| 4 | Native band dispatcher returns nothing for evidence highlighter | **Confirmed**, plus a related gap |
| 5 | 26 domain-task surfaces band-blind; ~114 px font sizes, ~146 raw palette classes | **Confirmed in substance; counts corrected** |
| 6 | `StageScene.tsx` register from `scene.band` | **Confirmed** (also native) |
| 7 | Five band vocabularies | **Confirmed** |
| 8 | 434 skills; math 3/grade 3-8; science 2 | **Confirmed** |
| 9 | No learner surface for stats, probability, trig, proof, chemistry, physics, earth/space | **Confirmed** |

### 1. Curriculum design file — confirmed
- `design_handoff_learner_stage/designs/AivoStageCurriculum.dc.html` `MTX()` defines 14 tutor rows × 3 cells (K-5, 6-8, 9-12) = 42 cells; e.g. Nova 9-12 cell `{tags:'Linear & quadratic functions', plays:[play('funcgraph')]}` at line 599.
- Six playable flagships sit in four cells: Nova K-5 (`fracline`, `angle`), Nova 6-8 (`balance`, `coordplot`), Nova 9-12 (`funcgraph`), Sage 6-8 (`evidence`). Kinds match `sceneBandActivitySchema` (`packages/content-pack/src/scene-spec.ts:301`).
- `SPECMAP()` maps 25 cells to single-loop mock specs (13 tutors × {6-8, 9-12} minus Sage 6-8, which has the flagship); same 25 in `docs/stage-implementation/BAND-INTERFACES-BACKLOG.md`.
- The other 13 K-5 cells point to the AllTutors map (line 39, "31 K–5 scenes live in the tutor map"); `AivoStageAllTutors.dc.html` has 31 scene titles, matching `packages/content-pack/src/scenes/all-tutors.ts` (31 `sceneId`s, lines 29-608).
- Precision note: the matrix cell *tags* do not always describe the flagship that plays in them (Nova K-5 cell says "Ten-frames · Number lines" but plays fraction line + angle tool, both grade 3-4 content; Sage 6-8 says "Summary builder" but plays the evidence highlighter).

### 2. Built scenes — confirmed, count note
- `packages/content-pack/src/scenes/index.ts` builds `SEED_SCENES` = **48**: 2 fixtures (`fixtures.ts`, `add-within-5-space-01/02`), 31 AllTutors, 12 band (`band.ts`), 3 Phase-5 workbench scenes (`phase5-workbenches-b.ts`: `cadence-eight-count-echo` line 39, `lingua-cat-drinks-milk` 61, `muse-morning-picture` 96).
- 31 + 3 = **34 authored K-5 scenes** (owner's number; fixtures excluded). Every one with a grade label names K, Grade 1 or Grade 2; **no Pre-K scene**.
- 12 band scenes (`band.ts`): K-5 `band-fracline` (12), `band-angle` (25); 6-8 Nova `band-balance` (38), `band-coordplot` (52), `band-fracline-eighths` (102), `band-balance-design` (126), `band-coordplot-area` (138); 6-8 Sage `band-evidence` (65), `band-evidence-octopus` (150); 6-8 Forge `band-angle-60` (114, `kind: "angle"`, the borrowed math tool); 9-12 Nova `band-funcgraph` (86), `band-funcgraph-origin` (171).
- Note: the two K-5 band scenes target grades 3-4, so grades 3-5 have exactly two built Stage interfaces, both math.

### 3. Function grapher linear only — confirmed
- `apps/web/src/components/learner/stage/band/FunctionGrapher.tsx:5-6` ("slope/intercept steppers redraw y = mx + b live"), state `m`/`b` (line 39), submits `{ values: { m, b } }` (line 67), draws one straight `<line>` (line 113).
- Schema `funcgraph` requires exactly two points (`scene-spec.ts:301` union; `points: z.array(…).length(2)`), so the contract itself is linear.
- Seed title "Algebra I — linear functions" (`band.ts:86`). Design says "Linear & quadratic functions" (`AivoStageCurriculum.dc.html:599`).
- Also: `FunctionGrapher.tsx:113` still uses a raw hex stroke (`#FDE68A`).

### 4. Native evidence highlighter — confirmed, plus related gap
- `apps/mobile/src/components/stage/band/BandActivityNative.tsx:62-79`: `switch (scene.bandActivity?.kind)` handles `fracline`, `angle`, `balance`, `coordplot`, `funcgraph`; `default: return null` (78-79). No `evidence` case.
- `apps/mobile/src/components/lessonShell.tsx:214-215` routes only those five kinds to `BandActivityNative`; `:236` sends scenes *without* `bandActivity` to `StageSceneNative`, so an evidence scene reaches neither renderer.
- No entry in `docs/mobile-parity-design/03-exception-matrix.md` (PE-01..PE-06 only).
- `docs/stage-implementation/ADR-003-known-gaps.md` §3 still says the band interfaces are web-only; five are now native, so ADR-003 is stale.
- Related: native domain surfaces (`apps/mobile/src/components/lessonShellDomain.tsx`, `lessonShellDomainSurfaces.tsx`) implement **23 of 26** schemas; `NOVA-WP@v1`, `LANG-SENT@v1`, `LANG-TENSE@v1` are web-only (`apps/web/src/components/learner/lesson-shell/domain/comprehension.tsx:356`, `:648`), also not in the exception matrix.

### 5. Domain-task surfaces — confirmed; counts corrected
- 26 schemas: `packages/lesson-shell/src/domain-tasks.ts:11` `DOMAIN_TASK_SCHEMAS`. No band field in any schema.
- Web renderer map: `apps/web/src/components/learner/lesson-shell/domain/index.tsx:208-230` (23 schemas) + comprehension surfaces; fallback `GenericDomainTask` (`index.tsx:101`, used at `:245`). No surface accepts a band/age/register prop (only a comment mentions "band", `index.tsx:118`).
- Counts over the four web files (`surfaces.tsx`, `comprehension.tsx`, `index.tsx`, `honesty.tsx`), regex method:
  - Base `4734b0db8`: `text-[Npx]` = **118** (65 + 35 + 16 + 2). Owner's "about 114" is close; 118 is the exact grep count.
  - Base and audited tree: numeric raw palette classes (`(bg|text|border|ring|from|to|via|fill|stroke)-<color>-<shade>`) = **181** (102 + 43 + 32 + 4), plus **23** `-white`/`-black` classes. Owner's "about 146" undercounts; the difference is likely the class prefixes counted.
  - Audited tree (after `combined-lead.patch`): `text-[Npx]` = **0** (one other arbitrary `[Npx]` remains in `comprehension.tsx`); palette counts unchanged; hex 0.
- Native surfaces: 28 literal `fontSize` numbers (20 in `lessonShellDomainSurfaces.tsx`, 8 in `lessonShellDomain.tsx`), no band input.
- `scripts/ci/check-design-system.mjs` (audited tree) checks arbitrary text sizes/radii web-wide and tutor/role emoji, but has **no raw-palette or hex rule** for learner surfaces (P1 F).

### 6. Stage register from `scene.band` — confirmed
- `apps/web/src/components/learner/stage/StageScene.tsx:232` `resolveMotionFlags({ prefersReducedMotion: reducedMotion, band: scene.band })`; `:1005` coach width `scene.band === "9-12" ? 58 : 96`.
- `packages/stage-engine/src/motion.ts:22` input type is `band: SceneBand` (content band).
- Native: `apps/mobile/src/components/stage/StageSceneNative.tsx:594` `scene.band !== "9-12"`.
- Contrast: lesson-shell chrome is already age-based (`LessonShellClient.tsx:365` uses `presentationHandle.ageBand`; native `TutorStage.tsx:306-310` uses `resolution.ageBand ?? "g35"`).

### 7. Five band vocabularies — confirmed
`scene-spec.ts:54` (`k5/6-8/9-12`); `learner-ui/src/presentation/safeUnknown.ts:62` (`prek2/g35/g68/g912`, mapper `:357`); `content-pack/src/domain-capabilities.ts:60` (`K-2/3-5/6-8/9-12`); `scratch-pad/src/coverage-matrix.ts:26` (`K_2/3_5/6_8/9_12`, mapper `grade-band.ts:10`); `skill-graphs/src/types.ts:69` (`PRE_K`, `K`..`12`, `ADULT`). Mapping and target in `band-model.md`. Additional drift: the skill-graph `Subject` type and the catalogue subject slugs also differ (e.g. catalogue `social` = SEL).

### 8. Skill graph — confirmed
`packages/skill-graphs/data/catalogue.generated.json`: 434 entries in `skills`. Math: 3 per grade for grades 3-8 (K 16, grades 1-2 5 each, 9: 8, 10: 6, 11: 3, 12: 2, Pre-K 1; total 64). Science: 2 per grade for grades 3-8 (K-2 4 each, 9-11 5 each, 12: 1, Pre-K 1; total 41). Details in `skill-graph-gaps.md`.

### 9. Missing learner surfaces — confirmed
Word-boundary search for periodic, molecule, punnett, histogram, probability, trigonometry, stoichiometry, titration, pedigree, scatter plot, box plot, unit circle, free-body, algebra tiles, tape diagram across `apps/web/src/components/learner`, `apps/mobile/src/components`, `apps/mobile/src/screens/TutorStage.tsx`, `packages/learner-ui/src`, `packages/stage-ui/src`, `packages/lesson-shell/src/domain-tasks.ts`, `packages/content-pack/src/scene-spec.ts` (tests excluded) returns only unrelated prose ("spinner"). No SceneSpec primitive/band kind, domain-task schema, or component serves statistics, probability, trigonometry, geometric proof, chemistry, physics or earth and space science. (`SPARK-POE@v1` is a generic predict-observe-explain surface, not a subject-specific one.) Only design artefact: `spark912` mock (biology variable lab).

## Surface inventory and how each picks its register
| Surface | Web | Native | Register source |
|---|---|---|---|
| Stage primitives (`SCENE_PRIMITIVES`, `scene-spec.ts:63`) | `StageScene.tsx`, `worlds.tsx` | `StageSceneNative.tsx` | `scene.band` (content) |
| Band activities (6 kinds) | `stage/band/*.tsx` (6) | `stage/band/*Native.tsx` (5; no evidence) | `scene.band` / fixed per kind |
| Stage step kinds `manipulate`, `ink`, `move`, `pads` (`lesson-shell/src/types.ts:87`) | `StageScene`, `InkLayer/InkPanel`, `RhythmPads`, `CodeGrid` | `InkCanvasNative`, `RhythmPadsNative`, `CodeGridNative` | `scene.band` |
| Other step kinds (`welcome`…`intake`) | `LessonShellClient.tsx` | `lessonShell.tsx` | learner age band (shell presentation) |
| 26 domain-task surfaces | `lesson-shell/domain/*.tsx` (26, 3 via comprehension) | `lessonShellDomain*.tsx` (23) | none (band-blind) |
| Scratch-pad templates (`blank`, `flowchart`, `map`, `timeline`; 44 tutor use cases) | `apps/web/src/components/learner/scratch-pad/` | `apps/mobile/src/components/ScratchPadCanvasNative.tsx` | template availability via `gradeBandToAgeTier` (skill grade, `packages/scratch-pad`); no band/register prop in the web or native components |
| Explainers | `lesson-shell/explainer/*` | `apps/mobile/src/components/explainerShell.tsx` | none found (inherits shell) |
| Homework workspace | `HomeworkSessionClient.tsx`, `HomeworkHelperClient.tsx` | `screens/HomeworkSession.tsx`, `components/homeworkJourney.tsx` | none found |

Accessibility evidence: no axe assertion in any unit test under `apps/web/src/components/learner/stage`, `…/lesson-shell` or `apps/mobile/src/components/stage`; page-level e2e a11y specs exist (`e2e/tests/ui/aivo-redesign-w1-a11y.ui.spec.ts`, `aivo-redesign-w2-a11y.ui.spec.ts`, `learner-redesign-a11y.ui.spec.ts`). The matrix therefore marks built cells "no axe test found".

## (a) Production reachability of `/design-system`
Gate (read, not changed): `apps/web/src/app/design-system/page.tsx` calls `if (!designSystemVisible()) notFound();`; `apps/web/src/app/design-system/visibility.ts:8` returns `env.NODE_ENV !== "production" || env.AIVO_SHOW_DESIGN_SYSTEM === "1"` (only the exact string `"1"`; `"true"` stays hidden, per `__tests__/page.test.tsx`). Page metadata sets `robots: { index: false, follow: false }`. `apps/web/src/middleware.ts` has no `/design-system` rule (its broad matcher runs, but nothing redirects this path). `AIVO_SHOW_DESIGN_SYSTEM` appears nowhere in `infra/`, `.github/` or other app config — only in `visibility.ts`.

Measured on the audited tree: workspace deps built (`pnpm turbo run build --filter='@aivo/web^...'`), then `NODE_ENV=production next build` in `apps/web` (exit 0, no extra env), then `next start` once without and once with the flag (same build), requesting `/design-system`:

| `AIVO_SHOW_DESIGN_SYSTEM` | Host header | Status | Redirect |
|---|---|---|---|
| unset | localhost | 404 | none |
| unset | `app.aivolearning.com` | 404 | none |
| unset | `aivolearning.com` | 404 | none |
| `1` | localhost | 200 | none |
| `1` | `app.aivolearning.com` | 200 | none |
| `1` | `aivolearning.com` | 200 | none |

All responses carried `x-robots-tag: noindex, nofollow` and `Cache-Control: private, no-cache, no-store`. The flag is read at request time (same build toggled by the start-time env), so it is a runtime switch, not a build-time one.

**Conclusion:** in production the gallery is unreachable (404, no redirect) unless the deployment sets `AIVO_SHOW_DESIGN_SYSTEM=1`; no deployment config in the repo sets it. If set, the page is public to anyone (no auth check in page or middleware). P1+ can put the Learning-patterns gallery there safely as long as that flag stays unset in production; if the owner wants screenshot review on staging, setting the flag there exposes the gallery without login — an owner decision, not changed here. (`next start` warned that it is not the supported runner for `output: "standalone"`; it still served the build.)

## (b) Ownership notes
Handed over to P1+ by the lead session: `packages/design-tokens/tokens.json` (additive only), `packages/learner-ui` presentation, `packages/content-pack`, `packages/lesson-shell`, `scripts/ci/check-design-system.mjs`, `apps/web/src/app/design-system` gallery, `apps/web/src/components/learner/{stage,lesson-shell}/**`, `apps/mobile/src/components/stage/**`. `aivo-redesign-w2-visual` goldens cover the lesson shell, so any P1 change to shell chrome or domain surfaces must refresh those goldens deliberately (not loosen them).

**P1 needs outside that list** (flag for owner/lead approval):
1. `packages/stage-engine/src/motion.ts` — `resolveMotionFlags` takes `SceneBand`; must take the register (P1 A).
2. `apps/mobile/src/components/lessonShellDomain.tsx`, `apps/mobile/src/components/lessonShellDomainSurfaces.tsx` — native domain-task surfaces (P1 D) live outside `components/stage/**`; also `apps/mobile/src/components/lessonShell.tsx:214-236` (band-activity routing for the evidence highlighter, P1 E).
3. `apps/mobile/src/screens/TutorStage.tsx:306-310` and `apps/web/src/hooks/useLearnerPresentation.ts` — where age band is resolved/defaulted today.
4. `packages/scratch-pad/src/grade-band.ts` — a sixth mapper to retire into the canonical module.
5. `packages/level-transforms` — read-only use expected; any change is outside the list.
6. `packages/skill-graphs` — sub-domain tag and missing skills (not P1, but needed before P2-P5 exemplars and the P9 gate).
7. `docs/mobile-parity-design/03-exception-matrix.md` — needs entries if any parity gap is deferred.
8. A native gallery/screenshot surface for Gate A (owner decision 5) — no native design-system gallery exists in the handed-over list.
9. `docs/stage-implementation/ADR-003-known-gaps.md` — stale native statement (doc fix).
