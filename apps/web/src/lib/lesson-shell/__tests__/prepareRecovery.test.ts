import { test, expect } from "vitest";
import { pendingPrepare, prepareIntentKey, type PrepareIntentStore } from "../prepareIntent";
import { lessonRecovery } from "../recovery";

test("prepare identity survives restart, timeout and retry including startFresh; switches are isolated", async () => {
  const records = new Map<string, string>();
  const store: PrepareIntentStore = { async getItem(k) { return records.get(k) ?? null; }, async setItem(k, v) { records.set(k, v); }, async removeItem(k) { records.delete(k); } };
  const scope = prepareIntentKey("learner-a", "nova", "lesson");
  const fresh = await pendingPrepare(store, scope, { startFresh: true }, () => "fresh-request-a");
  expect(await pendingPrepare(store, scope)).toEqual(fresh);
  expect(await pendingPrepare(store, scope, { resumeSessionId: "other" })).toEqual(fresh);
  const sibling = await pendingPrepare(store, prepareIntentKey("learner-b", "nova", "lesson"), {}, () => "request-b");
  expect(sibling.prepareRequestId).not.toBe(fresh.prepareRequestId);
  expect(prepareIntentKey("learner-a", "nova", "homework")).not.toBe(scope);
  await store.removeItem(scope);
  expect((await pendingPrepare(store, scope, {}, () => "next-request-a")).prepareRequestId).not.toBe(fresh.prepareRequestId);
});

test("failed durable prepare storage refuses to mint an unremembered launch", async () => {
  const store: PrepareIntentStore = { async getItem() { return null; }, async setItem() { throw new Error("device full"); }, async removeItem() {} };
  await expect(pendingPrepare(store, "scope")).rejects.toThrow("device full");
});

test("overlapping mounts share one persisted launch and stored data cannot override learner identity", async () => {
  const records = new Map<string, string>();
  const store: PrepareIntentStore = { async getItem(k) { return records.get(k) ?? null; }, async setItem(k, v) { await Promise.resolve(); records.set(k, v); }, async removeItem(k) { records.delete(k); } };
  const [a, b] = await Promise.all([pendingPrepare(store, "scope", {}, () => "launch-request-a"), pendingPrepare(store, "scope", {}, () => "launch-request-b")]);
  expect(a).toEqual(b);
  records.set("scope", JSON.stringify({ ...a, learnerId: "other-learner", tutorSlug: "other-tutor" }));
  expect(await pendingPrepare(store, "scope")).toEqual(a);
});

test("policy, qualification, profile, content, generation and transport are not interchangeable", () => {
  expect(lessonRecovery({ code: "SVC_503", details: { code: "instruction_profile_unavailable" } })).toMatchObject({ kind: "profile", action: "retry_resume" });
  expect(lessonRecovery({ code: "SVC_422", details: { code: "instruction_contract_unresolved", reasons: ["approved_profile_or_effective_consent_missing"] } })).toMatchObject({ kind: "policy", retryable: false });
  expect(lessonRecovery({ code: "unqualified_model" }).kind).toBe("qualification");
  expect(lessonRecovery({ code: "lesson_generation_unavailable" }).kind).toBe("generation");
  expect(lessonRecovery({ code: "curriculum_transport_unavailable" }).kind).toBe("transport");
  expect(lessonRecovery({ code: "SVC_422", details: { reasons: ["conformant_content_missing"] } }).kind).toBe("content");
});
