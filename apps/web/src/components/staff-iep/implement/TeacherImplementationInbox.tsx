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
import {
  getTeacherImplementation,
  isCanonicalNotEnabled,
  isCanonicalRetired,
  isSupportReasonRequired,
  onCanonicalAccessDenied,
  type ActiveVersionSummaryWire,
  type IepPlanStatus,
  type TeacherImplementationLearnerWire,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { TEACHER_FOCUS } from "@/components/teacher/ui/TeacherPage";
import { DuePill, HomeSkeleton, StaffHomeHeader, StaffKpiGrid, StaffQueueHeader } from "../StaffHomeChrome";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function isUnauthorizedError(error?: { code: string; ref?: string }): boolean {
  if (!error) return false;
  return (
    error.code === "SVC_401" ||
    error.code === "UNAUTHENTICATED" ||
    error.code === "UNAUTHORIZED" ||
    error.ref === "AIVO-IEP-CANONICAL-401"
  );
}

function isForbiddenError(error?: { code: string; ref?: string }): boolean {
  if (!error) return false;
  if (isSupportReasonRequired(error)) return false;
  return (
    error.code === "SVC_403" ||
    error.code === "FORBIDDEN" ||
    error.code === "IEP_CAPABILITY_REQUIRED" ||
    error.ref === "AIVO-IEP-CANONICAL-403"
  );
}

function resolvePlanStatus(learner: TeacherImplementationLearnerWire): IepPlanStatus {
  if (learner.planStatus) return learner.planStatus;
  if (learner.activeVersion) return "in_force";
  if (learner.scheduledVersion) return "scheduled_only";
  return "none_in_force";
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString();
}

function versionDisplayFor(learner: TeacherImplementationLearnerWire): ActiveVersionSummaryWire | null {
  const status = resolvePlanStatus(learner);
  if (status === "scheduled_only") return learner.scheduledVersion ?? learner.activeVersion ?? null;
  return learner.activeVersion ?? learner.scheduledVersion ?? null;
}

type InboxItem =
  | {
      kind: "acknowledge";
      learner: TeacherImplementationLearnerWire;
      count: number;
      assignedAt: string;
      scheduled: boolean;
      effectiveStart: string | null;
    }
  | { kind: "blocker"; learner: TeacherImplementationLearnerWire; blockerId: string; state: string }
  | { kind: "meeting"; learner: TeacherImplementationLearnerWire; at: string; meetingType: string };

function buildInbox(learners: TeacherImplementationLearnerWire[]): InboxItem[] {
  const items: InboxItem[] = [];
  for (const l of learners) {
    const pending = l.responsibilities.filter((r) => !r.acknowledgedAt && r.state !== "superseded" && r.state !== "reassigned");
    const currentPending = pending.filter((r) => !r.appliesFromScheduledVersion);
    const scheduledPending = pending.filter((r) => r.appliesFromScheduledVersion === true);
    if (currentPending.length > 0) {
      const newest = currentPending.map((r) => r.assignedAt).sort().at(-1)!;
      items.push({
        kind: "acknowledge",
        learner: l,
        count: currentPending.length,
        assignedAt: newest,
        scheduled: false,
        effectiveStart: l.activeVersion?.effectiveStart ?? null,
      });
    }
    if (scheduledPending.length > 0) {
      const newest = scheduledPending.map((r) => r.assignedAt).sort().at(-1)!;
      const start =
        scheduledPending.find((r) => r.effectiveStart)?.effectiveStart ??
        l.scheduledVersion?.effectiveStart ??
        null;
      items.push({
        kind: "acknowledge",
        learner: l,
        count: scheduledPending.length,
        assignedAt: newest,
        scheduled: true,
        effectiveStart: start,
      });
    }
    for (const b of l.openBlockers) items.push({ kind: "blocker", learner: l, blockerId: b.id, state: b.state });
    if (l.upcomingMeeting?.agreedTime) items.push({ kind: "meeting", learner: l, at: l.upcomingMeeting.agreedTime, meetingType: l.upcomingMeeting.meetingType });
  }
  // Current in-force duties first, then blockers, then upcoming scheduled duties, then meetings.
  const rank = (item: InboxItem): number => {
    if (item.kind === "acknowledge") return item.scheduled ? 2 : 0;
    if (item.kind === "blocker") return 1;
    return 3;
  };
  return items.sort((a, b) => rank(a) - rank(b));
}

export function TeacherImplementationInbox() {
  const t = useTranslations("staffIep.implement.inbox");
  const tName = useTranslations("iep.canonical");
  const r = useResult(() => getTeacherImplementation(), []);
  const [fetchedAt, setFetchedAt] = React.useState<number | null>(null);
  const [accessDeniedEvent, setAccessDeniedEvent] = React.useState<{ status: number; code: string } | null>(null);

  React.useEffect(() => {
    if (r.status === "success") {
      setFetchedAt(Date.now());
      setAccessDeniedEvent(null);
    } else if (r.status === "error") {
      setFetchedAt(null);
    }
  }, [r.status, r.data]);

  React.useEffect(() => {
    return onCanonicalAccessDenied((ev) => {
      if (ev.path.startsWith("/teachers/me/implementation")) {
        setFetchedAt(null);
        setAccessDeniedEvent({ status: ev.status, code: ev.code });
      }
    });
  }, []);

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
    if (isCanonicalRetired(r.error)) {
      return (
        <div className="mx-auto max-w-lg p-5">
          <h1 className="font-heading text-xl font-bold text-ink">{t("title")}</h1>
          <div role="alert" className="mt-4 rounded-lg border border-default bg-card p-5">
            <h2 className="text-sm font-extrabold text-ink">This implementation view has been retired</h2>
            <p className="mt-1.5 text-xs text-ink-2">
              {r.error?.message || "This canonical route has been retired. Refresh or contact your district administrator for the updated workspace."}
            </p>
          </div>
        </div>
      );
    }
    if (isSupportReasonRequired(r.error)) {
      return (
        <div className="mx-auto max-w-md p-5">
          <h1 className="font-heading text-xl font-bold text-ink">{t("title")}</h1>
          <div className="mt-4">
            <PermissionDenied
              title="Audited support reason required"
              body="Viewing this implementation inbox under an administrative or support role requires a recorded purpose. Open a scoped school caseload or use your classroom roster account."
              actionLabel="Retry"
              onAction={r.reload}
            />
          </div>
        </div>
      );
    }
    if (isUnauthorizedError(r.error) || accessDeniedEvent?.status === 401) {
      return (
        <div className="mx-auto max-w-md p-5">
          <h1 className="font-heading text-xl font-bold text-ink">{t("title")}</h1>
          <div role="alert" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-5">
            <h2 className="text-sm font-extrabold text-amber-950">Your session has expired</h2>
            <p className="mt-1.5 text-xs text-amber-900">
              Please log in again to load your classroom implementation duties.
            </p>
            <Link
              href="/signin"
              className="mt-3 inline-flex min-h-[40px] items-center rounded-pill bg-primary px-4 text-xs font-extrabold text-white"
            >
              Log in again
            </Link>
          </div>
        </div>
      );
    }
    if (isForbiddenError(r.error) || accessDeniedEvent?.status === 403) {
      return (
        <div className="mx-auto max-w-md p-5">
          <h1 className="font-heading text-xl font-bold text-ink">{t("title")}</h1>
          <div className="mt-4">
            <PermissionDenied
              title="You don't have access to this implementation inbox"
              body="Your account does not currently hold classroom teacher implementation access. Contact your school administrator if you believe this is an error."
            />
          </div>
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
                const status = resolvePlanStatus(item.learner);
                const sv = item.learner.scheduledVersion;
                if (item.scheduled) {
                  return (
                    <li key={`ack-sched-${item.learner.learnerId}`} className="flex flex-wrap items-center gap-3 rounded-lg border border-sky-200 bg-sky-50/40 p-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-ink">
                            {item.count} upcoming {item.count === 1 ? "responsibility" : "responsibilities"} · {name}
                          </span>
                          <span className="rounded-pill bg-sky-100 px-2 py-0.5 text-xs font-extrabold text-sky-900">
                            Applies starting {formatDate(item.effectiveStart)}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-ink-2">
                          Scheduled version {sv?.versionNumber ?? "—"}
                          {sv?.contentHash8 ? ` · sha256 · ${sv.contentHash8}` : ""} · issued {formatDate(item.assignedAt)}
                        </div>
                      </div>
                      <DuePill label="Upcoming" urgent={false} />
                      <Link href={href} className="inline-flex min-h-[40px] items-center rounded-pill border border-sky-300 bg-card px-4 text-xs font-extrabold text-sky-900 hover:bg-sky-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                        Review upcoming
                      </Link>
                    </li>
                  );
                }
                const detailLine =
                  status === "lapsed"
                    ? `Lapsed version ${item.learner.activeVersion.versionNumber} · issued ${formatDate(item.assignedAt)}`
                    : status === "scheduled_only"
                      ? `Scheduled version ${(sv ?? item.learner.activeVersion).versionNumber} · takes effect ${formatDate((sv ?? item.learner.activeVersion).effectiveStart)}`
                      : t("item.acknowledge.detail", { version: item.learner.activeVersion.versionNumber, date: formatDate(item.assignedAt) });
                return (
                  <li key={`ack-${item.learner.learnerId}`} className="flex flex-wrap items-center gap-3 rounded-lg border border-default bg-card p-4">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-extrabold text-ink">{t("item.acknowledge.title", { count: item.count, name })}</div>
                      <div className="mt-0.5 text-xs text-ink-2">{detailLine}</div>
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
            {learners.map((l) => {
              const status = resolvePlanStatus(l);
              const primaryVersion = versionDisplayFor(l);
              const sv = l.scheduledVersion;
              return (
                <li key={l.learnerId} className="rounded-lg border border-default bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-extrabold text-ink">{l.learnerName ?? tName("nameUnavailable")}</div>
                    {status === "scheduled_only" ? (
                      <span className="rounded-pill bg-sky-100 px-2 py-0.5 text-xs font-extrabold text-sky-900">
                        Scheduled — not yet in effect
                      </span>
                    ) : status === "lapsed" ? (
                      <span className="rounded-pill bg-amber-100 px-2 py-0.5 text-xs font-extrabold text-amber-900">
                        Lapsed
                      </span>
                    ) : (
                      <span className="rounded-pill bg-emerald-50 px-2 py-0.5 text-xs font-extrabold text-emerald-800">
                        In force
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-xs text-muted">
                    {status === "scheduled_only" && primaryVersion ? (
                      <>
                        Scheduled version {primaryVersion.versionNumber} · takes effect {formatDate(primaryVersion.effectiveStart)}
                        {primaryVersion.contentHash8 ? ` · sha256 · ${primaryVersion.contentHash8}` : ""}
                      </>
                    ) : status === "lapsed" && primaryVersion ? (
                      <>
                        Lapsed version {primaryVersion.versionNumber} · ended {formatDate(primaryVersion.effectiveEnd ?? primaryVersion.effectiveStart)}
                        {primaryVersion.contentHash8 ? ` · sha256 · ${primaryVersion.contentHash8}` : ""}
                      </>
                    ) : primaryVersion ? (
                      t("learnerCard.version", { version: primaryVersion.versionNumber, date: formatDate(primaryVersion.effectiveStart) })
                    ) : null}
                  </div>
                  {sv && status !== "scheduled_only" && (
                    <div className="mt-1 rounded border border-sky-200 bg-sky-50 px-2 py-1 text-xs font-semibold text-sky-900">
                      Scheduled update: Version {sv.versionNumber} · takes effect {formatDate(sv.effectiveStart)} · sha256 · {sv.contentHash8}
                    </div>
                  )}
                  <div className="mt-1 text-xs text-ink-2">{t("learnerCard.summary", { accommodations: l.accommodationCount, measures: l.assignedMeasureCount })}</div>
                  <Link
                    href={`/teacher/implementation/${encodeURIComponent(l.learnerId)}`}
                    className="mt-2 inline-flex min-h-[36px] items-center text-xs font-extrabold text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {t("learnerCard.open")}
                  </Link>
                </li>
              );
            })}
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
