"use client";

/**
 * useBrowserFocusSession — THIS browser tab's own Focus session (audit F10 /
 * Code 6). The protected activity screens own the lifecycle:
 *
 *   const browser = useBrowserFocusSession({ learnerId, sessionType, sessionRef, active });
 *   … browser.complete() on verified completion; browser.exit() on exit-and-save.
 *
 * Truth rules:
 *  · The session belongs to this TAB: identity is a per-tab browserContextId
 *    plus a per-activity operationId, both in sessionStorage, so a refresh
 *    REPLAYS the same operation (same server session) instead of minting a
 *    second one, while a new tab is honestly a new context.
 *  · The deadline is ABSOLUTE and server-set. Tab suspension cannot stretch
 *    it: every wake path (visibility, pageshow/bfcache, online, the local
 *    deadline timer) reconciles against the server and adopts what it says,
 *    which may be "this expired while you slept".
 *  · One owner per activity: a BroadcastChannel claim lets the newest tab
 *    own the sessionRef; an older tab settles its session and reports
 *    `conflicted` instead of two tabs both claiming the same focus.
 *  · Browsers cannot lock devices. Back, refresh, the address bar, closing
 *    the tab and app switching all remain possible; this hook never fights
 *    them — it saves truthfully (server-side lazy expiry + lastSeen) and
 *    resumes safely instead.
 *  · A denied start (no entitlement, policy not protecting, rollout off) is
 *    a normal answer: learning continues unprotected, nothing blocks.
 */
import * as React from "react";
import type { FocusCapability as ContractFocusCapability } from "@aivo/focus-contract";
import * as api from "@/lib/api";
import type { BrowserFocusSessionViewWire } from "@/lib/api/wire/focus";
import type { LearnerFocusView, WebFocusSessionSnapshot } from "./guard";
import { requestLearnerFocusRefresh } from "./focusView";

const RECONCILE_MS = 30_000;
const CTX_KEY = "aivo.focus.browser.ctx";
const OP_PREFIX = "aivo.focus.browser.op.";
const CHANNEL = "aivo-focus";

