"use client";

/**
 * AttemptSyncStatus — D01 §1 lesson evidence sync (contract C04).
 *
 * Renders the hook's `attemptSync` state and NOTHING else: every word on
 * this card is decided by a server fact (`attemptSync.ts` header). The four
 * learner states share one calm card — glyph + word, never colour alone:
 *
 *   saved      role="status"  ✓ "Saved" — the receipt landed
 *   awaiting   role="status"  ◔ "Awaiting check" — static glyph, no spinner
 *   failed     role="alert"   ↻ "Your work is safe — we couldn't sync it"
 *                              + a real ≥44px "Try again" that takes focus
 *                              (a 409 key refusal wears its own honest copy:
 *                              the retry goes out under a fresh key)
 *   unavailable role="alert"  ✕ "We couldn't save this answer here" — a
 *                              definitive server refusal (404 / 403 / 400 /
 *                              409): no same-key loop, a real ≥44px "Back to
 *                              my lessons" (the shell's save-and-leave path)
 *                              takes focus instead
 *   verified   role="status"  ✓ "Verified · counts toward mastery" + a
 *                              decorative pulse dot (aria-hidden) that stays
 *                              still under prefers-reduced-motion and the
 *                              learner's calm-motion preference; a correct
 *                              pass the server classified as guided practice
 *                              reads "Saved · practice" instead
 *
 * `pending` (the request on the wire) renders nothing — a click is never a
 * claim. The operator diagnostic below is a separate component the shell
 * mounts only for SUPPORT / PLATFORM_ADMIN viewers.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import {
  attemptSyncDiagnostic,
  attemptSyncPresentation,
  type AttemptSyncState,
  type AttemptSyncTone,
  type SceneFailureOwnership,
} from "@/lib/lesson-shell/attemptSync";
import { FOCUS_RING } from "./identity";

export interface AttemptSyncStatusProps {
  state: AttemptSyncState | null;
  /** The tutor's display name for the verified line. */
  tutorName: string;
  /** Hook `online`: a lost response while offline reads as awaiting. */
  online: boolean;
  /** C03: how much of a lost response the scene renderer owns (see `SceneFailureOwnership`). */
  sceneOwnsFailure?: SceneFailureOwnership;
  /** The learner's calm-motion preference (a11y profile / render profile). */
  reducedMotion?: boolean;
  /** Resends the SAME attempt key (hook `retryAnswer`). */
  onRetry: () => void;
  /** The shell's save-and-leave path: the recovery for a definitive refusal. */
  onLeave?: () => void;
  className?: string;
}

const TONE_STYLE: Record<AttemptSyncTone, { card: React.CSSProperties; pill: React.CSSProperties; ink: string }> = {
  saved: {
    card: { background: "#FFFFFF", border: "1.5px solid var(--session-saved-border, #A7F3D0)" },
    pill: { background: "var(--session-saved-bg, #ECFDF5)", border: "1px solid var(--session-saved-border, #A7F3D0)", color: "#065F46" },
    ink: "#1E293B",
  },
  verified: {
    card: { background: "var(--session-saved-bg, #ECFDF5)", border: "1.5px solid var(--session-saved-border, #A7F3D0)" },
    pill: { background: "#FFFFFF", border: "1px solid var(--session-saved-border, #A7F3D0)", color: "#065F46" },
    ink: "#065F46",
  },
  awaiting: {
    card: { background: "#FFFFFF", border: "1.5px solid var(--session-saving-border, #FDE68A)" },
    pill: { background: "var(--session-saving-bg, #FFFBEB)", border: "1px solid var(--session-saving-border, #FDE68A)", color: "#713F12" },
    ink: "#1E293B",
  },
  failed: {
    card: { background: "var(--session-saving-bg, #FFFBEB)", border: "1.5px solid var(--session-saving-border, #FDE68A)" },
    pill: { background: "#FFFFFF", border: "1px solid var(--session-saving-border, #FDE68A)", color: "#713F12" },
    ink: "#713F12",
  },
  unavailable: {
    card: { background: "#FEF2F2", border: "1.5px solid #FECACA" },
    pill: { background: "#FFFFFF", border: "1px solid #FECACA", color: "#991B1B" },
    ink: "#7F1D1D",
  },
};

