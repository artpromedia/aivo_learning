import * as React from "react";
import fs from "node:fs";
import path from "node:path";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { LessonLockMode } from "@mobile/lessonLock/lessonLockController";

const mockStartLessonLock = jest.fn<Promise<LessonLockMode>, []>();
const mockStopLessonLock = jest.fn(async () => undefined);
const mockLoadDeviceCredentials = jest.fn(async () => ({
  deviceId: "pad-1",
  enrollToken: "tok-1",
}));
const mockAutoEnroll = jest.fn(async () => "none" as const);
const mockNotifyFocusRelease = jest.fn();

const mockPolicy = {
  enabled: true,
  lockOnSessionStart: true,
  unlockOn: "lesson_complete" as const,
  allowTeacherOverride: true,
  maxSessionMinutes: null,
};

jest.mock("../../../modules/lesson-lock", () => ({
  isLessonLockNativeAvailable: () => true,
  startLessonLock: () => mockStartLessonLock(),
  stopLessonLock: () => mockStopLessonLock(),
}));

jest.mock("@mobile/lessonLock/deviceEnrollment", () => ({
  loadDeviceCredentials: () => mockLoadDeviceCredentials(),
}));

jest.mock("@mobile/lessonLock/enrollment", () => ({
  autoEnroll: () => mockAutoEnroll(),
}));

jest.mock("@mobile/focus/FocusDeviceAgentProvider", () => ({
  useFocusExternalReleaseNotifier: () => mockNotifyFocusRelease,
}));

jest.mock("@mobile/lib/secureStorage", () => {
  const store = new Map<string, string>();
  return {
    secureKeyValueStore: {
      getItem: jest.fn(async (k: string) => store.get(k) ?? null),
      setItem: jest.fn(async (k: string, v: string) => { store.set(k, v); }),
      removeItem: jest.fn(async (k: string) => { store.delete(k); }),
    },
  };
});

import { LocaleProvider } from "@mobile/i18n";
import {
  LessonLockProvider,
  lessonLockPresentation,
  useLessonLock,
} from "@mobile/lessonLock/LessonLockProvider";

const enMessages = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, "../../../../web/messages/en.json"), "utf8"),
) as { learner: { lessonLock: Record<string, string> } };
const copy = enMessages.learner.lessonLock;

function Harness({ onReady }: { onReady: (api: ReturnType<typeof useLessonLock>) => void }) {
  const api = useLessonLock();
  React.useEffect(() => {
    onReady(api);
  }, [api, onReady]);
  return null;
}

describe("LessonLockProvider honest mode presentation (F14 / FD-04)", () => {
  it("renders nothing when idle", () => {
    expect(lessonLockPresentation("idle", null)).toBeNull();
  });

  it("claims Lesson Lock on ONLY for locked + lock_task", () => {
    expect(lessonLockPresentation("locked", "lock_task")).toEqual({
      pillKey: "pill",
      pillA11yKey: "pillA11y",
      modalBodyKey: "modalBody",
      icon: "🔒",
      allowOverride: true,
    });
  });

  it("shows screen pinning copy (never device lock) for pinned + screen_pinning", () => {
    expect(lessonLockPresentation("pinned", "screen_pinning")).toEqual({
      pillKey: "pinnedPill",
      pillA11yKey: "pinnedPillA11y",
      modalBodyKey: "pinnedModalBody",
      icon: null,
      allowOverride: true,
    });
  });

  it("never claims locked and disables override modal when unavailable", () => {
    expect(lessonLockPresentation("unavailable", "unavailable")).toEqual({
      pillKey: "unavailablePill",
      pillA11yKey: "unavailablePill",
      modalBodyKey: null,
      icon: null,
      allowOverride: false,
    });
    // Defense in depth: even a mismatched phase/mode never claims locked.
    expect(lessonLockPresentation("locked", "unavailable")?.pillKey).toBe("unavailablePill");
    expect(lessonLockPresentation("locked", "unavailable")?.allowOverride).toBe(false);
  });

  it("defines pinned and unavailable lessonLock keys in all 10 locales", () => {
    const locales = ["en", "es", "fr", "de", "pt", "zh", "ar", "hi", "ja", "ko"];
    const messagesDir = path.resolve(__dirname, "../../../../web/messages");
    for (const loc of locales) {
      const json = JSON.parse(fs.readFileSync(path.join(messagesDir, `${loc}.json`), "utf8")) as {
        learner?: { lessonLock?: Record<string, string> };
      };
      const block = json.learner?.lessonLock;
      expect(block?.pinnedPill).toBeTruthy();
      expect(block?.pinnedPillA11y).toBeTruthy();
      expect(block?.pinnedModalBody).toBeTruthy();
      expect(block?.unavailablePill).toBeTruthy();
    }
  });
});

