"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { getParentClasswork, isClassroomSyncDisabled } from "@/lib/api/classroom-sync";
import { useResult } from "@/lib/api/useResult";
import { Card } from "@/components/primitives/Card";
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
    <Card padding="lg">
      <div className="font-heading text-base font-bold text-ink">{t("title")}</div>
      <p className="mt-0.5 text-[13px] text-muted">{t("subtitle")}</p>
      <p className="mt-1 text-[12px] font-bold text-muted" role="status">{freshness}</p>

      {entries.length === 0 ? (
        <div className="mt-4">
          <EmptyState variant="compact" title={t("emptyTitle")} body={t("emptyBody")} />
        </div>
      ) : (
        <ul className="mt-4 space-y-2">
          {entries.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-center gap-2.5 rounded-card border border-default bg-card px-3.5 py-2.5">
              <ProviderChip provider={entry.provider} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] font-extrabold text-ink">
                  {entry.title ?? t("untitled")}
                </span>
                <span className="block truncate text-[12px] text-muted">{entry.courseName ?? "—"}</span>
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
    </Card>
  );
}
