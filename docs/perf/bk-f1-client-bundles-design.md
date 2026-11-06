# Keep seeds and lesson templates out of client bundles (BK-F1, Gate A design note)

Base: `origin/main` at `19996a54`. Branch: `claude/bk-f1-client-bundles`.
Nothing is merged, deployed or flagged. This note covers the package entry
points, the server-only guard, the `sideEffects` declarations, the import-site
changes, how bundle sizes are measured, and the tests. It uses the prompt's
defaults; open decisions are listed at the end.

This note sits in `docs/perf/` because the repo has no `docs/architecture/`
area and the measurable outcome of BK-F1 is bundle size.

## What the code does today (checked)

Package entry points:

- `packages/skill-graphs/package.json:9-15` exports only `"."`.
  `packages/skill-graphs/src/index.ts:121-196` statically imports all 50 seed
  modules (`src/seeds/`, 1.5 MB of source) and builds `SEED_GRAPHS` at
  `index.ts:199`. The pure helpers `isServableGraph` (`index.ts:290`) and
  `normalizeCurriculumSkillId` (`index.ts:313`) live in the same module, so no
  import of them can avoid the seeds.
- `packages/content-pack/package.json:9-60` exports `"."` and nine subpaths
  (`authoring`, `scene-spec`, `scene-answer`, `scene-client`, `scenes`,
  `lessons`, `nova-math`, `nova-board`, `nova-diagram`). The root index
  re-exports `validate-floor` (`src/index.ts:50-68`), which imports the
  skill-graph seed registry (`src/validate-floor.ts:26`, `getSeedGraph`); the
  seed scene registry (`src/index.ts:147-156`, `:213`); the lesson content
  registry (`:158-170`); the seeded packs (`:233-241`); and gallery fixtures
  (`:250-257`).
- `packages/content-pack/src/seeds/index.ts:136` calls
  `assertSeedRegistryValid()` at module load. Its comment
  (`seeds/index.ts:111-113`) and `src/authoring.ts:1-11` state the contract:
  importing the package root runs the production-authoring floor over every
  seeded pack and throws if one regresses.
- `packages/lesson-shell/package.json` has `"main": "dist/index.js"`, no
  `"types"` and no `"exports"`. `src/index.ts:19` re-exports `select.ts`, which
  imports the template registry (`src/select.ts:23`); `:27` re-exports
  `answer-key.ts`, which imports `canonicalProofOrder` and `isP4ActivityKind`
  from the content-pack ROOT (`src/answer-key.ts:20-21`); `:65` re-exports the
  template registry itself (`src/templates/index.ts`, 376 KB of template
  source); `:69` re-exports the template-keyed explanation extensions.
- No workspace package except `@aivo/adaptive-states` sets `sideEffects`
  (`grep -l '"sideEffects"' packages/*/package.json`). Nothing in the repo
  measures or budgets a client bundle.

Import sites (classified with a script that follows value imports from every
`"use client"` module, stops at `"use server"` modules, which reach the client
only as action references, and treats every non-test file under
`apps/mobile/src` plus the `apps/web/src` files it reaches through `@/` as
mobile):

| App | Kind | Package root, value imports | Package root, type-only | Existing subpaths |
|---|---|---|---|---|
| web | client | content-pack 22, lesson-shell 52 | content-pack 32, lesson-shell 68 | scene-client 4, scene-answer 1 |
| web | server | lesson-shell 23 | content-pack 1, lesson-shell 7 | none |
| web | test | content-pack 26, lesson-shell 39 | 84 | scenes 16 |
| mobile | app | content-pack 1 (`apps/web/src/lib/lesson-shell/clientStepSchema.ts:1`), lesson-shell 44 | 46 | scene-client, scene-answer, scene-spec, nova-*, science-engine |
| mobile | test | content-pack 4, lesson-shell 5 | 15 | nova-exemplars 2 |
| platform-admin | any | none | none | none |

