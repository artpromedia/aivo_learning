/**
 * C04 — the lesson-shell pending attempt key, remembered on the DEVICE.
 *
 * The shared `useLessonSession` hook (consumed here by the `@/` alias) keeps
 * one attempt key per attempt across transport retries; after a lost answer
 * response the resubmission of the same work must go out under the SAME key
 * so the server replays the committed verdict instead of scoring attempt #2.
 * On web that record lives in localStorage; React Native has no
 * localStorage, so this adapter is injected through
 * `useLessonSession({ pendingAttemptStore })` in TutorStage.tsx and the
 * record survives an app kill + relaunch.
 *
 * Backed by the SAME SecureStore KeyValueStore adapter the offline outbox and
 * lesson cache use (src/lib/offline.ts). One small per-session record
 * (well under SecureStore's ~2 KB per-value cap); cleared the moment the
 * verdict lands, the step advances, or the server refuses the key.
 */
import { createKeyValuePendingAttemptStore } from "@/lib/lesson-shell/pendingAttemptStore";
import type { PendingAttemptStore } from "@/lib/lesson-shell/pendingAttemptStore";
import { secureKeyValueStore } from "./secureStorage";

export const pendingAttemptStore: PendingAttemptStore = createKeyValuePendingAttemptStore(secureKeyValueStore);
