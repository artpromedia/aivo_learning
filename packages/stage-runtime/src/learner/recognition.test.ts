import { describe, expect, it } from "vitest";
import { deriveCompletionId } from "@aivo/tutor-surface-protocol";
import type { CeremonyState, RecognitionGrant } from "@aivo/tutor-surface-protocol";
import {
  ceremonyFromCompletion, markCeremonyPresented, presentationMarkerKey, reduceRecognition, shouldPlayCeremony,
} from "./recognition.js";
import type { CeremonyMarkerStore } from "./recognition.js";

const completionId = deriveCompletionId("tenant", "learner", "session");
const otherId = deriveCompletionId("tenant", "learner", "other");
const receipt = { completionId, sessionId: "session", completedAt: "2026-11-17T12:00:00Z", masteryStatus: "pending" as const };
const grant: RecognitionGrant = { completionId, grantedAt: receipt.completedAt, effortStars: 2, earnedCardIds: [], avatarUnlockIds: [] };
const received: CeremonyState = { kind: "received", receipt, grant: "pending" };
const read = { type: "RECOGNITION_READ" as const, completionId, grant };

function memoryStore(): CeremonyMarkerStore {
  const values = new Map<string, string>();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value); } };
}

describe("completion ceremony projection", () => {
  it("requires a scoped wire receipt, not success, summary or local reward telemetry", () => {
    for (const learnerRecognition of [undefined, null, {}, { receipt }, { ...receipt, stars: 3 },
      { receipt: { ...receipt, sessionId: "other" }, grant }, { receipt, grant: { ...grant, completionId: otherId } }]) {
      expect(ceremonyFromCompletion({ sessionId: "session", learnerRecognition })).toEqual({ kind: "saving", sessionId: "session", queued: false });
    }
    expect(ceremonyFromCompletion({ sessionId: "session", queued: true })).toEqual({ kind: "saving", sessionId: "session", queued: true });
    expect(ceremonyFromCompletion({ sessionId: "session", resumeNeeded: true, learnerRecognition: { receipt, grant } })).toEqual({ kind: "resume-needed", sessionId: "session" });
  });
  it("preserves pending, ineligible, practice and mastery outcomes without synthesizing awards", () => {
    for (const masteryStatus of ["pending", "practice-completed", "mastered"] as const) {
      for (const value of ["pending", "ineligible", grant] as const) {
        const projection = { receipt: { ...receipt, masteryStatus }, grant: value };
        const state = ceremonyFromCompletion({ sessionId: "session", learnerRecognition: projection });
        expect(state).toEqual({ kind: typeof value === "string" ? "received" : "granted", ...projection });
      }
    }
  });
});

describe("recognition reducer", () => {
  it("accepts only a matching authoritative grant and preserves the immutable receipt", () => {
    const state = reduceRecognition(received, read);
    expect(state).toEqual({ kind: "granted", receipt, grant });
    expect(state.kind === "granted" && state.receipt).toBe(receipt);
    expect(reduceRecognition(state, { ...read, grant: { ...grant, effortStars: 3 } })).toBe(state);
  });
  it("ignores foreign, malformed, premature or ineligible grants", () => {
    expect(reduceRecognition(received, { ...read, completionId: otherId })).toBe(received);
    expect(reduceRecognition(received, { ...read, grant: { ...grant, completionId: otherId } })).toBe(received);
    expect(reduceRecognition(received, { ...read, grant: { ...grant, effortStars: 4 } })).toBe(received);
    for (const state of [
      { kind: "saving", sessionId: "session", queued: true }, { kind: "resume-needed", sessionId: "session" },
      { ...received, grant: "ineligible" },
    ] as CeremonyState[]) expect(reduceRecognition(state, read)).toBe(state);
  });
  it("does not treat dismissal or stamps as award evidence", () => {
    expect(reduceRecognition(received, { type: "RECOGNITION_DISMISSED", completionId })).toBe(received);
    expect(reduceRecognition(received, { type: "STAMP_RECEIVED", completionId, stampId: completionId })).toBe(received);
  });
});

describe("per-account ceremony presentation", () => {
  it("persists once-per-device playback independently of late grant updates and remounts", async () => {
    const store = memoryStore();
    expect(await shouldPlayCeremony(store, "account", completionId)).toBe(true);
    expect(await markCeremonyPresented(store, "account", completionId)).toBe(true);
    const dismissed = reduceRecognition(received, { type: "RECOGNITION_DISMISSED", completionId });
    expect(reduceRecognition(dismissed, read).kind).toBe("granted");
    expect(await shouldPlayCeremony(store, "account", completionId)).toBe(false);
    expect(await markCeremonyPresented(store, "account", completionId)).toBe(true);
    expect(await shouldPlayCeremony(store, "account", completionId)).toBe(false);
    expect(await shouldPlayCeremony(store, "other-account", completionId)).toBe(true);
    expect(await shouldPlayCeremony(store, "account", otherId)).toBe(true);
    expect(await shouldPlayCeremony(memoryStore(), "account", completionId)).toBe(true);
  });
  it("supports asynchronous native stores and collision-free scoped keys", async () => {
    const sync = memoryStore();
    const store: CeremonyMarkerStore = { getItem: async (key) => sync.getItem(key), setItem: async (key, value) => { await sync.setItem(key, value); } };
    await markCeremonyPresented(store, "account", completionId);
    expect(await shouldPlayCeremony(store, "account", completionId)).toBe(false);
    expect(presentationMarkerKey("a:b", "c")).not.toBe(presentationMarkerKey("a", "b:c"));
  });
  it("fails closed on unavailable storage or missing scope without blocking ceremony data", async () => {
    const failed: CeremonyMarkerStore = { getItem() { throw new Error("unavailable"); }, setItem() { throw new Error("unavailable"); } };
    expect(await shouldPlayCeremony(failed, "account", completionId)).toBe(false);
    expect(await markCeremonyPresented(failed, "account", completionId)).toBe(false);
    const rejected: CeremonyMarkerStore = { getItem: async () => { throw new Error("unavailable"); }, setItem: async () => { throw new Error("unavailable"); } };
    expect(await shouldPlayCeremony(rejected, "account", completionId)).toBe(false);
    expect(await markCeremonyPresented(rejected, "account", completionId)).toBe(false);
    expect(await shouldPlayCeremony(memoryStore(), "", completionId)).toBe(false);
    expect(await markCeremonyPresented(memoryStore(), "account", "")).toBe(false);
    expect(reduceRecognition(received, read).kind).toBe("granted");
  });
});
