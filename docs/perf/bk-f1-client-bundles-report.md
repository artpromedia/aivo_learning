# Keep seeds and lesson templates out of client bundles, Gate B report (BK-F1)

- **Branch:** `claude/bk-f1-client-bundles`, started from `origin/main` at
  `19996a54`.
- **Design note:** `bk-f1-client-bundles-design.md` (Gate A).
- **Draft PR:** opened by the coordinator.
- **Merge from `main`:** `origin/main` moved during the work, so the branch
  merges it at `56b88a03` (merge commit `cddf2bbd`).
  - **Conflicts:** seven files conflicted on import lines only. Each was
    resolved by keeping main's imported names on
    `@aivo/lesson-shell/client`.
  - **New root imports:** main added two more client imports of the root
    (`CoordinatePlane.tsx`, `PixelProgram.tsx`), now on `./client`.
  - **New module:** main's new `bidi.ts` (`isolateMathRuns`,
    `hasStrongRtl`) is on `./client`.
  - **Measurements:** the tables below were measured on the pre-merge head
    `3d02c8a0`, against base `19996a54`. "Re-check after the merge" lists
    what was rerun on the merged head.
- Nothing was merged into `main`, deployed or flagged. No CI, secret,
  environment or production config value was changed.

## Result

Before this change:

- every web route that used the lesson-shell or content-pack root in a
  client component shipped one 2.9 MB chunk (702 KB gzipped). That
  chunk held:
  - all skill-graph seeds and all 36 seeded packs, plus the authoring floor
    that validates them in the browser at load;
  - the seed scenes;
  - the lesson template registry.
  It went to 23 routes, 8 of them learner routes. Tree-shaking did not
  remove any of it.
- the phone bundle carried 3.1 MB of the three packages, 2.8 MB of which was
  server-only.

After it:

- no client chunk and no mobile bundle contains a skill-graph seed, a
  seeded pack, the floor gate, a seed scene or a template. The design-system
  gallery keeps its fixture scenes on purpose.
- the eight learner routes that carried them drop from 874 KiB to
  1,127 KiB of client JS (gzip) to 181 KiB to 491 KiB.
- the Android and iOS JS bundles are 2.8 MB (8.3%) smaller.

## What was built, by prompt item

**1. Client-safe and server-only subpath exports**

- **Subpaths:** all three packages gain `./client` and `./server`. `"."`
  keeps exactly its exports and its module-load gates.
  - **Client contents** are what learner clients use: types, schemas, the
    tutor registry, workbench, science and scene helpers (`atomBalance`,
    `canonicalProofOrder`, `isP4ActivityKind`, ...).
  - **Server contents** are the whole root. New server-only modules go there.
  - **lesson-shell** gets its first `types` and `exports` fields.
  - **content-pack** also gets `./gallery` for the design-system fixtures.
- **Server-only marker (web):** `./server` maps the `browser` export
  condition to a two-line guard (`import "server-only"` and a re-export).
  - Next.js client compilation resolves it and fails `next build`.
  - `react-server`, SSR, Node services and vitest resolve `server.js`.
  - Checked with a throwaway Next 15.5.28 app, with the package outside the
    app directory and the final export shape and `sideEffects` list: a
    client component importing `pkg/server` fails with "You're importing a
    component that needs server-only". With `pkg/client` the build compiles,
    and the server-only code is absent from `.next/static`.
- **Kept out of Metro:** `apps/mobile/metro.server-only.js` is called from
  `metro.config.js` on every resolution. It refuses the package roots and
  `server` entries, the skill-graph seeds, content-pack `seeds/`, `scenes/`,
  `lessons/`, `validate-floor`, `authoring`, `gallery` and the fixture
  modules, and lesson-shell `templates/`, `answer-key` and `select`. The
  error names the client entry to use. Mobile reaches these packages
  through Babel source aliases, never through `exports`, so the web guard
  does not apply there.

**2. `sideEffects`, proved with a build**

