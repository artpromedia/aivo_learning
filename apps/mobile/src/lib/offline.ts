/**
 * Offline composition for the mobile app — the single place where the pure,
 * unit-tested offline primitives (apps/web/src/lib/offline) meet the device:
 * the SecureStore adapter, the shared auth headers, and AppState.
 *
 * Consumers today:
 *   • TutorStage — a lesson-shell completion whose durable write failed is
 *     queued here (idempotent by sessionId; the server replays the summary on
 *     duplicate completes), so an app-kill can't lose the retry. It also puts
 *     each prepared lesson into the lesson cache (a durable local copy — the
 *     shell still needs the server to score, so this is groundwork for
 *     offline resume, not a claim of offline play).
 *
 * Flushing is honest: it happens when the app foregrounds and after a manual
 * retry — the UI copy only promises background retries because
 * startOutboxAutoFlush() really is armed before the promise is shown.
 */
import { AppState } from "react-native";
import { OfflineOutbox } from "@/lib/offline/offlineOutbox";
import { LessonCache } from "@/lib/offline/lessonCache";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import { secureKeyValueStore } from "./secureStorage";

export const outbox = new OfflineOutbox(secureKeyValueStore);
export const lessonCache = new LessonCache(secureKeyValueStore);

/** Replay queued writes with the CURRENT session's bearer token. Safe to call
 *  any time; transient failures keep ops queued for the next flush. */
export async function flushOutbox(): Promise<void> {
  try {
    const auth = authHeaders() as Record<string, string>;
    await outbox.flush({
      fetchFn: fetch,
      // apiUrl("") yields the configured API origin (EXPO_PUBLIC_API_URL).
      apiBase: apiUrl(""),
      authHeader: auth.Authorization,
    });
  } catch {
    /* flush must never throw into UI code — ops stay queued */
  }
}

let autoFlushArmed = false;

/** Arm the foreground auto-flush once (idempotent). Every AppState 'active'
 *  transition drains the queue — the natural "connectivity is likely back"
 *  signal that requires no extra native dependency. */
export function startOutboxAutoFlush(): void {
  if (autoFlushArmed) return;
  autoFlushArmed = true;
  void flushOutbox(); // drain anything left over from a previous run
  AppState.addEventListener("change", (state) => {
    if (state === "active") void flushOutbox();
  });
}
