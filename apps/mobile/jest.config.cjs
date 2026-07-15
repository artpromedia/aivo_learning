/**
 * Component / acceptance test harness for the super-app (React Native).
 *
 * Dep-gated: the harness deps are not committed to package.json (they would
 * drift the standalone package-lock.json and fight the pnpm workspace's React
 * 19). apps/mobile is npm-standalone (NOT in pnpm-workspace.yaml — a
 * `pnpm --filter aivo-mobile <cmd>` silently no-ops with exit 0). Enable with
 * the version-pinned recipe (verified 2026-07: latest jest@30 breaks against
 * jest-expo@52's runtime — `clearMocksOnScope is not a function`):
 *   cd apps/mobile
 *   npm install --no-save --legacy-peer-deps jest@29.7.0 jest-expo@52.0.6 \
 *     @testing-library/react-native@12.9.0 react-test-renderer@18.3.1 @types/jest@29.5.14
 *   npm run test:components
 *
 * The pure-logic + contract tests (`cd apps/mobile && npm test`) need no extra
 * deps and run today via Node's native type stripping.
 */
// Keep the preset's asset/module mappings and extend them (a plain
// moduleNameMapper key would REPLACE the preset's, dropping its asset stubs).
const expoPreset = require("jest-expo/jest-preset");

module.exports = {
  preset: "jest-expo",
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  // Babel injects @babel/runtime helper imports resolved relative to the
  // SOURCE file. Shared sources under ../web live in the pnpm workspace where
  // that package isn't hoisted — map the helpers to this app's copy.
  moduleNameMapper: {
    "^@babel/runtime/(.*)$": "<rootDir>/node_modules/@babel/runtime/$1",
    // Shared ../web sources must not resolve the web app's React 19 copy —
    // a second React makes every hook read null. Pin to this app's React.
    "^react$": "<rootDir>/node_modules/react",
    "^react/(.*)$": "<rootDir>/node_modules/react/$1",
    // Workspace packages use ESM-style `./x.js` relative imports in TS
    // sources; strip the extension so jest resolves the .ts files (Metro
    // does the same via its resolver).
    "^(\\.{1,2}/.*)\\.js$": "$1",
  },
  testMatch: ["<rootDir>/src/__tests__/components/**/*.test.tsx"],
  moduleNameMapper: {
    ...(expoPreset.moduleNameMapper ?? {}),
    // Shared web sources (@/ → ../../apps/web/src) are transformed by THIS
    // app's babel config, so their injected @babel/runtime helpers — and react
    // itself — must resolve from THIS app's node_modules. The pnpm-managed
    // apps/web tree doesn't expose those packages to jest, and resolving a
    // second React copy from there would break hooks at runtime.
    "^@babel/runtime/(.*)$": "<rootDir>/node_modules/@babel/runtime/$1",
    "^react$": "<rootDir>/node_modules/react",
    "^react/(.*)$": "<rootDir>/node_modules/react/$1",
    "^react-native$": "<rootDir>/node_modules/react-native",
  },
  transformIgnorePatterns: [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg))",
  ],
};
