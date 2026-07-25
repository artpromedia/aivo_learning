"use client";

import * as React from "react";
import Link from "next/link";
import { ClipboardList, ExternalLink } from "lucide-react";
import * as api from "@/lib/api";
import type { IepTask } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";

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

  if (r.status === "loading") return <div className="mx-auto max-w-[880px] p-7"><Loading label="Loading tasks…" /></div>;
  if (r.status === "error") {
    return <div className="mx-auto max-w-[880px] p-7"><ErrorState title="Tasks could not be loaded" onRetry={r.reload} retryLabel="Try again" /></div>;
  }
  const tasks = r.data ?? [];

  return (
    <div className="-mx-5 -my-7 min-h-screen bg-[#F7F8FB] sm:-mx-6 sm:-my-8">
      <header className="border-b border-[#ECECF3] bg-white">
        <div className="mx-auto max-w-[880px] px-7 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid size-10 place-items-center rounded-[12px] bg-[#F3EEFE]"><ClipboardList className="size-5 text-primary" aria-hidden /></span>
            <div>
              <h1 className="font-heading text-2xl font-bold text-[#0F172A]">IEP tasks</h1>
              <p className="text-[13px] text-[#94A3B8]">Your open work across every learner&apos;s IEP lifecycle — each task deep-links to the exact spot.</p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[880px] px-7 pb-16 pt-6" aria-live="polite">
        {tasks.length === 0 && (
          <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-6 text-center text-[13px] text-[#64748B] shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
            You&apos;re all caught up — no open IEP tasks.
          </div>
        )}
        <div className="flex flex-col gap-2.5">
          {tasks.map((task) => (
            <div key={task.id} className="rounded-[16px] border border-[#EEF0F4] bg-white p-4 shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
              <div className="mb-1 flex flex-wrap items-center gap-1.5">
                <span className={cn("rounded-pill px-2 py-[2px] text-[10.5px] font-extrabold", KIND_CHIP[task.kind] ?? "bg-[#F1F5F9] text-[#64748B]")}>
                  {task.kind.replace(/_/g, " ")}
                </span>
                <span className="text-[11.5px] text-[#94A3B8]">{learnerName(task.learnerId)}</span>
                {task.dueAt && (
                  <span className={cn("text-[11.5px] font-extrabold", new Date(task.dueAt).getTime() < Date.now() ? "text-[#B91C1C]" : "text-[#94A3B8]")}>
                    due {new Date(task.dueAt).toLocaleDateString()}
                  </span>
                )}
              </div>
              <div className="text-[13.5px] font-bold text-[#1E293B]">{task.title}</div>
              {task.body && <div className="mt-0.5 text-[12.5px] leading-relaxed text-[#64748B]">{task.body}</div>}
              <div className="mt-2.5 flex flex-wrap gap-2">
                {task.deepLink && (
                  <Link href={task.deepLink}
                    className="inline-flex items-center gap-1.5 rounded-[10px] bg-gradient-primary px-3.5 py-2.5 text-[12.5px] font-extrabold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                    <ExternalLink className="size-3.5" aria-hidden /> Open
                  </Link>
                )}
                <button type="button" disabled={busyId === task.id} onClick={() => void act(task, "complete")}
                  className="rounded-[10px] border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-[12.5px] font-extrabold text-[#475569] hover:bg-[#F8FAFC] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                  Complete
                </button>
                <button type="button" disabled={busyId === task.id} onClick={() => void act(task, "dismiss")}
                  className="rounded-[10px] border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-[12.5px] font-extrabold text-[#94A3B8] hover:bg-[#F8FAFC] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                  Dismiss
                </button>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
