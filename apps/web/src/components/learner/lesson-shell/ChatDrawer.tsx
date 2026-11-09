"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Send, X } from "lucide-react";
import { TutorAvatar } from "@/components/brand/TutorAvatar";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import * as api from "@/lib/api";
import { cn } from "@/lib/cn";
import { looksLikeAnswer } from "@/lib/lesson-shell/askRouting";
import { FOCUS_RING, ringStyle, tutorInk } from "./identity";

export interface ChatDrawerProps {
  tutor: TutorShellIdentity;
  learnerId: string;
  tutorSlug: string;
  mode: "lesson" | "homework";
  /** Live shell session — lets the turn derive a real observation from durable state. */
  sessionId: string | null;
  stepId: string | null;
  stepPrompt: string | null;
  /** Message carried over from the talk bar; lands in the input. */
  prefill: string | null;
  onClose: () => void;
  /** Telemetry: count-only chat log (never message content). */
  onLog: (message: string) => void;
}

interface ChatMessage {
  role: "user" | "tutor";
  text: string;
}

/**
 * Right chat drawer (340px; full-height sheet on phone). Focus-trap-lite:
 * focus moves in on open and back to the opener on close; Esc closes.
 * Replies come from the real agentic tutor turn (api.tutorTurn).
 */
export function ChatDrawer({ tutor, learnerId, tutorSlug, mode, sessionId, stepId, stepPrompt, prefill, onClose, onLog }: ChatDrawerProps) {
  const t = useTranslations("learner.lesson");
  const drawerRef = React.useRef<HTMLDivElement | null>(null);
  const logRef = React.useRef<HTMLDivElement | null>(null);
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [input, setInput] = React.useState(prefill ?? "");
  const [thinking, setThinking] = React.useState(false);

  // Focus-trap-lite: remember the opener, focus the drawer, restore on close.
  React.useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    drawerRef.current?.focus();
    return () => opener?.focus?.();
  }, []);

  React.useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [messages, thinking]);

  const [answerLike, setAnswerLike] = React.useState<string | null>(null);
  const send = async (raw: string, asQuestion = false) => {
    const text = raw.trim();
    if (!text || thinking) return;
    // An answer typed here would reach chat, not the scorer: say so instead.
    if (!asQuestion && looksLikeAnswer(text)) {
      setAnswerLike(text);
      return;
    }
    setAnswerLike(null);
    setMessages((prev) => [...prev, { role: "user", text }]);
    setInput("");
    onLog(text);
    setThinking(true);
    try {
      const result = await api.tutorTurn(learnerId, {
        tutorId: tutorSlug,
        signal: "explain",
        // `mode` rides along so the server's deterministic homework guardrail
        // still applies when no durable session is attached.
        context: { sessionId, stepId, prompt: stepPrompt, message: text, mode },
      });
      const reply = result.status === "success" && result.data?.utterance ? result.data.utterance : t("chatError");
      setMessages((prev) => [...prev, { role: "tutor", text: reply }]);
    } finally {
      setThinking(false);
    }
  };

  const chips = [t("chatExplainAgain"), t("chatExample"), t("chatWhy")];

  return (
    <div className="fixed inset-0 z-50" onKeyDown={(event) => event.key === "Escape" && onClose()}>
      <button type="button" tabIndex={-1} aria-label={t("a11y.closeChat")} onClick={onClose} className="absolute inset-0 bg-slate-900/30" />
      <div
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-label={t("chatTitle", { tutor: tutor.name })}
        tabIndex={-1}
        className="absolute inset-y-0 right-0 flex w-full flex-col bg-white shadow-modal outline-none motion-safe:animate-slide-in-up sm:w-[340px]"
      >
        <header className="flex items-center gap-2.5 border-b px-4 py-3" style={{ background: tutor.tint, borderColor: tutor.border }}>
          <span className="grid size-9 place-items-center rounded-full bg-white/80 text-lg" aria-hidden>
            <TutorAvatar slug={tutor.slug} size={32} />
          </span>
          <div className="min-w-0 truncate font-heading text-base font-bold" style={{ color: tutorInk(tutor) }}>
            {t("chatTitle", { tutor: tutor.name })}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("a11y.closeChat")}
            className={cn("ml-auto grid size-10 shrink-0 place-items-center rounded-full hover:bg-white/60", FOCUS_RING)}
            style={{ color: tutorInk(tutor), ...ringStyle(tutor.color) }}
          >
            <X className="size-5" aria-hidden />
          </button>
        </header>

        {mode === "homework" && (
          <div role="note" className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-extrabold text-amber-800">
            {t("homeworkGuardrail")}
          </div>
        )}

        <div ref={logRef} className="flex-1 space-y-2.5 overflow-y-auto px-4 py-4">
          {messages.map((message, i) => (
            <div
              key={i}
              className={cn(
                "max-w-[85%] rounded-lg px-3.5 py-2.5 text-sm font-semibold leading-relaxed",
                message.role === "user" ? "ml-auto rounded-br-sm bg-primary/10 text-primary-dark" : "rounded-bl-sm bg-surface text-ink",
              )}
            >
              {message.text}
            </div>
          ))}
          {thinking && (
            <div className="max-w-[85%] rounded-lg rounded-bl-sm bg-surface px-3.5 py-2.5 text-sm font-semibold text-muted" role="status">
              <span className="motion-safe:animate-pulse-soft" aria-hidden>
                …
              </span>
            </div>
          )}
        </div>

        <div className="border-t border-subtle p-3">
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {chips.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={thinking}
                onClick={() => void send(chip)}
                className={cn(
                  "min-h-[44px] rounded-pill bg-surface px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary/10 disabled:opacity-60 focus-visible:ring-primary",
                  FOCUS_RING,
                )}
              >
                {chip}
              </button>
            ))}
          </div>
          {answerLike && (
            <div role="status" data-testid="chat-answer-guard" className="mb-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-bold text-amber-900">
              <p>{t("askLooksLikeAnswer", { tutor: tutor.name })}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" onClick={onClose} className={cn("min-h-11 rounded-pill bg-white px-4 text-sm font-extrabold text-ink", FOCUS_RING)}>
                  {t("askBackToStep")}
                </button>
                <button type="button" onClick={() => void send(answerLike, true)} className={cn("min-h-11 rounded-pill px-4 text-sm font-extrabold text-amber-900 underline", FOCUS_RING)}>
                  {t("askSendAnyway")}
                </button>
              </div>
            </div>
          )}
          <form
            className="flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void send(input);
            }}
          >
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={t("askPlaceholder", { tutor: tutor.name })}
              aria-label={t("askPlaceholder", { tutor: tutor.name })}
              className="h-11 min-w-0 flex-1 rounded-pill border border-subtle bg-white px-4 font-rounded text-sm text-ink outline-none placeholder:text-muted-faint focus-visible:ring-[3px]"
              style={ringStyle(tutor.color)}
            />
            <button
              type="submit"
              disabled={thinking || !input.trim()}
              aria-label={t("send")}
              className={cn("grid size-11 shrink-0 place-items-center rounded-full bg-gradient-primary text-white disabled:opacity-50", FOCUS_RING)}
              style={ringStyle(tutor.color)}
            >
              <Send className="size-[18px]" aria-hidden />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