- Web client components import the content-pack root for pure helpers (for
  example `apps/web/src/components/learner/stage/band/Atoms.tsx:4`,
  `atomBalance`) and the lesson-shell root for the tutor registry and
  workbench helpers (for example
  `apps/web/src/components/learner/TutorTile.tsx:14`).
- The template registry is used by exactly one module, which is server code:
  `apps/web/src/server/services/lesson-shell/store.ts:24-34`
  (`selectLesson`, `composeLesson`, `getTemplatesForTutor`). No client or
  mobile module calls the registry; they receive the prepared lesson
  (`ClientLesson`) from the lesson-shell API.
- The design-system gallery (`apps/web/src/app/design-system/learning-patterns/*Gallery.tsx`)
  is the only client code that imports seed scenes and gallery fixtures.
- Mobile does not use package `exports` for these packages:
  `apps/mobile/babel.config.js:38-40` aliases `@aivo/content-pack` to
  `packages/content-pack/src` and `@aivo/lesson-shell` to
  `packages/lesson-shell/src/index`, and `apps/mobile/metro.config.js:31-49`
  resolves relative `.js` specifiers to `.ts`. The comment at
  `babel.config.js:35-37` says never to import the bare content-pack index in
  React Native code, but two shared paths do: `clientStepSchema.ts:1` (content-pack
  root) and every mobile `@aivo/lesson-shell` import, through `answer-key.ts:20-21`.
  `@aivo/skill-graphs` is not aliased; Metro reaches it from
  `content-pack/src/validate-floor.ts:26` through pnpm's
  `packages/content-pack/node_modules/@aivo/skill-graphs` link and its
  `exports` (`dist/index.js`).
- Outside BK-F1's three packages: `@aivo/stage-engine`'s root re-exports
  `agent-boundary.ts` (`packages/stage-engine/src/index.ts:57`), which imports
  the content-pack seed scene registry (`agent-boundary.ts:9`,
  `findFallbackScene`). Web client components import the stage-engine root
  (`apps/web/src/components/learner/stage/StageScene.tsx:63`). Mobile imports
  stage-engine subpaths only.

Before/after bundle sizes are measured with real builds (see "Measurement")
and recorded in the Gate B report.

## Design

### Entry points

Each package gets `./client` and `./server` subpaths. `"."` keeps exactly its
current exports and module-load behaviour, so every existing consumer
(services, tests, scripts) keeps working unchanged.

| Package | `./client` (client-safe) | `./server` | `"."` |
|---|---|---|---|
| `@aivo/skill-graphs` | types; graph helpers (`validateGraph`, `indexGraph`, `getSkill`, `topologicalSort`, `findByFrameworkCode`, `prerequisiteClosure`); attestations; `isServableGraph`; `normalizeCurriculumSkillId` | everything in `"."` (seed graphs, `SEED_GRAPHS`, `SERVING_GRAPHS`, `getSeedGraph`) | unchanged |
| `@aivo/content-pack` | types and `EVIDENCE_DEMANDS`; semver; domain capabilities; homework routing; scene-spec schemas; scene-answer; scene-client; science-engine (`atomBalance`, `isP4ActivityKind`, ...); math-workbench (`canonicalProofOrder`, ...); nova-math, nova-board, nova-diagram; p7-activities | everything in `"."` (validators, `validate-floor`, digest, locale certification, seed packs and the floor gate, seed scenes, lesson content, coverage, gallery fixtures) | unchanged |
| `@aivo/lesson-shell` | everything in `"."` except the server-only modules: types and schemas, tutor registry and tiles, domain tasks, whole-learner, task-support, workbench, science, homework journey, wires, shell machine, scoring and summary helpers, the content-pack scene re-exports | everything in `"."`, including the template registry (`getTemplatesForTutor`, `getAllTemplates`, `getTemplateById`, `HOMEWORK_TEMPLATE`), `selectLesson`, `answer-key` (correct answers and client projection) and the explanation extensions | unchanged |

