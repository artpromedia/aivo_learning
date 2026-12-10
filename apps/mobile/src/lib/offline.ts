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
import { flushAdultNotifyQueue, setAdultNotifyStore } from "@/lib/api/learner-notify";
import { OfflineOutbox } from "@/lib/offline/offlineOutbox";
import { LessonCache } from "@/lib/offline/lessonCache";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import * as api from "@/lib/api";
import { secureKeyValueStore } from "./secureStorage";
import { purgeEngagementOutbox } from "@/lib/lesson-shell/redteamD03/engagementLifecycle";
import { chunkedSecureKeyValueStore, createChunkedKeyValueStore } from "./chunkedSecureKeyValueStore";
import { nativeDraftStorage } from "./prelearner/draftStorage";
import { AssessmentSubmitOutbox } from "./assessmentSubmitOutbox";
import { BrainCorrectionOutbox } from "./brainCorrectionOutbox";
import { IEP_CREATE_DRAFT_KEY, IepCanonicalCache } from "./iepCanonicalCache";
import { LearningProfileCache } from "./learningProfileCache";
import { LearningProfileAckOutbox } from "./learningProfileAckOutbox";
import { boundFetch } from "./boundFetch";
import {
  getOrCreateOfflineDeviceId,
  offlinePackageStore,
  purgeLearningExperienceDurableStores,
} from "@mobile/lib/learning-experience/persistence";
import { flushLearningExperienceOfflineOperations } from "@mobile/lib/learning-experience/operationAdapter";
import { purgeMobileHomeworkScratchpads } from "@mobile/components/homeworkJourney";
import { purgeTeachingStudioState, setTeachingStudioAccount } from "@mobile/lib/teachingStudioState";
import { purgeNativeStageJournals } from "@mobile/lib/stageJournalStorage";
import { purgeRecognitionMarkers, setRecognitionAccount } from "@mobile/lib/recognitionStorage";
import { clearLessonRewards } from "./lastLessonRewards";
import { todayHintCache } from "./todayCache";
import {
  MOBILE_RESERVE_TARGET_LESSONS,
  ReserveOfflineSyncManager,
  purgeLearnerReserveOfflineData,
  type OfflineReserveEnvelope,
} from "./reserveOfflineSync";

/**
 * P04: the signed-in account the durable learner stores belong to. The
 * stores persist for real (SecureStore keys fixed) — on iOS in the Keychain,
 * which survives an app reinstall / Maestro `clearState` — so a queue left
 * behind by one account must never replay under (or be shown to) another
 * account, and learner caches must not outlive a sign-out. AppContext sets
 * this from the current user; the outbox, the assessment-submit queue and
 * the profile-correction queue stamp it on every entry, and their flushes
 * send only that account's entries (none while signed out).
 */
let durableAccount: string | null = null;
// Twenty small alert records fit in four 1.8 KB chunks. Bound secure-store
// cleanup work on a help press independently of larger lesson payloads.
const alertStore = createChunkedKeyValueStore(secureKeyValueStore, { maxChunks: 4 });

export function setDurableAccount(accountId: string | null): void {
  const previousAccountId = durableAccount;
  if (previousAccountId && previousAccountId !== accountId) {
    clearLessonRewards(previousAccountId);
    void nativeDraftStorage.clearActor(previousAccountId).catch(() => undefined);
  }
  if (previousAccountId && accountId && previousAccountId !== accountId) {
    void purgeNativeStageJournals(previousAccountId).catch(() => undefined);
    void todayHintCache.purge(previousAccountId);
    void purgeLearningExperienceDurableStores(previousAccountId).catch(() => undefined);
    void purgeMobileHomeworkScratchpads(previousAccountId).catch(() => undefined);
    void purgeTeachingStudioState(previousAccountId).catch(() => undefined);
    void purgeLearnerReserveOfflineData(previousAccountId, {
      accountId: previousAccountId,
      keyStore: secureKeyValueStore,
      dataStore: chunkedSecureKeyValueStore,
    }).catch(() => undefined);
  }
  setAdultNotifyStore(alertStore, accountId);
  durableAccount = accountId;
  setTeachingStudioAccount(accountId);
  setRecognitionAccount(accountId);
}

export function currentDurableAccount(): string | null {
  return durableAccount;
}