export function AttemptSyncStatus({
  state,
  tutorName,
  online,
  sceneOwnsFailure = false,
  reducedMotion = false,
  onRetry,
  onLeave,
  className,
}: AttemptSyncStatusProps) {
  const t = useTranslations("learner.lesson.attemptSync");
  const retryRef = React.useRef<HTMLButtonElement | null>(null);
  const leaveRef = React.useRef<HTMLButtonElement | null>(null);
  const presentation = attemptSyncPresentation(state, { sceneOwnsFailure, offline: !online });
  const tone = presentation?.tone ?? null;
  const attemptKey = state?.attemptKey ?? null;
  const retries = state?.retries ?? 0;

  // Focus lands on the recovery control once per failure (the alert is
  // announced by its role; the focus makes the recovery path the next
  // keystroke): "Try again" for a recoverable loss, the exit for a
  // definitive refusal.
  React.useEffect(() => {
    if (tone === "failed") retryRef.current?.focus();
    else if (tone === "unavailable") leaveRef.current?.focus();
  }, [tone, attemptKey, retries]);

  if (!presentation || !state) return null;
  const style = TONE_STYLE[presentation.tone];

  return (
    <div
      role={presentation.role}
      aria-live={presentation.role === "status" ? "polite" : undefined}
      data-testid="attempt-sync"
      data-attempt-sync={presentation.tone}
      data-attempt-key={state.attemptKey}
      data-receipt-id={state.phase === "committed" ? state.receiptId : undefined}
      data-replayed={state.phase === "committed" && state.replayed ? "true" : undefined}
      className={cn("flex flex-wrap items-start gap-x-3 gap-y-2 rounded-[18px] px-4 py-3.5", className)}
      style={style.card}
    >
      <div className="flex min-w-0 flex-1 basis-[220px] flex-col gap-1.5">
        <span
          className="inline-flex max-w-full items-center gap-2 self-start rounded-pill px-3 py-1 text-[13px] font-extrabold leading-snug"
          style={style.pill}
        >
          {/* Static glyph: no spinner, so a long wait never animates. */}
          <span aria-hidden className="shrink-0 text-[14px] leading-none">
            {presentation.glyph}
          </span>
          <span className="min-w-0 whitespace-normal break-words">{t(presentation.labelKey)}</span>
          {presentation.pulse && (
            <span
              aria-hidden
              data-testid="attempt-sync-pulse"
              className={cn(
                "ms-0.5 inline-block size-2 shrink-0 rounded-full bg-emerald-500",
                !reducedMotion && "motion-safe:animate-pulse",
              )}
            />
          )}
        </span>
        <p className="text-[13.5px] font-semibold leading-relaxed" style={{ color: style.ink }}>
          {t(presentation.bodyKey, { tutor: tutorName })}
        </p>
      </div>
      {presentation.retry && (
        <button
          ref={retryRef}
          type="button"
          onClick={onRetry}
          data-testid="attempt-sync-retry"
          className={cn(
            "inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center gap-1.5 self-center whitespace-normal rounded-pill px-4 py-2 text-start text-[13.5px] font-extrabold text-white",
            FOCUS_RING,
          )}
          style={{ background: "#B45309" }}
        >
          <span aria-hidden>↻</span>
          <span>{t("retry")}</span>
        </button>
      )}
      {presentation.leave && onLeave && (
        <button
          ref={leaveRef}
          type="button"
          onClick={onLeave}
          data-testid="attempt-sync-leave"
          className={cn(
            "inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center gap-1.5 self-center whitespace-normal rounded-pill px-4 py-2 text-start text-[13.5px] font-extrabold text-white",
            FOCUS_RING,
          )}
          style={{ background: "#991B1B" }}
        >
          <span aria-hidden>←</span>
          <span>{t("leave")}</span>
        </button>
      )}
    </div>
  );
}

export interface AttemptSyncDiagnosticProps {
  state: AttemptSyncState | null;
  sessionId: string | null;
  /** Durable event outbox depth (hook `pendingSyncCount`). */
  outboxPending: number;
}

/**
 * The infrastructure diagnostic — identifiers only (session, attempt key,
 * receipt id, outbox depth, state, last server code). The SHELL decides
 * whether to mount it from the viewer's role (`canSeeInfrastructureDiagnostics`);
 * a learner or family surface never renders it.
 */
export function AttemptSyncDiagnostic({ state, sessionId, outboxPending }: AttemptSyncDiagnosticProps) {
  const t = useTranslations("learner.lesson.attemptSync");
  const d = attemptSyncDiagnostic(state, { sessionId, outboxPending });
  const none = t("diagnosticNone");
  return (
    <div
      data-testid="attempt-sync-diagnostic"
      className="mt-3 rounded-[12px] border border-slate-200 bg-slate-50 px-3 py-2 text-[11.5px] leading-relaxed text-slate-700"
    >
      <div className="font-extrabold uppercase tracking-wide text-slate-500">{t("diagnosticTitle")}</div>
      <code className="block whitespace-pre-wrap break-all font-mono">
        {t("diagnosticLine", {
          session: d.session || none,
          attempt: d.attempt || none,
          receipt: d.receipt || none,
          outbox: d.outbox,
          state: d.state,
          code: d.code || none,
        })}
      </code>
    </div>
  );
}
