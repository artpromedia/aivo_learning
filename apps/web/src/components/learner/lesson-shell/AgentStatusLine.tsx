"use client";

/**
 * AgentStatusLine + AgentSayBubble — the shell's VISIBLE acknowledgment of
 * accepted agent actions.
 *
 * Design: AIVO Learner Shell spec §2 — typed action states (Phase 1: agent
 * actions visible and confirmed).
 *
 * Honesty rules (house law):
 *  - the status line renders ONLY the hook's `agentStatus` record, which is
 *    set exclusively for actions that REALLY applied (applied:true or
 *    "partial") — a refused action can never be announced;
 *  - one approved sentence per action kind (registry:
 *    `AGENT_ACTION_STATUS_KEYS` in @aivo/lesson-shell), shown ~4s, then
 *    cleared — never a spinner, never provider/model text;
 *  - `say` has no status sentence: the utterance itself IS the status and
 *    renders in FULL through AgentSayBubble (no streaming, no truncation);
 *  - a single polite live region announces each once; nothing steals focus.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { AGENT_ACTION_STATUS_KEYS, type TutorShellIdentity } from "@aivo/lesson-shell";
import { cn } from "@/lib/cn";
import { tutorInk } from "./identity";

/** How long the approved status sentence stays on stage. */
export const AGENT_STATUS_VISIBLE_MS = 4000;

export interface AgentStatusLineProps {
  /** The hook's honest last-applied-action record (null = nothing to say). */
  status: { kind: string; appliedAt: number } | null;
  /** renderProfile.reducedMotion — no transition animations when true. */
  reducedMotion?: boolean;
}

export function AgentStatusLine({ status, reducedMotion }: AgentStatusLineProps) {
  const t = useTranslations("learner.lesson.agent");
  const [expired, setExpired] = React.useState(false);

  React.useEffect(() => {
    if (!status) return;
    setExpired(false);
    const timer = setTimeout(() => setExpired(true), AGENT_STATUS_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [status?.appliedAt, status?.kind]); // eslint-disable-line react-hooks/exhaustive-deps

  // Unknown kinds render nothing (the map is the closed vocabulary), and
  // `say` maps to null by design — its full text renders in AgentSayBubble.
  const keyName = status
    ? (AGENT_ACTION_STATUS_KEYS[status.kind as keyof typeof AGENT_ACTION_STATUS_KEYS] ?? null)
    : null;
  const text = status && !expired && keyName ? t(keyName) : null;

  // The polite live region stays mounted so an injected sentence announces
  // exactly once; visually it occupies no space while empty.
  return (
    <div aria-live="polite" role="status" data-testid="agent-status-line">
      {text && (
        <p
          className={cn(
            "mb-3 rounded-[14px] border border-subtle bg-card px-4 py-2 text-center text-[13px] font-extrabold text-muted shadow-card",
            !reducedMotion && "motion-safe:animate-slide-in-up",
          )}
        >
          {text}
        </p>
      )}
    </div>
  );
}

export interface AgentSayBubbleProps {
  /** The COMPLETE accepted `say` utterance (view.agentSay), or null. */
  text: string | null;
  tutor: TutorShellIdentity;
}

/**
 * The coach `say` surface: the tutor's accepted utterance rendered complete
 * (never streamed) under the "{tutor} says:" prefix. Additive — it never
 * replaces a verdict, hint or feedback string. Reachable in tab order, and
 * it never steals focus (aria-live handles the announcement).
 */
export function AgentSayBubble({ text, tutor }: AgentSayBubbleProps) {
  const t = useTranslations("learner.lesson.agent");
  return (
    <div aria-live="polite" data-testid="agent-say-bubble">
      {text && (
        <div
          tabIndex={0}
          className="mt-4 max-w-prose rounded-[4px_16px_16px_16px] border bg-card px-4 py-2.5 text-[13.5px] font-bold leading-relaxed text-ink shadow-card focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-offset-2"
          style={{ borderColor: tutor.border, "--tw-ring-color": tutor.color } as React.CSSProperties}
        >
          <span className="font-extrabold" style={{ color: tutorInk(tutor) }}>
            {t("sayPrefix", { tutor: tutor.name })}
          </span>{" "}
          {text}
        </div>
      )}
    </div>
  );
}
