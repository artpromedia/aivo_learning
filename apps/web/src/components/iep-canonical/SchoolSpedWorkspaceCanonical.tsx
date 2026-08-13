"use client";

/**
 * School SPED workspace (canonical) —
 * design_handoff_iep_agent/01-information-architecture.md
 * `/admin/school/:schoolId/sped`. Distinct from the pre-existing legacy
 * `/admin/school/sped` workspace (components/admin/SchoolSpedWorkspace.tsx),
 * which reads a different, non-canonical data model — this screen reads
 * ONLY `getIepSchoolSpedQueues` and the caller's own
 * `getIepStaffCaseload` from services/iep-svc, flag-gated by
 * `iep_canonical_cutover`.
 *
 * IRON RULES enforced here (see the co-located test file):
 *   1. Every queue key renders as a `WorkQueueTile`; `count === null` shows
 *      its `unavailableReason` verbatim, never 0.
 *   2. All-clear renders only when EVERY queue resolved to a real `0` — a
 *      queue that is merely unavailable can never be mistaken for "empty".
 *   3. `LifecycleStateChip` renders the ADR 0010 15-state vocabulary
 *      verbatim; an unrecognized state string is shown as-is, never coerced.
 *   4. HONEST GAP, stated in the UI rather than worked around: iep-svc has
 *      no school-scoped caseload read model — only `staff/me/caseload`
 *      (the SIGNED-IN user's own assignments). This screen never presents
 *      that personal list as "the school's" caseload.
 */
