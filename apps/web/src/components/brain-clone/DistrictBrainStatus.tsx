"use client";

/**
 * DistrictBrainStatus — R3 district/school module (design doc 04 §3).
 *
 * NO two-brain visual at this level, ever. Aggregate counts only (tenant-scoped, BC-07) and an
 * audited per-learner status LINE (status + last-change one-liner + review state) with zero
 * insight contents. Until the BC-07 wire is served both render honest "not available yet" notes.
 */

import * as React from "react";
import { BarChart3 } from "lucide-react";
import { Card } from "@/components/primitives/Card";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { BrainBuildStatusBadge } from "./BrainBuildStatusBadge";

/** Aggregate card: Profiles approved & active · Waiting on family review · Needs more evidence · Failed builds. */
export function DistrictBrainStatusCard() {
  const counts = useResult(() => api.getDistrictBrainStatusCounts(), []);

  return (
    <Card padding="md">
      <div className="flex items-center gap-2">
        <BarChart3 className="size-4.5 text-primary" aria-hidden />
        <h2 className="font-heading text-[14px] font-bold text-ink">Learning Brain status</h2>
      </div>
      {counts.status === "success" && counts.data ? (
        <dl className="mt-2.5 grid grid-cols-2 gap-2 lg:grid-cols-4">
          {(
            [
              ["Approved & active", counts.data.approvedActive],
              ["Waiting on family review", counts.data.waitingOnFamilyReview],
              ["Needs more evidence", counts.data.needsMoreEvidence],
              ["Failed builds (auto-paged)", counts.data.failedBuilds],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="rounded-[10px] border border-subtle bg-surface px-2.5 py-2">
              <dt className="text-[10.5px] font-extrabold uppercase tracking-wide text-muted-faint">{k}</dt>
              {/* null = the durable store doesn't track this metric — "—", never a fabricated 0 */}
              <dd className="mt-0.5 text-[18px] font-extrabold text-ink">{v ?? "—"}</dd>
            </div>
          ))}
        </dl>
      ) : counts.status === "loading" ? null : (
        <p className="mt-1.5 text-[12.5px] text-muted">
          Tenant-scoped counts aren&apos;t available yet. Profile contents are never shown at this
          level; drill-down status reads are audited.
        </p>
      )}
    </Card>
  );
}

/** Per-learner drill-down status line (audited read; status only, no contents). */
export function DistrictLearnerBrainStatusLine({ learnerId }: { learnerId: string }) {
  const status = useResult(() => api.getDistrictLearnerBrainStatus(learnerId), [learnerId]);

  if (status.status === "loading") return null;
  if (status.status === "error" || !status.data) {
    return (
      <p className="text-[12.5px] text-muted">
        Learning Brain status isn&apos;t available yet for this learner. Profile contents are never
        shown here.
      </p>
    );
  }
  const s = status.data;
  return (
    <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted-strong">
      <BrainBuildStatusBadge status={s.status} />
      {s.revision != null && <span className="font-bold text-ink">v{s.revision}</span>}
      {s.lastChangeNote && <span>{s.lastChangeNote}</span>}
      {s.reviewState && <span className="text-muted">· {s.reviewState}</span>}
    </div>
  );
}
