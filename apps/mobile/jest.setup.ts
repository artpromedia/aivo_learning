/**
 * Jest setup for super-app component tests. Mocks the native modules that aren't
 * available under the jsdom/node test runtime so screens render in isolation.
 * The shared `@/lib/api` layer should be mocked per-test to return fixtures, so
 * acceptance tests assert UI behavior against known backend responses without a
 * live network.
 */
// @testing-library/react-native v13+ registers its Jest matchers automatically
// on import — the old `extend-expect` entry point no longer exists.

// Cold CI runners take >1s (RNTL's default waitFor timeout) to settle the
// first async fixture load of a heavy screen (proven by the assessment-gate
// suite flaking on ubuntu runners while green locally). Raise the ceiling —
// assertions stay exactly as strict; only the patience changes.
import { configure } from "@testing-library/react-native";
configure({ asyncUtilTimeout: 10_000 });

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => undefined),
    removeItem: jest.fn(async () => undefined),
    getAllKeys: jest.fn(async () => []),
    multiGet: jest.fn(async () => []),
    multiSet: jest.fn(async () => undefined),
    multiRemove: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
  },
}));

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => undefined),
  deleteItemAsync: jest.fn(async () => undefined),
}));

jest.mock("expo-linear-gradient", () => ({ LinearGradient: "LinearGradient" }));

jest.mock("react-native-keyboard-controller", () => require("react-native-keyboard-controller/jest"));

// expo-file-system/legacy backs the crash reporter's persisted queue (guarded
// require in src/crashReport.ts). An in-memory fake keeps the persistence
// path testable without native bindings.
jest.mock(
  "expo-file-system/legacy",
  () => {
    const store = new Map<string, string>();
    return {
      documentDirectory: "file:///docs/",
      writeAsStringAsync: jest.fn(async (p: string, c: string) => {
        store.set(p, c);
      }),
      readAsStringAsync: jest.fn(async (p: string) => {
        const v = store.get(p);
        if (v === undefined) throw new Error("ENOENT");
        return v;
      }),
      deleteAsync: jest.fn(async (p: string) => {
        store.delete(p);
      }),
      __store: store,
    };
  },
  { virtual: true },
);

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
