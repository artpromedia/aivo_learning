"use client";

/**
 * `/teacher/implementation` — Surface F1, the classroom teacher's priority
 * inbox (design handoff 2026-09; red-team P0-05 / P0-08).
 *
 * COMPOSED OVER the canonical teacher projection
 * (`getTeacherImplementation` → iep-svc `GET /api/iep/teachers/me/
 * implementation`): every rostered learner with an ACTIVE legal version,
 * THIS teacher's own responsibilities, assigned measures, blockers and the
 * next meeting time — nothing from drafts, no legal deliberation, no
 * authoring / signing / activation affordances (they are absent, not
 * disabled). Every number derives from the rows the read returned; the
 * freshness chip carries the real capture time.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { getTeacherImplementation, isCanonicalNotEnabled, type TeacherImplementationLearnerWire } from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { TEACHER_FOCUS } from "@/components/teacher/ui/TeacherPage";
import { DuePill, HomeSkeleton, StaffHomeHeader, StaffKpiGrid, StaffQueueHeader } from "../StaffHomeChrome";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

type InboxItem =
  | { kind: "acknowledge"; learner: TeacherImplementationLearnerWire; count: number; assignedAt: string }
  | { kind: "blocker"; learner: TeacherImplementationLearnerWire; blockerId: string; state: string }
  | { kind: "meeting"; learner: TeacherImplementationLearnerWire; at: string; meetingType: string };

function buildInbox(learners: TeacherImplementationLearnerWire[]): InboxItem[] {
  const items: InboxItem[] = [];
  for (const l of learners) {
    const pending = l.responsibilities.filter((r) => !r.acknowledgedAt && r.state !== "superseded" && r.state !== "reassigned");
    if (pending.length > 0) {
      const newest = pending.map((r) => r.assignedAt).sort().at(-1)!;
      items.push({ kind: "acknowledge", learner: l, count: pending.length, assignedAt: newest });
    }
    for (const b of l.openBlockers) items.push({ kind: "blocker", learner: l, blockerId: b.id, state: b.state });
    if (l.upcomingMeeting?.agreedTime) items.push({ kind: "meeting", learner: l, at: l.upcomingMeeting.agreedTime, meetingType: l.upcomingMeeting.meetingType });
  }
  // New/changed duties first, then answered blockers, then meetings by date.
  const rank = { acknowledge: 0, blocker: 1, meeting: 2 } as const;
  return items.sort((a, b) => rank[a.kind] - rank[b.kind]);
}

export function TeacherImplementationInbox() {
  const t = useTranslations("staffIep.implement.inbox");
  const tName = useTranslations("iep.canonical");
  const r = useResult(() => getTeacherImplementation(), []);
  const [fetchedAt, setFetchedAt] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (r.status === "success") setFetchedAt(Date.now());
  }, [r.status, r.data]);

  if (r.status === "loading") {
    return (
      <div className="mx-auto max-w-[1040px] p-5">
        <HomeSkeleton />
      </div>
    );
  }
  if (r.status === "error") {
    if (isCanonicalNotEnabled(r.error)) {
      return (
        <div className="mx-auto max-w-[1040px] p-5">
          <h1 className="font-heading text-xl font-bold text-ink">{t("title")}</h1>
          <NotEnabledState />
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-lg p-5">
        <h1 className="font-heading text-xl font-bold text-ink">{t("title")}</h1>
        <div className="mt-4">
          <ErrorState title={t("loadErrorTitle")} onRetry={r.reload} />
        </div>
      </div>
    );
  }

  const data = r.data!;
  const learners = data.learners;
  const pendingAcks = learners.reduce((n, l) => n + l.pendingAcknowledgmentCount, 0);
  const measures = learners.reduce((n, l) => n + l.assignedMeasureCount, 0);
  const meetings = learners.filter((l) => l.upcomingMeeting?.agreedTime && new Date(l.upcomingMeeting.agreedTime).getTime() - Date.now() <= WEEK_MS).length;
  const blockers = learners.reduce((n, l) => n + l.openBlockers.length, 0);
  const inbox = buildInbox(learners);
  const now = Date.now();

  return (
    <div className="mx-auto flex max-w-[1040px] flex-col gap-5 p-5">
      <StaffHomeHeader
        title={t("title")}
        subtitle={t("subtitle", { active: learners.length, roster: data.rosterLearnerCount })}
        fetchedAt={fetchedAt}
        onRefresh={r.reload}
      />

      <StaffKpiGrid>
        <TeacherQueueTile label={t("kpi.needsAcknowledgment")} count={pendingAcks} deepLink="#teacher-impl-inbox" tone={pendingAcks > 0 ? "amber" : "neutral"} />
        <TeacherQueueTile label={t("kpi.assignedMeasures")} count={measures} deepLink="#teacher-impl-learners" />
        <TeacherQueueTile label={t("kpi.upcomingMeetings")} count={meetings} deepLink="#teacher-impl-inbox" />
        <TeacherQueueTile label={t("kpi.openBlockers")} count={blockers} deepLink="#teacher-impl-inbox" tone={blockers > 0 ? "red" : "neutral"} />
      </StaffKpiGrid>

      <section aria-labelledby="teacher-impl-inbox" className="flex flex-col gap-2.5">
        <StaffQueueHeader id="teacher-impl-inbox" title={t("queueTitle")} subtitle={t("queueSubtitle")} />
        {learners.length === 0 ? (
          <EmptyState title={data.rosterLearnerCount === 0 ? t("noRosterTitle") : t("noActiveTitle")} body={data.rosterLearnerCount === 0 ? t("noRosterBody") : t("noActiveBody")} />
        ) : inbox.length === 0 ? (
          <EmptyState variant="compact" title={t("allClearTitle")} body={t("allClearBody")} />
        ) : (
          <ul className="flex flex-col gap-2">
            {inbox.map((item, i) => {
              const name = item.learner.learnerName ?? tName("nameUnavailable");
              const href = `/teacher/implementation/${encodeURIComponent(item.learner.learnerId)}`;
              if (item.kind === "acknowledge") {
                return (
                  <li key={`ack-${item.learner.learnerId}`} className="flex flex-wrap items-center gap-3 rounded-lg border border-default bg-card p-4">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-extrabold text-ink">{t("item.acknowledge.title", { count: item.count, name })}</div>
                      <div className="mt-0.5 text-xs text-ink-2">
                        {t("item.acknowledge.detail", { version: item.learner.activeVersion.versionNumber, date: new Date(item.assignedAt).toLocaleDateString() })}
                      </div>
                    </div>
                    <DuePill label={t("item.acknowledge.pill")} urgent />
                    <Link href={href} className="inline-flex min-h-[40px] items-center rounded-pill bg-primary px-4 text-xs font-extrabold text-white hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                      {t("item.acknowledge.cta")}
                    </Link>
                  </li>
                );
              }
              if (item.kind === "blocker") {
                return (
                  <li key={`blk-${item.blockerId}`} className="flex flex-wrap items-center gap-3 rounded-lg border border-default bg-card p-4">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-extrabold text-ink">{t(item.state === "responded" ? "item.blocker.answeredTitle" : "item.blocker.openTitle", { name })}</div>
                      <div className="mt-0.5 font-mono text-xs text-muted">{t("item.blocker.receipt", { id: item.blockerId.slice(0, 8) })}</div>
                    </div>
                    <DuePill label={t(item.state === "responded" ? "item.blocker.answeredPill" : "item.blocker.openPill")} urgent={item.state !== "responded"} />
                    <Link href={href} className="inline-flex min-h-[40px] items-center rounded-pill border border-default bg-card px-4 text-xs font-extrabold text-ink-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                      {t("item.blocker.cta")}
                    </Link>
                  </li>
                );
              }
              const atMs = new Date(item.at).getTime();
              return (
                <li key={`mtg-${item.learner.learnerId}-${i}`} className="flex flex-wrap items-center gap-3 rounded-lg border border-default bg-card p-4">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-extrabold text-ink">{t("item.meeting.title", { name })}</div>
                    <div className="mt-0.5 text-xs text-ink-2">{t("item.meeting.detail", { type: item.meetingType.replace(/_/g, " "), date: new Date(atMs).toLocaleString() })}</div>
                  </div>
                  <DuePill label={t("item.meeting.pill")} urgent={atMs - now <= WEEK_MS} />
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {learners.length > 0 && (
        <section aria-labelledby="teacher-impl-learners" className="flex flex-col gap-2.5">
          <StaffQueueHeader id="teacher-impl-learners" title={t("learnersTitle")} subtitle={t("learnersSubtitle")} />
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {learners.map((l) => (
              <li key={l.learnerId} className="rounded-lg border border-default bg-card p-4">
                <div className="text-sm font-extrabold text-ink">{l.learnerName ?? tName("nameUnavailable")}</div>
                <div className="mt-0.5 text-xs text-muted">
                  {t("learnerCard.version", { version: l.activeVersion.versionNumber, date: l.activeVersion.effectiveStart ? new Date(l.activeVersion.effectiveStart).toLocaleDateString() : "—" })}
                </div>
                <div className="mt-1 text-xs text-ink-2">{t("learnerCard.summary", { accommodations: l.accommodationCount, measures: l.assignedMeasureCount })}</div>
                <Link
                  href={`/teacher/implementation/${encodeURIComponent(l.learnerId)}`}
                  className="mt-2 inline-flex min-h-[36px] items-center text-xs font-extrabold text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {t("learnerCard.open")}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function TeacherQueueTile({ label, count, deepLink, tone = "neutral" }: {
  label: string;
  count: number;
  deepLink: string;
  tone?: "neutral" | "amber" | "red";
}) {
  return (
    <a href={deepLink} aria-label={`${label}: ${count.toLocaleString()}`} className={`block rounded-md hover:bg-surface-hover ${TEACHER_FOCUS}`}>
      <div className="rounded-md border border-default bg-card p-4">
        <div className="text-xs font-bold text-ink-2">{label}{" "}</div>
        <div className={`mt-1 font-heading text-2xl font-bold ${tone === "red" ? "text-journey-status-failure-fg" : tone === "amber" ? "text-journey-status-waiting-fg" : "text-ink"}`}>{count.toLocaleString()}</div>
      </div>
    </a>
  );
}
