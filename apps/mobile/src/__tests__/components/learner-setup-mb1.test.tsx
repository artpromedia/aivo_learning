import * as React from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react-native";

// This suite renders the full setup surface repeatedly and takes ~10s when
// the whole component battery runs in parallel workers; jest's default 5s
// PER-TEST budget then flakes the heaviest case (the ask-an-adult flow)
// under load while every run in isolation passes in ~5s total. Budget the
// suite for the contended case — the same fix, at the same layer, as the
// alerts-proxy vitest hookTimeout (docs/focus/implementation-log.md): a
// cached-or-uncontended green is not the schedule CI actually runs.
jest.setTimeout(20_000);

/**
 * My Learning Setup on native (design handoff D4, board 3a · screen id
 * "setup"), the wave-2 write rules verbatim:
 *
 *   1. FLOOR REFUSAL, NO SNAP MOVEMENT: a switch-off of an adult-required
 *      support is sent FIRST and applied only on success. On the 403
 *      adult_approval_required refusal the switch never moves, nothing is
 *      queued, no pref_changed fires, and the "ask an adult" affordance
 *      appears in section four.
 *   2. ADDING SUPPORT IS INSTANT: the switch flips before the network answers.
 *   3. A TRANSPORT FAILURE SAYS "WAITING TO SAVE" and coalesces the patch
 *      into the SecureStore outbox; nothing ever claims "saved" for a write
 *      that did not land.
 *   4. SESSION CHIPS only ever ADD, live in SecureStore, belong to ONE
 *      learner, expire at the day boundary, and clear at session end.
 *   5. The AAC scan-timing and aacEnabled rows drive the learnerProfile
 *      provider's existing sync (live scanner, canonical store).
 */

const mockSetScanning = jest.fn();
const mockSetScanDelayMs = jest.fn();
const mockSetupLogout = jest.fn(async () => {});

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    scenario: "populated",
    currentUser: { userId: "l-1", role: "learner" },
    logout: mockSetupLogout,
  }),
  useSessionUserId: () => "l-1",
}));

jest.mock("@mobile/learnerProfile", () => ({
  useLearnerProfile: () => ({
    tierId: "early",
    setTierId: jest.fn(),
    level: 2,
    setLevel: jest.fn(),
    presentationMode: "supported",
    setPresentationMode: jest.fn(),
    scanning: false,
    setScanning: mockSetScanning,
    audioFirst: false,
    setAudioFirst: jest.fn(),
    scanDelayMs: 1500,
    setScanDelayMs: mockSetScanDelayMs,
    theme: { text: "#1C1733", textMuted: "#5C5470", card: "#FFFFFF", cardBorder: "#ECE7F6", bg: "#FFFFFF" },
    a11y: { hitTarget: 48, reduceMotion: false, showSecondary: true, showTertiary: true },
  }),
}));

// In-memory SecureStore so the session-prefs and outbox layers are observable.
jest.mock("@mobile/lib/secureStorage", () => {
  const map = new Map<string, string>();
  return {
    __storeMap: map,
    secureKeyValueStore: {
      getItem: async (key: string) => map.get(key) ?? null,
      setItem: async (key: string, value: string) => {
        map.set(key, value);
      },
      removeItem: async (key: string) => {
        map.delete(key);
      },
    },
  };
});

const mockTrack = jest.fn();
jest.mock("@/lib/learner-analytics", () => ({
  trackLearnerEvent: (...args: unknown[]) => mockTrack(...args),
}));

type AnyResult = Promise<unknown>;
let mockRead: () => AnyResult;
let mockSave: (learnerId: string, patch: Record<string, unknown>) => AnyResult;
let mockList: () => AnyResult;
let mockCreate: () => AnyResult;
let mockCancel: () => AnyResult;

