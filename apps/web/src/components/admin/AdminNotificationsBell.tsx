"use client";

/**
 * Topbar notifications bell (Round 2). Backed ENTIRELY by the durable
 * task-center: GET /api/comms/tasks (audience-scoped notification_tasks
 * rows — import receipts, IEP escalations, policy-exception decisions) with
 * POST /:id/read on open of an item. The unread badge is the server's
 * count, never a local guess; an unreadable backend renders the honest
 * unavailable state inside the popover — never a fabricated "0".
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Bell } from "lucide-react";
import * as api from "@/lib/api";
import type { BrainTask, TaskCenter } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";

const VISIBLE_LIMIT = 8;

export function AdminNotificationsBell() {
  const t = useTranslations("admin.bell");
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement>(null);

  const res = useResult<TaskCenter | null>(() => api.listBrainTasks("active"), []);
  const center = res.status === "success" ? (res.data ?? null) : null;
  const unread = center?.unreadCount ?? null;

  React.useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const openTask = async (task: BrainTask) => {
    setOpen(false);
    // Server-side read receipt FIRST (it gates the escalation sweep); the
    // list refreshes from the server afterwards — no optimistic unread math.
    if (!task.readAt) {
      await api.markBrainTaskRead(task.id);
      res.reload();
    }
    if (task.deepLink?.path) router.push(task.deepLink.path);
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={
          unread !== null && unread > 0 ? t("openWithUnread", { count: unread }) : t("open")
        }
        className="relative inline-flex size-10 items-center justify-center rounded-full border border-default bg-card text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        <Bell className="size-[18px]" aria-hidden />
        {unread !== null && unread > 0 ? (
          <span
            aria-hidden="true"
            className="absolute -end-0.5 -top-0.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-extrabold leading-[18px] text-white"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="absolute end-0 top-12 z-[100] w-[min(92vw,22rem)] rounded-card border border-default bg-card p-2 shadow-card">
          <div className="flex items-baseline gap-2 px-2 py-1.5">
            <h2 className="text-sm font-extrabold text-ink">{t("heading")}</h2>
            {unread !== null ? (
              <span className="text-xs text-muted">{t("unreadCount", { count: unread })}</span>
            ) : null}
          </div>
          {res.status === "loading" ? (
            <p className="px-2 py-4 text-center text-sm text-muted" role="status">
              {t("loading")}
            </p>
          ) : res.status === "error" || center === null ? (
            // Honest degraded state: the backend could not be read. Never "0".
            <p className="px-2 py-4 text-center text-sm text-muted" role="status">
              {t("unavailable")}
            </p>
          ) : center.tasks.length === 0 ? (
            <p className="px-2 py-4 text-center text-sm text-muted">{t("empty")}</p>
          ) : (
            <ul className="max-h-[50vh] overflow-y-auto">
              {center.tasks.slice(0, VISIBLE_LIMIT).map((task) => (
                <li key={task.id}>
                  <button
                    type="button"
                    onClick={() => void openTask(task)}
                    className={`w-full rounded-xl px-2.5 py-2 text-start hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                      task.readAt ? "" : "bg-primary/5"
                    }`}
                  >
                    <span className="flex items-baseline gap-2">
                      <span className={`text-sm ${task.readAt ? "font-semibold text-muted-strong" : "font-extrabold text-ink"}`}>
                        {task.title}
                      </span>
                      {task.priority === "high" ? (
                        <span className="rounded-full bg-error/10 px-1.5 text-[10px] font-extrabold uppercase text-error">
                          {t("priorityHigh")}
                        </span>
                      ) : null}
                    </span>
                    {task.body ? (
                      <span className="mt-0.5 block truncate text-xs text-muted">{task.body}</span>
                    ) : null}
                  </button>
                </li>
              ))}
              {center.tasks.length > VISIBLE_LIMIT ? (
                <li className="px-2.5 py-1.5 text-center text-xs text-muted">
                  {t("truncated", { shown: VISIBLE_LIMIT, total: center.tasks.length })}
                </li>
              ) : null}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
