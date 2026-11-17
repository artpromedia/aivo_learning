import * as React from "react";
import { AccessibilityInfo, Animated, StyleSheet } from "react-native";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { CeremonyState } from "@aivo/tutor-surface-protocol";
import { MasteryCeremony, CompletionCeremony } from "@mobile/components/learner-stage/MasteryCeremony";
import { KnowledgeCollection } from "@mobile/components/learner-stage/KnowledgeCollection";
import { AdultStampComposer } from "@mobile/components/learner-stage/AdultStampComposer";
import { getStampTargets, sendRecognitionStamp, getCompletionRecognition } from "@/lib/api/completion-recognition";
import { recognitionMarkerStore, setRecognitionAccount, purgeRecognitionMarkers } from "@mobile/lib/recognitionStorage";
import { presentationMarkerKey } from "@aivo/stage-runtime/learner/recognition";
import { recognitionFixture as fixture } from "@/components/learner/stage/recognition.fixture";

jest.mock("@mobile/AppContext", () => ({ useApp: () => ({ currentUser: { userId: "account" }, scenario: "populated" }) }));
jest.mock("@/lib/api/completion-recognition", () => ({ getStampTargets: jest.fn(), sendRecognitionStamp: jest.fn(), getCompletionRecognition: jest.fn() }));
jest.mock("@/lib/api/learner-recognition", () => ({ getLearnerRecognition: jest.fn(async () => ({ status: "success", data: { quietMode: false } })) }));
jest.mock("expo-crypto", () => ({ randomUUID: () => "447f759f-d5ec-53dd-a9ee-5d7b67855963" }));
jest.mock("@mobile/i18n", () => ({ useLocale: () => ({ locale: "en" }), useTranslations: (ns: string) => (key: string, vars?: Record<string, unknown>) => {
  let value: unknown = require("../../messages/en.json");
  for (const part of `${ns}.${key}`.split(".")) value = value !== null && typeof value === "object" ? (value as Record<string, unknown>)[part] : undefined;
  if (typeof value !== "string") throw new Error(`Missing message ${ns}.${key}`);
  for (const [name, replacement] of Object.entries(vars ?? {})) value = value.replace(`{${name}}`, String(replacement));
  return value;
} }));

const granted: CeremonyState = { kind: "granted", receipt: fixture.receipt, grant: fixture.grant as Exclude<typeof fixture.grant, string> };
const actions = () => ({ onDone: jest.fn(), onReview: jest.fn(), onCollection: jest.fn() });
const memory = new Map<string, string>();
beforeEach(() => {
  jest.clearAllMocks();
  memory.clear();
  setRecognitionAccount("account");
  jest.mocked(AsyncStorage.getItem).mockImplementation(async (key) => memory.get(key) ?? null);
  jest.mocked(AsyncStorage.setItem).mockImplementation(async (key, value) => { memory.set(key, value); });
  jest.mocked(AsyncStorage.getAllKeys).mockImplementation(async () => [...memory.keys()]);
  jest.mocked(AsyncStorage.multiRemove).mockImplementation(async (keys) => { for (const key of keys) memory.delete(key); });
  jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions").mockImplementation(() => {});
  jest.spyOn(Animated, "timing").mockReturnValue({ start: jest.fn(), stop: jest.fn(), reset: jest.fn() });
});
afterEach(() => jest.restoreAllMocks());

test.each([
  [{ kind: "saving", sessionId: "session-one", queued: false }, "Saving your work."],
  [{ kind: "saving", sessionId: "session-one", queued: true }, "Saved on this device; will sync"],
  [{ kind: "resume-needed", sessionId: "session-one" }, "Return to your lesson to finish saving."],
  [{ kind: "received", receipt: fixture.receipt, grant: "pending" }, "Saving your stars"],
  [{ kind: "received", receipt: fixture.receipt, grant: "ineligible" }, "You finished practice."],
  [granted, "You finished practice."],
] as [CeremonyState, string][])("renders %j truthfully with immediate Done and secondary destinations", async (state, outcome) => {
  const nav = actions();
  const view = render(<MasteryCeremony state={state} accountId="account" {...nav} />);
  expect(view.getByText(outcome)).toBeTruthy();
  expect(view.queryByText(/mastered/i)).toBeNull();
  expect(StyleSheet.flatten(view.getByTestId("ceremony-done").props.style).minHeight).toBeGreaterThanOrEqual(56);
  if (state.kind === "granted") expect(view.getByText("Effort stars: 2")).toBeTruthy();
  else expect(view.queryByText(/Effort stars:|Experience:/)).toBeNull();
  await act(async () => { fireEvent.press(view.getByTestId("ceremony-done")); fireEvent.press(view.getByTestId("ceremony-review")); fireEvent.press(view.getByTestId("ceremony-collection")); });
  expect(nav.onDone).toHaveBeenCalledTimes(1);
  expect(nav.onReview).toHaveBeenCalledTimes(1);
  expect(nav.onCollection).toHaveBeenCalledTimes(1);
});

