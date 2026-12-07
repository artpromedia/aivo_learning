import * as React from "react";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import type { KeyValueStore } from "@/lib/offline/storage";
import {
  EngagementLifecycleOutbox,
  type EngagementReason,
  type EngagementScope,
  type LifecycleStatusSnapshot,
} from "./engagementLifecycle";

export const IDLE_MS = 90_000;
export const FLUSH_DEBOUNCE_MS = 3_000;

export const browserStore: KeyValueStore = {
  async getItem(key) {
    return typeof window === "undefined" ? null : window.localStorage.getItem(key);
  },
  async setItem(key, value) {
    if (typeof window !== "undefined") window.localStorage.setItem(key, value);
  },
  async removeItem(key) {
    if (typeof window !== "undefined") window.localStorage.removeItem(key);
  },
};

const defaultOutbox = new EngagementLifecycleOutbox(browserStore);

async function sendBatch(scope: EngagementScope, batchId: string, body: Parameters<Parameters<EngagementLifecycleOutbox["flush"]>[1]>[2]) {
  const response = await fetch(apiUrl(`/api/bff/learning/api/learning/lesson-shell/${encodeURIComponent(scope.sessionId)}/engagement-events`), {
    method: "POST",
    headers: {
      ...authHeaders(),
      "content-type": "application/json",
      "Idempotency-Key": batchId,
    },
    body: JSON.stringify(body),
  });
  let payload: unknown = null;
  try { payload = await response.json(); } catch { /* malformed response is not confirmation */ }
  return { status: response.status, body: payload };
}

export interface UseLessonEngagementLifecycleOptions {
  accountId: string;
  tenantId?: string;
  learnerId: string;
  sessionId: string | null;
  stepId?: string;
  planVersion?: number | null;
  contentVersion?: string | null;
  active: boolean;
  online: boolean;
  store?: KeyValueStore;
  maxEvents?: number;
  isAccountActive?: (accountId: string) => boolean;
  /** AG15/AG7: invoked when the idle timer elapses so the host can open the "Are you OK?" check-in. */
  onIdle?: () => void;
}

export interface LessonEngagementLifecycle {
  snapshot: LifecycleStatusSnapshot;
  meaningfulInteraction: (interaction: "answer_submitted" | "support_used" | "stage_input" | "navigation") => void;
  /** Resets the 90s idle timer on non-scoring learner activity (typing, drawing, touch, AAC). */
  noteActivity: () => void;
  pause: (reason: EngagementReason) => void;
  resume: (reason: EngagementReason) => void;
  appState: (state: "active" | "background") => void;
  flush: () => Promise<void>;
}

