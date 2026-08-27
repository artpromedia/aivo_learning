"use client";

/**
 * Planning Assistant — conversation surface (WS13 Slice 0).
 *
 * Conversation is an INPUT mechanism, never the source of truth: messages
 * render the persisted turn history from the server, each assistant
 * message wearing its authority badge. The composer disables with an
 * honest reason (closed session, model down, in-flight turn).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { AssistantSourceBadge } from "./authority";

export interface AssistantChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  body: string;
  /** Set on assistant messages describing verified facts. */
  verified?: boolean;
}

export function AssistantMessage({ message }: { message: AssistantChatMessage }) {
  const mine = message.role === "user";
  return (
    <div
      data-testid="assistant-message"
      data-role={message.role}
      className={`flex ${mine ? "justify-end" : "justify-start"}`}
    >
      <div
        className={
          "max-w-[85%] rounded-2xl px-3.5 py-2 text-sm " +
          (mine
            ? "bg-violet-600 text-white"
            : message.role === "system"
              ? "border border-amber-200 bg-amber-50 text-amber-900"
              : "border border-slate-200 bg-white text-slate-800")
        }
      >
        {message.role === "assistant" ? (
          <div className="mb-1">
            <AssistantSourceBadge authority={message.verified ? "verified" : "ai"} />
          </div>
        ) : null}
        <p className="whitespace-pre-wrap">{message.body}</p>
      </div>
    </div>
  );
}

export function AssistantConversation({
  messages,
  busy,
  disabledReason,
  onSend,
}: {
  messages: AssistantChatMessage[];
  busy?: boolean;
  disabledReason?: string | null;
  onSend: (text: string) => void;
}) {
  const t = useTranslations("assistant.shared.conversation");
  const [text, setText] = React.useState("");
  const endRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, busy]);
  const disabled = busy || Boolean(disabledReason);
  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="assistant-conversation">
      <div
        className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3"
        aria-live="polite"
        aria-label={t("history")}
      >
        {messages.map((m) => (
          <AssistantMessage key={m.id} message={m} />
        ))}
        {busy ? (
          <p className="text-xs font-medium text-violet-700" role="status">
            {t("thinking")}
          </p>
        ) : null}
        <div ref={endRef} />
      </div>
      {disabledReason ? (
        <p className="border-t border-slate-100 px-3 py-1.5 text-xs text-slate-500" role="status">
          {disabledReason}
        </p>
      ) : null}
      <form
        className="flex gap-2 border-t border-slate-200 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          const trimmed = text.trim();
          if (!trimmed || disabled) return;
          onSend(trimmed);
          setText("");
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={disabled}
          aria-label={t("inputLabel")}
          placeholder={t("placeholder")}
          className="min-h-11 flex-1 rounded-xl border border-slate-300 px-3 text-sm disabled:bg-slate-50"
        />
        <button
          type="submit"
          disabled={disabled || !text.trim()}
          className="min-h-11 rounded-full bg-violet-600 px-5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
        >
          {t("send")}
        </button>
      </form>
    </div>
  );
}