- **Audit:** module by module, of every top-level statement and initializer.
- **Declarations:**
  - **skill-graphs:** only the guard module has side effects.
  - **content-pack:** the guard, plus the modules that run fail-loud checks
    at load:
    - the seeded-pack floor gate;
    - seed scene, P4, P3 and Nova exemplar validation;
    - gallery fixture checks;
    - the entries whose documented contract is to load them (`index`,
      `server`, `gallery`).
  - **lesson-shell:** the guard; `templates/*` (they throw when a seed scene
    is missing); `answer-key` (it imports the content-pack root and so the
    floor gate); `index`; `server`.
- **Effect:** server bundles still evaluate every gate they evaluate today.
- **Tests:** each package's entry-points test fails if a module declared
  side-effect-free gains a top-level statement.
- **stage-engine:** `@aivo/stage-engine` gets `"sideEffects": false` after
  the same audit (no top-level code in any module). This was Gate A open
  decision 1, and it is a fourth package. See "Decisions made during
  implementation".
- **Proof:** the before and after `next build` and `expo export` runs below.

**3. Template registry behind the server entry; K12-4 storage**

- **Registry location:** `getTemplatesForTutor`, `getAllTemplates`,
  `getTemplateById`, `HOMEWORK_TEMPLATE`, the explanation extensions,
  `selectLesson` and the answer key are on `./server` and `"."` only. The
  lesson-shell entry-points test lists exactly these 18 server-only names.
- **Only user:** the web's sole registry user is
  `apps/web/src/server/services/lesson-shell/store.ts`, now on
  `@aivo/lesson-shell/server`.
- **Clients:** they keep receiving the prepared `ClientLesson`, unchanged.
- **K12-4 decision:** recorded in Gate A. Templates load server-side behind
  `./server` and reach a client only as the prepared lesson for one session.
  The existing TypeScript templates were not converted to data files, which
  would have changed runtime loading.

**4. Public API kept; import sites updated; no runtime behaviour change**

- **Equivalence tests:** in every package, `./server` exports exactly the
  root's names, bound to the same values. Every `./client` export is a root
  export bound to the same value.
- **Import sites:** 220 files, specifier changes only. The migration was
  classified by following value imports from every `"use client"` module,
  stopping at `"use server"` modules, plus everything mobile bundles.
  - **web and mobile client code:** 189 lesson-shell imports and 55
    content-pack imports moved to `./client`; the three gallery files also
    use `./gallery`;
  - **web server code (route handlers, server components,
    `src/server/services`):** 29 lesson-shell imports moved to `./server`.
  - Tests and services keep the roots.
- **Mobile resolution:**
  - Babel and tsconfig gain an exact `@aivo/lesson-shell/client` alias,
    placed before the bare one.
  - The two jest suites that mock `@aivo/lesson-shell` now mock the
    specifier their subjects import.
- **Classifier re-run after the change:** zero client or mobile import
  sites on a root or `./server`.

**5. Bundle sizes before and after** (tables below)

## Measurements

### Web (`apps/web`, `next build`)

Method: `NODE_OPTIONS=--max-old-space-size=4096 NEXT_BUILD_TARGET=server
next build` (the CI heap setting; `server` skips the standalone copy, which
does not touch client chunks).

- **Before:** `19996a54`. **After:** this branch.
- **Columns:** "First Load JS" is Next's own route table. "Client JS gzip"
  sums every chunk in `.next/app-build-manifest.json` for the route
  (gzip -9).
- **Markers:** strings that exist only in server-only modules:
  - `ccss-math.K.CC.B.4b` (a K12-2 seed graph skill);
  - `img-three-apples` (the math-k seeded pack);
  - `seed registry refused to load` (the floor gate);
  - `nova.comparing-fractions.v1` (a template id);
  - `nova-sort-by-shape` (a seed scene).

  The table lists every route that carried a marker before.

Three complete builds ran:

- **before:** `19996a54`;
- **build 2:** the three packages and the import sites only;
- **after:** build 2 plus the stage-engine `sideEffects` declaration. This
  is the branch head.

The table compares before with after. Every figure in it is measured, and
the manifest sums track Next's own First Load JS column within a few KB.

