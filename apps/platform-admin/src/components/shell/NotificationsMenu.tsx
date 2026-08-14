"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, RefreshCw, Settings2, X } from "lucide-react";
import {
  dismissPlatformNotification,
  getNotificationsPage,
  markAllPlatformNotificationsRead,
  markPlatformNotificationRead,
  markPlatformNotificationUnread,
} from "@/lib/platform-api";

export interface PlatformNotification {
  id: string;
  tone: "danger" | "warn" | "info" | "ok";
  title: string;
  meta: string;
  read: boolean;
  /** ISO timestamp of the underlying signal (mark-all uses it as the bound). */
  ts?: string;
  /** Real authorized destination for the row (console route). */
  href?: string;
  resourceType?: string;
  resourceId?: string;
}

/** Server snapshot passed from app/platform/layout.tsx — unavailable ≠ empty. */
export interface PlatformNotificationFeed {
  status: "ready" | "unavailable";
  items: PlatformNotification[];
  unreadCount: number;
  nextCursor: string | null;
}

const DOT: Record<string, string> = {
  danger: "bg-red-500", warn: "bg-amber-500", info: "bg-sky-500", ok: "bg-emerald-500",
};
const TONE_WORD: Record<string, string> = {
  danger: "Critical", warn: "Warning", info: "Info", ok: "OK",
};

const POLL_MS = 60_000;
const RETRIES = 3;
const RETRY_DELAY_MS = 250;

type RowFailure = { op: "read" | "unread" | "dismiss"; id: string };

async function withRetries<T extends { status: string }>(call: () => Promise<T>): Promise<T> {
  let last: T | null = null;
  for (let attempt = 0; attempt < RETRIES; attempt++) {
    last = await call();
    if (last.status === "success") return last;
    await new Promise((r) => setTimeout(r, RETRY_DELAY_MS * (attempt + 1)));
  }
  return last as T;
}

/**
 * Notifications bell + panel. The feed is server-computed (admin-svc) and the
 * per-operator read state is DURABLE: every mutation posts through the BFF and
 * rolls back with an inline retry on failure — no success UI before a 2xx.
 * Unavailable renders as its own state, never as an empty inbox (F5).
 */
