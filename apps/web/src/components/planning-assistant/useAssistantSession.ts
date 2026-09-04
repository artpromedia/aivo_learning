"use client";

/**
 * Planning Assistant — shared session hook (WS13).
 *
 * Owns the client side of the turn loop for BOTH modes: session load,
 * turn submission with a client-generated idempotency id (double-submits
 * replay server-side), typed MODEL_UNAVAILABLE handling (the session and
 * drafts survive; the manual path stays open), and proposal refresh. All
 * state it exposes is the SERVER's — the hook never advances a stage or
 * fabricates success locally.
 */
import * as React from "react";
import type {
  AssistantSessionWire,
  AssistantTurnOutcome,
} from "@/lib/api/planning-assistant";
import type { Result } from "@/lib/contracts/types";

export interface AssistantSessionApi {
  create: () => Promise<Result<AssistantSessionWire>>;
  get: (sessionId: string) => Promise<Result<AssistantSessionWire>>;
  turn: (
    sessionId: string,
    body: { message?: string; clientEventId?: string },
  ) => Promise<Result<AssistantTurnOutcome>>;
}

export type AssistantDegradedState =
  | "MODEL_UNAVAILABLE"
  | "SERVICE_UNAVAILABLE"
  | "SESSION_EXPIRED"
  | "FEATURE_DISABLED"
  | null;

function eventId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `evt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function degradationFrom(error: {
  code: string;
  details?: Record<string, unknown>;
}): AssistantDegradedState {
  const serverCode = String(error.details?.code ?? error.details?.error ?? "");
  if (serverCode === "MODEL_UNAVAILABLE") return "MODEL_UNAVAILABLE";
  if (serverCode === "feature_disabled") return "FEATURE_DISABLED";
  if (serverCode === "session_expired") return "SESSION_EXPIRED";
  if (error.code === "SERVICE_UNREACHABLE" || error.code === "FAMILY_SERVICE_UNAVAILABLE") {
    return "SERVICE_UNAVAILABLE";
  }
  return null;
}

export function useAssistantSession(api: AssistantSessionApi) {
  const [session, setSession] = React.useState<AssistantSessionWire | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [sending, setSending] = React.useState(false);
  const [degraded, setDegraded] = React.useState<AssistantDegradedState>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [lastOutcome, setLastOutcome] = React.useState<AssistantTurnOutcome | null>(null);

  const refresh = React.useCallback(
    async (sessionId: string) => {
      const r = await api.get(sessionId);
      if (r.status === "success" && r.data) {
        setSession(r.data);
        return r.data;
      }
      return null;
    },
    [api],
  );

  // One session per mount: reuse is server-side (open sessions are
  // returned by id); the page decides whether to resume or create.
  const startedRef = React.useRef(false);
  React.useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    (async () => {
      setLoading(true);
      const r = await api.create();
      if (r.status === "success" && r.data) {
        setSession(r.data);
        setDegraded(null);
      } else {
        const err = r.error ?? { code: "SERVICE_UNREACHABLE", message: "" };
        setDegraded(degradationFrom(err) ?? "SERVICE_UNAVAILABLE");
        setLoadError(err.message || null);
      }
      setLoading(false);
    })();
  }, [api]);

  const sendTurn = React.useCallback(
    async (message: string | null): Promise<AssistantTurnOutcome | null> => {
      if (!session || sending) return null;
      setSending(true);
      try {
        const r = await api.turn(session.id, {
          ...(message ? { message } : {}),
          clientEventId: eventId(),
        });
        if (r.status === "success" && r.data) {
          setDegraded(null);
          setLastOutcome(r.data);
          await refresh(session.id);
          return r.data;
        }
        const deg = degradationFrom(r.error ?? { code: "SERVICE_UNREACHABLE" });
        if (deg) {
          setDegraded(deg);
          // The session persists through model outages — re-read it so the
          // transcript and drafts stay visible alongside the banner.
          if (deg === "MODEL_UNAVAILABLE") await refresh(session.id);
        }
        setLastOutcome(null);
        return null;
      } finally {
        setSending(false);
      }
    },
    [api, refresh, session, sending],
  );

  const retry = React.useCallback(() => {
    setDegraded(null);
  }, []);

  return {
    session,
    loading,
    sending,
    degraded,
    loadError,
    lastOutcome,
    sendTurn,
    refresh,
    retry,
  };
}