| Route | First Load JS before | First Load JS after | Client JS gzip before (KiB) | after (KiB) | Markers before | after |
|---|---|---|---|---|---|---|
| `/admin/district/adaptive` | 925 kB | 230 kB | 903.2 | 224.4 | 5 | 0 |
| `/design-system/learning-patterns` | 980 kB | 356 kB | 956.9 | 347.2 | 5 | 1 |
| `/design-system` | 5.4 MB | 4.78 MB | 5274.9 | 4665.2 | 5 | 1 |
| `/learner/baseline` | 898 kB | 199 kB | 877.0 | 194.6 | 5 | 0 |
| `/learner/homework/[assignmentId]` | 932 kB | 234 kB | 910.2 | 228.7 | 5 | 0 |
| `/learner/homework` | 923 kB | 224 kB | 901.0 | 218.9 | 5 | 0 |
| `/learner` | 951 kB | 252 kB | 928.6 | 246.2 | 5 | 0 |
| `/learner/path/[tutorId]` | 895 kB | 185 kB | 873.8 | 180.8 | 5 | 0 |
| `/learner/stage/[tutorId]` | 1.15 MB | 503 kB | 1126.7 | 491.0 | 5 | 0 |
| `/learner/stages/[tutorId]` | 927 kB | 232 kB | 905.4 | 226.4 | 5 | 0 |
| `/learner/stages` | 927 kB | 229 kB | 905.7 | 223.7 | 5 | 0 |
| `/onboarding/baseline-adaptive` | 898 kB | 199 kB | 876.7 | 194.4 | 5 | 0 |
| `/onboarding/brain-review` | 903 kB | 204 kB | 881.8 | 199.5 | 5 | 0 |
| `/parent/home` | 923 kB | 225 kB | 901.2 | 219.3 | 5 | 0 |
| `/parent/learners/[learnerId]/brain-profile/[domain]` | 860 kB | 155 kB | 839.9 | 151.7 | 5 | 0 |
| `/parent/learners/[learnerId]/brain-profile` | 922 kB | 226 kB | 900.1 | 221.1 | 5 | 0 |
| `/parent/learners/[learnerId]/brain` | 908 kB | 210 kB | 886.7 | 204.9 | 5 | 0 |
| `/parent/learners/[learnerId]` | 918 kB | 220 kB | 896.5 | 214.7 | 5 | 0 |
| `/parent/learners/[learnerId]/progress` | 911 kB | 213 kB | 890.0 | 208.2 | 5 | 0 |
| `/parent/learners/[learnerId]/this-week` | 864 kB | 159 kB | 843.3 | 155.2 | 5 | 0 |
| `/parent/progress` | 912 kB | 214 kB | 891.1 | 209.3 | 5 | 0 |
| `/parent/resources` | 925 kB | 226 kB | 903.0 | 221.2 | 5 | 0 |
| `/teacher/students/[learnerId]/adaptive` | 926 kB | 228 kB | 904.5 | 222.7 | 5 | 0 |

- **Path and stage in build 2:** build 2 still carried the seed scene
  registry on `/learner/path/[tutorId]` (246 kB First Load JS) and
  `/learner/stage/[tutorId]` (534 kB), through the stage-engine root. The
  after build drops it (185 kB and 503 kB). See "Decisions made during
  implementation".
- **Gallery:** the remaining marker on the two `/design-system` routes is
  `nova-sort-by-shape`, from the gallery fixtures. Those routes render
  exemplar scenes on purpose.
- **All client chunks (`.next/static/chunks`):** 29,282,033 B to
  26,801,061 B raw (-2.48 MB, -8.5%); 8,537,530 B to 7,956,424 B gzip
  (-581 KB, -6.8%).
- **Before:**
  - **Big chunk:** every marker sat in a single chunk
    (`87612-*.js`, 2,895,486 B raw, 701,834 B gzip).
  - **Routes:** 23 routes shipped it: 8 learner, 9 parent, 2 onboarding,
    1 admin, 1 teacher and 2 design-system.
  - **Tree-shaking:** the root barrels and the floor gate's load-time call
    kept it all, so tree-shaking removed none of it.
- **After:** no chunk contains a skill-graph seed, a seeded pack, the floor
  gate or a template id.
- **Other routes:** of 689, none grew by more than 1 KiB.

### Mobile (`apps/mobile`, Expo/Metro)