jest.mock("@/lib/api/learner-preferences", () => {
  const actual = jest.requireActual("@/lib/api/learner-preferences");
  return {
    ...actual,
    getLearnerPreferences: jest.fn(() => mockRead()),
    saveLearnerPreferences: jest.fn((learnerId: string, patch: Record<string, unknown>) =>
      mockSave(learnerId, patch),
    ),
    listAccommodationRequests: jest.fn(() => mockList()),
    createAccommodationRequest: jest.fn(() => mockCreate()),
    cancelAccommodationRequest: jest.fn(() => mockCancel()),
  };
});

import { ACCESSIBILITY_DEFAULTS } from "@aivo/accessibility-contract";
import { LearnerSetup } from "@mobile/screens/LearnerSetup";
import { saveLearnerPreferences, createAccommodationRequest } from "@/lib/api/learner-preferences";
import {
  clearSessionPrefsNative,
  readSessionPrefsNative,
  writeSessionPrefsNative,
} from "@mobile/lib/learnerSetupStore";

const storeMap = (jest.requireMock("@mobile/lib/secureStorage") as { __storeMap: Map<string, string> })
  .__storeMap;

const WAIT = { timeout: 4000 };

const ok = <T,>(data: T) => Promise.resolve({ status: "success" as const, data });
const savedProfile = (patch: Record<string, unknown>) =>
  ok({
    status: "updated" as const,
    learnerId: "l-1",
    prefs: { ...ACCESSIBILITY_DEFAULTS, readAloud: true, ...patch },
  });
const floorRefusal = (fields: string[]) =>
  Promise.resolve({
    status: "error" as const,
    error: {
      code: "SVC_403",
      message: "adult_approval_required",
      ref: "AIVO-403",
      details: { error: "adult_approval_required", fields },
    },
  });
const offline = () =>
  Promise.resolve({
    status: "error" as const,
    error: { code: "NETWORK", message: "offline", ref: "AIVO-NET" },
  });

beforeEach(() => {
  mockTrack.mockClear();
  mockSetScanning.mockClear();
  mockSetScanDelayMs.mockClear();
  (saveLearnerPreferences as jest.Mock).mockClear();
  (createAccommodationRequest as jest.Mock).mockClear();
  storeMap.clear();
  mockRead = () => ok({ prefs: { readAloud: true } });
  mockSave = (_l, patch) => savedProfile(patch);
  mockList = () => ok({ requests: [] });
  mockCreate = () => ok({ id: "req-1", status: "pending", requestedAt: "2026-08-28T10:00:00.000Z" });
  mockCancel = () => ok({ id: "req-1", status: "cancelled", resolvedAt: null });
});

async function renderReady() {
  render(<LearnerSetup />);
  await waitFor(() => expect(screen.getByTestId("pref-row-readAloud")).toBeTruthy(), WAIT);
}

test("floor refusal: the switch never moves, nothing queues, no pref_changed, and the adult affordance appears", async () => {
  mockSave = () => floorRefusal(["readAloud"]);
  await renderReady();

  expect(screen.getByTestId("pref-row-readAloud").props.accessibilityState.checked).toBe(true);
  fireEvent.press(screen.getByTestId("pref-row-readAloud"));

  await waitFor(() => expect(screen.getByTestId("pref-adult-set-readAloud")).toBeTruthy(), WAIT);
  // The control did not move: a support that flips off and returns is the
  // exact confusion the send-first rule prevents.
  expect(screen.getByTestId("pref-row-readAloud").props.accessibilityState.checked).toBe(true);
  // Nothing was queued for replay: the server refused, it did not miss.
  expect(storeMap.has("aivo.learner-prefs-outbox.v1")).toBe(false);
  // No pref_changed: the preference did not change.
  expect(mockTrack).not.toHaveBeenCalledWith(
    "pref_changed",
    expect.objectContaining({ key: "read_aloud", state: "off" }),
  );
  // The honest line and the section-four affordance.
  expect(screen.getByText("An adult needs to say yes to this one.")).toBeTruthy();
  expect(screen.getByTestId("adult-managed-readAloud")).toBeTruthy();
});

