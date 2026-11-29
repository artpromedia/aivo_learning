"use client";

/**
 * W3 §5.12 — the contextual homework chat, restyled as the design's side
 * panel (wide screens) / slide-over (narrow). Every message goes through the
 * REAL guided chat (tutor-svc → ai-svc receives the assignment's adapted
 * problems as context). Failures are honest: the failed question goes back
 * into the composer, nothing pretends to have been answered.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Send, X } from "lucide-react";
import { TutorAvatar } from "@aivo/learner-ui";
import type { HomeworkChatMessage } from "@/lib/contracts/types";
import type { HomeworkChatFailure, HomeworkHelperChatState } from "@/lib/api/homework-help";
import { cn } from "@/lib/cn";
import { FOCUS_RING } from "@/components/learner/lesson-shell/identity";
import { LearnerUiIcon } from "@/components/learner/LearnerUiIcon";

/** A failure with no typed block (network error, older server) is treated as try_again. */
const UNTYPED_FAILURE: HomeworkChatFailure = { nextStep: "try_again", cue: null };

export interface HomeworkChatPanelProps {
  /** Resolved subject-tutor identity, or null when the sku is unknown. */
  tutorName: string | null;
  tutorSlug: string | null;
  tutorTint: string;
  /** 1-based number of the question the learner is on. */
  questionNumber: number;
  /** Max help-ladder step really shown for this item (0 = none). */
  helpStep: number;
  messages: HomeworkChatMessage[];
  thinking: boolean;
  /**
   * E2E-02: why the last turn was not answered, or null/false when it was.
   * `true` is a failure with no typed block and behaves as `try_again`.
   */
  chatError: HomeworkChatFailure | boolean | null;
  /** Whether chat can answer at all for this learner, read before the first turn (capabilities). */
  helperChat?: HomeworkHelperChatState | null;
  composer: string;
  onComposerChange: (value: string) => void;
  onSend: () => void;
  onClose: () => void;
}

