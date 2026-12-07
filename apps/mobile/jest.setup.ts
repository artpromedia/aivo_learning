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

// Default online network state for components that check expo-network (tests
// exercising offline fallback override this mock locally).
jest.mock("expo-network", () => ({
  useNetworkState: jest.fn(() => ({ isConnected: true, isInternetReachable: true })),
  getNetworkStateAsync: jest.fn(async () => ({ isConnected: true, isInternetReachable: true })),
}));

// Default expo-video mock for RNTL component tests (AG2 / EX6); video tests
// override or inspect player calls directly.
jest.mock("expo-video", () => {
  const React = require("react");
  const { View } = require("react-native");
  const useVideoPlayer = jest.fn((_source: unknown, setup?: (player: Record<string, unknown>) => void) => {
    const ref = React.useRef(null) as { current: Record<string, unknown> | null };
    if (!ref.current) {
      const listeners = new Map<string, Set<(payload?: unknown) => void>>();
      const player: Record<string, unknown> = {
        playing: false,
        currentTime: 0,
        duration: 90,
        playbackRate: 1,
        timeUpdateEventInterval: 0,
        loop: false,
        muted: false,
        status: "readyToPlay",
        play: jest.fn(() => {
          player.playing = true;
        }),
        pause: jest.fn(() => {
          player.playing = false;
        }),
        seekBy: jest.fn((delta: number) => {
          player.currentTime = Math.max(0, Number(player.currentTime) + delta);
        }),
        replay: jest.fn(() => {
          player.currentTime = 0;
        }),
        addListener: jest.fn((event: string, cb: (payload?: unknown) => void) => {
          if (!listeners.has(event)) listeners.set(event, new Set());
          listeners.get(event)!.add(cb);
          return { remove: () => listeners.get(event)?.delete(cb) };
        }),
        __emit: (event: string, payload?: unknown) => {
          for (const cb of listeners.get(event) ?? []) cb(payload);
        },
      };
      setup?.(player);
      ref.current = player;
    }
    return ref.current;
  });
  const VideoView = (props: Record<string, unknown>) =>
    React.createElement(View, {
      testID: props.testID ?? "expo-video-view",
      style: props.style,
      onFirstFrameRender: props.onFirstFrameRender,
    });
  return { useVideoPlayer, VideoView };
});