test("the ask-an-adult flow files a request, renders the pending row, and cancels it", async () => {
  mockSave = () => floorRefusal(["readAloud"]);
  await renderReady();
  fireEvent.press(screen.getByTestId("pref-row-readAloud"));
  await waitFor(() => expect(screen.getByTestId("adult-managed-readAloud")).toBeTruthy(), WAIT);

  fireEvent.press(screen.getByTestId("adult-ask-readAloud"));
  await waitFor(() => expect(screen.getByTestId("adult-pending-readAloud")).toBeTruthy(), WAIT);
  expect(createAccommodationRequest).toHaveBeenCalledWith({
    learnerId: "l-1",
    kind: "remove_support",
    field: "readAloud",
  });
  expect(mockTrack).toHaveBeenCalledWith(
    "adult_request_created",
    expect.objectContaining({ kind: "remove_support", key: "read_aloud" }),
  );

  fireEvent.press(screen.getByTestId("adult-cancel-req-1"));
  await waitFor(() => expect(screen.queryByTestId("adult-pending-readAloud")).toBeNull(), WAIT);
  expect(mockTrack).toHaveBeenCalledWith(
    "adult_request_cancelled",
    expect.objectContaining({ kind: "remove_support", key: "read_aloud" }),
  );
});

test("adding support is instant and emits pref_changed on", async () => {
  let resolveSave: ((v: unknown) => void) | null = null;
  mockSave = () => new Promise((resolve) => { resolveSave = resolve; });
  await renderReady();

  expect(screen.getByTestId("pref-row-largeText").props.accessibilityState.checked).toBe(false);
  fireEvent.press(screen.getByTestId("pref-row-largeText"));
  // The switch flipped BEFORE the write resolved.
  expect(screen.getByTestId("pref-row-largeText").props.accessibilityState.checked).toBe(true);
  expect(mockTrack).toHaveBeenCalledWith("pref_changed", { key: "large_text", state: "on" });
  await act(async () => {
    resolveSave?.({ status: "success", data: { status: "updated", learnerId: "l-1", prefs: { ...ACCESSIBILITY_DEFAULTS, readAloud: true, largeText: true } } });
  });
});

test("a transport failure keeps the intent in the SecureStore outbox and says waiting to save", async () => {
  mockSave = () => offline();
  await renderReady();

  fireEvent.press(screen.getByTestId("pref-row-dyslexiaFriendlyFont"));
  await waitFor(() => expect(screen.getByTestId("pref-pending-dyslexiaFriendlyFont")).toBeTruthy(), WAIT);
  // Both the live-region notice and the per-row marker say it (never "saved").
  expect(screen.getAllByText(/Waiting to save/).length).toBeGreaterThan(0);
  await waitFor(() => expect(storeMap.has("aivo.learner-prefs-outbox.v1")).toBe(true), WAIT);
  const record = JSON.parse(storeMap.get("aivo.learner-prefs-outbox.v1")!);
  expect(record.learnerId).toBe("l-1");
  expect(record.patch.dyslexiaFriendlyFont).toBe(true);
});

test("session chips only ever add, persist to SecureStore, and un-choosing deletes the override", async () => {
  await renderReady();

  fireEvent.press(screen.getByTestId("session-chip-quietCelebration"));
  expect(mockTrack).toHaveBeenCalledWith("session_choice", { key: "quiet_celebration", state: "on" });
  await waitFor(() => expect(storeMap.has("aivo.session-prefs.v1")).toBe(true), WAIT);
  const record = JSON.parse(storeMap.get("aivo.session-prefs.v1")!);
  expect(record.learnerId).toBe("l-1");
  expect(record.prefs).toEqual({ quietCelebration: true });

  fireEvent.press(screen.getByTestId("session-chip-quietCelebration"));
  expect(mockTrack).toHaveBeenCalledWith("session_choice", { key: "quiet_celebration", state: "off" });
  await waitFor(() => expect(storeMap.has("aivo.session-prefs.v1")).toBe(false), WAIT);
});

