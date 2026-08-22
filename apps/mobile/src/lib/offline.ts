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
 *   • AssessmentForm — an explicit assessment SUBMIT whose fetch failed
 *     offline is queued in the mobile-local assessmentSubmitOutbox (one entry
 *     per learner; the server treats a replay as a re-submission of the SAME
 *     submission). The UI shows it as pending — a queued submit never counts
 *     as submitted until the server's success envelope confirms it.
 *   • ParentBrainProfile — a brain-profile CORRECTION whose write failed
 *     offline is queued in the mobile-local brainCorrectionOutbox (one entry
 *     per learner+field; replay POSTs the same review-request wire). The UI
 *     shows it as device-pending ("will sync") — never as under review, and
 *     never as the new value.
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
import { AssessmentSubmitOutbox } from "./assessmentSubmitOutbox";
import { BrainCorrectionOutbox } from "./brainCorrectionOutbox";
import { IepCanonicalCache } from "./iepCanonicalCache";

export const outbox = new OfflineOutbox(secureKeyValueStore);
export const lessonCache = new LessonCache(secureKeyValueStore);
// Mobile-local queue for offline assessment submissions. Its OutboxKind-shaped
// sibling above has a closed union owned by the web workspace, so assessment
// submits get their own durable queue over the same secure store.
export const assessmentSubmitOutbox = new AssessmentSubmitOutbox(secureKeyValueStore);
// Mobile-local queue for brain-profile corrections submitted offline (same
// closed-OutboxKind reasoning as the assessment queue above; replay uses the
// SAME BFF review-request wire as the online submit).
export const brainCorrectionOutbox = new BrainCorrectionOutbox(secureKeyValueStore);
// Last-known-good canonical IEP read models (learner + family overview), for
// the honest read-only offline state (see lib/iepCanonicalCache.ts).
export const iepCanonicalCache = new IepCanonicalCache(secureKeyValueStore);

/** Replay queued assessment submits with the CURRENT session's bearer token.
 *  Safe to call any time; transient failures keep entries queued. */
export async function flushAssessmentSubmits(): Promise<void> {
  try {
    const auth = authHeaders() as Record<string, string>;
    await assessmentSubmitOutbox.flush({
      fetchFn: (...args: Parameters<typeof fetch>) => fetch(...args),
      apiBase: apiUrl(""),
      authHeader: auth.Authorization,
    });
  } catch {
    /* flush must never throw into UI code — entries stay queued */
  }
}

/** Replay queued brain-profile corrections with the CURRENT session's bearer
 *  token. Safe to call any time; transient failures keep entries queued. */
export async function flushBrainCorrections(): Promise<void> {
  try {
    const auth = authHeaders() as Record<string, string>;
    await brainCorrectionOutbox.flush({
      fetchFn: (...args: Parameters<typeof fetch>) => fetch(...args),
      apiBase: apiUrl(""),
      authHeader: auth.Authorization,
    });
  } catch {
    /* flush must never throw into UI code — entries stay queued */
  }
}

/** Replay queued writes with the CURRENT session's bearer token. Safe to call
 *  any time; transient failures keep ops queued for the next flush. */
export async function flushOutbox(): Promise<void> {
  try {
    const auth = authHeaders() as Record<string, string>;
    await outbox.flush({
      fetchFn: (...args: Parameters<typeof fetch>) => fetch(...args),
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
  // Drain anything left over from a previous run (all queues).
  void flushOutbox();
  void flushAssessmentSubmits();
  void flushBrainCorrections();
  AppState.addEventListener("change", (state) => {
    if (state === "active") {
      void flushOutbox();
      void flushAssessmentSubmits();
      void flushBrainCorrections();
    }
  });
}
