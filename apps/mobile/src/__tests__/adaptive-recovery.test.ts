/** Synthetic native adapter and shared production-import contract; not device UI evidence. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pendingPrepare, prepareIntentKey } from "../../../web/src/lib/lesson-shell/prepareIntent.ts";
import { lessonRecovery } from "../../../web/src/lib/lesson-shell/recovery.ts";

test("native secure-store interface recovers a fresh launch without global crypto or localStorage", async () => {
  const records = new Map<string, string>();
  const store = { async getItem(k: string) { return records.get(k) ?? null; }, async setItem(k: string, v: string) { records.set(k, v); }, async removeItem(k: string) { records.delete(k); } };
  const key = prepareIntentKey("learner-native", "nova", "lesson");
  const intent = await pendingPrepare(store, key, { startFresh: true }, () => "native-durable-key");
  assert.deepEqual(await pendingPrepare(store, key), intent);
  assert.notEqual(prepareIntentKey("other-learner", "nova", "lesson"), key);
  assert.equal(lessonRecovery({ code: "instruction_profile_unavailable" }).kind, "profile");
  assert.equal(lessonRecovery({ code: "SERVICE_UNREACHABLE" }).kind, "transport");
});

test("shipping native screen imports the canonical hook, durable prepare adapter, and translated typed recovery", () => {
  const screen = readFileSync(new URL("../screens/TutorStage.tsx", import.meta.url), "utf8");
  assert.ok(screen.includes('from "@/lib/lesson-shell/useLessonSession"'));
  assert.ok(screen.includes("prepareIntentStore: secureKeyValueStore"));
  assert.ok(screen.includes("session.recovery.kind"));
  for (const locale of ["en", "ar", "de", "es", "fr", "hi", "ja", "ko", "pt", "zh"]) {
    const messages = JSON.parse(readFileSync(new URL(`../../../web/messages/${locale}.json`, import.meta.url), "utf8"));
    for (const kind of ["transport", "policy", "qualification", "profile", "content", "generation", "dependency"]) assert.ok(messages.learner.lesson.recovery[kind]);
  }
});