`@aivo/content-pack` also gets `./gallery`: the design-system fixtures
(`pattern-gallery-fixtures`, `nova-exemplars`, `whole-learner-exemplars`,
the P3 math-workbench scenes, and the `LITERACY_SCENES` and
`P5_SCIENCE_SCENES` seed scenes). The gallery is a client page that renders
these fixtures on purpose. It is not a learner route, and this subpath keeps
the skill-graph seeds and seeded packs out of it. FE-S2's lint rule can allow
`./gallery` only under `app/design-system/**`.

Implementation:

- `src/client.ts` in each package re-exports the client-safe modules by name
  or with `export *` from modules that are wholly client-safe. It never
  imports a package root or `index.ts`.
- `src/server.ts` in each package is `export * from "./index.js"`. New
  server-only modules (for example K-T0's locale-certification registry, or
  K12-4's template data loader) are added to `server.ts`, not to `"."` or
  `./client`. The export maps are additive, so parallel work that adds its
  own subpaths merges cleanly.
- `skill-graphs`: `isServableGraph` moves to `src/servable.ts` and
  `normalizeCurriculumSkillId` to `src/curriculum-id.ts`, word for word;
  `index.ts` re-exports both, so the root API is unchanged.
- `lesson-shell` gets its first `"types"` and `"exports"` fields (`"."`,
  `./client`, `./server`). No consumer deep-imports
  `@aivo/lesson-shell/dist/...` or `/src/...` (checked with grep), so the new
  `exports` map does not block an existing import.
- `answer-key.ts` keeps importing from the content-pack root. It is server
  code, and the root import is what makes every lesson-shell server consumer
  (web route handlers, learning-svc, tutor-svc) run the content-pack seed
  floor gate at load today. Switching it to a client subpath would silently
  remove that gate from those processes.

### Server-only guard

`./server` is marked with `server-only` for the web build through an export
condition, not by an `import "server-only"` in `server.ts`. That package
throws on every import condition except `react-server`, so a direct import
would break every Node consumer of the server entry: learning-svc,
tutor-svc, admin-svc, the package vitest suites and the web vitest node
environment.

```json
"./server": {
  "types": "./dist/server.d.ts",
  "react-server": "./dist/server.js",
  "browser": "./dist/server-only.js",
  "import": "./dist/server.js",
  "default": "./dist/server.js"
}
```

`src/server-only.ts` is a two-line web-only guard: `import "server-only";`
followed by `export * from "./server.js";`.

- Next.js client compilation resolves the `browser` condition. A client
  component that imports `./server` gets the guard, and Next fails the build.
- Server components and route handlers (`react-server`), the SSR layer, Node
  services and vitest's node environment resolve `server.js`, with no
  `server-only` import.

Checked with a throwaway Next 15.5.28 app (the web app's own `next`), with
the package outside the app directory as `packages/*` is:

- a `"use client"` component importing `pkg/server` fails `next build` with
  "You're importing a component that needs "server-only"";
- with the client component on `pkg/client` and a route handler and server
  page on `pkg/server`, the build compiles, and the server-only string
  appears in `.next/server` only, never in `.next/static`.

Mobile cannot use this condition because it never reads these `exports`
maps. Instead, `apps/mobile/metro.config.js` refuses to resolve the
server-only modules of the three packages: the package roots and `server`
entries, `skill-graphs` seeds, content-pack `seeds/`, `validate-floor`,
`digest`, `scenes/index`, `lessons/`, `pattern-gallery-fixtures`, and
lesson-shell `templates/`, `answer-key` and `select`. A regression then fails
`expo export` (the Mobile workflow's "Bundle check") with a message naming
the module and the client entry to use. The predicate lives in
`apps/mobile/metro.server-only.js`, so the mobile `node --test` suite can test
it. Jest does not use Metro, so mobile component tests may keep importing the
roots for fixtures.

### `sideEffects`

`sideEffects` is declared per package from a module-by-module audit of
top-level code (every statement and initializer that runs at import). A module
is listed as having side effects when its own top-level code can throw at load
(fail-loud data validation), or when its contract says that importing it runs
such a gate. Webpack can skip a module declared side-effect-free whose exports
a bundle does not use, together with everything it alone imports.

- Every package lists its `server-only` guard module, because the bare
  `import "server-only"` is the guard's whole purpose and must never be
  dropped.
- `@aivo/skill-graphs`: nothing else. Every module defines data or
  functions; the only `throw`s are inside functions (`graph.ts:103,141`).
- `@aivo/content-pack`, listed as having side effects (both `dist/*.js` and
  `src/*.ts` paths):
  - `index`: documented root contract, runs the seed gate;
  - `server`: re-exports the root;
  - `gallery`: imports the load-validated fixtures;
  - `seeds/index`: `assertSeedRegistryValid()` at `:136`;
  - `scenes/index`: `seed()` throws on an invalid scene at load;
  - `scenes/p4-science`: expected/solution check at `:43`;
  - `scenes/math-workbenches`: `sceneSpecSchema.parse` at load for
    `P3_SCENE_EXEMPLARS`;
  - `nova-exemplars`: schema `parse` at load;
  - `pattern-gallery-fixtures`: fixture integrity loops and the throw at
    `:389`.

  Everything else, including every `./client` module, defines schemas, data
  or functions only.
- `@aivo/lesson-shell`, listed: `index` and `server` (they re-export
  `answer-key`); `answer-key` (imports the content-pack root and therefore the
  seed gate); `templates/*` (each template module throws at load when a seed
  scene it needs is missing, for example `templates/pixel.ts:41`).
  Everything else is side-effect-free.

Effect: server bundles that import a root still evaluate every gate they
evaluate today. Client entries reach none of the listed modules, and webpack
can drop unused client modules (for example, a route that only needs
`getTutorShell` need not carry the task-support schemas).

### Import-site changes (no runtime behaviour change)

- Web client modules, all value and type imports:
  - `@aivo/content-pack` becomes `@aivo/content-pack/client`; the three
    gallery files use `./client` plus `./gallery`;
  - `@aivo/lesson-shell` becomes `@aivo/lesson-shell/client`.
- Web server modules (route handlers, server components,
  `src/server/services/**`): `@aivo/lesson-shell` becomes
  `@aivo/lesson-shell/server`, so the guard covers them if one is ever turned
  into a client module.
- Mobile app code and the shared `apps/web/src` modules it bundles move from
  the roots to `./client`.
  - Babel and tsconfig gain an exact `@aivo/lesson-shell/client` alias placed
    before the bare one. Otherwise module-resolver would append `/client` to
    `src/index`, the same ordering rule `babel.config.js` already documents for
    `@aivo/learner-ui`.
  - The two jest suites that `jest.mock("@aivo/lesson-shell")` mock the
    specifier their subject now imports.
- Tests and services keep their imports; they run in Node and may use the
  roots.
- No code changes behaviour; only module specifiers change. The same functions
  are re-exported from the same source modules.

### K12-4 storage decision (prompt item 3)

The template registry is reachable only through `./server` and `"."`; no
client entry exports a template, a selector or an answer key. Recorded for
K12-4: lesson templates load server-side (from data files read by server code
behind `@aivo/lesson-shell/server`) and reach a client only as the prepared
`ClientLesson` for one session, which the lesson-shell API already returns
(`projectLessonForClient`). BK-F1 does not convert the existing TypeScript
templates to data files. That would change how templates load at runtime, and
there is no K12-4 data yet.

## Error handling and compatibility

- `"."` is unchanged in all three packages: same exports, same module-load
  gates. Services, scripts and tests need no change.
- New subpaths are additive; content-pack's existing nine subpaths are
  untouched.
- A client component that imports `./server` fails the Next build (guard). A
  client component that imports a root still builds today. FE-S2's ESLint
  rule blocks it.
- Mobile code that reaches a server-only module fails `expo export` with a
  message naming the module and the client entry to use.
- `exports` order puts `types` first and `react-server` before `browser`, so
  TypeScript and server layers never see the guard.

## Tests (each fails before the change and passes after)

1. `packages/{skill-graphs,content-pack,lesson-shell}/src/__tests__/entry-points.test.ts`
   (lesson-shell: `tests/entry-points.test.ts`):
   - the static module graph of `src/client.ts`, followed through relative
     and workspace imports, reaches no server-only module and no package
     root. Before: `src/client.ts` does not exist;
   - every name exported by `"."` is exported by `./server`. Every
     `./client` name is a root name bound to the same value;
   - `./client` exports none of the registries (`SEED_GRAPHS`,
     `SEEDED_PACKS`, `SEED_SCENES`, `getTemplatesForTutor`, ...);
   - `package.json` declares `"."` unchanged, `./client`, and `./server` with
     the condition order above, plus the audited `sideEffects` list. Every
     listed file exists. Every module not listed has no top-level statement
     other than declarations, imports and exports; that is the part of the
     audit a test can check mechanically, and the load-time validation
     initializers are listed by hand.
2. `apps/mobile/src/__tests__/metro-server-only.test.ts`: the Metro predicate
   rejects every server-only module and accepts the client entries and the
   existing client-safe subpaths. Before: the module does not exist.
3. Real builds: `next build` for `apps/web` and `expo export` for
   `apps/mobile` before and after. The grep checks in "Measurement" must
   report no seed-graph, seeded-pack or template-registry module in client
   output after the change, and the "after" builds must pass.
4. Existing suites unchanged and green: the three package suites, the web
   vitest suite, the mobile `npm test` and `npm run test:components`,
   typecheck and lint of every touched package and app.

## Measurement

- Web: `NODE_OPTIONS=--max-old-space-size=4096 next build` (the CI setting).
  Recorded per build:
  - the route table, including First Load JS for learner routes;
  - total bytes of `.next/static/chunks`;
  - per-route client chunk totals from `.next/app-build-manifest.json`;
  - a grep of client chunks for markers that only exist in seed and
    registry modules: a skill-graph seed id, a seeded pack id, a template id
    and the content-pack floor-gate error text.
- Mobile: `expo export --platform android --platform ios --source-maps
  --no-bytecode` (Metro JS bundles, so their contents can be grepped).
  Recorded per build:
  - bundle bytes;
  - the source modules listed in the source map, filtered to the three
    packages;
  - the same marker grep.

  The Hermes bytecode size is recorded too if time allows. The JS bundle is
  the honest proxy for what Metro includes.

## Decisions recorded

1. Subpaths `./client` and `./server` in all three packages; `"."` unchanged.
2. The `server-only` marker sits behind the `browser` export condition of
   `./server` (web-only guard module), because a direct import throws in Node
   consumers.
3. Mobile keeps its Babel source aliases. The server-only boundary there is a
   Metro resolver refusal, not export conditions.
4. `sideEffects` lists the audited modules: the web guard in every package,
   plus the fail-loud modules in content-pack and lesson-shell. No package
   gets a blanket `false`, because each has a guard module whose import is
   its side effect.
5. The template registry, `selectLesson` and `answer-key` are server-only.
   K12-4 templates load server-side; clients get the prepared lesson only.
6. Web server modules switch to `./server`. Services and tests are unchanged.
7. A `./gallery` subpath holds the design-system fixtures.

## Open decisions

1. **stage-engine root.** It still pulls the content-pack seed scene registry
   (`./scenes`) into web learner-stage client chunks through `agent-boundary`.
   That is outside BK-F1's package list. Options:
   - give stage-engine a `./client` entry, or move `agent-boundary` behind a
     server subpath;
   - set `sideEffects` there after the same audit.

   The Gate B report gives the measured cost.
2. **Locale certification.** It stays on `"."` and `./server`, so K-T0's
   registry can grow there. A pure gate helper can be added to `./client`
   when a client needs it.
3. **Mobile `science-engine` import.** `apps/mobile` imports
   `@aivo/content-pack/science-engine`, which is not in the exports map; it
   works only through the Babel alias. The same names are in `./client`.
   FE-S2 can switch it.