export function NotificationsMenu({ feed }: { feed: PlatformNotificationFeed }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<PlatformNotification[]>(feed.items);
  const [unreadCount, setUnreadCount] = useState(feed.unreadCount);
  const [nextCursor, setNextCursor] = useState<string | null>(feed.nextCursor);
  const [status, setStatus] = useState<"ready" | "loading" | "unavailable">(feed.status);
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const [rowFailure, setRowFailure] = useState<RowFailure | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [markAllFailed, setMarkAllFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const bellRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const announce = useCallback((msg: string) => setAnnouncement(msg), []);

  const refresh = useCallback(async () => {
    const res = await getNotificationsPage({ limit: 20 });
    if (res.status === "success" && res.data) {
      setItems(res.data.items);
      setUnreadCount(res.data.unreadCount);
      setNextCursor(res.data.nextCursor);
      setStatus("ready");
    } else if (res.status !== "success") {
      // Keep any items we already have; only an itemless failure renders the
      // dedicated unavailable state (distinct copy + retry, never "caught up").
      setStatus((s) => (s === "ready" && items.length > 0 ? "ready" : "unavailable"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.length]);

  // Poll (badge stays honest even while closed) + focus revalidate (F15).
  useEffect(() => {
    const t = setInterval(() => void refresh(), POLL_MS);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh]);

  // Open: revalidate + move focus into the panel. Esc closes + returns focus.
  useEffect(() => {
    if (!open) return;
    void refresh();
    const first = panelRef.current?.querySelector<HTMLElement>("[data-notif-focusable]");
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        bellRef.current?.focus();
      }
      if (e.key === "Tab" && panelRef.current) {
        // Lightweight trap: keep Tab cycling inside the panel while open.
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const setPending = (id: string, on: boolean) =>
    setPendingIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const applyRead = (id: string, read: boolean) => {
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, read } : x)));
    setUnreadCount((n) => Math.max(0, n + (read ? -1 : 1)));
  };

  const toggleRead = async (n: PlatformNotification) => {
    if (pendingIds.has(n.id)) return;
    const target = !n.read;
    setRowFailure(null);
    setPending(n.id, true);
    applyRead(n.id, target); // optimistic
    const res = await withRetries(() =>
      target ? markPlatformNotificationRead(n.id) : markPlatformNotificationUnread(n.id),
    );
    setPending(n.id, false);
    if (res.status === "success") {
      announce(target ? "Marked read" : "Marked unread");
      router.refresh();
    } else {
      applyRead(n.id, !target); // rollback
      setRowFailure({ op: target ? "read" : "unread", id: n.id });
      announce("Couldn't update — reverted");
    }
  };

  /** Row navigation marks read on the way out (fire-and-forget with retries). */
  const onRowNavigate = (n: PlatformNotification) => {
    if (!n.read) {
      applyRead(n.id, true);
      void withRetries(() => markPlatformNotificationRead(n.id)).then((res) => {
        if (res.status !== "success") applyRead(n.id, false);
        else router.refresh();
      });
    }
    setOpen(false);
  };

  const dismiss = async (n: PlatformNotification) => {
    if (pendingIds.has(n.id)) return;
    setRowFailure(null);
    setPending(n.id, true);
    const prevItems = items;
    const prevUnread = unreadCount;
    setItems((xs) => xs.filter((x) => x.id !== n.id));
    if (!n.read) setUnreadCount((c) => Math.max(0, c - 1));
    const res = await withRetries(() => dismissPlatformNotification(n.id));
    setPending(n.id, false);
    if (res.status === "success") {
      announce("Notification dismissed");
      router.refresh();
    } else {
      setItems(prevItems);
      setUnreadCount(prevUnread);
      setRowFailure({ op: "dismiss", id: n.id });
      announce("Couldn't dismiss — reverted");
    }
  };

  const markAll = async () => {
    if (markingAll) return;
    setMarkAllFailed(false);
    setMarkingAll(true);
    // Timestamp bound = newest visible item, so items arriving mid-flight stay unread.
    const beforeTs = items[0]?.ts ?? new Date().toISOString();
    const prevItems = items;
    const prevUnread = unreadCount;
    setItems((xs) => xs.map((x) => (x.ts && x.ts <= beforeTs ? { ...x, read: true } : x)));
    setUnreadCount(0);
    const res = await withRetries(() => markAllPlatformNotificationsRead(beforeTs));
    setMarkingAll(false);
    if (res.status === "success") {
      announce("All notifications marked read");
      void refresh();
      router.refresh();
    } else {
      setItems(prevItems);
      setUnreadCount(prevUnread);
      setMarkAllFailed(true);
      announce("Couldn't mark all read — reverted");
    }
  };

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    const res = await getNotificationsPage({ cursor: nextCursor, limit: 20 });
    setLoadingMore(false);
    if (res.status === "success" && res.data) {
      setItems((xs) => {
        const seen = new Set(xs.map((x) => x.id));
        return [...xs, ...res.data.items.filter((i) => !seen.has(i.id))];
      });
      setNextCursor(res.data.nextCursor);
    } else {
      announce("Couldn't load more notifications");
    }
  };

  const onListKeyDown = (e: React.KeyboardEvent) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const links = Array.from(listRef.current?.querySelectorAll<HTMLElement>("[data-notif-row]") ?? []);
    if (links.length === 0) return;
    e.preventDefault();
    const at = links.findIndex((el) => el === document.activeElement || el.contains(document.activeElement));
    let next = 0;
    if (e.key === "ArrowDown") next = Math.min(links.length - 1, at + 1);
    else if (e.key === "ArrowUp") next = Math.max(0, at <= 0 ? 0 : at - 1);
    else if (e.key === "End") next = links.length - 1;
    links[next]?.focus();
  };

  const badge = unreadCount > 99 ? "99+" : String(unreadCount);

  return (
    <div className="relative">
      <button
        ref={bellRef}
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications, ${unreadCount} unread`}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-plane-200 bg-white text-slate-600 transition hover:border-plane-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
      >
        <Bell className="h-4 w-4" aria-hidden />
        {unreadCount > 0 ? (
          <span
            aria-hidden
            className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full border-2 border-plane-100 bg-red-500 px-1 text-[9.5px] font-extrabold text-white"
          >
            {badge}
          </span>
        ) : null}
      </button>

      {/* Single polite live region for every mutation outcome. */}
      <span aria-live="polite" className="sr-only">{announcement}</span>

      {open ? (
        <>
          <button
            type="button"
            aria-label="Close notifications"
            className="fixed inset-0 z-[60] cursor-default"
            onClick={() => {
              setOpen(false);
              bellRef.current?.focus();
            }}
          />
          <div
            ref={panelRef}
            role="region"
            aria-label="Notifications"
            className="fixed inset-x-0 bottom-0 z-[61] max-h-[80vh] overflow-hidden rounded-t-2xl border border-plane-200 bg-white shadow-xl lg:absolute lg:inset-x-auto lg:bottom-auto lg:right-0 lg:top-[46px] lg:max-h-none lg:w-[344px] lg:rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-plane-100 px-4 py-3">
              <span className="font-heading text-sm font-semibold text-ink">Notifications</span>
              {unreadCount > 0 ? (
                <button
                  onClick={() => void markAll()}
                  disabled={markingAll}
                  className="text-xs font-bold text-aivo-primary disabled:opacity-60"
                  data-notif-focusable
                >
                  {markingAll ? "Marking…" : "Mark all read"}
                </button>
              ) : null}
            </div>

            {markAllFailed ? (
              <div role="alert" className="flex items-center justify-between gap-2 border-b border-red-100 bg-red-50 px-4 py-2 text-[12px] font-bold text-red-700">
                Couldn&apos;t mark all read — nothing changed.
                <button onClick={() => void markAll()} className="rounded-lg border border-red-200 px-2 py-0.5 text-[11.5px] font-extrabold">
                  Retry
                </button>
              </div>
            ) : null}

            <div className="max-h-[340px] overflow-y-auto">
              {status === "unavailable" && items.length === 0 ? (
                <div className="px-4 py-8 text-center">
                  <p className="text-[13px] font-bold text-slate-600">Notifications can&apos;t be loaded right now</p>
                  <p className="mt-1 text-[12px] text-slate-400">The feed is unavailable — this is not an empty inbox.</p>
                  <button
                    onClick={() => {
                      setStatus("loading");
                      void refresh();
                    }}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-plane-200 px-3 py-1.5 text-[12px] font-extrabold text-slate-600 hover:border-plane-300"
                    data-notif-focusable
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Retry
                  </button>
                </div>
              ) : status === "loading" && items.length === 0 ? (
                <div aria-hidden className="space-y-0 px-0 py-0">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="flex gap-3 border-b border-plane-50 px-4 py-[11px]">
                      <span className="mt-1.5 h-2 w-2 shrink-0 animate-pulse rounded-full bg-plane-200 motion-reduce:animate-none" />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="h-3 w-3/4 animate-pulse rounded bg-plane-100 motion-reduce:animate-none" />
                        <div className="h-2.5 w-1/2 animate-pulse rounded bg-plane-50 motion-reduce:animate-none" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : items.length === 0 ? (
                <div className="px-4 py-8 text-center">
                  <p className="text-[13px] font-bold text-slate-600">You&apos;re all caught up</p>
                  <p className="mt-1 text-[12px] text-slate-400">New platform signals will appear here.</p>
                </div>
              ) : (
                <ul ref={listRef} onKeyDown={onListKeyDown} className="m-0 list-none p-0">
                  {items.map((n) => {
                    const pending = pendingIds.has(n.id);
                    const failed = rowFailure?.id === n.id ? rowFailure : null;
                    return (
                      <li key={n.id} className={`border-b border-plane-50 ${n.read ? "bg-white" : "bg-aivo-primary/[0.03]"}`}>
                        <div className={`flex items-start gap-2 px-4 py-[11px] ${pending ? "opacity-60" : ""}`}>
                          <Link
                            href={n.href ?? "/platform/notifications"}
                            data-notif-row
                            data-notif-focusable
                            onClick={() => onRowNavigate(n)}
                            aria-label={`${TONE_WORD[n.tone]}${n.read ? "" : ", unread"} — ${n.title}`}
                            className="flex min-h-[44px] min-w-0 flex-1 gap-3 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
                          >
                            <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[n.tone]} ${n.read ? "opacity-40" : ""} ${pending ? "animate-pulse motion-reduce:animate-none" : ""}`} />
                            <span className="min-w-0 flex-1">
                              <span className={`block text-[13px] leading-snug ${n.read ? "font-semibold text-slate-500" : "font-bold text-slate-800"}`}>
                                {n.title}
                              </span>
                              <span className="mt-0.5 block text-[11.5px] text-slate-400">{n.meta}</span>
                            </span>
                          </Link>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              onClick={() => void toggleRead(n)}
                              disabled={pending}
                              aria-label={n.read ? `Mark unread — ${n.title}` : `Mark read — ${n.title}`}
                              title={n.read ? "Mark unread" : "Mark read"}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-plane-50 hover:text-slate-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-aivo-primary disabled:opacity-50"
                            >
                              <span aria-hidden className={`h-2.5 w-2.5 rounded-full border-2 ${n.read ? "border-slate-300" : "border-aivo-primary bg-aivo-primary"}`} />
                            </button>
                            <button
                              onClick={() => void dismiss(n)}
                              disabled={pending}
                              aria-label={`Dismiss — ${n.title}`}
                              title="Dismiss"
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-plane-50 hover:text-slate-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-aivo-primary disabled:opacity-50"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden />
                            </button>
                          </div>
                        </div>
                        {failed ? (
                          <div role="alert" className="flex items-center justify-between gap-2 px-4 pb-2 text-[11.5px] font-bold text-red-700">
                            Couldn&apos;t update — reverted.
                            <button
                              onClick={() => (failed.op === "dismiss" ? void dismiss(n) : void toggleRead(n))}
                              className="rounded-lg border border-red-200 px-2 py-0.5 text-[11px] font-extrabold"
                            >
                              Retry
                            </button>
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
              {nextCursor && items.length > 0 ? (
                <button
                  onClick={() => void loadMore()}
                  disabled={loadingMore}
                  className="block w-full border-b border-plane-50 px-4 py-2.5 text-center text-[12px] font-extrabold text-aivo-primary hover:bg-plane-50 disabled:opacity-60"
                >
                  {loadingMore ? "Loading…" : "Load more"}
                </button>
              ) : null}
            </div>

            <div className="flex items-center justify-between border-t border-plane-100 px-4 py-2.5">
              <Link
                href="/platform/notifications"
                onClick={() => setOpen(false)}
                className="text-[12.5px] font-extrabold text-aivo-primary hover:underline"
                data-notif-focusable
              >
                View all notifications
              </Link>
              <Link
                href="/platform/settings"
                onClick={() => setOpen(false)}
                aria-label="Notification settings"
                title="Notification settings"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-plane-50 hover:text-slate-600"
              >
                <Settings2 className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