describe("LessonLockProvider rendered pill per phase (Finding 57(b))", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    mockStartLessonLock.mockReset();
    mockStopLessonLock.mockReset();
    mockLoadDeviceCredentials.mockClear();
    global.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/devices/sync")) {
        return {
          status: 200,
          ok: true,
          json: async () => ({
            data: {
              policies: [
                {
                  action: "add",
                  scope: "device",
                  version: 1,
                  config: { lessonLock: mockPolicy },
                },
              ],
              lockSession: null,
            },
          }),
        } as Response;
      }
      if (url.includes("/api/devices/lock-sessions")) {
        return {
          status: 200,
          ok: true,
          json: async () => ({ data: { session: { id: "ls-render-1" } } }),
        } as Response;
      }
      return { status: 200, ok: true, json: async () => ({}) } as Response;
    }) as typeof fetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  async function mountProvider() {
    let latest!: ReturnType<typeof useLessonLock>;
    const view = render(
      <LocaleProvider initialLocale="en">
        <LessonLockProvider>
          <Harness onReady={(api) => { latest = api; }} />
        </LessonLockProvider>
      </LocaleProvider>,
    );
    await waitFor(() => expect(latest?.enabled).toBe(true));
    return { view, getApi: () => latest };
  }

  it("renders neither pill nor unavailable badge in idle phase", async () => {
    await mountProvider();
    expect(screen.queryByTestId("lesson-lock-pill")).toBeNull();
    expect(screen.queryByTestId("lesson-lock-unavailable")).toBeNull();
    expect(screen.queryByText(copy.modalTitle)).toBeNull();
  });

  it("renders interactive Lesson Lock pill and lock modal body in locked (lock_task) phase", async () => {
    mockStartLessonLock.mockResolvedValueOnce("lock_task");
    const { getApi } = await mountProvider();

    await act(async () => {
      await getApi().beginLesson("learner-1", "lesson-locked");
    });

    const pill = await screen.findByTestId("lesson-lock-pill");
    expect(pill.props.accessibilityRole).toBe("button");
    expect(screen.getByText(`🔒 ${copy.pill}`)).toBeTruthy();
    expect(screen.queryByTestId("lesson-lock-unavailable")).toBeNull();

    fireEvent.press(pill);
    expect(await screen.findByText(copy.modalBody)).toBeTruthy();
  });

  it("renders interactive Screen pinned pill (no lock icon/copy) and pinned modal body in pinned (screen_pinning) phase", async () => {
    mockStartLessonLock.mockResolvedValueOnce("screen_pinning");
    const { getApi } = await mountProvider();

    await act(async () => {
      await getApi().beginLesson("learner-1", "lesson-pinned");
    });

    const pill = await screen.findByTestId("lesson-lock-pill");
    expect(pill.props.accessibilityRole).toBe("button");
    expect(screen.getByText(copy.pinnedPill)).toBeTruthy();
    expect(screen.queryByText(`🔒 ${copy.pill}`)).toBeNull();
    expect(screen.queryByTestId("lesson-lock-unavailable")).toBeNull();

    fireEvent.press(pill);
    expect(await screen.findByText(copy.pinnedModalBody)).toBeTruthy();
  });

  it("renders non-interactive unavailable badge (no lock pill, no override modal) in unavailable phase", async () => {
    mockStartLessonLock.mockResolvedValueOnce("unavailable");
    const { getApi } = await mountProvider();

    await act(async () => {
      await getApi().beginLesson("learner-1", "lesson-unavail");
    });

    const badge = await screen.findByTestId("lesson-lock-unavailable");
    expect(badge.props.accessibilityRole).toBe("text");
    expect(screen.getByText(copy.unavailablePill)).toBeTruthy();
    expect(screen.queryByTestId("lesson-lock-pill")).toBeNull();
    expect(screen.queryByText(`🔒 ${copy.pill}`)).toBeNull();
    expect(screen.queryByText(copy.modalTitle)).toBeNull();
    expect(screen.queryByText(copy.modalBody)).toBeNull();
  });
});