Method: `npx expo export --platform android --platform ios --source-maps
--no-bytecode`. This is the Mobile workflow's bundle check, without Hermes
bytecode, so the JS can be grepped and attributed by source map. Bytes per
module come from decoding the source map, so the remaining bundle bytes,
mostly the inlined message catalogs, have no source.

| | Before | After | Change |
|---|---|---|---|
| Android JS bundle | 33,881,615 B | 31,084,551 B | -2,797,064 B (-8.3%) |
| iOS JS bundle | 33,878,829 B | 31,082,167 B | -2,796,662 B (-8.3%) |
| The three packages, source-mapped bytes (Android) | 3,121,127 B | 338,965 B | -2,782,162 B |
| Modules of the three packages in the bundle | 202 | 69 | 135 removed, 2 added (`content-pack/src/client.ts`, `lesson-shell/src/client.ts`) |
| Marker strings (seed graph, seeded pack, floor gate, template, seed scene) | 1, 1, 1, 2, 1 | 0, 0, 0, 0, 0 | all gone |

The three packages' modules, before and after (Android, source-mapped
bytes):

| Module group | Before | After |
|---|---|---|
| skill-graphs seed graphs (50 modules) | 1,078,117 | 0 |
| skill-graphs root and helpers | 31,967 | 0 |
| content-pack seeded packs and floor gate (37) | 1,173,102 | 0 |
| content-pack seed scenes (10) | 111,188 | 0 |
| content-pack fixtures and coverage (5) | 81,104 | 0 |
| content-pack validators, digest, lesson content, root | 66,629 | 0 |
| content-pack client-safe modules | 97,066 | 103,050 |
| lesson-shell template registry (20) | 235,884 | 0 |
| lesson-shell answer key, selector, root | 16,235 | 0 |
| lesson-shell client-safe modules | 229,835 | 235,915 |

## Decisions made during implementation

1. **stage-engine `sideEffects` (Gate A open decision 1).**
   - **Finding:** with only the three packages changed, build 2 still
     put `@aivo/content-pack/scenes` (the seed scene registry,
     answer keys included) into one 180 KB chunk on the learner `stage` and
     `path` routes. The web learner stage imports the stage-engine root,
     whose `agent-boundary.ts` imports that registry. No web code uses
     `agent-boundary` (nothing outside stage-engine imports its exports).
     The registry stayed because it is, honestly, side-effectful (it
     validates at load), and stage-engine declared nothing.
   - **Change:** `@aivo/stage-engine` now declares `"sideEffects": false`.
     Every stage-engine module holds declarations only, and a new
     stage-engine test keeps that true.
   - **Behaviour:** mobile imports stage-engine subpaths only, and Node
     ignores the field, so behaviour is unchanged everywhere.
   - **Reversal:** this is a fourth package. If the owner prefers to keep
     BK-F1 to the three named packages, it is a one-line revert.
2. **The guard is an export condition, not an import in `server.ts`.**
   `server-only` throws on every condition except `react-server`, so an
   import in `server.ts` would break learning-svc, tutor-svc, admin-svc and
   every Node test.
3. **`answer-key` keeps its content-pack root import.** It is server code,
   and that import is what runs the seeded-pack floor gate in every
   lesson-shell server consumer today.

## Changes to existing tests

None was weakened, skipped or deleted.

- `apps/mobile/src/__tests__/agent-shell.test.ts:100`: the regex that pins
  `lessonShell.tsx` importing `AGENT_ACTION_STATUS_KEYS` from the shared
  package now expects `@aivo/lesson-shell/client`, the import the component
  now uses. It still fails on a local copy.
- `apps/mobile/src/__tests__/components/lessonShellHostWiring.test.tsx:52`
  and `apps/mobile/src/__tests__/screens/tutor-stage-resize.test.tsx:57`
  mock `@aivo/lesson-shell/client` instead of `@aivo/lesson-shell`. Babel
  rewrites a `jest.mock` specifier to the path its subject imports, so the
  old specifier would no longer mock anything.

New tests:

- `packages/skill-graphs/src/__tests__/entry-points.test.ts`;
- `packages/content-pack/src/__tests__/entry-points.test.ts`;
- `packages/lesson-shell/tests/entry-points.test.ts`;
- `packages/stage-engine/src/__tests__/side-effects.test.ts`;
- `apps/mobile/src/__tests__/metro-server-only.test.ts`, which runs the real
  `metro.config.js` resolver.

