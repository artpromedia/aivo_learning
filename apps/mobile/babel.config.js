// Expo + module-resolver so the mobile app reuses the repo's single source of
// truth: @/* -> ../../apps/web/src/* (lib/api, contracts), @messages -> the i18n
// catalog, @assets -> shared images, @mobile -> this app's own src.
module.exports = function babelConfig(api) {
  api.cache(true);
  return {
    presets: ["babel-preset-expo"],
    plugins: [
      [
        "module-resolver",
        {
          alias: {
            "@aivo/adult-journeys": "../../packages/adult-journeys/src/index",
            "@aivo/prelearner": "../../packages/prelearner/src",
            "@aivo/tutor-surface-protocol": "../../packages/tutor-surface-protocol/src/index",
            // E2E-02: tutor-svc's Homework Helper contracts (types and vocabularies only, no I/O).
            "@aivo/tutor-svc/homework-contracts": "../../services/tutor-svc/src/lib/homework-contracts",
            "@aivo/stage-runtime/learner/today": "../../packages/stage-runtime/src/learner/today",
            "@aivo/stage-runtime/learner/recognition": "../../packages/stage-runtime/src/learner/recognition",
            "@aivo/stage-runtime/learner": "../../packages/stage-runtime/src/learner/index",
            "@": "../../apps/web/src",
            "@messages": "../../apps/web/messages",
            "@assets": "../../apps/web/public/assets",
            "@mobile": "./src",
            // Canonical locale registry (zero-dependency source): the same single source of
            // truth the web app and backend services consume, aliased to source so Metro
            // transpiles it like any other app file (mirrors the @messages pattern).
            // The numerals subpath first: module-resolver takes the first key that
            // matches, and the bare entry points at a FILE, so it would rewrite
            // "@aivo/i18n-contract/numerals" to ".../src/index/numerals". K-T3's
            // locale numeral parser is reached through lesson-shell and content-pack
            // client code; its only dependency is the i18n-contract root.
            "@aivo/i18n-contract/numerals": "../../packages/i18n-contract/src/numerals",
            "@aivo/i18n-contract": "../../packages/i18n-contract/src/index",
            "@aivo/aivo-intelligence-contracts": "../../packages/aivo-intelligence-contracts/src/index",
            // E2E-13: the option A literacy policy, a dependency-free constant. Only this
            // subpath is aliased; the package's ./server entry is server-only.
            "@aivo/content-variants/literacy": "../../packages/content-variants/src/literacy",
            // Client-side workspace packages the shared apps/web/src code imports.
            // apps/mobile sits outside the pnpm workspace, so these can't resolve from
            // node_modules, so alias each to its source, same pattern as i18n-contract.
            // (@aivo/security itself stays un-aliased: it's server-only; auth.ts mirrors
            // the one constant it needs precisely to avoid pulling it into the RN bundle.
            // Its password-policy-shared SUBPATH is the deliberate exception, a
            // dependency-free contract module (same idea as learner-pin-policy) that
            // password screens import so their hints/gates can't drift from identity-svc.)
            "@aivo/security/password-policy-shared": "../../packages/security/src/password-policy-shared",
            "@aivo/billing-entitlements": "../../packages/billing-entitlements/src/index",
            "@aivo/grade-placement": "../../packages/grade-placement/src/index",
            // Learner Stage: the pure scene engine + the SceneSpec contract,
            // mapped to their source DIRECTORIES so subpath imports
            // (@aivo/content-pack/client, @aivo/content-pack/scene-spec,
            // @aivo/stage-engine/scene-engine) resolve. Never import the bare
            // @aivo/content-pack index in RN code: it loads the seeded packs,
            // the skill-graph seeds and the pack-digest module. Mobile code
            // uses @aivo/content-pack/client, and metro.server-only.js fails
            // the Metro export if a server-only module is reached (BK-F1).
            "@aivo/content-pack": "../../packages/content-pack/src",
            "@aivo/stage-engine": "../../packages/stage-engine/src",
            // The client entry first: module-resolver takes the first key that
            // matches, and the bare entry below points at a FILE, so it would
            // rewrite "@aivo/lesson-shell/client" to ".../src/index/client".
            // The bare root carries the lesson template registry and the
            // answer key; mobile code imports the client entry (BK-F1).
            "@aivo/lesson-shell/client": "../../packages/lesson-shell/src/client",
            "@aivo/lesson-shell": "../../packages/lesson-shell/src/index",
            "@aivo/lesson-studio/client": "../../packages/lesson-studio/src/client",
            "@aivo/studio-slices/core": "../../packages/studio-slices/src/core/index",
            "@aivo/studio-slices/native": "../../packages/studio-slices/src/native/index",
            "@aivo/pedagogy": "../../packages/pedagogy/src/index",
            // Pure scoring functions; its only runtime dependency is the already-aliased intelligence contract.
            "@aivo/scoring": "../../packages/scoring/src/index",
            "@aivo/lesson-media": "../../packages/lesson-media/src/index",
            "@aivo/scratch-pad/canvas-reducer": "../../packages/scratch-pad/src/canvas-reducer",
            "@aivo/scratch-pad/stroke-model": "../../packages/scratch-pad/src/stroke-model",
            "@aivo/scratch-pad/types": "../../packages/scratch-pad/src/types",
            "@aivo/scratch-pad": "../../packages/scratch-pad/src/index",
            "@aivo/aac-bridge/studio-symbols": "../../packages/aac-bridge/src/vocabulary/studioSymbols",
            "@aivo/aac-bridge/switch-scan": "../../packages/aac-bridge/src/SwitchScanController",
            "@aivo/aac-bridge": "../../packages/aac-bridge/src/index",
            "@aivo/accessibility-contract": "../../packages/accessibility-contract/src/index",
            // Cross-platform design system: one token source (colours, type,
            // radii, elevation) and one navigation registry shared with the web app.
            "@aivo/design-tokens": "../../packages/design-tokens/src/index",
            // Generated learner tier palette only; keep the native app on the
            // same warm tier values without importing the full brand package.
            "@aivo/brand/tier-themes": "../../packages/brand/src/generated/tier-themes",
            "@aivo/nav-registry": "../../packages/nav-registry/src/index",
            "@aivo/identity-display": "../../packages/identity-display/src/index",
            "@aivo/state-contract": "../../packages/state-contract/src/index",
            "@aivo/ui-state-contracts": "../../packages/ui-state-contracts/src/index",
            // Canonical IEP wire contracts (types + closed vocabularies only,
            // this app never imports the `/schema` Zod entry, so no runtime
            // dependency is pulled into the RN bundle). Same source-aliasing
            // pattern as every other @aivo/* package above.
            "@aivo/iep-contracts": "../../packages/iep-contracts/src/index",
            // Day-One Adaptive Intelligence state vocabulary + plan/review view
            // models (MOBILE-PARITY-01) — the SAME contract apps/web reads via
            // its pnpm workspace resolution; aliased to source for the same
            // reason as every other @aivo/* package above (apps/mobile sits
            // outside the pnpm workspace). Pure types + pure functions only —
            // no policy, no auth, no server access, so it carries no runtime
            // weight into the RN bundle.
            "@aivo/adaptive-states": "../../packages/adaptive-states/src/index",
            // Role task feed vocabulary + readers (GL-F08). TeacherHome and
            // the other role homes read the REAL feed through this package,
            // so it enters the RN bundle and gets the same source alias as
            // every @aivo/* above. It was the one such import WITHOUT an
            // entry here: it had only a tsconfig `paths` entry, which teaches
            // `tsc` and nothing else, and reached the bundle by resolving
            // through apps/web/node_modules — a package apps/mobile does not
            // declare. Measured, not assumed: the Metro export and the jest
            // suite both succeed without this line today, so it is the stated
            // convention above being applied, not a repair. Zero imports of
            // its own (pure types + pure functions), so no runtime weight.
            "@aivo/role-tasks": "../../packages/role-tasks/src/index",
            // Learner presentation resolution (safe_unknown, the support floor,
            // the representation record). Two entries for the same pure file:
            // the explicit file specifier first, so module-resolver matches it
            // before the shorter prefix and does not append the file segment
            // twice, then the subpath the shared code actually imports.
            // Do NOT alias the bare "@aivo/learner-ui" package root: it is
            // web-DOM React and must never enter the RN bundle. Only this
            // module is safe here, and it stays that way only while it has no
            // imports at all (its own test asserts that).
            "@aivo/learner-ui/presentation/safeUnknown":
              "../../packages/learner-ui/src/presentation/safeUnknown",
            "@aivo/learner-ui/presentation": "../../packages/learner-ui/src/presentation/safeUnknown",
            "@aivo/learner-ui/level-vocabulary": "../../packages/learner-ui/src/levelVocabulary",
            "@aivo/learner-ui/math-keypad": "../../packages/learner-ui/src/mathKeypadModel",
            "@aivo/learner-ui/regulation-supports": "../../packages/learner-ui/src/regulationSupportsModel",
          },
          extensions: [".ts", ".tsx", ".js", ".jsx", ".json", ".png", ".jpg"],
        },
      ],
    ],
  };
};