function uuid(): string {
  try {
    if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  } catch {
    /* fall through */
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Session-scoped read/mint; storage failure degrades to per-mount identity. */
function durable(key: string): string {
  try {
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const minted = uuid();
    sessionStorage.setItem(key, minted);
    return minted;
  } catch {
    return uuid();
  }
}

/**
 * A browser session's protection IS the in-app guard; the vocabulary is
 * deliberately the guard-only capability so no chip derived from a browser
 * snapshot can ever exceed the tab claim. Typed against the contract so the
 * literal is drift-locked (focus truth-lint rule B).
 */
const TAB_CAPABILITY: ContractFocusCapability = "in_app_focus_only";

/** The guard's transport snapshot for a browser session (pure, tested). */
export function browserGuardSnapshot(
  session: BrowserFocusSessionViewWire | null,
): WebFocusSessionSnapshot | null {
  if (!session) return null;
  return {
    state: session.state,
    sessionType: session.sessionType,
    verifiedCapability: TAB_CAPABILITY,
    requestedCapability: TAB_CAPABILITY,
    localDeadline: session.localDeadline,
    deviceId: "",
  };
}

/** The learner-facing view of a browser session (pure, tested). */
export function browserLearnerView(session: BrowserFocusSessionViewWire | null): LearnerFocusView | null {
  if (!session) return null;
  return {
    state: session.state === "active" ? "engaged" : "released",
    scope: "tab",
    engagedAt: session.startedAt,
    expiresAt: session.localDeadline,
    releasedBy: null,
    degradedReason: null,
    settledAt: session.settledAt,
  };
}

export interface BrowserFocusHandle {
  /** The server's latest word on this tab's session (null = none/denied). */
  session: BrowserFocusSessionViewWire | null;
  /** Transport snapshot for guardDecision — THIS tab's truth only. */
  snapshot: WebFocusSessionSnapshot | null;
  /** Learner-facing view for the chip/card. */
  view: LearnerFocusView | null;
  /** Another tab took ownership of this activity; this one stood down. */
  conflicted: boolean;
  /** Verified completion → settle completed. */
  complete(): Promise<void>;
  /** Exit-and-save → settle released. */
  exit(): Promise<void>;
}

export function useBrowserFocusSession(input: {
  learnerId: string | null;
  sessionType: string;
  sessionRef: string | null;
  /** True while the activity is genuinely in progress. */
  active: boolean;
}): BrowserFocusHandle {
  const { learnerId, sessionType, sessionRef, active } = input;
  const [session, setSession] = React.useState<BrowserFocusSessionViewWire | null>(null);
  const [conflicted, setConflicted] = React.useState(false);
  const sessionRef_ = React.useRef(session);
  sessionRef_.current = session;

  const adopt = React.useCallback((next: BrowserFocusSessionViewWire | null) => {
    sessionRef_.current = next;
    setSession(next);
  }, []);

  React.useEffect(() => {
    if (!active || !learnerId || !sessionRef) return;
    let alive = true;
    const contextId = durable(CTX_KEY);
    const opKey = `${OP_PREFIX}${sessionRef}`;
    const operationId = durable(opKey);
    setConflicted(false);

    const reconcile = async () => {
      const current = sessionRef_.current;
      if (!current || !alive) return;
      const res = await api.reconcileBrowserFocusSession(current.id, learnerId);
      if (alive && res.status === "success" && res.data) {
        const before = sessionRef_.current?.state;
        adopt(res.data.session);
        if (before !== res.data.session.state) requestLearnerFocusRefresh();
      }
    };

    const start = async () => {
      const res = await api.startBrowserFocusSession({
        learnerId,
        operationId,
        browserContextId: contextId,
        sessionType,
        sessionRef,
      });
      if (!alive) return;
      if (res.status === "success" && res.data) {
        adopt(res.data.session);
        requestLearnerFocusRefresh();
      }
      // A typed denial (403/409) is a normal unprotected answer — nothing to
      // retry; a transport failure retries on the next reconcile tick below.
    };
    void start();

    // One owner per activity: the newest tab claims it; older tabs settle.
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel(CHANNEL);
      channel.postMessage({ kind: "claim", sessionRef, contextId });
      channel.onmessage = (event: MessageEvent) => {
        const data = event.data as { kind?: string; sessionRef?: string; contextId?: string } | null;
        if (!alive || !data || data.kind !== "claim") return;
        if (data.sessionRef !== sessionRef || data.contextId === contextId) return;
        setConflicted(true);
        const mine = sessionRef_.current;
        if (mine && mine.state === "active") {
          void api.settleBrowserFocusSession(mine.id, learnerId, "released").then((res) => {
            if (alive && res.status === "success" && res.data) adopt(res.data.session);
            requestLearnerFocusRefresh();
          });
        }
      };
    } catch {
      /* BroadcastChannel unavailable: single-tab behavior is still correct */
    }

    const onWake = () => {
      if (document.visibilityState === "visible") void reconcile();
    };
    const interval = setInterval(onWake, RECONCILE_MS);
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("pageshow", onWake);
    window.addEventListener("online", onWake);

    // Absolute-deadline wake: at the server deadline, ask the server (which
    // lazily expires) rather than declaring anything locally.
    let deadlineTimer: ReturnType<typeof setTimeout> | null = null;
    const armDeadline = () => {
      if (deadlineTimer) clearTimeout(deadlineTimer);
      const current = sessionRef_.current;
      if (!current || current.state !== "active") return;
      const ms = new Date(current.localDeadline).getTime() - Date.now();
      deadlineTimer = setTimeout(() => void reconcile().then(armDeadline), Math.max(1_000, ms));
    };
    const armInterval = setInterval(armDeadline, RECONCILE_MS);
    armDeadline();

    return () => {
      alive = false;
      clearInterval(interval);
      clearInterval(armInterval);
      if (deadlineTimer) clearTimeout(deadlineTimer);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("pageshow", onWake);
      window.removeEventListener("online", onWake);
      channel?.close();
    };
  }, [active, learnerId, sessionRef, sessionType, adopt]);

  const settle = React.useCallback(
    async (outcome: "released") => {
      const current = sessionRef_.current;
      if (!current || !learnerId) return;
      const res = await api.settleBrowserFocusSession(current.id, learnerId, outcome);
      if (res.status === "success" && res.data) adopt(res.data.session);
      if (sessionRef) {
        try {
          sessionStorage.removeItem(`${OP_PREFIX}${sessionRef}`);
        } catch {
          /* identity cleanup is a courtesy, not a requirement */
        }
      }
      requestLearnerFocusRefresh();
    },
    [learnerId, sessionRef, adopt],
  );

  return {
    session,
    snapshot: browserGuardSnapshot(session),
    view: browserLearnerView(session),
    conflicted,
    complete: React.useCallback(async () => {
      requestLearnerFocusRefresh();
    }, []),
    exit: React.useCallback(() => settle("released"), [settle]),
  };
}
