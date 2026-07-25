"use client";

/**
 * Role task center (board N1 — BD-12 wire).
 *
 * Audience-scoped durable tasks from the Main Brain: recommendation
 * reviews, applied/failed outcomes, teacher review requests. Server-owned
 * lifecycle; this surface only reads and records read/complete — a
 * delivery failure shows as a state on the card, never as a missing task.
 * Escalated tasks sort first and carry the escalation marker.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { AlertTriangle, BellRing, Check, Inbox } from "lucide-react";
import { useResult } from "@/lib/api/useResult";
import { completeBrainTask, listBrainTasks, markBrainTaskRead } from "@/lib/api";
import type { BrainTask } from "@/lib/api/main-brain";
import { Card } from "@/components/primitives/Card";
import { HonestState } from "@/components/brain/state-kit";

const KNOWN_KINDS = new Set([
  "recommendation_ready_for_review",
  "recommendation_applied",
  "recommendation_failed",
  "recommendation_declined",
  "recommendation_decided",
  "teacher_review_request",
]);

function taskHref(task: BrainTask): string | null {
  const link = task.deepLink ?? {};
  if (typeof link.path === "string" && link.path.startsWith("/")) return link.path;
  if (link.learnerId && link.recommendationId) {
    return `/parent/learners/${link.learnerId}?recommendation=${link.recommendationId}`;
  }
  return null;
}

export function TaskCenterCard({ limit = 6 }: { limit?: number }) {
  const t = useTranslations("brain.tasks");
  const router = useRouter();
  const center = useResult(() => listBrainTasks("active"), []);
  const [busy, setBusy] = React.useState<string | null>(null);

  if (center.status === "loading") {
    return <div className="h-24 animate-pulse rounded-xl bg-slate-100" aria-hidden />;
  }
  if (center.status === "error" || !center.data) {
    // The task center is additive; when comms is unreachable the shell's
    // notification bell still works — render the honest state quietly.
    return null;
  }
  const { tasks, escalatedCount } = center.data;
  const sorted = [...tasks].sort((a, b) => {
    const esc = Number(Boolean(b.escalatedAt)) - Number(Boolean(a.escalatedAt));
    if (esc !== 0) return esc;
    return a.createdAt < b.createdAt ? 1 : -1;
  });

  const open = async (task: BrainTask) => {
    setBusy(task.id);
    try {
      await markBrainTaskRead(task.id);
      const href = taskHref(task);
      if (href) router.push(href);
      else center.reload();
    } finally {
      setBusy(null);
    }
  };
  const complete = async (task: BrainTask) => {
    setBusy(task.id);
    try {
      await completeBrainTask(task.id);
      center.reload();
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card padding="md">
      <div className="mb-2.5 flex items-center gap-2">
        <Inbox className="h-4 w-4 text-primary" aria-hidden />
        <h2 className="text-[13px] font-extrabold uppercase tracking-wide text-muted-faint">
          {t("title")}
        </h2>
        {escalatedCount > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
            <BellRing className="h-3 w-3" aria-hidden />
            {t("escalated", { count: escalatedCount })}
          </span>
        ) : null}
      </div>
      {sorted.length === 0 ? (
        <p className="text-[13px] text-muted">{t("empty")}</p>
      ) : (
        <ul className="space-y-2">
          {sorted.slice(0, limit).map((task) => (
            <li
              key={task.id}
              className={`rounded-xl border p-3 ${
                task.escalatedAt ? "border-amber-200 bg-amber-50/50" : "border-slate-200 bg-white"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className={`text-[13px] ${task.readAt ? "text-muted" : "font-bold text-ink"}`}>
                    {task.title}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[12px] text-muted">{task.body}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-muted-faint">
                    <span className="uppercase tracking-wide">
                      {KNOWN_KINDS.has(task.kind)
                        ? t(`kinds.${task.kind}` as never)
                        : task.kind.replace(/_/g, " ")}
                    </span>
                    {task.status === "failed" ? (
                      <span className="inline-flex items-center gap-1 font-bold text-amber-700">
                        <AlertTriangle className="h-3 w-3" aria-hidden />
                        {t("deliveryFailed")}
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <button
                    type="button"
                    disabled={busy === task.id}
                    onClick={() => open(task)}
                    className="rounded-lg bg-primary px-2.5 py-1 text-[11px] font-bold text-white disabled:opacity-50"
                  >
                    {t("open")}
                  </button>
                  <button
                    type="button"
                    disabled={busy === task.id}
                    onClick={() => complete(task)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-ink disabled:opacity-50"
                  >
                    <Check className="h-3 w-3" aria-hidden />
                    {t("markDone")}
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
