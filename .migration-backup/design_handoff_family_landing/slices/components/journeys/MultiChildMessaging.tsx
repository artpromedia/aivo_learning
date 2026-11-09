"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { MessageState } from "../../lib/types";
import clsx from "clsx";

/** Composer scopes strictly to {child, recipient}. Drafts are keyed per thread so
 *  switching children never leaks a draft to the wrong conversation (A04). */
const CHILDREN = [
  { id: "mia", name: "Mia", level: "Level 3 learner", color: "var(--tutor-nova)" },
  { id: "theo", name: "Theo", level: "Level 5 · AAC", color: "var(--tutor-echo)" },
] as const;
const THREADS: Record<string, { id: string; who: string; role: string; unread: boolean }[]> = {
  mia: [{ id: "m1", who: "Ms. Rivera", role: "Teacher · Lincoln Elementary", unread: true }, { id: "m2", who: "Dr. Osei", role: "Speech therapist", unread: false }],
  theo: [{ id: "t1", who: "Mr. Lane", role: "Teacher · Room 4", unread: true }, { id: "t2", who: "Aunt Dana", role: "Caregiver", unread: false }],
};

export function MultiChildMessaging({ state = "normal" }: { state?: MessageState }) {
  const t = useTranslations("journeys");
  const [childId, setChildId] = useState<string>("mia");
  const [threadId, setThreadId] = useState<string>("m1");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const child = CHILDREN.find((c) => c.id === childId)!;
  const threads = THREADS[childId];
  const thread = threads.find((x) => x.id === threadId) ?? threads[0];
  const key = childId + ":" + threadId;
  const blocked = state === "expired" || state === "revoked";
  const banner = BANNERS[state];

  function pickChild(id: string) { setChildId(id); setThreadId(THREADS[id][0].id); }

  return (
    <div className="flex h-[620px] flex-col bg-white">
      <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-200/70 px-4.5 py-3.5">
        <span className="text-[11px] font-extrabold uppercase tracking-[.06em] text-muted">{t("msgViewing")}</span>
        {CHILDREN.map((c) => (
          <button key={c.id} onClick={() => pickChild(c.id)}
            className={clsx("flex items-center gap-2.5 rounded-input px-3 py-2.25 transition",
              childId === c.id ? "border-2 bg-slate-50" : "border-[1.5px] border-slate-300 bg-white")}
            style={childId === c.id ? { borderColor: c.color } : undefined}>
            <span className="h-2.25 w-2.25 shrink-0 rounded-full" style={{ background: c.color }} />
            <span className="text-[13px] font-bold text-ink">{c.name}</span>
            <span className="text-[11px] text-muted">{c.level}</span>
          </button>
        ))}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,240px)_minmax(0,1fr)]">
        <nav className="overflow-auto border-r border-slate-200/70 p-2.5">
          <div className="px-2 py-1.5 text-[11px] font-extrabold uppercase tracking-[.06em] text-muted">{t("msgConversations", { name: child.name })}</div>
          {threads.map((th) => (
            <button key={th.id} onClick={() => setThreadId(th.id)}
              className={clsx("w-full rounded-input p-3 text-left transition", threadId === th.id ? "bg-violet-50" : "hover:bg-slate-50")}
              style={threadId === th.id ? { borderLeft: "3px solid var(--aivo-primary)" } : { borderLeft: "3px solid transparent" }}>
              <div className="flex items-center gap-1.75">
                <span className={clsx("h-2 w-2 shrink-0 rounded-full", th.unread ? "bg-primary" : "bg-transparent")} />
                <span className="flex-1 text-[13px] font-extrabold text-ink">{th.who}</span>
              </div>
              <div className="ml-3.5 mt-0.5 text-[11px] text-muted">{th.role}</div>
            </button>
          ))}
        </nav>
        <div className="flex min-h-0 min-w-0 flex-col">
          <div className="flex items-center justify-between gap-2.5 border-b border-slate-200/70 px-4 py-3">
            <div><div className="font-heading text-[15px] font-bold text-ink">{thread.who}</div><div className="text-xs text-muted">{thread.role}</div></div>
            <div className="inline-flex items-center gap-1.5 rounded-pill border border-primary/20 bg-primary/[.08] px-2.5 py-1.25 text-[11.5px] font-bold text-primary">
              {t("msgTo", { who: thread.who, child: child.name })}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto bg-slate-50 p-4" />
          {banner && (
            <div className="flex items-center gap-2.5 border-t px-4 py-2.5 text-[12.5px] leading-snug"
              style={{ background: banner.bg, borderColor: banner.bd, color: banner.fg }}>
              <span className="flex-1 font-semibold">{t(banner.key)}</span>
              {banner.cta && <button className="rounded-pill border border-current px-3 py-1.25 text-[11.5px] font-extrabold">{t(banner.cta)}</button>}
            </div>
          )}
          <div className="flex items-end gap-2.5 border-t border-slate-200/70 px-4 py-3">
            <textarea value={drafts[key] ?? ""} disabled={blocked}
              onChange={(e) => setDrafts((d) => ({ ...d, [key]: e.target.value }))}
              placeholder={t("msgComposer", { who: thread.who, child: child.name })}
              className="max-h-30 min-h-11 flex-1 resize-none rounded-input border-[1.5px] border-slate-300 bg-slate-50 px-3.5 py-2.75 text-[13.5px] text-ink disabled:opacity-50
              focus-visible:border-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/40" />
            <button disabled={blocked} className="h-11 w-11 shrink-0 rounded-input bg-gradient-primary text-lg text-white disabled:opacity-40">➤</button>
          </div>
        </div>
      </div>
    </div>
  );
}

const BANNERS: Record<MessageState, { bg: string; bd: string; fg: string; key: string; cta?: string } | null> = {
  normal: null, sending: null,
  stale: { bg: "#FFFBEB", bd: "#FDE68A", fg: "#92400E", key: "msgBannerStale", cta: "msgRefresh" },
  failed: { bg: "#FEF2F2", bd: "#FECACA", fg: "#991B1B", key: "msgBannerFailed", cta: "msgRetry" },
  expired: { bg: "#FEF2F2", bd: "#FECACA", fg: "#991B1B", key: "msgBannerExpired" },
  revoked: { bg: "#FEF2F2", bd: "#FECACA", fg: "#991B1B", key: "msgBannerRevoked" },
};
