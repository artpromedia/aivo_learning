"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Search, Send, MoreHorizontal } from "lucide-react";
import type { Conversation, Message } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/time";
import { Spinner } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

/** Shared two-pane messages surface for teacher / therapist / caregiver apps.
 *  Wired to listConversations / listMessages / sendMessage; `accent` is the
 *  role colour (hex) used for the active row, sent bubble and send button. */
export function RoleMessages({ title, subtitle, accent }: { title: string; subtitle: string; accent: string }) {
  const t = useTranslations("parent.messages");
  const tc = useTranslations("common");
  const convos = useResult(() => api.listConversations(), []);
  const [activeId, setActiveId] = React.useState<string | null>(null);

  const list = (convos.data ?? []).filter((c) => !c.archived);
  React.useEffect(() => {
    if (activeId === null && list.length > 0) setActiveId(list[0].id);
  }, [list, activeId]);
  const active = list.find((c) => c.id === activeId) ?? null;

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{title}</h1>
      <p className="mt-1 text-[15px] text-muted">{subtitle}</p>

      <div className="mt-4 grid h-[580px] gap-4 lg:grid-cols-[330px_minmax(0,1fr)]">
        <div className="flex flex-col overflow-hidden rounded-[18px] border border-default bg-card">
          <div className="border-b border-subtle p-3.5">
            <div className="flex items-center gap-2 rounded-[11px] border border-default bg-surface px-3 py-2.5 text-[13px] text-muted-faint">
              <Search className="size-[15px]" aria-hidden /> {t("search")}
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            {convos.status === "loading" && <div className="grid h-full place-items-center"><Spinner /></div>}
            {convos.status === "error" && (
              <div className="p-4"><ErrorState onRetry={convos.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} /></div>
            )}
            {convos.status === "success" && list.length === 0 && (
              <div className="p-4"><EmptyState title={t("emptyTitle")} body={t("emptyBody")} variant="compact" /></div>
            )}
            {convos.status === "success" && list.map((c) => (
              <ConvoRow key={c.id} convo={c} active={c.id === activeId} accent={accent} onClick={() => setActiveId(c.id)} />
            ))}
          </div>
        </div>

        <div className="flex flex-col overflow-hidden rounded-[18px] border border-default bg-card">
          {active ? (
            <Thread key={active.id} convo={active} accent={accent} />
          ) : (
            <div className="grid h-full place-items-center p-6 text-center">
              <div>
                <div className="font-heading text-lg font-bold text-ink">{t("selectTitle")}</div>
                <p className="mt-1 text-sm text-muted">{t("selectBody")}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ConvoRow({ convo, active, accent, onClick }: { convo: Conversation; active: boolean; accent: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={active ? { background: `color-mix(in srgb, ${accent} 8%, white)` } : undefined}
      className={cn(
        "flex w-full items-center gap-3 border-b border-subtle px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
        !active && "hover:bg-surface",
      )}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-extrabold text-white" style={{ background: convo.avatarColor }}>
        {convo.initials}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex justify-between gap-1.5">
          <span className="truncate text-[13.5px] font-extrabold text-ink">{convo.name}</span>
          <span className="shrink-0 text-[11px] text-muted-faint">{formatTime(convo.lastAt)}</span>
        </div>
        <div className="truncate text-[12.5px] text-muted">{convo.preview}</div>
      </div>
      {convo.unread > 0 && (
        <span className="grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-full bg-pink-500 px-1.5 text-[10px] font-extrabold text-white">
          {convo.unread}
        </span>
      )}
    </button>
  );
}

function Thread({ convo, accent }: { convo: Conversation; accent: string }) {
  const t = useTranslations("parent.messages");
  const tc = useTranslations("common");
  const messages = useResult(() => api.listMessages(convo.id), [convo.id]);
  const [sent, setSent] = React.useState<Message[]>([]);
  const [draft, setDraft] = React.useState("");
  const endRef = React.useRef<HTMLDivElement>(null);
  const thread = [...(messages.data ?? []), ...sent];

  React.useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [thread.length]);

  const send = async () => {
    const body = draft.trim();
    if (!body) return;
    setDraft("");
    const r = await api.sendMessage(convo.id, body);
    if (r.data) setSent((s) => [...s, r.data!]);
  };

  return (
    <>
      <div className="flex items-center gap-3 border-b border-subtle px-[18px] py-3.5">
        <span className="grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-extrabold text-white" style={{ background: convo.avatarColor }}>
          {convo.initials}
        </span>
        <div className="flex-1">
          <div className="text-[14.5px] font-extrabold text-ink">{convo.name}</div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-600">
            <span className="size-[7px] rounded-full bg-emerald-500" /> {t("online")}
          </div>
        </div>
        <MoreHorizontal className="size-5 text-muted-faint" aria-hidden />
      </div>

      <div className="flex-1 overflow-y-auto px-[18px] py-4">
        {messages.status === "loading" && <div className="grid h-full place-items-center"><Spinner /></div>}
        {messages.status === "error" && (
          <ErrorState title={t("errorTitle")} onRetry={messages.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} />
        )}
        {messages.status === "success" && (
          <div className="flex flex-col gap-3">
            <div className="text-center text-[11px] font-extrabold text-muted-faint">{t("today")}</div>
            {thread.map((m) => (
              <div key={m.id} className={cn("flex", m.mine ? "justify-end" : "justify-start")}>
                <div
                  style={m.mine ? { background: accent } : undefined}
                  className={cn(
                    "max-w-[82%] rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed",
                    m.mine ? "text-white" : "border border-subtle bg-surface text-ink",
                  )}
                >
                  {m.body}
                  <div className={cn("mt-1 text-[10.5px]", m.mine ? "text-white/70" : "text-muted-faint")}>{formatTime(m.sentAt)}</div>
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>
        )}
      </div>

      <div className="border-t border-subtle p-3.5">
        <div className="flex items-center gap-2.5 rounded-[13px] border border-default bg-surface py-1.5 pl-3.5 pr-1.5">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
            placeholder={t("composer")}
            aria-label={t("composer")}
            className="h-9 flex-1 border-none bg-transparent text-sm text-ink outline-none placeholder:text-muted-faint"
          />
          <button
            type="button"
            onClick={send}
            style={{ background: accent }}
            className="inline-flex items-center gap-1.5 rounded-[10px] px-4 py-2.5 text-[13px] font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("send")} <Send className="size-[15px]" aria-hidden />
          </button>
        </div>
      </div>
    </>
  );
}