export function useLessonEngagementLifecycle(options: UseLessonEngagementLifecycleOptions): LessonEngagementLifecycle {
  const {
    accountId,
    tenantId,
    learnerId,
    sessionId,
    stepId,
    planVersion,
    contentVersion,
    active,
    online,
    store,
    maxEvents,
    isAccountActive,
  } = options;
  const outbox = React.useMemo(() => store || maxEvents !== undefined || isAccountActive
    ? new EngagementLifecycleOutbox(store ?? browserStore, { maxEvents, isAccountActive })
    : defaultOutbox, [isAccountActive, maxEvents, store]);
  const scope = React.useMemo<EngagementScope | null>(() => sessionId && accountId && learnerId
    ? {
        accountId,
        ...(tenantId ? { tenantId } : {}),
        learnerId,
        sessionId,
        ...(stepId ? { stepId } : {}),
        ...(planVersion != null ? { planVersion: String(planVersion) } : {}),
        ...(contentVersion ? { contentVersion } : {}),
      }
    : null, [accountId, tenantId, learnerId, sessionId, stepId, planVersion, contentVersion]);
  const scopeKey = scope ? `${scope.accountId}\u0000${scope.tenantId ?? ""}\u0000${scope.learnerId}\u0000${scope.sessionId}` : "";
  const activeScopeKey = React.useRef(scopeKey);
  activeScopeKey.current = scopeKey;
  const generation = React.useRef(0);
  const idlePaused = React.useRef(false);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const appBackgrounded = React.useRef(false);
  const documentHidden = React.useRef(typeof document !== "undefined" && document.visibilityState === "hidden");
  const flushCallback = React.useRef<() => Promise<void>>(async () => {});
  const [snapshot, setSnapshot] = React.useState<LifecycleStatusSnapshot>({
    status: "idle",
    pendingCount: 0,
    droppedCount: 0,
  });

  React.useEffect(() => {
    generation.current += 1;
    idlePaused.current = false;
    if (timer.current) clearTimeout(timer.current);
    if (flushTimer.current) clearTimeout(flushTimer.current);
    timer.current = null;
    flushTimer.current = null;
    const currentGeneration = generation.current;
    if (!scope || !active) {
      setSnapshot({ status: "idle", pendingCount: 0, droppedCount: 0 });
      return;
    }
    void outbox.snapshot(scope).then((next) => {
      if (generation.current === currentGeneration && activeScopeKey.current === scopeKey) setSnapshot(next);
    }).catch(() => {
      if (generation.current === currentGeneration && activeScopeKey.current === scopeKey) setSnapshot({ status: "failed", pendingCount: 0, droppedCount: 0, error: "storage" });
    });
    return () => {
      if (timer.current) clearTimeout(timer.current);
      if (flushTimer.current) clearTimeout(flushTimer.current);
      timer.current = null;
      flushTimer.current = null;
    };
  }, [active, online, outbox, scopeKey]);

  const scheduleFlush = React.useCallback(() => {
    if (!scope || !active || !online) return;
    if (flushTimer.current) clearTimeout(flushTimer.current);
    flushTimer.current = setTimeout(() => {
      flushTimer.current = null;
      void flushCallback.current();
    }, FLUSH_DEBOUNCE_MS);
  }, [active, online, scopeKey]);

  const persist = React.useCallback(async (
    type: Parameters<EngagementLifecycleOutbox["enqueue"]>[1]["type"],
    details: { reason?: EngagementReason; interaction?: "answer_submitted" | "support_used" | "stage_input" | "navigation" } = {},
  ) => {
    if (!scope || !active) return;
    const currentGeneration = generation.current;
    try {
      const result = await outbox.enqueue(scope, { type, ...details });
      if (result && generation.current === currentGeneration && activeScopeKey.current === scopeKey) {
        setSnapshot((previous) => ({
          ...result.snapshot,
          status: result.snapshot.status === "failed"
            ? "failed"
            : previous.status === "unavailable"
              ? "unavailable"
              : !options.online
                ? "offline"
                : result.snapshot.status,
        }));
        if (options.online) scheduleFlush();
      }
    } catch {
      if (generation.current === currentGeneration && activeScopeKey.current === scopeKey) setSnapshot((previous) => ({ ...previous, status: "failed", error: "storage" }));
    }
  }, [active, options.online, outbox, scheduleFlush, scope, scopeKey]);

  const flush = React.useCallback(async () => {
    if (!scope || !active) return;
    if (flushTimer.current) clearTimeout(flushTimer.current);
    flushTimer.current = null;
    if (!online) {
      const currentGeneration = generation.current;
      try {
        const next = await outbox.snapshot(scope);
        if (generation.current === currentGeneration && activeScopeKey.current === scopeKey) {
          setSnapshot((previous) => ({
            ...next,
            status: next.status === "failed"
              ? "failed"
              : previous.status === "unavailable"
                ? "unavailable"
                : next.pendingCount ? "offline" : "idle",
          }));
        }
      } catch {
        if (generation.current === currentGeneration && activeScopeKey.current === scopeKey) {
          setSnapshot((previous) => ({ ...previous, status: "failed", error: "storage" }));
        }
      }
      return;
    }
    const currentGeneration = generation.current;
    setSnapshot((previous) => previous.status === "unavailable"
      ? previous
      : { ...previous, status: "sending" });
    const next = await outbox.flush(scope, sendBatch);
    if (generation.current === currentGeneration && activeScopeKey.current === scopeKey) setSnapshot(next);
  }, [active, online, outbox, scope, scopeKey]);
  flushCallback.current = flush;

  const clearIdle = React.useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const onIdleRef = React.useRef(options.onIdle);
  onIdleRef.current = options.onIdle;

  const scheduleIdle = React.useCallback(() => {
    clearIdle();
    if (!scope || !active || appBackgrounded.current || documentHidden.current) return;
    timer.current = setTimeout(() => {
      timer.current = null;
      idlePaused.current = true;
      void persist("engagement_paused", { reason: "idle" });
      onIdleRef.current?.();
    }, IDLE_MS);
  }, [active, clearIdle, persist, scope, scopeKey]);

  const meaningfulInteraction = React.useCallback((interaction: "answer_submitted" | "support_used" | "stage_input" | "navigation") => {
    if (idlePaused.current) {
      idlePaused.current = false;
      void persist("engagement_resumed", { reason: "idle" }).then(() => persist("meaningful_interaction", { interaction }));
    } else {
      void persist("meaningful_interaction", { interaction });
    }
    scheduleIdle();
  }, [persist, scheduleIdle]);

  const pause = React.useCallback((reason: EngagementReason) => {
    void persist("engagement_paused", { reason });
  }, [persist]);

  const resume = React.useCallback((reason: EngagementReason) => {
    void persist("engagement_resumed", { reason });
  }, [persist]);

  const appState = React.useCallback((state: "active" | "background") => {
    if (state === "background") {
      appBackgrounded.current = true;
      clearIdle();
      void persist("app_backgrounded").then(() => persist("engagement_paused", { reason: "background" }));
    } else {
      appBackgrounded.current = false;
      void persist("app_foregrounded").then(() => persist("engagement_resumed", { reason: "background" }));
      scheduleIdle();
      void flush();
    }
  }, [clearIdle, flush, persist, scheduleIdle]);

  React.useEffect(() => {
    if (!scope || !active || !online) return;
    void flush();
  }, [active, online, scopeKey, flush]);

  React.useEffect(() => {
    if (!scope || !active || typeof document === "undefined") return;
    documentHidden.current = document.visibilityState === "hidden";
    const onVisibility = () => {
      const nextHidden = document.visibilityState === "hidden";
      if (documentHidden.current === nextHidden) return;
      documentHidden.current = nextHidden;
      if (nextHidden) {
        clearIdle();
        void persist("visibility_hidden").then(() => persist("engagement_paused", { reason: "hidden" }));
      } else {
        void persist("visibility_visible").then(() => persist("engagement_resumed", { reason: "hidden" }));
        scheduleIdle();
        void flush();
      }
    };
    const onPageHide = () => {
      clearIdle();
      void flush();
    };
    const hasWindowListeners =
      typeof window !== "undefined" &&
      typeof window.addEventListener === "function" &&
      typeof window.removeEventListener === "function";
    document.addEventListener("visibilitychange", onVisibility);
    if (hasWindowListeners) {
      window.addEventListener("pagehide", onPageHide);
      window.addEventListener("online", onPageHide);
    }
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      if (hasWindowListeners) {
        window.removeEventListener("pagehide", onPageHide);
        window.removeEventListener("online", onPageHide);
      }
    };
  }, [active, clearIdle, flush, persist, scheduleIdle, scopeKey]);

  React.useEffect(() => {
    if (!scope || !active || !stepId) return;
    void persist("response_opportunity_presented");
  }, [active, persist, scopeKey, stepId]);

  const lastActivityResetRef = React.useRef(0);
  const noteActivity = React.useCallback(() => {
    if (!scope || !active || idlePaused.current || appBackgrounded.current || documentHidden.current) return;
    const now = Date.now();
    if (now - lastActivityResetRef.current < 1000) return;
    lastActivityResetRef.current = now;
    scheduleIdle();
  }, [active, scheduleIdle, scope]);

  React.useEffect(() => {
    if (
      !scope ||
      !active ||
      typeof window === "undefined" ||
      typeof window.addEventListener !== "function" ||
      typeof window.removeEventListener !== "function"
    ) {
      return;
    }
    window.addEventListener("keydown", noteActivity, { passive: true });
    window.addEventListener("input", noteActivity, { passive: true });
    window.addEventListener("pointerdown", noteActivity, { passive: true });
    window.addEventListener("pointermove", noteActivity, { passive: true });
    window.addEventListener("touchstart", noteActivity, { passive: true });
    return () => {
      window.removeEventListener("keydown", noteActivity);
      window.removeEventListener("input", noteActivity);
      window.removeEventListener("pointerdown", noteActivity);
      window.removeEventListener("pointermove", noteActivity);
      window.removeEventListener("touchstart", noteActivity);
    };
  }, [active, noteActivity, scope, scopeKey]);

  React.useEffect(() => {
    if (active && scope && !appBackgrounded.current && !documentHidden.current) scheduleIdle();
    else clearIdle();
    return clearIdle;
  }, [active, clearIdle, scheduleIdle, scopeKey]);

  return { snapshot, meaningfulInteraction, noteActivity, pause, resume, appState, flush };
}
