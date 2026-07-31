/**
 * Jest setup for super-app component tests. Mocks the native modules that aren't
 * available under the jsdom/node test runtime so screens render in isolation.
 * The shared `@/lib/api` layer should be mocked per-test to return fixtures, so
 * acceptance tests assert UI behavior against known backend responses without a
 * live network.
 */
// @testing-library/react-native v13+ registers its Jest matchers automatically
// on import — the old `extend-expect` entry point no longer exists.

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("expo-linear-gradient", () => ({ LinearGradient: "LinearGradient" }));

// expo-notifications is optional (guarded require in src/push.ts); stub it so
// component trees that reach push code don't fail to resolve under test.
jest.mock(
  "expo-notifications",
  () => ({
    getPermissionsAsync: jest.fn(async () => ({ granted: false })),
    requestPermissionsAsync: jest.fn(async () => ({ granted: false })),
    getDevicePushTokenAsync: jest.fn(async () => ({ type: "ios", data: "tok" })),
    IosAuthorizationStatus: { PROVISIONAL: 1 },
  }),
  { virtual: true },
);
