"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { getParentClasswork, isClassroomSyncDisabled } from "@/lib/api/classroom-sync";
import { useResult } from "@/lib/api/useResult";
import { ParentSectionCard, ParentSectionHeader } from "@/components/parent/inner/ParentSectionHeader";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import {
  DueDateChip, PracticeChip, ProviderChip, SourceStatusChip,
} from "@/components/classroom-sync/bits";

/**
 * Parent Classwork tab (Classroom Sync P1–P3, ADR 0044) — strictly read-only.
 * Second-person, jargon-free copy (no "sync/OAuth/scope/token" anywhere); the
 * only extra affordance is the freshness line ("Updated …" / "may be behind").
 */
export default function ParentClassworkTab() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const t = useTranslations("parent.classwork");
  const view = useResult(() => getParentClasswork(learnerId), [learnerId]);

  if (view.status === "loading") return <Loading label={t("title")} />;
  if (view.status === "error" || !view.data) {
    if (isClassroomSyncDisabled(view)) {
      return <EmptyState variant="compact" title={t("notConnectedTitle")} body={t("notConnectedBody")} />;
    }
    return <ErrorState onRetry={view.reload} />;
  }

  const { updatedAt, entries } = view.data;
  const behind = updatedAt ? Date.now() - new Date(updatedAt).getTime() > 48 * 3600_000 : true;
  const freshness = updatedAt
    ? behind
      ? t("mayBeBehind", { when: new Date(updatedAt).toLocaleString() })
      : t("updatedAt", { when: new Date(updatedAt).toLocaleString() })
    : t("noUpdatesYet");

  return (
    <div>
      <ParentSectionHeader title={t("title")} description={t("subtitle")} />
      <ParentSectionCard>
      <p className="flex items-center gap-2 text-xs font-bold text-muted-strong" role="status">
        <span className={behind ? "size-2 shrink-0 rounded-full bg-amber-500" : "size-2 shrink-0 rounded-full bg-emerald-600"} aria-hidden />
        {freshness}
      </p>

      {entries.length === 0 ? (
        <div className="mt-4">
          <EmptyState variant="compact" title={t("emptyTitle")} body={t("emptyBody")} />
        </div>
      ) : (
        <ul className="mt-4 space-y-2">
          {entries.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-center gap-3 rounded-card border border-subtle bg-canvas px-4 py-3">
              <ProviderChip provider={entry.provider} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-ink">
                  {entry.title ?? t("untitled")}
                </span>
                <span className="block truncate text-xs text-muted">{entry.courseName ?? "—"}</span>
              </span>
              <span className="flex flex-wrap items-center gap-1.5">
                <DueDateChip dueAt={entry.dueAt} />
                {/* Read-only mirrors of the learner's two separate statuses. */}
                {entry.sourceStatus ? <SourceStatusChip status={entry.sourceStatus} /> : null}
                <PracticeChip status={entry.practiceStatus} />
              </span>
            </li>
          ))}
        </ul>
      )}
      </ParentSectionCard>
    </div>
  );
}