Proof that they fail before:

- On a clean `19996a54` worktree with only the new test files, each package
  test fails: there is no `client` module or `exports` entry, and the
  stage-engine `sideEffects` is undefined.
- With a `client.ts` that is just `export * from "./index.js"` (what a client
  importing the root gets today), the graph tests fail and list every seed,
  registry and template module the root reaches.

## Commands run and results

All runs are in this worktree unless the row says otherwise.

| Command | Result |
|---|---|
| `pnpm install --frozen-lockfile --ignore-scripts`; `pnpm turbo run build --filter=@aivo/web^...` | ok, 31/31 tasks |
| `tsc` (build) in skill-graphs, content-pack, lesson-shell, stage-engine | ok |
| `vitest run` in `packages/skill-graphs` | 2 files, 18/18 passed |
| `vitest run` in `packages/content-pack` | 23 files, 537/537 passed |
| `vitest run` in `packages/lesson-shell`; `tsc --noEmit` | 54 files, 599/599 passed; no errors |
| `vitest run` in `packages/stage-engine` | 6 files, 46/46 passed |
| `vitest run` in level-transforms, tutor-runtime, tutor-sdk, tutor-capability-packs (consumers) | 15/15, 23/23, 23/23, 18/18 passed |
| New tests on a clean `19996a54` worktree | all fail, as expected (see above) |
| `apps/web`: `tsc --noEmit` | no errors |
| `apps/web`: `vitest run --shard=N/4`, N = 1 to 4 (the CI command, run one shard after another) | 949 files passed and 7 skipped; 8,989 tests passed and 21 skipped. Each shard exited 0. Every skip is an environment-gated suite (`*.pg.test.ts` without `DATABASE_URL`, and the live-intake probe), untouched by this change |
| `apps/web`: `scripts/check-admin-no-mock.mjs`, `scripts/check-api-no-fabricated-success.mjs`; `next lint` (inside `next build`) | pass; pass; warnings only, the same 32 as on `19996a54` |
| `node apps/web/scripts/extract-bff-calls.mjs --check` | web 690 and platform-admin 213 call sites covered |
| `apps/web`: `next build`: before, build 2, after | ok (15m37s), ok (17m34s), ok (10m25s); route table and lint warnings match before except for the sizes |
| `tsc --noEmit` in learning-svc, tutor-svc, admin-svc, family-svc (consumers of the new `exports` map) | 0 errors each |
| `node scripts/ci/check-service-workspace-entrypoints.mjs --self-test`, then the check, then `node --test scripts/ci/__tests__/check-service-workspace-entrypoints.test.mjs` | pass; 239 deps resolve to compiled entries; 3/3 |
| `pnpm subject:coverage`; `pnpm ci:design-system`; `pnpm adaptive:no-bypass` | pass; pass; pass |
| `node scripts/release/lesson-coverage-report.mjs --check`; `pnpm --filter @aivo/skill-graphs export:check` | exit 0; catalogue in sync |
| `apps/mobile`: `npm ci`; `npm run typecheck`; `npm run lint` | ok; no errors; 0 errors, 14 warnings (all `react-hooks/exhaustive-deps`, none on a changed line) |
| `apps/mobile`: `npm test` (node:test) | 1343/1343 passed (includes the 5 new Metro tests) |
| `apps/mobile`: `npx jest --config jest.config.cjs --maxWorkers=2` (`test:components`) | 241/241 suites, 1788/1788 tests passed. A first run made while other jobs were loading the machine timed out in two suites unrelated to lesson-shell; both passed alone, and the full rerun is clean |
| `apps/mobile`: `npm run audit:copy`, `audit:design`, `audit:e2e`; repo `check-mobile-web-parity`, `check-mobile-parity-strict`, `check-mobile-role-audit`, `check-ux-parity` | all pass |
| `apps/mobile`: `npx expo export --platform android --platform ios --source-maps --no-bytecode`, before and after | ok both times |
| Next.js guard experiment (scratch app, Next 15.5.28): client imports `pkg/server`; then client on `pkg/client` with a route handler and server page on `pkg/server` | build fails with the server-only error; build compiles, with the server-only code absent from `.next/static` |