export const outbox = new OfflineOutbox(secureKeyValueStore, undefined, undefined, {
  accountScope: () => durableAccount,
});
export const lessonCache = new LessonCache(secureKeyValueStore);
// Mobile-local queue for offline assessment submissions. Its OutboxKind-shaped
// sibling above has a closed union owned by the web workspace, so assessment
// submits get their own durable queue over the same secure store. P04:
// owner-scoped exactly like the outbox — an entry is shown to, and replayed
// under the credential of, ONLY the account that queued it.
export const assessmentSubmitOutbox = new AssessmentSubmitOutbox(secureKeyValueStore, undefined, undefined, {
  accountScope: () => durableAccount,
});
// Mobile-local queue for brain-profile corrections submitted offline (same
// closed-OutboxKind reasoning as the assessment queue above; replay uses the
// SAME BFF review-request wire as the online submit). Owner-scoped (P04).
export const brainCorrectionOutbox = new BrainCorrectionOutbox(secureKeyValueStore, undefined, undefined, {
  accountScope: () => durableAccount,
});
// Last-known-good canonical IEP read models (learner + family overview), for
// the honest read-only offline state (see lib/iepCanonicalCache.ts).
export const iepCanonicalCache = new IepCanonicalCache(secureKeyValueStore);
// D01: last-synced family learning-profile projection (owner-scoped) for the
// honest offline "last synced" state, plus the offline acknowledgement queue
// pinned to a revision (dead-letters superseded/seat-denied on replay).
export const learningProfileCache = new LearningProfileCache(secureKeyValueStore, undefined, {
  accountScope: () => durableAccount,
});
export const learningProfileAckOutbox = new LearningProfileAckOutbox(secureKeyValueStore, undefined, undefined, {
  accountScope: () => durableAccount,
});

/** Replay queued learning-profile acknowledgements with the CURRENT session's
 *  bearer token — ONLY the current account's (P04). Safe to call any time. */
export async function flushLearningProfileAcks(): Promise<void> {
  try {
    const auth = authHeaders() as Record<string, string>;
    await learningProfileAckOutbox.flush({
      fetchFn: boundFetch,
      apiBase: apiUrl(""),
      authHeader: auth.Authorization,
      accountId: durableAccount,
    });
  } catch {
    /* flush must never throw into UI code — entries stay queued */
  }
}

/** Replay queued assessment submits with the CURRENT session's bearer token —
 *  ONLY the ones the current account queued (P04; nothing while signed out).
 *  Safe to call any time; transient failures keep entries queued. */
export async function flushAssessmentSubmits(): Promise<void> {
  try {
    const auth = authHeaders() as Record<string, string>;
    await assessmentSubmitOutbox.flush({
      fetchFn: boundFetch,
      apiBase: apiUrl(""),
      authHeader: auth.Authorization,
      accountId: durableAccount,
    });
  } catch {
    /* flush must never throw into UI code — entries stay queued */
  }
}

/** Replay queued brain-profile corrections with the CURRENT session's bearer
 *  token — ONLY the current account's (P04; nothing while signed out). Safe
 *  to call any time; transient failures keep entries queued. */
export async function flushBrainCorrections(): Promise<void> {
  try {
    const auth = authHeaders() as Record<string, string>;
    await brainCorrectionOutbox.flush({
      fetchFn: boundFetch,
      apiBase: apiUrl(""),
      authHeader: auth.Authorization,
      accountId: durableAccount,
    });
  } catch {
    /* flush must never throw into UI code — entries stay queued */
  }
}

/** Replay queued writes with the CURRENT session's bearer token — ONLY the
 *  ops the current account queued (P04; nothing while signed out). Safe to
 *  call any time; transient failures keep ops queued for the next flush. */
export async function flushOutbox(): Promise<void> {
  try {
    const auth = authHeaders() as Record<string, string>;
    await outbox.flush({
      fetchFn: boundFetch,
      // apiUrl("") yields the configured API origin (EXPO_PUBLIC_API_URL).
      apiBase: apiUrl(""),
      authHeader: auth.Authorization,
      accountId: durableAccount,
      revalidate: async (versions: string[]) => {
        const result = await api.revalidateContent(versions);
        if (result.status !== "success" || !result.data) throw new Error("Content status is unavailable");
        return new Map(
          result.data.results.map((answer) => [
            answer.contentVersion,
            { status: answer.status, incidentId: answer.incidentId },
          ]),
        );
      },
    });
  } catch {
    /* flush must never throw into UI code — ops stay queued */
  }
}

