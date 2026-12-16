"use client";

import { useEffect, useMemo, type ReactNode } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { coerceToSupported, type SupportedLocale } from "@aivo/i18n-contract";
import {
  LearnerIdentity,
  Provenance,
  WorkspaceState,
} from "@/components/adult-workspace/patterns/WorkspaceParts";
import { PartialDataState, trackHomeEvent, type HomeTask } from "@/components/home";
import { firstReadError, readAccessIssue } from "@/components/states/ReadAccess";
import type { LearnerDashboard } from "@/lib/api";
import type { AdaptationExplainabilityEvent, ProgressToGradeLevel } from "@/lib/api/adaptive-learning";
import type { UseResultState } from "@/lib/api/useResult";
import type { IEP, Learner, Session } from "@/lib/contracts/types";
import { initialsFrom } from "@aivo/identity-display";
import copy from "./family-home.json";
import style from "./FamilyHome.module.css";

const labels: Record<SupportedLocale, typeof copy.en> = copy;
type Read<T> = UseResultState<T>;
type Props = {
  parentName: string;
  greeting: string;
  learner: Learner;
  dashboard: Read<LearnerDashboard>;
  tasks: HomeTask[];
  tasksLoading: boolean;
  failedTasks: Read<unknown>[];
  plan: Read<IEP>;
  progress: Read<ProgressToGradeLevel | null>;
  sessions: Read<Session[]>;
  insight: Read<AdaptationExplainabilityEvent[]>;
  homeworkCount: number;
  activeSubject?: string;
  reminders: ReactNode;
  usage: ReactNode;
  utility: ReactNode;
};

function validDate(value?: string | null): value is string {
  return !!value && Number.isFinite(Date.parse(value));
}

function FailedRead({ read, message }: { read: Read<unknown>; message: string }) {
  return (
    <PartialDataState
      message={message}
      code={read.error?.code}
      onRetry={read.reload}
      retrying={read.isFetching}
    />
  );
}

