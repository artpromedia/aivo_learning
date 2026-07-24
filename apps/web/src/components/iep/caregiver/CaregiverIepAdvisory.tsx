"use client";

/**
 * CaregiverIepAdvisory — the caregiver's IEP panel (ADR 0010): the always-on
 * advisory badge, the observation composer, the acknowledge card, and the
 * caregiver's own open IEP tasks + notification feed. Approve / consent /
 * sign controls are structurally ABSENT from this surface — advisory members
 * hold none of those authorities, so the controls never enter the DOM.
 */

import * as React from "react";
import { Bell, Check, Handshake, ListChecks, X } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { formatDate } from "@/lib/time";
import { cn } from "@/lib/cn";
import { Card } from "@/components/primitives/Card";
import { useToast } from "@/components/primitives/Toast";
import { useCaregiverScope } from "@/components/caregiver/CaregiverScope";
import { ObservationComposer } from "./ObservationComposer";
import { AcknowledgeCard } from "./AcknowledgeCard";

export function CaregiverIepAdvisory() {
  const { status, activeLearnerId } = useCaregiverScope();
  if (status !== "ready" || !activeLearnerId) return null;
  return (
    <div className="mt-5 space-y-4">
      <div className="flex items-start gap-3 rounded-[16px] border border-primary-light/50 bg-primary/5 px-4 py-3.5">
        <Handshake className="mt-0.5 size-[18px] shrink-0 text-primary" aria-hidden />
        <div>
          <div className="text-[13px] font-extrabold text-primary-dark">Advisory — no consent authority</div>
          <div className="text-[12.5px] leading-[1.55] text-ink-2">
            You can share observations, read the plan, and acknowledge it. Approval, consent, and signatures stay with the team and the parent.
          </div>
        </div>
      </div>
      <ObservationComposer learnerId={activeLearnerId} />
      <AcknowledgeCard learnerId={activeLearnerId} />
      <CaregiverIepTasks learnerId={activeLearnerId} />
      <CaregiverIepUpdates learnerId={activeLearnerId} />
    </div>
  );
}

/* ── the caregiver's own open IEP tasks ──────────────────────────────────── */

function CaregiverIepTasks({ learnerId }: { learnerId: string }) {
  const { toast } = useToast();
  const tasks = useResult(() => api.listIepTasks("open"), [learnerId]);
  const [busy, setBusy] = React.useState<string | null>(null);

  const act = async (taskId: string, action: "complete" | "dismiss") => {
    setBusy(taskId);
    const res = await api.actOnIepTask(taskId, action);
    setBusy(null);
    if (res.status === "success") {
      toast(action === "complete" ? "Task completed." : "Task dismissed.", { tone: "success" });
      tasks.reload();
    } else {
      toast(res.error?.message || "Couldn't update that task. Try again.", { tone: "error" });
    }
  };

  const mine = (tasks.data ?? []).filter((t) => t.learnerId === learnerId);
  if (tasks.status !== "success" || mine.length === 0) return null;
  return (
    <Card className="rounded-[22px]">
      <div className="flex items-center gap-2">
        <ListChecks className="size-[18px] text-primary" aria-hidden />
        <h3 className="font-heading text-[17px] font-semibold text-ink">Your IEP tasks</h3>
      </div>
      <ul className="mt-3 flex flex-col gap-2">
        {mine.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center gap-3 rounded-[14px] border border-subtle px-3.5 py-3">
            <span className="min-w-0 flex-1">
              <span className="block text-[13.5px] font-bold text-ink">{t.title}</span>
              {t.body && <span className="block text-[12.5px] leading-[1.5] text-muted">{t.body}</span>}
              {t.dueAt && <span className="mt-0.5 block text-[11.5px] font-extrabold text-amber-700">◔ Due {formatDate(t.dueAt)}</span>}
            </span>
            <span className="flex gap-2">
              <button
                type="button"
                disabled={busy === t.id}
                onClick={() => void act(t.id, "complete")}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-pill border-[1.5px] border-emerald-300 bg-emerald-50 px-3.5 text-[12.5px] font-extrabold text-emerald-700 hover:bg-emerald-100 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <Check className="size-3.5" aria-hidden /> Done
              </button>
              <button
                type="button"
                disabled={busy === t.id}
                onClick={() => void act(t.id, "dismiss")}
                className="inline-flex min-h-[44px] items-center gap-1 rounded-pill border border-default bg-card px-3.5 text-[12.5px] font-extrabold text-muted-strong hover:bg-surface disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <X className="size-3.5" aria-hidden /> Dismiss
              </button>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* ── notification feed (marked read on view, server-confirmed) ───────────── */

function CaregiverIepUpdates({ learnerId }: { learnerId: string }) {
  const notifs = useResult(() => api.listIepNotifications(), [learnerId]);
  const [readIds, setReadIds] = React.useState<Set<string>>(new Set());
  const marked = React.useRef(new Set<string>());

  const mine = (notifs.data ?? []).filter((n) => !n.learnerId || n.learnerId === learnerId);

  React.useEffect(() => {
    for (const n of mine) {
      if (!n.readAt && !marked.current.has(n.id)) {
        marked.current.add(n.id);
        void api.markIepNotificationRead(n.id).then((res) => {
          if (res.status === "success") setReadIds((prev) => new Set(prev).add(n.id));
          else marked.current.delete(n.id);
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notifs.data]);

  if (notifs.status !== "success" || mine.length === 0) return null;
  return (
    <Card className="rounded-[22px]">
      <div className="flex items-center gap-2">
        <Bell className="size-[18px] text-primary" aria-hidden />
        <h3 className="font-heading text-[17px] font-semibold text-ink">IEP updates</h3>
      </div>
      <ul className="mt-3 flex flex-col gap-2">
        {mine.map((n) => {
          const unread = !n.readAt && !readIds.has(n.id);
          return (
            <li key={n.id} className={cn("rounded-[14px] border px-3.5 py-3", unread ? "border-primary-light/60 bg-primary/5" : "border-subtle")}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13.5px] font-bold text-ink">{n.subject}</span>
                {unread && <span className="rounded-pill bg-primary/10 px-2 py-0.5 text-[10.5px] font-extrabold text-primary-dark">● New</span>}
                <span className="ml-auto text-[11.5px] text-muted">{formatDate(n.createdAt)}</span>
              </div>
              {n.body && <p className="mt-1 text-[12.5px] leading-[1.55] text-ink-2">{n.body}</p>}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