async function notifyOfflineGrantRemovalsForSignOut(deps: {
  fetchFn: typeof boundFetch;
  apiBase: string;
  authHeader: string;
  accountId: string;
}): Promise<void> {
  try {
    const records = await offlinePackageStore.list(deps.accountId).catch(() => []);
    const activeGrantIds = [
      ...new Set(
        records
          .filter((record) => record.grantStatus !== "removed" && Boolean(record.manifest?.grantId))
          .map((record) => record.manifest.grantId),
      ),
    ];
    if (activeGrantIds.length === 0) return;
    const deviceId = await getOrCreateOfflineDeviceId().catch(() => "");
    if (!deviceId) return;
    await Promise.all(
      activeGrantIds.map((grantId) =>
        deps
          .fetchFn(
            `${deps.apiBase}/api/bff/learning/api/learning/offline/grants/${encodeURIComponent(grantId)}/remove`,
            {
              method: "POST",
              headers: {
                Authorization: deps.authHeader,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ deviceId }),
            },
          )
          .catch(() => undefined),
      ),
    );
  } catch {
    /* best-effort grant removal on sign-out must never block local teardown */
  }
}

/**
 * P04: drop the LEARNER-scoped durable data of the account that is signing
 * out — its queued lesson writes (and their dead letters; ops another
 * account queued meanwhile are kept), the prepared-lesson cache and the IEP
 * read-model cache. Device-scoped enforcement state (Focus / lesson-lock
 * policy) is NOT learner data and is left alone. Never throws.
 *
 * An offline assessment SUBMIT or brain-profile CORRECTION is different: the
 * UI promised it will be sent ("Saved on this device … sent automatically" /
 * "will sync") and nothing on the server can finish it — so its UNDELIVERED
 * entries are KEPT (owner-scoped: never shown to or replayed under another
 * account; sent when their account signs in again). Only entries no account
 * owns and the account's dead letters go (purgeForSignOut).
 */
const mobileReserveSync = new ReserveOfflineSyncManager({
  keyStore: secureKeyValueStore,
  dataStore: chunkedSecureKeyValueStore,
});
const reserveWrites = new Map<string, Promise<void>>();
const trackedReserveLearnerIds = new Set<string>();

async function writeMobileReserve<T>(accountId: string, learnerId: string, write: () => Promise<T>): Promise<T> {
  const key = JSON.stringify([accountId, learnerId]);
  const result = (reserveWrites.get(key) ?? Promise.resolve()).then(write);
  const settled = result.then(() => undefined, () => undefined);
  reserveWrites.set(key, settled);
  try {
    return await result;
  } finally {
    if (reserveWrites.get(key) === settled) reserveWrites.delete(key);
  }
}

/**
 * WS6.4 — Download the learner's ready lookahead reserve envelopes (target 3)
 * and persist them encrypted at rest under a per-learner SecureStore key.
 * Safe to call after a completed session; never throws into UI code.
 */
export async function syncMobileReserveEnvelopes(
  learnerId: string,
  tutorSlug?: string,
  signal?: AbortSignal,
): Promise<void> {
  const accountId = durableAccount;
  if (!accountId || !learnerId) return;
  trackedReserveLearnerIds.add(learnerId);
  try {
    const auth = authHeaders() as Record<string, string>;
    if (!auth.Authorization) return;
    const params = new URLSearchParams({ learnerId, limit: String(MOBILE_RESERVE_TARGET_LESSONS) });
    if (tutorSlug) params.set("tutorSlug", tutorSlug);
    const response = await boundFetch(
      `${apiUrl("")}/api/bff/learning/api/learning/lesson-reserve/envelopes?${params.toString()}`,
      { headers: { Authorization: auth.Authorization }, signal },
    );
    if (!response.ok) return;
    const payload = await response.json() as { envelopes?: OfflineReserveEnvelope[] };
    const envelopes = payload?.envelopes;
    if (!Array.isArray(envelopes)) return;
    await writeMobileReserve(accountId, learnerId, async () => {
      if (durableAccount !== accountId || signal?.aborted) return;
      await mobileReserveSync.syncAfterSession({ accountId, learnerId, tutorSlug, fetchReserve: async () => envelopes });
    });
  } catch {
    /* best-effort post-session reserve sync must never disrupt the learner */
  }
}

