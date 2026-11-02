"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ExternalLink } from "lucide-react";
import {
  getLearnerClasswork,
  isClassroomSyncDisabled,
  type LearnerClassworkEntry,
  type LearnerClassworkTab,
} from "@/lib/api/classroom-sync";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Tabs } from "@/components/primitives/Tabs";
import { ErrorState } from "@/components/states/ErrorState";
import { Loading } from "@/components/states/Loading";
import { EmptyState } from "@/components/states/EmptyState";
import {
  DueDateChip, PracticeChip, ProviderChip, SourceStatusChip, providerLabel,
} from "@/components/classroom-sync/bits";

/**
 * My Classwork feed (Classroom Sync L1). First-person copy, neutral overdue
 * language (never red), provider chip on every row, and the dual-status rule:
 * a source submission chip renders only when the school granted submission
 * read — otherwise the row links out to the classroom instead of showing an
 * empty chip. The AIVO practice chip is always separate.
 */
export function ClassworkFeedClient({ learnerId }: { learnerId: string }) {
  const t = useTranslations("learner.classwork");
  const [tab, setTab] = React.useState<LearnerClassworkTab>("today");
  const feed = useResult(() => getLearnerClasswork(learnerId, tab), [learnerId, tab]);

  const tabs = [
    { id: "today", label: t("tabToday") },
    { id: "upcoming", label: t("tabUpcoming") },
    { id: "needs-attention", label: t("tabNeedsAttention") },
    { id: "completed", label: t("tabDone") },
  ];

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
      <p className="mt-0.5 text-sm text-muted">{t("subtitle")}</p>

      <Tabs
        className="mt-4"
        variant="segmented"
        aria-label={t("tabsLabel")}
        items={tabs}
        value={tab}
        onValueChange={(id) => setTab(id as LearnerClassworkTab)}
      />

      <div className="mt-4">
        {feed.status === "loading" ? (
          <Loading label={t("title")} />
        ) : feed.status === "error" ? (
          isClassroomSyncDisabled(feed) ? (
            <EmptyState title={t("notConnectedTitle")} body={t("notConnectedBody")} />
          ) : (
            <ErrorState onRetry={feed.reload} />
          )
        ) : (feed.data ?? []).length === 0 ? (
          <EmptyState title={t("emptyTitle")} body={t("emptyBody")} />
        ) : (
          <ul className="space-y-2">
            {(feed.data ?? []).map((entry) => (
              <FeedRow key={entry.id} t={t} entry={entry} />
            ))}
          </ul>
        )}
      </div>

      {/* Trust note (L2/L5): AIVO practices; the learner still turns in at the source. */}
      <p className="mt-6 rounded-card border border-default bg-surface px-4 py-3 text-center text-xs font-bold text-muted">
        {t("trustNote")}
      </p>
    </div>
  );
}

function FeedRow({ t, entry }: { t: ReturnType<typeof useTranslations>; entry: LearnerClassworkEntry }) {
  const item = entry.item;
  const removed = item?.deletedAt != null;
  const body = (
    <span className={cn("flex min-w-0 flex-1 items-center gap-3", removed && "opacity-70")}>
      <ProviderChip provider={entry.course?.provider} className="size-8 text-sm" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-extrabold text-ink">
          {item?.title ?? t("untitled")}
        </span>
        <span className="block truncate text-xs text-muted">
          {entry.course?.name ?? "—"}
          {removed ? ` · ${t("removedAtSource")}` : ""}
        </span>
      </span>
      <span className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
        <DueDateChip dueAt={entry.dueAt ?? item?.dueAt} />
        {entry.sourceStatus ? <SourceStatusChip status={entry.sourceStatus} /> : null}
        <PracticeChip status={entry.practiceStatus} />
      </span>
    </span>
  );

  return (
    <li className="flex items-center gap-2 rounded-card border border-default bg-card p-3 shadow-card">
      {item ? (
        <Link
          href={`/learner/classwork/${encodeURIComponent(item.id)}`}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {body}
        </Link>
      ) : (
        body
      )}
      {/* No submission scope → the honest path is the classroom itself. */}
      {!entry.sourceStatus && (item?.alternateUrl || entry.course?.alternateUrl) ? (
        <a
          href={item?.alternateUrl ?? entry.course?.alternateUrl ?? "#"}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 rounded-pill border border-default px-2.5 py-1 text-xs font-extrabold text-ink-2 hover:bg-surface"
        >
          {t("checkInSource", { provider: providerLabel(entry.course?.provider) })}
          <ExternalLink className="ms-1 inline size-3.5" aria-hidden />
        </a>
      ) : null}
    </li>
  );
}
