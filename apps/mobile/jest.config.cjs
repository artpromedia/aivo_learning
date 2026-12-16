/**
 * Component / acceptance test harness for the super-app (React Native).
 *
 * The harness deps are pinned in package.json + package-lock.json (jest 29.7 +
 * jest-expo ~54 + @testing-library/react-native 13 + react-test-renderer
 * 19.1.0 — the React 19.1 / Expo SDK 54 line), so a plain `npm ci` installs
 * everything and `npm run test:components` just runs. apps/mobile is
 * npm-standalone (NOT in pnpm-workspace.yaml — a `pnpm --filter aivo-mobile
 * <cmd>` silently no-ops with exit 0). jest stays on 29.x: jest-expo 54's
 * runtime is built against the jest 29 internals (babel-jest/jest-snapshot
 * ^29 in its dependency tree).
 *
 * The pure-logic + contract tests (`cd apps/mobile && npm test`) need no extra
 * deps and run today via Node's native type stripping.
 */
// Keep the preset's asset/module mappings and extend them (a plain
// moduleNameMapper key would REPLACE the preset's, dropping its asset stubs).
const expoPreset = require("jest-expo/jest-preset");

module.exports = {
  preset: "jest-expo",
  // Memory bound for a long run. Each test file leaves some heap behind in the
  // process that ran it, and with one worker jest runs every file in its own
  // main process: measured here, that process passed 3 GB before the 319
  // files were done, and the Mobile workflow died at the runner's 2 GB heap
  // limit 800 s in (run 44825438935). Setting a limit makes jest always use
  // worker processes (it never runs in band when one is set) and replace a
  // worker once its heap is above the limit after a test file, so no process
  // lives long enough to reach the heap limit.
  workerIdleMemoryLimit: "1200MB",
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  testMatch: [
    "<rootDir>/src/__tests__/components/**/*.test.tsx",
    "<rootDir>/src/__tests__/screens/**/*.test.tsx",
    "<rootDir>/src/__tests__/App-shell.test.tsx",
    "<rootDir>/src/components/stage/**/__tests__/**/*.test.tsx",
    "<rootDir>/src/components/teaching/**/__tests__/**/*.test.tsx",
    "<rootDir>/src/components/teaching/domains/**/*.test.tsx",
  ],
  // ONE mapper object only — a duplicate `moduleNameMapper` key silently
  // replaces the earlier one (that bug dropped the `.js`-strip rule and
  // broke every suite importing a workspace package).
  moduleNameMapper: {
    ...(expoPreset.moduleNameMapper ?? {}),
    "^@aivo/prelearner$": "<rootDir>/../../packages/prelearner/src/index",
    "^@aivo/prelearner/(.*)$": "<rootDir>/../../packages/prelearner/src/$1",
    // Shared web sources (@/ → ../../apps/web/src) are transformed by THIS
    // app's babel config, so their injected @babel/runtime helpers — and react
    // itself — must resolve from THIS app's node_modules. The pnpm-managed
    // apps/web tree doesn't expose those packages to jest, and resolving a
    // second React copy from there would break hooks at runtime.
    "^@babel/runtime/(.*)$": "<rootDir>/node_modules/@babel/runtime/$1",
    "^react$": "<rootDir>/node_modules/react",
    "^react/(.*)$": "<rootDir>/node_modules/react/$1",
    "^react-native$": "<rootDir>/node_modules/react-native",
    // babel-preset-expo (SDK 54) rewrites process.env.EXPO_PUBLIC_* into
    // imports of the `expo/virtual/env` virtual module. Shared web sources
    // (@/ → ../../apps/web/src) get that import injected too, and it cannot
    // resolve from the pnpm-managed apps/web tree — force it to THIS app's
    // expo install (same reasoning as the react/react-native pins above).
    "^expo/virtual/env$": "<rootDir>/node_modules/expo/virtual/env.js",
    "^@aivo/adult-journeys$": "<rootDir>/../../packages/adult-journeys/src/index.ts",
    "^@aivo/brand/tier-themes$": "<rootDir>/../../packages/brand/src/generated/tier-themes.ts",
    "^@aivo/learner-ui/presentation$": "<rootDir>/../../packages/learner-ui/src/presentation/safeUnknown.ts",
    "^@aivo/learner-ui/math-keypad$": "<rootDir>/../../packages/learner-ui/src/mathKeypadModel.ts",
    "^@aivo/learner-ui/regulation-supports$": "<rootDir>/../../packages/learner-ui/src/regulationSupportsModel.ts",
    // Workspace packages use ESM-style `./x.js` relative imports in TS
    // sources; strip the extension so jest resolves the .ts files (Metro
    // does the same via its resolver).
    "^(\\.{1,2}/.*)\\.js$": "$1",
  },
  transformIgnorePatterns: [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg))",
  ],
};