export const MOBILE_OFFLINE_RESERVE_PREFIX = "offline-reserve:";

export async function peekOfflineMobileReserveEnvelope(learnerId: string, tenantId: string) {
  const accountId = durableAccount;
  if (!accountId || !learnerId || !tenantId) return null;
  try {
    const result = await mobileReserveSync.openNextOfflineEnvelope({
      accountId, learnerId, tenantId, markConsumed: false,
    });
    if (durableAccount !== accountId || !result.ok) return null;
    const { envelopeId, title, expiresAt } = result.envelope;
    return { envelopeId, title, expiresAt, remainingCount: result.remainingCount };
  } catch {
    return null;
  }
}

/**
 * WS6.4 — Decrypt and open the next unexpired, gate-verified offline reserve
 * envelope for the current learner when the network/backend is unreachable.
 */
export async function openOfflineMobileReserveEnvelope(
  learnerId: string,
  { tenantId, envelopeId, signal }: { tenantId: string; envelopeId?: string; signal?: AbortSignal },
): Promise<OfflineReserveEnvelope | null> {
  const accountId = durableAccount;
  if (!accountId || !learnerId || !tenantId) return null;
  trackedReserveLearnerIds.add(learnerId);
  try {
    return await writeMobileReserve(accountId, learnerId, async () => {
      if (durableAccount !== accountId || signal?.aborted) return null;
      const result = await mobileReserveSync.openNextOfflineEnvelope({ accountId, learnerId, tenantId, envelopeId, signal });
      return durableAccount === accountId && result.ok ? result.envelope : null;
    });
  } catch {
    return null;
  }
}

/**
 * WS6.4 — Queue a learner response recorded during an offline mobile reserve
 * lesson (encrypted at rest) for automatic replay when connectivity returns.
 */
export async function queueOfflineMobileReserveResponse(input: {
  learnerId: string;
  envelopeId: string;
  reserveItemId: string;
  tutorSlug: string;
  stepId: string;
  response: unknown;
  completed?: boolean;
}): Promise<void> {
  const accountId = durableAccount;
  if (!accountId || !input.learnerId) return;
  trackedReserveLearnerIds.add(input.learnerId);
  try {
    await mobileReserveSync.queueOfflineResponse({
      accountId,
      learnerId: input.learnerId,
      envelopeId: input.envelopeId,
      reserveItemId: input.reserveItemId,
      tutorSlug: input.tutorSlug,
      stepId: input.stepId,
      response: input.response,
      completed: input.completed,
    });
  } catch {
    /* best-effort encrypted response queueing */
  }
}

async function flushMobileReserveResponses(
  accountId: string | null = durableAccount,
  authHeaderOverride?: string,
): Promise<void> {
  if (!accountId) return;
  try {
    const authHeader = authHeaderOverride ?? (authHeaders() as Record<string, string>).Authorization;
    if (!authHeader) return;
    const learnerIds =
      trackedReserveLearnerIds.size > 0 ? Array.from(trackedReserveLearnerIds) : [accountId];
    for (const learnerId of learnerIds) {
      await mobileReserveSync.flushOfflineResponses({
        accountId,
        learnerId,
        uploadResponse: async (entry) => {
          const res = await boundFetch(
            `${apiUrl("")}/api/bff/learning/api/learning/lesson-reserve/responses`,
            {
              method: "POST",
              headers: {
                Authorization: authHeader,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                learnerId: entry.learnerId,
                id: entry.id,
                envelopeId: entry.envelopeId,
                reserveItemId: entry.reserveItemId,
                tutorSlug: entry.tutorSlug,
                stepId: entry.stepId,
                response: entry.response,
                completed: entry.completed,
                recordedAt: entry.recordedAt,
              }),
            },
          );
          return res.ok;
        },
      });
    }
  } catch {
    /* flush must never throw into UI code — entries stay queued */
  }
}