test("session chips belong to one learner, expire at the day boundary, and clear at session end", async () => {
  await writeSessionPrefsNative("l-1", { quietCelebration: true });
  // Another learner on the same device reads nothing.
  expect(await readSessionPrefsNative("l-2")).toEqual({});
  // The owner reads it back today.
  expect(await readSessionPrefsNative("l-1")).toEqual({ quietCelebration: true });

  // A record from an earlier day is discarded AND deleted: "resets tonight"
  // is enforced, not promised.
  const stale = JSON.parse(storeMap.get("aivo.session-prefs.v1")!);
  stale.day = "2000-01-01";
  storeMap.set("aivo.session-prefs.v1", JSON.stringify(stale));
  expect(await readSessionPrefsNative("l-1")).toEqual({});
  expect(storeMap.has("aivo.session-prefs.v1")).toBe(false);

  // Session end (App.tsx teardown) clears whatever is left.
  await writeSessionPrefsNative("l-1", { reducedMotion: true });
  await clearSessionPrefsNative();
  expect(storeMap.has("aivo.session-prefs.v1")).toBe(false);
});

test("the AAC rows reuse the learnerProfile provider's sync and the shared write path", async () => {
  await renderReady();

  // Scan timing: the stepper drives the provider (live scanner + canonical
  // store write), one step at a time.
  fireEvent.press(screen.getByTestId("setup-scan-slower"));
  expect(mockSetScanDelayMs).toHaveBeenCalledWith(1800);
  expect(mockTrack).toHaveBeenCalledWith("pref_changed", { key: "aac_scan_delay_ms" });

  // AAC method: the shared preferences write, optimistic (no floor can pin it).
  fireEvent.press(screen.getByTestId("setup-aac-eye_gaze"));
  expect(saveLearnerPreferences).toHaveBeenCalledWith("l-1", { aacInputMethod: "eye_gaze" });
  expect(mockTrack).toHaveBeenCalledWith("pref_changed", { key: "aac_input_method" });

  // aacEnabled arms the in-app scanner once the server accepted the change.
  fireEvent.press(screen.getByTestId("pref-row-aacEnabled"));
  await waitFor(() => expect(mockSetScanning).toHaveBeenCalledWith(true), WAIT);
});

test("a failed read is an honest retry, never defaults presented as the learner's setup", async () => {
  mockRead = () =>
    Promise.resolve({
      status: "error" as const,
      error: { code: "SVC_503", message: "down", ref: "AIVO-503" },
    });
  render(<LearnerSetup />);
  await waitFor(() => expect(screen.getByTestId("setup-retry")).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("pref-row-readAloud")).toBeNull();

  // The floor section still renders: it is the shared constant, not a read.
  expect(screen.getByTestId("setup-floor")).toBeTruthy();

  mockRead = () => ok({ prefs: { readAloud: true } });
  fireEvent.press(screen.getByTestId("setup-retry"));
  await waitFor(() => expect(screen.getByTestId("pref-row-readAloud")).toBeTruthy(), WAIT);
});

test("all nine floor chips render from the shared SUPPORT_FLOOR, no numbered level anywhere", async () => {
  await renderReady();
  for (const id of [
    "help",
    "break",
    "read_aloud",
    "repeat",
    "show_differently",
    "scratchpad",
    "aac_input",
    "save_exit",
    "emergency_help",
  ]) {
    expect(screen.getByTestId(`floor-chip-${id}`)).toBeTruthy();
  }
  expect(screen.queryByText(/SUPPORT LEVEL/i)).toBeNull();
});

test("RT-09: My Learning Setup (the tablet rail's Settings) has a sign-out", async () => {
  await renderReady();
  fireEvent.press(screen.getByTestId("learner-setup-sign-out"));
  expect(mockSetupLogout).toHaveBeenCalledTimes(1);
});