## Re-check after the merge with `main` (merged head)

| Command | Result |
|---|---|
| Import-site classifier | 0 client or mobile sites on a package root or `./server` |
| `vitest run` in skill-graphs, content-pack, lesson-shell, stage-engine | 18/18, 537/537, 607/607 (55 files, including main's `bidi` suite), 46/46 |
| `apps/web`: `tsc --noEmit`; `vitest run --shard=N/4`, N = 1 to 4 | no errors; 952 files and 9,008 tests passed, 21 environment-gated skips, every shard exit 0 |
| `apps/mobile`: `npm run typecheck`; `npm test`; `npx jest --config jest.config.cjs --maxWorkers=2` | no errors; 1343/1343; 243/243 suites, 1830/1830 tests |
| `apps/web`: `next build` | ok (8m41s). Every route is within 1 KiB of the after column above (`/learner/stage/[tutorId]` 504 kB First Load JS, 491.9 KiB gzip). The only marker left is the gallery's seed scene, on the two `/design-system` routes. All client chunks are 26,803,767 B raw and 7,957,828 B gzip |

## Pre-existing failures

None found in the suites run. Notes:

- `packages/tutor-runtime` failed to load its suite until
  `@aivo/tutor-sdk` was built (`pnpm turbo run build
  --filter=@aivo/tutor-runtime^...`). That is a local build-order artefact.
  After the build it passes 23/23.
- Two `next build` attempts were killed by the shared container's memory
  limit (cgroup OOM, in `dmesg`) while a Metro export or other agents' jobs
  were running. Each was rerun alone and completed; only completed builds
  are reported.

## Operator steps not performed

- No CI budget or bundle-content gate was added; FE-S2 owns those.
- No Hermes bytecode (`.hbc`) size was measured; the JS bundle is the
  labelled proxy.
- No deploy, OTA or store build.

## Open decisions

1. **Locale certification.** It stays on `"."` and `./server` (Gate A open
   decision 2). K-T0's registry can land there. A pure gate helper can be
   added to `./client` when a client needs it.
2. **Mobile `science-engine` import.** `apps/mobile` still imports
   `@aivo/content-pack/science-engine`. That is client-safe, but it is not in
   the exports map and works through the Babel alias only (Gate A open
   decision 3). FE-S2 can move it to `./client`.
3. **stage-engine.** Keep its `sideEffects: false` (implemented), or limit
   BK-F1 to the three named packages and handle stage-engine separately.

## For FE-S2 (Devin)

- **ESLint:** in `"use client"` modules, `apps/web/src/components/**`, the
  `apps/web/src/lib/**` modules mobile shares, and `apps/mobile/src/**`
  (tests excepted), forbid:
  - `@aivo/skill-graphs`, `@aivo/content-pack` and `@aivo/lesson-shell`
    (the roots);
  - `@aivo/*/server`;
  - `@aivo/content-pack/{scenes,lessons,authoring}`.

  Allow `./client` and the client-safe content-pack subpaths (`scene-spec`,
  `scene-answer`, `scene-client`, `nova-math`, `nova-board`,
  `nova-diagram`). Allow `@aivo/content-pack/gallery` only under
  `apps/web/src/app/design-system/**`. Every current site already complies,
  type-only imports included.
- **Build-time guard:** a client component importing `./server` already
  fails `next build`, and mobile fails `expo export`. Importing a root from
  a client file still builds, which is what the lint rule is for.
- **Budget:** the "after" columns above are a baseline. The learner
  routes that used to carry seeds are now 181 KiB to 491 KiB gzip
  (`/learner/stage/[tutorId]` is the largest). Routes that never carried
  them were unchanged within 1 KiB.
- **Bundle-content test:** grep client chunks (routes from
  `.next/app-build-manifest.json`) and the Metro bundle for the five marker
  strings above. Expect zero, except `nova-sort-by-shape` on
  `/design-system` and `/design-system/learning-patterns` (the gallery
  fixtures). The scripts used for this report are described under
  "Measurements".