import * as React from "react";
import Link from "next/link";
import { Info } from "lucide-react";
import {
  getSchoolSpedQueues,
  getStaffCaseload,
  isCanonicalNotEnabled,
  type SchoolSpedQueueRow,
  type StaffCaseloadRowWire,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "./NotEnabledState";
import { WorkQueueTile, QueueTable, type QueueRow } from "./WorkQueueTile";
import { LifecycleStateChip } from "./LifecycleStateChip";
import { Freshness } from "./Freshness";

const QUEUE_META: Record<string, { label: string; detail: string }> = {
  "meetings-this-week": { label: "Meetings this week", detail: "Proposed or scheduled meetings agreed within the next 7 days." },
  "overdue-deadlines": { label: "Overdue IDEA deadlines", detail: "Open timeline obligations already past their due date, across every learner at this school." },
  "missing-consents": { label: "Missing consents", detail: "Consents currently in a pending state." },
  "unsigned-versions": { label: "Unsigned active versions", detail: "Active IEP versions with no valid signature on file." },
  "progress-reports-due": { label: "Progress reports due", detail: "Progress-report release status against the reporting window." },
  "unlinked-evidence": { label: "Unlinked evidence", detail: "Observations recorded with no goal link yet." },
  "transfers-pending": { label: "Transfers pending", detail: "In-flight enrollment transfers awaiting IEP resolution." },
};

function humanizeKey(key: string): string {
  const words = key.replace(/-/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : key;
}

function toQueueRow(row: SchoolSpedQueueRow): QueueRow {
  const meta = QUEUE_META[row.key];
  return {
    key: row.key,
    label: meta?.label ?? humanizeKey(row.key),
    count: row.count,
    unavailableReason: row.unavailableReason,
    detail: meta?.detail,
  };
}

export function SchoolSpedWorkspaceCanonical({ schoolId }: { schoolId: string }) {
  const queuesR = useResult(() => getSchoolSpedQueues(schoolId), [schoolId]);
  const caseloadR = useResult(() => getStaffCaseload(), []);
  const [fetchedAt, setFetchedAt] = React.useState<number | null>(null);

  React.useEffect(() => {
    if (queuesR.status === "success") setFetchedAt(Date.now());
  }, [queuesR.status]);

  if (queuesR.status === "loading") {
    return (
      <div className="mx-auto max-w-[1040px] p-5">
        <TileSkeleton count={7} />
      </div>
    );
  }

  if (queuesR.status === "error") {
    if (isCanonicalNotEnabled(queuesR.error)) return <NotEnabledState />;
    return (
      <div className="mx-auto max-w-lg p-5">
        <ErrorState title="Could not load the school SPED queues" body={queuesR.error?.message} onRetry={queuesR.reload} />
      </div>
    );
  }

  const queues = queuesR.data ?? [];
  const rows = queues.map(toQueueRow);
  // All-clear requires every queue to have resolved to a REAL zero. A queue
  // that is merely unavailable (null count) can never count toward "clear" —
  // that would silently upgrade "we don't know" into "there is nothing".
  const allClear = rows.length > 0 && rows.every((r) => r.count === 0);

  return (
    <div className="mx-auto flex max-w-[1040px] flex-col gap-6 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold text-ink">School SPED workspace</h1>
          <p className="text-[13px] text-muted-faint">School {schoolId} — canonical queue grid.</p>
        </div>
        <Freshness fetchedAt={fetchedAt} onRefresh={queuesR.reload} />
      </div>

      <section aria-labelledby="queues-heading" className="flex flex-col gap-2.5">
        <h2 id="queues-heading" className="text-[14px] font-extrabold text-ink">Queues</h2>
        {allClear ? (
          <EmptyState
            variant="compact"
            title="All clear"
            body="Every SPED queue at this school is empty right now — no overdue deadlines, no missing consents or signatures, no unlinked evidence, no pending transfers."
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {rows.map((r) => (
              <WorkQueueTile key={r.key} label={r.label} count={r.count} unavailableReason={r.unavailableReason} deepLink="#queue-detail" tone={r.count !== null && r.count > 0 ? "amber" : "neutral"} />
            ))}
          </div>
        )}
        <QueueTable id="queue-detail" rows={rows} caption="School SPED queue detail" />
      </section>

      <CaseloadSection caseloadR={caseloadR} schoolId={schoolId} />
    </div>
  );
}

function CaseloadSection({
  caseloadR,
  schoolId,
}: {
  caseloadR: ReturnType<typeof useResult<StaffCaseloadRowWire[]>>;
  schoolId: string;
}) {
  return (
    <section aria-labelledby="caseload-heading" className="flex flex-col gap-2.5">
      <h2 id="caseload-heading" className="text-[14px] font-extrabold text-ink">Caseload roster</h2>

      {/* HONEST GAP — see file header. This is not a bug being masked; it's a
          real backend limitation named explicitly rather than faked with a
          zeroed or empty table that looks like a served answer. */}
      <div className="flex items-start gap-2.5 rounded-[14px] border border-dashed border-default bg-surface px-4 py-3">
        <Info className="mt-0.5 size-4 shrink-0 text-muted-faint" aria-hidden />
        <p className="text-[12.5px] text-muted-strong">
          A school-wide caseload roster is unavailable — the canonical IEP service exposes only the signed-in
          case manager&apos;s own caseload (no admin-facing enumeration of every case manager at school {schoolId}
          exists yet). The table below is <strong>your own</strong> caseload, not the school&apos;s.
        </p>
      </div>

      {caseloadR.status === "loading" && <TileSkeleton count={2} />}
      {caseloadR.status === "error" && !isCanonicalNotEnabled(caseloadR.error) && (
        <ErrorState title="Could not load your caseload" body={caseloadR.error?.message} onRetry={caseloadR.reload} />
      )}
      {caseloadR.status === "success" && (
        (caseloadR.data ?? []).length === 0 ? (
          <EmptyState variant="compact" title="No personal caseload assignments" body="You are not currently the case manager on any active plan." />
        ) : (
          <div className="overflow-x-auto rounded-input border border-default">
            <table className="w-full min-w-[640px] text-left text-[12.5px]">
              <thead className="bg-surface text-[11px] font-extrabold uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-3 py-2">Learner</th>
                  <th className="px-3 py-2">Lifecycle</th>
                  <th className="px-3 py-2">Next deadline</th>
                  <th className="px-3 py-2">Open tasks</th>
                  <th className="px-3 py-2">Latest report</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {(caseloadR.data ?? []).map((row) => (
                  <tr key={row.learnerId} className="border-t border-default">
                    <td className="px-3 py-2 font-mono text-[11.5px] font-bold text-ink-2">{row.learnerId.slice(0, 8)}…</td>
                    <td className="px-3 py-2"><LifecycleStateChip state={row.lifecycleState} /></td>
                    <td className="px-3 py-2 text-ink-2">
                      {row.nextDeadline ? `${row.nextDeadline.description} — due ${row.nextDeadline.dueDate}${row.nextDeadline.overdue ? " (overdue)" : ""}` : "none open"}
                    </td>
                    <td className="px-3 py-2 text-ink-2">{row.openTaskCount}</td>
                    <td className="px-3 py-2 text-ink-2">{row.latestReportStatus.replace(/_/g, " ")}</td>
                    <td className="px-3 py-2">
                      <Link href={`/learners/${encodeURIComponent(row.learnerId)}/iep`} className="text-[11.5px] font-extrabold text-primary underline underline-offset-2">
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </section>
  );
}

function TileSkeleton({ count }: { count: number }) {
  return (
    <div aria-hidden className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="h-[72px] animate-pulse rounded-[16px] bg-slate-100" />
      ))}
    </div>
  );
}