// Progress records contain the latest outcome per skill, never weekly
// observations. Keep the source date alongside each subject and never infer
// prompts, demonstrations or individual observers from these totals.
function MasteryTable({ read, id }: { read: Props["progress"]; id: string }) {
  const locale = useLocale();
  const w = labels[coerceToSupported(locale)];
  const subjects = useTranslations("tutors.subjects");
  const t = useTranslations("parent.home.story");
  const th = useTranslations("home.common");
  const number = new Intl.NumberFormat(locale);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  if (read.status === "loading") return <WorkspaceState state="loading" message={th("loadingHome")} />;
  if (read.status !== "success" || read.data?.learnerId !== id || !read.data.subjects)
    return <FailedRead read={read} message={w.progressUnavailable} />;
  const rows = Object.values(read.data.subjects);
  const evidence = rows.filter(({ counts, distinctSkills }) => distinctSkills > counts?.notAssessed);
  if (!evidence.length) return <WorkspaceState state="empty" message={th("stillGatheringEvidence")} />;
  const visible = evidence.filter(
    (row) =>
      validDate(row.lastEvidenceAt) &&
      subjects.has(row.subjectKey) &&
      [row.counts.masteredIndependent, row.counts.masteredWithSupport].every(
        (value) => Number.isSafeInteger(value) && value >= 0,
      ),
  );
  const max = Math.max(
    1,
    ...visible.flatMap(({ counts }) => [counts.masteredIndependent, counts.masteredWithSupport]),
  );
  return (
    <>
      {visible.length > 0 && (
        <table className={style.table}>
          <caption>{w.skills}</caption>
          <thead>
            <tr>
              <th scope="col">{w.subject}</th>
              <th scope="col">{t("onOwn")}</th>
              <th scope="col">{t("withSupport")}</th>
            </tr>
          </thead>
          <tbody>
            {visible.map(({ subjectKey, counts, lastEvidenceAt }) => (
              <tr key={subjectKey}>
                <th scope="row">
                  {subjects(subjectKey)}
                  {validDate(lastEvidenceAt) && (
                    <small>
                      {w.evidence}{" "}
                      <time dateTime={lastEvidenceAt}>{date.format(new Date(lastEvidenceAt))}</time>
                    </small>
                  )}
                </th>
                {[counts.masteredIndependent, counts.masteredWithSupport].map((amount, i) => (
                  <td key={i}>
                    {number.format(amount)}
                    <span className={style.track} aria-hidden="true">
                      <span style={{ inlineSize: (amount / max) * 100 + "%" }} />
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {visible.length !== evidence.length && <FailedRead read={read} message={w.progressUnavailable} />}
    </>
  );
}

export function FamilyHome({
  parentName,
  greeting,
  learner,
  dashboard,
  tasks,
  tasksLoading,
  failedTasks,
  plan,
  progress,
  sessions,
  insight,
  homeworkCount,
  activeSubject,
  reminders,
  usage,
  utility,
}: Props) {
  const locale = useLocale();
  const w = labels[coerceToSupported(locale)];
  const t = useTranslations("parent.home");
  const th = useTranslations("home.common");
  const nav = useTranslations("parent.nav");
  const subjects = useTranslations("tutors.subjects");
  const stamp = new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
  const percent = new Intl.NumberFormat(locale, { style: "percent" });
  const id = encodeURIComponent(learner.id);
  const path = "/parent/learners/" + id;
  const learnerName = [learner.firstName, learner.lastName].filter(Boolean).join(" ");
  const engagement = dashboard.data?.engagement;
  const days = engagement?.week;
  const dates = days
    ?.map((day) => day.date)
    .filter(validDate)
    .sort();
  const iep =
    plan.status === "success" &&
    plan.data?.learnerId === learner.id &&
    !plan.data.degraded &&
    Array.isArray(plan.data.goals) &&
    plan.data.goals.every((goal) => !goal.learnerId || goal.learnerId === learner.id)
      ? plan.data
      : null;
  const summary = insight.status === "success" ? insight.data?.find((row) => row.parentFacingSummary) : null;
  const meetings = useMemo(() => {
    const now = Date.now();
    return (sessions.data ?? [])
      .filter(
        (row) =>
          row.kind === "meeting" &&
          row.learnerId === learner.id &&
          Date.parse(row.endsAt ?? row.startsAt) >= now &&
          validDate(row.startsAt),
      )
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  }, [sessions.data, learner.id]);
  useEffect(() => {
    trackHomeEvent({ event: "home.viewed", role: "parent", platform: "web" });
  }, []);
  const decisions = tasks.filter((row) => row.category === "required" || row.category === "intervention");
  const updates = tasks.filter((row) => row.category !== "required" && row.category !== "intervention");
  const taskRow = (task: HomeTask) => (
    <li key={task.id}>
      <div>
        {task.category === "intervention" && (
          <p className={style.proposal}>
            {w.proposal} · {w.parent} <bdi>{parentName}</bdi>
          </p>
        )}
        {task.statusChip && <small>{task.statusChip}</small>}
        <h3>
          <bdi>{task.title}</bdi>
        </h3>
        {task.context && (
          <p>
            <bdi>{task.context}</bdi>
          </p>
        )}
        {task.dueLabel && <small>{task.dueLabel}</small>}
      </div>
      {task.href && (
        <Link
          aria-label={task.actionLabel + " · " + task.title}
          className={style.action}
          href={task.id.startsWith("finding:") ? "/onboarding/baseline-adaptive?learnerId=" + id : task.href}
        >
          {task.actionLabel}
        </Link>
      )}
    </li>
  );
  return (
    <div className={style.home}>
      <header className={style.header}>
        <h1>{greeting}</h1>
        <LearnerIdentity
          name={learnerName}
          portrait={{ initials: initialsFrom(learnerName), picture: learner.avatarUrl ?? undefined }}
        />
        <Link href={"/onboarding/pin-gate?learnerId=" + id}>
          {t("openLearning", { learner: learner.firstName })}
        </Link>
      </header>
      {reminders}
      <div className={style.columns}>
        <div className={style.stack}>
          <section className={style.card} aria-label={w.decide}>
            <h2>{w.decide}</h2>
            {decisions.length > 0 && <ul>{decisions.map(taskRow)}</ul>}
            {tasksLoading ? (
              <WorkspaceState state="loading" message={th("loadingHome")} />
            ) : (
              !decisions.length && !failedTasks.length && <p>{w.noDecisions}</p>
            )}
            {failedTasks.length > 0 && (
              <PartialDataState
                message={t("inbox.sourcesUnavailable")}
                code={firstReadError(...failedTasks.map((source) => source.error?.code))}
                onRetry={() =>
                  failedTasks.forEach((source) => {
                    if (!readAccessIssue(source.error?.code)) source.reload();
                  })
                }
              />
            )}
            <Link href="/parent/notifications">{nav("notifications")}</Link>
          </section>
          <section className={style.card} aria-label={w.week}>
            <h2>{w.week}</h2>
            {!dashboard.data?.degraded &&
            engagement?.learnerId === learner.id &&
            days &&
            dates &&
            dates.length > 0 &&
            dates.length === days.length ? (
              <>
                <p>
                  {t("story.narrative", {
                    name: learner.firstName,
                    days: days.filter((day) => day.active).length,
                  })}
                </p>
                <Provenance
                  source={w.activity}
                  period={w.updated}
                  asOf={{
                    at: dates[dates.length - 1],
                    label: new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(
                      new Date(dates[dates.length - 1]),
                    ),
                  }}
                />
              </>
            ) : (
              <FailedRead read={dashboard} message={t("today.unavailable")} />
            )}
            <p className={style.note}>{w.support}</p>
            <MasteryTable read={progress} id={learner.id} />
            <Link href={path + "/progress"}>{t("story.seeAll")}</Link>
            {insight.status === "error" ? (
              <FailedRead read={insight} message={t("story.insightUnavailable")} />
            ) : (
              summary && (
                <div>
                  <p className={style.proposal}>{w.summary}</p>
                  <p>
                    <bdi>{summary.parentFacingSummary}</bdi>
                  </p>
                  {validDate(summary.createdAt) && (
                    <time dateTime={summary.createdAt}>{stamp.format(new Date(summary.createdAt))}</time>
                  )}
                  <Link href={path + "/brain"}>{t("story.seeEvidence")}</Link>
                </div>
              )
            )}
          </section>
        </div>
        <div className={style.stack}>
          <section className={style.card} aria-label={w.goals}>
            <h2>{w.goals}</h2>
            {iep ? (
              <>
                {iep.goals.length ? (
                  <ul>
                    {iep.goals.slice(0, 3).map((goal) => (
                      <li key={goal.id}>
                        <bdi>{goal.title}</bdi>
                        <strong>
                          {goal.progressPct == null
                            ? th("notMeasured")
                            : percent.format(goal.progressPct / 100)}
                        </strong>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>{t("livingIep.noGoals")}</p>
                )}
                {validDate(iep.updatedAt) && (
                  <Provenance
                    source={w.plan}
                    period={w.updated}
                    asOf={{ at: iep.updatedAt, label: stamp.format(new Date(iep.updatedAt)) }}
                  />
                )}
                <Link href={path + "/iep"}>{t("viewFullIep")}</Link>
              </>
            ) : (
              <FailedRead read={plan} message={w.planUnavailable} />
            )}
          </section>
          <section className={style.card} aria-label={w.meetings}>
            <h2>{w.meetings}</h2>
            {sessions.status === "loading" ? (
              <WorkspaceState state="loading" message={th("loadingHome")} />
            ) : sessions.status === "error" || !sessions.data ? (
              <FailedRead read={sessions} message={w.unavailableMeetings} />
            ) : meetings.length ? (
              <ul>
                {meetings.slice(0, 3).map((meeting) => (
                  <li key={meeting.id}>
                    <div>
                      <h3>
                        <bdi>{meeting.title}</bdi>
                      </h3>
                      <time dateTime={meeting.startsAt}>{stamp.format(new Date(meeting.startsAt))}</time>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p>{w.noMeetings}</p>
            )}
            <Link href="/parent/sessions">{w.meetingSchedule}</Link>
          </section>
          {(updates.length > 0 || homeworkCount > 0 || activeSubject) && (
            <section className={style.card}>
              <h2>{th("today")}</h2>
              {updates.length > 0 && <ul>{updates.map(taskRow)}</ul>}
              {activeSubject && subjects.has(activeSubject) && (
                <p>{t("today.inLessonNow", { title: subjects(activeSubject) })}</p>
              )}
              {homeworkCount > 0 && (
                <Link href={path + "/homework"}>{t("today.homeworkRow", { count: homeworkCount })}</Link>
              )}
            </section>
          )}
          {usage}
        </div>
      </div>
      {utility}
    </div>
  );
}