test("uses a 64px early target, truthful mastery, and no XP for early learners", async () => {
  const view = render(<MasteryCeremony state={{ ...granted, receipt: { ...fixture.receipt, masteryStatus: "mastered" } }} accountId="account" early {...actions()} />);
  expect(StyleSheet.flatten(view.getByTestId("ceremony-done").props.style).minHeight).toBeGreaterThanOrEqual(64);
  expect(view.getByText("You mastered this learning goal.")).toBeTruthy();
  expect(view.queryByText(/Experience:/)).toBeNull();
  await waitFor(() => expect(AsyncStorage.setItem).toHaveBeenCalled());
});

test.each([{ quiet: true }, { reducedMotion: true }])("never animates in %j", async (mode) => {
  render(<MasteryCeremony accountId="account" state={granted} {...mode} {...actions()} />);
  await waitFor(() => expect(AsyncStorage.setItem).toHaveBeenCalled());
  expect(Animated.timing).not.toHaveBeenCalled();
});

test("persists once, updates late grants silently, and does not replay on remount", async () => {
  const view = render(<MasteryCeremony accountId="account" state={{ kind: "received", receipt: fixture.receipt, grant: "pending" }} {...actions()} />);
  await waitFor(() => expect(Animated.timing).toHaveBeenCalledTimes(1));
  expect(AccessibilityInfo.announceForAccessibilityWithOptions).toHaveBeenCalledTimes(1);
  view.rerender(<MasteryCeremony accountId="account" state={granted} {...actions()} />);
  expect(view.getByText("Effort stars: 2")).toBeTruthy();
  expect(Animated.timing).toHaveBeenCalledTimes(1);
  view.unmount();
  render(<MasteryCeremony accountId="account" state={granted} {...actions()} />);
  await act(async () => { await Promise.resolve(); });
  expect(Animated.timing).toHaveBeenCalledTimes(1);
  expect(AccessibilityInfo.announceForAccessibilityWithOptions).toHaveBeenCalledTimes(1);
});

test("failed storage keeps awards visible but never animates", async () => {
  jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error("blocked"));
  const view = render(<MasteryCeremony accountId="account" state={granted} {...actions()} />);
  await act(async () => { await Promise.resolve(); });
  expect(view.getByText("Effort stars: 2")).toBeTruthy();
  expect(Animated.timing).not.toHaveBeenCalled();
});

test("account changes purge markers and reject stale account writes", async () => {
  const store = recognitionMarkerStore("account");
  const key = presentationMarkerKey("account", fixture.receipt.completionId);
  await store.setItem(key, "1");
  setRecognitionAccount("other");
  await purgeRecognitionMarkers("account");
  expect(memory.size).toBe(0);
  await expect(store.setItem(key, "1")).rejects.toThrow("account changed");
});

test("local settlement never recovers or displays awards", async () => {
  const view = render(<CompletionCeremony accountId="account" learnerId="learner" sessionId="session-one" result={{ sessionId: "session-one", status: "COMPLETED", summary: {} as never, settlement: "settlement-pending", learnerRecognition: fixture }} {...actions()} />);
  await waitFor(() => expect(view.getByText("Saved on this device; will sync")).toBeTruthy());
  expect(view.queryByText(/Effort stars:/)).toBeNull();
  expect(getCompletionRecognition).not.toHaveBeenCalled();
});

test("collection renders only server assets and family/teacher preset notes", () => {
  const collection = { cards: [{ cardId: "unit-fractions", catalogVersion: "recognition-catalog@1", completionId: fixture.receipt.completionId, earnedAt: fixture.receipt.completedAt }], avatarUnlocks: [{ unlockId: "explorer-hat", completionId: fixture.receipt.completionId, acquiredAt: fixture.receipt.completedAt }], stamps: ["family", "teacher"].map((role, index) => ({ stampId: `447f759f-d5ec-53dd-a9ee-5d7b6785596${index}`, completionId: fixture.receipt.completionId, senderRole: role as "family" | "teacher", preset: "kept-going" as const, createdAt: fixture.receipt.completedAt })) };
  const view = render(<KnowledgeCollection collection={collection} />);
  expect(view.getByText("Unit fractions")).toBeTruthy();
  expect(view.getByText("One equal part of a whole is a unit fraction.")).toBeTruthy();
  expect(view.getByText("Explorer Hat unlocked")).toBeTruthy();
  expect(view.getByText("A note from your family: Kept going")).toBeTruthy();
  expect(view.getByText("A note from your teacher: Kept going")).toBeTruthy();
  expect(JSON.stringify(view.toJSON())).not.toContain("447f759f");
  view.rerender(<KnowledgeCollection collection={{ cards: [], avatarUnlocks: [], stamps: [] }} />);
  expect(view.getByText("Your earned cards and avatar choices will appear here.")).toBeTruthy();
  view.rerender(<KnowledgeCollection collection={{ ...collection, stamps: [{ ...collection.stamps[0], senderName: "Private" }] } as never} />);
  expect(view.toJSON()).toBeNull();
  view.rerender(<KnowledgeCollection />);
  expect(view.toJSON()).toBeNull();
});

