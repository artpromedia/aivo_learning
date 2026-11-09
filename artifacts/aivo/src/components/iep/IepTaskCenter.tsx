"use client";

import * as React from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import * as api from "@/lib/api";
import type { IepTask } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { StaffPage, StaffPageHeader } from "@/components/staff-iep/ui/StaffPage";

const KIND_CHIP: Record<string, string> = {
  review_section: "bg-[#E0E7FF] text-[#3730A3]",
  changes_requested: "bg-[#FEF7E6] text-[#B45309]",
  signature_required: "bg-[#E0F2FE] text-[#075985]",
  consent_required: "bg-[#FCE7F3] text-[#9D174D]",
  generation_failed: "bg-[#FEECEB] text-[#B91C1C]",
  human_assistance: "bg-[#FEECEB] text-[#B91C1C]",
};

/**
 * The caller's own deep-linked IEP task inbox (ADR 0010 §6). Tasks are
 * server-resolved and deduped; Complete/Dismiss act only on the caller's own
 * rows — the server rejects anything else.
 */
export function IepTaskCenter({ staffRoster }: { staffRoster: boolean }) {
  const { toast } = useToast();
  const r = useResult(() => api.listIepTasks(), []);
  // Learner names resolve via the staff roster (iep:write); non-staff viewers
  // skip the call and see the raw learner id.
  const roster = useResult(() => (staffRoster ? api.listAuthorableLearners() : Promise.resolve({ status: "success" as const, data: [] })), [staffRoster]);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const learnerName = React.useMemo(() => {
    const byId = new Map((roster.status === "success" ? (roster.data ?? []) : []).map((l) => [l.id, l.name]));
    return (id: string) => byId.get(id) ?? id;
  }, [roster.status, roster.data]);

  const act = async (task: IepTask, action: "complete" | "dismiss") => {
    setBusyId(task.id);
    const res = await api.actOnIepTask(task.id, action);
    setBusyId(null);
    if (res.status === "success") {
      toast(action === "complete" ? "Task completed." : "Task dismissed.", { tone: "success" });
      r.reload();
    } else {
      toast(res.error?.message ?? "The task could not be updated.", { tone: "error" });
    }
  };

  if (r.status === "loading") return <StaffPage width="wide"><StaffPageHeader title="IEP tasks" /><Loading label="Loading tasks…" /></StaffPage>;
  if (r.status === "error") {
    return <StaffPage width="wide"><StaffPageHeader title="IEP tasks" /><ErrorState title="Tasks could not be loaded" onRetry={r.reload} retryLabel="Try again" /></StaffPage>;
  }
  const tasks = r.data ?? [];

  return (
    <StaffPage width="wide">
      <StaffPageHeader
        title="IEP tasks"
        purpose="Your open work across every learner&apos;s IEP lifecycle — each task deep-links to the exact spot."
      />

      <main className="w-full min-w-0" aria-live="polite">
        {tasks.length === 0 && (
          <div className="rounded-lg border border-[#EEF0F4] bg-white p-6 text-center text-sm text-slate-700 shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
            You&apos;re all caught up — no open IEP tasks.
          </div>
        )}
        <div className="flex flex-col gap-2.5">
          {tasks.map((task) => (
            <div key={task.id} className="rounded-lg border border-[#EEF0F4] bg-white p-4 shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
              <div className="mb-1 flex flex-wrap items-center gap-1.5">
                <span className={cn("rounded-chip px-2 py-[2px] text-xs font-bold", KIND_CHIP[task.kind] ?? "bg-slate-100 text-slate-700")}>
                  {task.kind.replace(/_/g, " ")}
                </span>
                <span className="text-xs text-slate-700">{learnerName(task.learnerId)}</span>
                {task.dueAt && (
                  <span className={cn("text-xs font-bold", new Date(task.dueAt).getTime() < Date.now() ? "text-[#B91C1C]" : "text-slate-700")}>
                    due {new Date(task.dueAt).toLocaleDateString()}
                  </span>
                )}
              </div>
              <div className="text-sm font-bold text-slate-800">{task.title}</div>
              {task.body && <div className="mt-0.5 text-xs leading-relaxed text-slate-700">{task.body}</div>}
              <div className="mt-2.5 flex flex-wrap gap-2">
                {task.deepLink && (
                  <Link href={task.deepLink}
                    className="inline-flex items-center gap-1.5 rounded-md bg-action px-3.5 py-2.5 text-xs font-bold text-white  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
                    <ExternalLink className="size-3.5" aria-hidden /> Open
                  </Link>
                )}
                <button type="button" disabled={busyId === task.id} onClick={() => void act(task, "complete")}
                  className="rounded-md border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
                  Complete
                </button>
                <button type="button" disabled={busyId === task.id} onClick={() => void act(task, "dismiss")}
                  className="rounded-md border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
                  Dismiss
                </button>
              </div>
            </div>
          ))}
        </div>
      </main>
    </StaffPage>
  );
}
