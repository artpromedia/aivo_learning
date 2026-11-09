"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { RefreshCw, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { PlatformNotification, PlatformNotificationFeed } from "@/components/shell/NotificationsMenu";
import {
  dismissPlatformNotification,
  getNotificationsPage,
  markAllPlatformNotificationsRead,
  markPlatformNotificationRead,
  markPlatformNotificationUnread,
} from "@/lib/platform-api";

const DOT: Record<string, string> = {
  danger: "bg-red-500", warn: "bg-amber-500", info: "bg-sky-500", ok: "bg-emerald-500",
};
const TONES = ["danger", "warn", "info", "ok"] as const;
const CONFIRM_THRESHOLD = 50;

type Filter = "all" | "unread";

/**
 * Full-page notification feed (D-04). Filters persist in the URL
 * (?filter=unread&tone=danger) so deep links and reloads restore the view;
 * every mutation is durable with optimistic UI + rollback; unavailable renders
 * with the same vocabulary as the bell panel — never as an empty inbox.
 */
export function NotificationsPageClient({
  initialFeed,
  initialFilter,
  initialTone,
}: {
  initialFeed: PlatformNotificationFeed;
  initialFilter: Filter;
  initialTone: string;
}) {
  const t = useTranslations("platformB.notificationsPage");
  const router = useRouter();
  const pathname = usePathname();
  const [items, setItems] = useState<PlatformNotification[]>(initialFeed.items);
  const [unreadCount, setUnreadCount] = useState<number | null>(
    initialFeed.status === "unavailable" || initialFeed.unreadCountKnown === false ? null : initialFeed.unreadCount,
  );
  const [nextCursor, setNextCursor] = useState<string | null>(initialFeed.nextCursor);
  const [status, setStatus] = useState<"ready" | "loading" | "unavailable">(initialFeed.status);
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const [tone, setTone] = useState(initialTone);
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const [failedId, setFailedId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [markAllFailed, setMarkAllFailed] = useState(false);
  const [confirmingAll, setConfirmingAll] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const firstLoad = useRef(true);

  const query = useCallback(
    (f: Filter, t: string) => ({
      ...(f === "unread" ? { filter: "unread" as const } : {}),
      ...(t ? { tone: t } : {}),
      limit: 20,
    }),
    [],
  );

  const refresh = useCallback(
    async (f: Filter = filter, t: string = tone) => {
      setStatus((s) => (s === "unavailable" ? "loading" : s));
      const res = await getNotificationsPage(query(f, t));
      if (res.status === "success" && res.data) {
        setItems(res.data.items);
        setUnreadCount(
          res.data.unreadCountKnown === false || !Number.isFinite(res.data.unreadCount)
            ? null
            : res.data.unreadCount,
        );
        setNextCursor(res.data.nextCursor);
        setStatus("ready");
      } else {
        setStatus("unavailable");
      }
    },
    [filter, tone, query],
  );

  // Re-fetch when filters change (skip the first render — server snapshot).
  useEffect(() => {
    if (firstLoad.current) {
      firstLoad.current = false;
      return;
    }
    void refresh(filter, tone);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, tone]);

  const applyFilters = (f: Filter, t: string) => {
    setFilter(f);
    setTone(t);
    const q = new URLSearchParams();
    if (f === "unread") q.set("filter", "unread");
    if (t) q.set("tone", t);
    const qs = q.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const setPending = (id: string, on: boolean) =>
    setPendingIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const applyRead = (id: string, read: boolean) => {
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, read } : x)));
    setUnreadCount((n) => n == null ? null : Math.max(0, n + (read ? -1 : 1)));
  };

  const toggleRead = async (n: PlatformNotification) => {
    if (pendingIds.has(n.id)) return;
    const target = !n.read;
    setFailedId(null);
    setPending(n.id, true);
    applyRead(n.id, target);
    const res = target ? await markPlatformNotificationRead(n.id) : await markPlatformNotificationUnread(n.id);
    setPending(n.id, false);
    if (res.status === "success") {
      setAnnouncement(target ? t("markedRead") : t("markedUnread"));
      router.refresh();
    } else {
      applyRead(n.id, !target);
      setFailedId(n.id);
      setAnnouncement(t("updateReverted"));
    }
  };

  const dismiss = async (n: PlatformNotification) => {
    if (pendingIds.has(n.id)) return;
    setFailedId(null);
    setPending(n.id, true);
    const prevItems = items;
    const prevUnread = unreadCount;
    setItems((xs) => xs.filter((x) => x.id !== n.id));
    if (!n.read) setUnreadCount((c) => c == null ? null : Math.max(0, c - 1));
    const res = await dismissPlatformNotification(n.id);
    setPending(n.id, false);
    if (res.status === "success") {
      setAnnouncement(t("dismissed"));
      router.refresh();
    } else {
      setItems(prevItems);
      setUnreadCount(prevUnread);
      setFailedId(n.id);
      setAnnouncement(t("dismissReverted"));
    }
  };

  const markAll = async () => {
    if (markingAll) return;
    if (unreadCount != null && unreadCount > CONFIRM_THRESHOLD && !confirmingAll) {
      setConfirmingAll(true);
      return;
    }
    setConfirmingAll(false);
    setMarkAllFailed(false);
    setMarkingAll(true);
    const beforeTs = items[0]?.ts ?? new Date().toISOString();
    const prevItems = items;
    const prevUnread = unreadCount;
    setItems((xs) => xs.map((x) => ({ ...x, read: true })));
    if (prevUnread != null) setUnreadCount(0);
    const res = await markAllPlatformNotificationsRead(beforeTs);
    setMarkingAll(false);
    if (res.status === "success") {
      setAnnouncement(t("allMarkedRead"));
      void refresh();
      router.refresh();
    } else {
      setItems(prevItems);
      setUnreadCount(prevUnread);
      setMarkAllFailed(true);
      setAnnouncement(t("markAllReverted"));
    }
  };

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    const res = await getNotificationsPage({ ...query(filter, tone), cursor: nextCursor });
    setLoadingMore(false);
    if (res.status === "success" && res.data) {
      setItems((xs) => {
        const seen = new Set(xs.map((x) => x.id));
        return [...xs, ...res.data.items.filter((i) => !seen.has(i.id))];
      });
      setNextCursor(res.data.nextCursor);
    } else {
      setAnnouncement(t("loadMoreFailed"));
    }
  };

  const chip = (active: boolean) =>
    `rounded-md border px-3 py-1.5 text-xs font-extrabold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action ${
      active ? "border-aivo-primary bg-aivo-primary/10 text-aivo-primary" : "border-plane-200 text-slate-500 hover:text-slate-700"
    }`;

  return (
    <div className="max-w-[820px]">
      <span aria-live="polite" className="sr-only">{announcement}</span>

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label={t("filterLabel")} className="flex flex-wrap gap-1.5">
          <button aria-pressed={filter === "all"} onClick={() => applyFilters("all", tone)} className={chip(filter === "all")}>
            {t("all")}
          </button>
          <button aria-pressed={filter === "unread"} onClick={() => applyFilters("unread", tone)} className={chip(filter === "unread")}>
            {unreadCount == null
              ? t("unreadUnavailable")
              : t("unreadCountValue", { count: unreadCount })}
          </button>
          {TONES.map((toneValue) => (
            <button key={toneValue} aria-pressed={tone === toneValue} onClick={() => applyFilters(filter, tone === toneValue ? "" : toneValue)} className={chip(tone === toneValue)}>
              {t(`tone.${toneValue}`)}
            </button>
          ))}
        </div>
        {unreadCount != null && unreadCount > 0 ? (
          <button
            onClick={() => void markAll()}
            disabled={markingAll}
            className="ms-auto rounded-xl bg-aivo-primary px-3.5 py-1.5 text-xs font-extrabold text-white shadow-purple disabled:opacity-60"
          >
            {markingAll ? t("marking") : t("markAllRead")}
          </button>
        ) : null}
      </div>

      {confirmingAll ? (
        <div role="alertdialog" aria-label={t("confirmMarkAll")} className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-800">
          {t("confirmMarkAllBody", { count: unreadCount ?? 0 })}
          <span className="flex gap-2">
            <button onClick={() => void markAll()} className="rounded-lg bg-amber-600 px-3 py-1 text-xs font-extrabold text-white">
              {t("markAllRead")}
            </button>
            <button onClick={() => setConfirmingAll(false)} className="rounded-lg border border-amber-300 px-3 py-1 text-xs font-extrabold">
              {t("cancel")}
            </button>
          </span>
        </div>
      ) : null}

      {markAllFailed ? (
        <div role="alert" className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">
          {t("markAllFailed")}
          <button onClick={() => void markAll()} className="rounded-lg border border-red-200 px-3 py-1 text-xs font-extrabold">
            {t("retry")}
          </button>
        </div>
      ) : null}

      <div className="mt-4 overflow-hidden rounded-xl border border-plane-200 bg-white">
        {status === "unavailable" ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm font-bold text-slate-600">{t("unavailableTitle")}</p>
            <p className="mt-1 text-xs text-slate-500">{t("unavailableBody")}</p>
            <button
              onClick={() => void refresh()}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-plane-200 px-3.5 py-2 text-xs font-extrabold text-slate-600 hover:border-plane-300"
            >
              <RefreshCw className="h-4 w-4" aria-hidden /> {t("retry")}
            </button>
          </div>
        ) : status === "loading" ? (
          <div aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex gap-3 border-b border-plane-50 px-5 py-3.5">
                <span className="mt-1.5 h-2 w-2 shrink-0 animate-pulse rounded-md bg-plane-200 motion-reduce:animate-none" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="h-3.5 w-2/3 animate-pulse rounded bg-plane-100 motion-reduce:animate-none" />
                  <div className="h-3 w-1/3 animate-pulse rounded bg-plane-50 motion-reduce:animate-none" />
                </div>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm font-bold text-slate-600">
              {filter === "unread" ? t("noUnread") : t("caughtUp")}
            </p>
            <p className="mt-1 text-xs text-slate-500">{t("newSignals")}</p>
          </div>
        ) : (
          <ul className="m-0 list-none p-0">
            {items.map((n) => {
              const pending = pendingIds.has(n.id);
              return (
                <li key={n.id} className={`border-b border-plane-50 last:border-b-0 ${n.read ? "bg-white" : "bg-aivo-primary/[0.03]"}`}>
                  <div className={`flex items-start gap-2 px-5 py-3.5 ${pending ? "opacity-60" : ""}`}>
                    <Link
                      href={n.href ?? "/platform/notifications"}
                      onClick={() => {
                        if (!n.read) {
                          applyRead(n.id, true);
                          void markPlatformNotificationRead(n.id).then((r) => {
                            if (r.status !== "success") applyRead(n.id, false);
                          });
                        }
                      }}
                      aria-label={`${t(`tone.${n.tone}`)}${n.read ? "" : `, ${t("unread")}`} — ${n.title}`}
                      className="flex min-h-[44px] min-w-0 flex-1 gap-3 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                    >
                      <span aria-hidden className={`mt-[7px] h-2 w-2 shrink-0 rounded-md ${DOT[n.tone]} ${n.read ? "opacity-40" : ""}`} />
                      <span className="min-w-0 flex-1">
                        <span className={`block text-sm leading-snug ${n.read ? "font-semibold text-slate-500" : "font-bold text-slate-800"}`}>
                          {n.title}
                        </span>
                        <span className="mt-0.5 block text-xs text-slate-500">
                          {n.meta}
                          {n.ts ? ` · ${new Date(n.ts).toLocaleString()}` : ""}
                        </span>
                      </span>
                    </Link>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        onClick={() => void toggleRead(n)}
                        disabled={pending}
                        aria-label={n.read ? t("markUnreadTitle", { title: n.title }) : t("markReadTitle", { title: n.title })}
                        title={n.read ? t("markUnread") : t("markRead")}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-plane-50 hover:text-slate-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:opacity-50"
                      >
                        <span aria-hidden className={`h-2.5 w-2.5 rounded-full border-2 ${n.read ? "border-slate-300" : "border-aivo-primary bg-aivo-primary"}`} />
                      </button>
                      <button
                        onClick={() => void dismiss(n)}
                        disabled={pending}
                        aria-label={t("dismissTitle", { title: n.title })}
                        title={t("dismiss")}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-plane-50 hover:text-slate-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:opacity-50"
                      >
                        <X className="h-4 w-4" aria-hidden />
                      </button>
                    </div>
                  </div>
                  {failedId === n.id ? (
                    <div role="alert" className="flex items-center justify-between gap-2 px-5 pb-2.5 text-xs font-bold text-red-700">
                      {t("updateReverted")}
                      <button onClick={() => void toggleRead(n)} className="rounded-lg border border-red-200 px-2 py-0.5 text-xs font-extrabold">
                        {t("retry")}
                      </button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
        {nextCursor && status === "ready" && items.length > 0 ? (
          <button
            onClick={() => void loadMore()}
            disabled={loadingMore}
            className="block w-full border-t border-plane-100 px-4 py-3 text-center text-xs font-extrabold text-aivo-primary hover:bg-plane-50 disabled:opacity-60"
          >
            {loadingMore ? t("loading") : t("loadMore")}
          </button>
        ) : null}
      </div>
    </div>
  );
}