export async function purgeLearnerDurableStores(accountId: string | null): Promise<void> {
  trackedReserveLearnerIds.clear();
  clearLessonRewards(accountId);
  await Promise.all(
    [
      outbox.purgeAccount(accountId),
      lessonCache.clear(),
      purgeNativeStageJournals(),
      accountId ? todayHintCache.purge(accountId) : Promise.resolve(),
      iepCanonicalCache.clear(),
      secureKeyValueStore.removeItem(IEP_CREATE_DRAFT_KEY).catch(() => undefined),
      assessmentSubmitOutbox.purgeForSignOut(accountId),
      accountId ? nativeDraftStorage.clearActor(accountId) : Promise.resolve(),
      brainCorrectionOutbox.purgeForSignOut(accountId),
      // The offline "last synced" projection is learner data — it must not
      // outlive a sign-out. The acknowledgement queue is a promised write, so
      // its undelivered entries are KEPT (owner-scoped; sent when the account
      // returns), like the other outboxes.
      learningProfileCache.clear(),
      learningProfileAckOutbox.purgeForSignOut(accountId),
      accountId
        ? purgeEngagementOutbox(chunkedSecureKeyValueStore, accountId)
        : Promise.resolve(),
      purgeLearningExperienceDurableStores(accountId),
      purgeMobileHomeworkScratchpads(accountId),
      purgeTeachingStudioState(accountId),
      purgeRecognitionMarkers(accountId),
      accountId
        ? purgeLearnerReserveOfflineData(accountId, {
            accountId,
            keyStore: secureKeyValueStore,
            dataStore: chunkedSecureKeyValueStore,
          })
        : Promise.resolve(),
    ].map((p) => (p as Promise<unknown>).catch(() => undefined)),
  );
}

/**
 * P04: sign-out teardown of learner data, started BEFORE the tokens are
 * dropped (it captures the credential synchronously) and never delaying
 * them: one bounded, best-effort replay of the signing-out account's queues
 * (plus server offline-grant removal notifications so device counts stay
 * accurate) with the credential it still holds, then the purge.
 */
export function beginSignOutTeardown(timeoutMs = 3_000): Promise<void> {
  const accountId = durableAccount;
  const authHeader = (authHeaders() as Record<string, string>).Authorization;
  return (async () => {
    if (accountId && authHeader) {
      const deps = { fetchFn: boundFetch, apiBase: apiUrl(""), authHeader, accountId };
      const replay = Promise.all([
        outbox.flush(deps).catch(() => undefined),
        assessmentSubmitOutbox.flush(deps).catch(() => undefined),
        brainCorrectionOutbox.flush(deps).catch(() => undefined),
        learningProfileAckOutbox.flush(deps).catch(() => undefined),
        flushMobileReserveResponses(accountId, authHeader).catch(() => undefined),
        notifyOfflineGrantRemovalsForSignOut(deps),
      ]);
      await Promise.race([replay, new Promise((r) => setTimeout(r, timeoutMs))]);
    }
    await purgeLearnerDurableStores(accountId);
  })();
}

/**
 * Replay every durable queue of the signed-in account (lesson outbox,
 * assessment submits, profile corrections). AppContext runs it on sign-in /
 * cold restore and on its slow interval, so a submit kept across a sign-out
 * is sent as soon as its account is back — not only when its screen mounts.
 */
export async function flushAccountDurableQueues(): Promise<void> {
  await Promise.all([
    flushOutbox(), flushAssessmentSubmits(), flushBrainCorrections(),
    // A PIN session uses its learner row id as the durable account. Other
    // accounts cannot drain a learner's queue.
    durableAccount ? flushAdultNotifyQueue(durableAccount) : undefined,
    flushLearningProfileAcks(), flushLearningExperienceOfflineOperations(durableAccount),
    flushMobileReserveResponses(durableAccount),
  ]);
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
  void flushLearningProfileAcks();
  void flushLearningExperienceOfflineOperations(durableAccount);
  void flushMobileReserveResponses(durableAccount);
  AppState.addEventListener("change", (state) => {
    if (state === "active") {
      if (durableAccount) void flushAdultNotifyQueue(durableAccount);
      void flushOutbox();
      void flushAssessmentSubmits();
      void flushBrainCorrections();
      void flushLearningProfileAcks();
      void flushLearningExperienceOfflineOperations(durableAccount);
      void flushMobileReserveResponses(durableAccount);
    }
  });
}