export function HomeworkChatPanel({
  tutorName,
  tutorSlug,
  tutorTint,
  questionNumber,
  helpStep,
  messages,
  thinking,
  chatError,
  helperChat = null,
  composer,
  onComposerChange,
  onSend,
  onClose,
}: HomeworkChatPanelProps) {
  const t = useTranslations("homeworkHelper.chatPanel");
  const tl = useTranslations("homeworkHelper.ladder");
  const ts = useTranslations("homeworkHelper.session");
  const tc = useTranslations("common");
  const endRef = React.useRef<HTMLDivElement | null>(null);
  const failure: HomeworkChatFailure | null =
    chatError === true ? UNTYPED_FAILURE : chatError && typeof chatError === "object" ? chatError : null;
  // Before any turn fails: say up front when sending cannot help (a grown-up
  // must allow AI help, or chat is off for now). A try_again state is not
  // announced ahead of time; the learner can still send.
  const upFront =
    !failure && helperChat?.state === "unavailable" && (helperChat.nextStep === "ask_grown_up" || helperChat.nextStep === "keep_working")
      ? helperChat.nextStep
      : null;
  const stepLine = (nextStep: HomeworkChatFailure["nextStep"]) =>
    nextStep === "ask_grown_up" ? ts("helpAskGrownUp") : nextStep === "keep_working" ? ts("helpKeepWorking") : ts("helpUnavailable");

  React.useEffect(() => {
    // Optional-call: jsdom (tests) has no scrollIntoView.
    endRef.current?.scrollIntoView?.({ block: "end" });
  }, [messages.length, thinking]);

  return (
    <aside
      aria-label={tutorName ? t("region", { name: tutorName }) : t("regionGeneric")}
      data-testid="homework-chat-panel"
      className="flex h-full min-h-0 flex-col bg-white"
    >
      <div className="flex items-center gap-2 border-b border-subtle px-3.5 py-3">
        {tutorSlug ? (
          <TutorAvatar
            name={tutorName ?? tutorSlug}
            src={`/images/tutors/${tutorSlug}.png`}
            tintColor={tutorTint}
            size={26}
            shape="circle"
          />
        ) : (
          <span aria-hidden className="grid size-[26px] place-items-center rounded-full" style={{ background: tutorTint }}>
            <LearnerUiIcon name="backpack" className="size-4" />
          </span>
        )}
        <span className="text-sm font-extrabold text-ink">{tutorName ?? t("regionGeneric")}</span>
        <span className="rounded-pill px-2 py-0.5 text-xs font-bold" style={{ background: "var(--brand-100)", color: "var(--brand-800)" }}>
          {t("about", { n: questionNumber })}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("close")}
          className={cn("ml-auto grid size-10 shrink-0 place-items-center rounded-full hover:bg-black/5", FOCUS_RING)}
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>

      {helpStep > 0 && (
        <div className="flex flex-wrap gap-1.5 px-3.5 pt-2.5">
          <span className="rounded-pill px-2 py-0.5 text-xs font-extrabold" style={{ background: "#FFF7E6", color: "#8A5A00" }}>
            {t("helpUsed", { n: helpStep })}
          </span>
        </div>
      )}

      <div className="flex-1 space-y-2.5 overflow-y-auto px-3.5 py-3">
        {upFront && (
          <div
            data-testid="homework-chat-availability"
            data-next-step={upFront}
            role="note"
            className="rounded-xl border border-amber-200 bg-amber-50 p-3"
          >
            <p className="text-xs font-bold text-amber-900">{stepLine(upFront)}</p>
          </div>
        )}
        {messages.length === 0 && !thinking && !upFront && (
          <p className="text-xs font-semibold leading-relaxed text-muted">{t("empty")}</p>
        )}
        {messages.map((m, i) => (
          <div key={i} className={cn("flex", m.role === "user" && "justify-end")}>
            <div
              className={cn(
                "max-w-[88%] px-3.5 py-2.5 text-xs font-semibold leading-[1.5]",
                m.role === "assistant"
                  ? "rounded-[16px_16px_16px_4px] text-ink"
                  : "max-w-[85%] rounded-[16px_16px_4px_16px] text-white",
              )}
              style={m.role === "assistant" ? { background: "#F5F2EE" } : { background: "var(--brand-600)" }}
            >
              {m.role === "assistant" && m.problemNumber != null && m.problemNumber !== questionNumber && (
                <p data-testid="homework-chat-message-context" className="mb-1 text-xs font-bold text-muted">
                  {t("about", { n: m.problemNumber })}
                </p>
              )}
              {m.role === "assistant" && m.answerWithheld && (
                // BX07: a fixed, kind card, never an error. No validator codes.
                <div
                  role="note"
                  data-testid="homework-chat-answer-withheld"
                  className="mb-2 rounded-lg bg-white px-3 py-2"
                  style={{ border: "1.5px solid #FDE68A" }}
                >
                  <p className="text-xs font-extrabold" style={{ color: "#713F12" }}>{t("withheldTitle")}</p>
                  <p className="text-xs font-semibold" style={{ color: "#713F12" }}>{t("withheldBody")}</p>
                </div>
              )}
              {m.role === "assistant" && m.rung && (
                <p
                  data-testid="homework-chat-rung"
                  data-rung={m.rung}
                  className="mb-1 text-xs font-extrabold uppercase tracking-[0.06em]"
                  style={{ color: "#8A5A00" }}
                >
                  {tl(`does.${m.rung}`)}
                </p>
              )}
              {m.content}
              {m.role === "assistant" && (m.integrityGated === true || m.policyOutcome === "deny") && (
                <p data-testid="homework-chat-integrity-note" className="mt-1.5 text-xs font-bold text-muted">
                  {t("integrityGated")}
                </p>
              )}
              {m.role === "assistant" &&
                m.integrityGated !== true &&
                m.policyOutcome !== "deny" &&
                m.policyOutcome === "unavailable" && (
                  <p data-testid="homework-chat-policy-unavailable-note" className="mt-1.5 text-xs font-bold text-muted">
                    {t("policyUnavailable")}
                  </p>
                )}
            </div>
          </div>
        ))}
        {thinking && (
          <div className="flex">
            <div aria-hidden className="rounded-[16px_16px_16px_4px] px-3.5 py-2.5 text-xs font-semibold" style={{ background: "#F5F2EE" }}>
              …
            </div>
            <span className="sr-only" role="status">
              {tc("states.loading")}
            </span>
          </div>
        )}
        {failure && (
          <div
            data-testid="homework-chat-recovery"
            data-next-step={failure.nextStep}
            role="status"
            aria-live="polite"
            className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3"
          >
            <p className="text-xs font-bold text-amber-900">{stepLine(failure.nextStep)}</p>
            {failure.cue && (
              // The reviewed next-step cue the server sent with the failure (no hint spent).
              <p data-testid="homework-chat-cue" className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-ink">
                {failure.cue}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {failure.nextStep === "try_again" && (
                <button
                  type="button"
                  data-testid="homework-chat-retry"
                  onClick={onSend}
                  disabled={thinking || !composer.trim()}
                  className={cn("min-h-11 rounded-full border border-amber-300 bg-white px-4 text-xs font-extrabold text-amber-950 disabled:opacity-60", FOCUS_RING)}
                >
                  {ts("retryHelp")}
                </button>
              )}
              <button
                type="button"
                data-testid="homework-chat-keep-working"
                onClick={onClose}
                className={cn("min-h-11 rounded-full border border-subtle bg-white px-4 text-xs font-extrabold text-ink", FOCUS_RING)}
              >
                {ts("keepWorking")}
              </button>
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="border-t border-subtle p-2.5">
        <div className="flex items-center gap-1.5 rounded-pill border border-subtle bg-white py-1 pl-3.5 pr-1">
          <input
            value={composer}
            onChange={(e) => onComposerChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (!thinking && composer.trim()) {
                  onSend();
                }
              }
            }}
            aria-label={t("placeholder", { n: questionNumber })}
            placeholder={t("placeholder", { n: questionNumber })}
            className="h-9 min-w-0 flex-1 border-none bg-transparent text-xs font-semibold text-ink outline-none placeholder:text-muted-faint"
          />
          <button
            type="button"
            onClick={onSend}
            disabled={thinking || !composer.trim()}
            aria-label={tc("actions.send")}
            className={cn("grid size-11 shrink-0 place-items-center rounded-full disabled:opacity-60", FOCUS_RING)}
            style={{ background: "var(--brand-600)" }}
          >
            <Send className="size-4 text-white" aria-hidden />
          </button>
        </div>
      </div>
    </aside>
  );
}
