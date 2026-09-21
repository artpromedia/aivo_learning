"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { Search, Send, Lock, Check, Star } from "lucide-react";
import type { Conversation, Message } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/time";
import { useToast } from "@/components/primitives/Toast";
import { Spinner } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { useParentLearners } from "../ParentLearnerContext";

type Tab = "all" | "unread" | "archived";

export function MessagesView() {
  const t = useTranslations("parent.messages");
  const tc = useTranslations("common");
  const { activeLearner } = useParentLearners();
  const name = activeLearner?.firstName ?? tc("aLearner");

  const convos = useResult(() => api.listConversations(), []);
  const [tab, setTab] = React.useState<Tab>("all");
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [query, setQuery] = React.useState("");

  const list = React.useMemo(() => convos.data ?? [], [convos.data]);
  const unreadCount = list.filter((c) => c.unread > 0).length;
  const q = query.trim().toLowerCase();
  const visible = list.filter((c) =>
    (tab === "all" ? !c.archived : tab === "unread" ? c.unread > 0 && !c.archived : c.archived) &&
    (!q || c.name.toLowerCase().includes(q) || c.preview.toLowerCase().includes(q)),
  );

  // default to first non-archived conversation once loaded
  React.useEffect(() => {
    if (activeId === null && list.length > 0) {
      setActiveId((list.find((c) => !c.archived) ?? list[0]).id);
    }
  }, [list, activeId]);

  // A04 — switching the active child must NOT leave the previous child's
  // thread selected with a half-composed draft still in the composer. Reset
  // the selection on every child switch so nothing the parent typed for one
  // child can be sent into another child's conversation.
  const activeLearnerId = activeLearner?.id ?? null;
  React.useEffect(() => {
    setActiveId(null);
  }, [activeLearnerId]);

  const active = list.find((c) => c.id === activeId) ?? null;

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle", { learner: name })}</p>

      <div className="mt-4 grid h-[600px] gap-4 lg:grid-cols-[330px_minmax(0,1fr)]">
        {/* conversation list */}
        <div className="flex flex-col overflow-hidden rounded-[18px] border border-default bg-card">
          <div className="border-b border-subtle p-3.5">
            <label className="flex items-center gap-2 rounded-[11px] border border-default bg-surface px-3 py-2.5 text-[13px] text-muted-faint focus-within:border-primary">
              <Search className="size-[15px] shrink-0" aria-hidden />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("search")}
                aria-label={t("search")}
                className="w-full border-none bg-transparent text-[13px] text-ink outline-none placeholder:text-muted-faint"
              />
            </label>
          </div>
          <div className="flex gap-[18px] border-b border-subtle px-4 pt-2.5">
            {(["all", "unread", "archived"] as Tab[]).map((tb) => (
              <button
                key={tb}
                type="button"
                onClick={() => setTab(tb)}
                aria-current={tab === tb ? "true" : undefined}
                className={cn(
                  "-mb-px border-b-2 pb-2.5 text-[13px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  tab === tb ? "border-primary text-primary" : "border-transparent text-muted-faint hover:text-muted",
                )}
              >
                {tb === "unread" ? t("tabs.unread", { count: unreadCount }) : t(`tabs.${tb}`)}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto">
            {convos.status === "loading" && (
              <div className="grid h-full place-items-center"><Spinner /></div>
            )}
            {convos.status === "error" && (
              <div className="p-4">
                <ErrorState onRetry={convos.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
              </div>
            )}
            {convos.status === "success" && visible.length === 0 && (
              <div className="p-4">
                <EmptyState title={t("emptyTitle")} body={t("emptyBody")} variant="compact" />
              </div>
            )}
            {convos.status === "success" &&
              visible.map((c) => <ConvoRow key={c.id} convo={c} active={c.id === activeId} onClick={() => setActiveId(c.id)} />)}
          </div>
        </div>

        {/* thread */}
        <div className="flex flex-col overflow-hidden rounded-[18px] border border-default bg-card">
          {active ? (
            // Key on child + conversation so the composer (and its draft)
            // remounts whenever either changes — a draft never survives a
            // child switch.
            <Thread key={`${activeLearnerId ?? ""}:${active.id}`} convo={active} name={name} />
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

function ConvoRow({ convo, active, onClick }: { convo: Conversation; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 border-b border-subtle px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
        active ? "bg-primary/5" : "hover:bg-surface",
      )}
    >
      <span
        className="grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-extrabold text-white"
        style={{ background: convo.avatarColor }}
      >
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

function Thread({ convo, name }: { convo: Conversation; name: string }) {
  const t = useTranslations("parent.messages");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const messages = useResult(() => api.listMessages(convo.id), [convo.id]);
  const [sent, setSent] = React.useState<Message[]>([]);
  const [draft, setDraft] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const { toast } = useToast();
  const endRef = React.useRef<HTMLDivElement>(null);

  const thread = [...(messages.data ?? []), ...sent];

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [thread.length]);

  const send = async () => {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    const r = await api.sendMessage(convo.id, body);
    setSending(false);
    if (r.status === "success" && r.data) {
      setSent((s) => [...s, r.data!]);
      setDraft("");
    } else {
      // Keep the draft so nothing the parent typed is lost, and say so.
      toast(errorText(r.error, tc("states.errorBody")), { tone: "error" });
    }
  };

  return (
    <>
      {/* header */}
      <div className="flex items-center gap-3 border-b border-subtle px-[18px] py-3.5">
        <span
          className="grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-extrabold text-white"
          style={{ background: convo.avatarColor }}
        >
          {convo.initials}
        </span>
        <div className="flex-1">
          <div className="text-[14.5px] font-extrabold text-ink">{convo.name}</div>
        </div>
      </div>

      {/* messages */}
      <div className="flex-1 overflow-y-auto px-[18px] py-4">
        {messages.status === "loading" && <div className="grid h-full place-items-center"><Spinner /></div>}
        {messages.status === "error" && (
          <ErrorState title={t("errorTitle")} onRetry={messages.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
        )}
        {messages.status === "success" && (
          <div className="flex flex-col gap-3">
            <div className="text-center text-[11px] font-extrabold text-muted-faint">{t("today")}</div>
            {thread.map((m) => (
              <div key={m.id} className={cn("flex", m.mine ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "max-w-[82%] rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed",
                    m.mine ? "bg-gradient-primary text-white" : "border border-subtle bg-surface text-ink",
                  )}
                >
                  {m.body}
                  <div className={cn("mt-1 text-[10.5px]", m.mine ? "text-white/70" : "text-muted-faint")}>
                    {formatTime(m.sentAt)}
                  </div>
                </div>
              </div>
            ))}
            {convo.id === "tutor" && <HighlightsCard />}
            <div ref={endRef} />
          </div>
        )}
      </div>

      {/* composer */}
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
            disabled={sending}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-primary px-4 py-2.5 text-[13px] font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("send")} <Send className="size-[15px]" aria-hidden />
          </button>
        </div>
        <div className="mt-2 flex items-center gap-1.5 text-[11.5px] text-muted-faint">
          <Lock className="size-3" aria-hidden /> {t("secure")}
        </div>
      </div>
    </>
  );
}

function HighlightsCard() {
  const t = useTranslations("parent.messages.highlights");
  const rows = [
    { icon: <Check className="size-[15px] text-emerald-500" strokeWidth={2.5} aria-hidden />, label: t("fluency"), val: t("fluencyVal"), valClass: "text-emerald-500" },
    { icon: <Check className="size-[15px] text-emerald-500" strokeWidth={2.5} aria-hidden />, label: t("timeOnTask"), val: t("timeVal"), valClass: "text-emerald-500" },
    { icon: <Star className="size-[15px] text-amber-500" aria-hidden />, label: t("sightWords"), val: t("sightVal"), valClass: "text-amber-500" },
  ];
  return (
    <div className="max-w-[82%] rounded-2xl border border-teal-200 bg-teal-50/60 p-3.5">
      <div className="mb-2 text-[13px] font-extrabold text-teal-700">{t("title")}</div>
      <div className="flex flex-col gap-1.5 text-[13px] text-ink">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center gap-2">
            {r.icon}
            {r.label}
            <span className={cn("ml-auto font-extrabold", r.valClass)}>{r.val}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