const targets = { status: "success" as const, data: { learnerId: "learner", targets: [{ completionId: fixture.receipt.completionId, sessionId: "session-one", grantedAt: fixture.receipt.completedAt, alreadySent: false }] } };
test("receipt disclosure shows localized fields and counts without identities, and hides early XP", async () => {
  const view = render(<MasteryCeremony accountId="account" state={granted} {...actions()} />);
  await act(async () => { fireEvent.press(view.getByTestId("ceremony-details")); });
  const receipt = within(view.getByTestId("ceremony-receipt"));
  expect(receipt.getByText("Completed at")).toBeTruthy();
  expect(receipt.getByText(new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(fixture.receipt.completedAt)))).toBeTruthy();
  expect(receipt.getByText("Experience points")).toBeTruthy();
  expect(receipt.getByText("Knowledge cards")).toBeTruthy();
  expect(receipt.getByText("Avatar unlocks")).toBeTruthy();
  expect(receipt.queryByText(fixture.receipt.completionId)).toBeNull();
  expect(receipt.queryByText(fixture.receipt.sessionId)).toBeNull();
  view.rerender(<MasteryCeremony accountId="account" state={granted} early {...actions()} />);
  expect(within(view.getByTestId("ceremony-receipt")).queryByText("Experience points")).toBeNull();
  view.rerender(<MasteryCeremony accountId="account" state={{ kind: "received", receipt: fixture.receipt, grant: "pending" }} {...actions()} />);
  expect(within(view.getByTestId("ceremony-receipt")).queryByText("Effort stars")).toBeNull();
});
test("composer sends once on double taps, reuses command on retry and handles already-sent", async () => {
  jest.mocked(getStampTargets).mockResolvedValue(targets);
  let finish!: (value: Awaited<ReturnType<typeof sendRecognitionStamp>>) => void;
  jest.mocked(sendRecognitionStamp).mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }))
    .mockResolvedValueOnce({ status: "error", error: { code: "SVC_409", message: "sent", details: { error: "stamp_already_sent" } } });
  const view = render(<AdultStampComposer learnerId="learner" />);
  const button = await view.findByRole("button", { name: "Kept going" });
  expect(view.getAllByRole("button")).toHaveLength(4);
  expect(view.queryByRole("textbox" as never)).toBeNull();
  await act(async () => { for (let i = 0; i < 20; i++) fireEvent.press(button); });
  expect(sendRecognitionStamp).toHaveBeenCalledTimes(1);
  await act(async () => finish({ status: "error", error: { code: "NETWORK", message: "offline" } }));
  expect(view.getByRole("alert")).toBeTruthy();
  await act(async () => fireEvent.press(button));
  expect(jest.mocked(sendRecognitionStamp).mock.calls[0]).toEqual(jest.mocked(sendRecognitionStamp).mock.calls[1]);
  expect(view.getByText("Note sent")).toBeTruthy();
  for (const preset of ["kept-going", "used-a-strategy", "great-effort", "finished-practice"]) {
    expect(view.getByTestId(`stamp-${fixture.receipt.completionId}-${preset}`).props.accessibilityState.disabled).toBe(true);
  }
});

test("composer handles empty targets and read errors without enabling drafts", async () => {
  jest.mocked(getStampTargets).mockResolvedValueOnce({ status: "success", data: { learnerId: "learner", targets: [] } })
    .mockResolvedValueOnce({ status: "error", error: { code: "SVC_403", message: "denied" } });
  const view = render(<AdultStampComposer learnerId="learner" />);
  expect(await view.findByText("No eligible completed sessions yet.")).toBeTruthy();
  expect(view.queryByRole("button")).toBeNull();
  view.rerender(<AdultStampComposer learnerId="other" />);
  expect(await view.findByRole("alert")).toBeTruthy();
  expect(view.queryByRole("button", { name: "Kept going" })).toBeNull();
});
