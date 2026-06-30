/**
 * Component / acceptance test harness for the super-app (React Native).
 *
 * Dep-gated: requires `jest-expo`, `@testing-library/react-native`,
 * `react-test-renderer`, `@types/jest` (not committed to package.json because they
 * don't resolve through this environment's registry proxy and would drift
 * pnpm-lock.yaml). Enable with:
 *   pnpm --filter @aivo/mobile add -D jest-expo @testing-library/react-native react-test-renderer @types/jest
 *   pnpm --filter @aivo/mobile run test:components
 *
 * The pure-logic + contract tests (`pnpm --filter @aivo/mobile test`) need no
 * deps and run today via Node's native type stripping.
 */
module.exports = {
  preset: "jest-expo",
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
  testMatch: ["<rootDir>/src/__tests__/components/**/*.test.tsx"],
  transformIgnorePatterns: [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg))",
  ],
};
