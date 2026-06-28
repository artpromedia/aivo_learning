"use client";

import { useState } from "react";
import { Bell } from "lucide-react";

export interface PlatformNotification {
  id: string;
  tone: "danger" | "warn" | "info" | "ok";
  title: string;
  meta: string;
  read: boolean;
}

const DOT: Record<string, string> = {
  danger: "bg-red-500", warn: "bg-amber-500", info: "bg-sky-500", ok: "bg-emerald-500",
};

/**
 * Notifications dropdown. Seeded from props (fetch from admin-svc/notifications);
 * mark-read posts to the backend in a real build — here it updates local state.
 */
export function NotificationsMenu({ notifications }: { notifications: PlatformNotification[] }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(notifications);
  const unread = items.filter((n) => !n.read).length;

  function markAll() {
    setItems((xs) => xs.map((x) => ({ ...x, read: true })));
    // fetch("/api/platform/notifications/read", { method: "POST" });
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Notifications"
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-plane-200 bg-white text-slate-600 transition hover:border-plane-300"
      >
        <Bell className="h-4 w-4" />
        {unread > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full border-2 border-plane-100 bg-red-500 px-1 text-[9.5px] font-extrabold text-white">
            {unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <>
          <div className="fixed inset-0 z-[60]" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-[46px] z-[61] w-[344px] overflow-hidden rounded-2xl border border-plane-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-plane-100 px-4 py-3">
              <span className="font-heading text-sm font-semibold text-ink">Notifications</span>
              <button onClick={markAll} className="text-xs font-bold text-aivo-primary">Mark all read</button>
            </div>
            <div className="max-h-[340px] overflow-y-auto">
              {items.map((n) => (
                <div
                  key={n.id}
                  onClick={() => setItems((xs) => xs.map((x) => (x.id === n.id ? { ...x, read: true } : x)))}
                  className={`flex cursor-pointer gap-3 border-b border-plane-50 px-4 py-[11px] ${n.read ? "bg-white" : "bg-aivo-primary/[0.03]"}`}
                >
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[n.tone]} ${n.read ? "opacity-40" : ""}`} />
                  <div className="min-w-0 flex-1">
                    <div className={`text-[13px] leading-snug ${n.read ? "font-semibold text-slate-500" : "font-bold text-slate-800"}`}>
                      {n.title}
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-slate-400">{n.meta}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
