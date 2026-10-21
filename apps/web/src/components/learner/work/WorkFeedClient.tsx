"use client";

/**
 * My work (design handoff D10, board 4b): one predictable list of everything
 * the learner has to do, from their class and from their tutors.
 *
 * This surface replaces three separate answers to the same question. The
 * rules it carries over from the classroom-sync contract, unchanged:
 *
 *  · DUAL STATUS. The source submission chip renders ONLY when the school
 *    actually granted submission read. A null sourceStatus is not an unknown
 *    to paper over: the row offers the "check in {provider}" outlink instead,
 *    which is the only honest way to answer "did it get turned in?" when AIVO
 *    cannot see the answer. The AIVO practice chip is always a separate chip,
 *    never merged into the source one.
 *  · REAL DUE DATES ONLY. Only synced classwork carries a deadline, so only
 *    those rows get a due chip. AIVO homework and quizzes show none, because
 *    none exists. Past due is stated calmly and never in red.
 *  · PROVENANCE ON EVERY ROW. Synced work carries its provider chip, AIVO
 *    work carries the Aivo chip. A learner can always tell where something
 *    came from, and therefore where it has to be turned in.
 *
 * A source that is off or unreachable never blanks the page: the rest of the
 * feed still renders and a plain line says which part is missing.
 */

import * as React from "react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { getLearnerWork, WORK_TABS, type WorkRow, type WorkTab } from "@/lib/api/learner-work";
import { useResult } from "@/lib/api/useResult";
import { useLearnerPresentation } from "@/hooks/useLearnerPresentation";
import { dueCopyKey, dueDescriptor } from "@/components/learner/home/due";
import { PracticeChip, ProviderChip, SourceStatusChip, providerLabel } from "@/components/classroom-sync/bits";
import { Tabs } from "@/components/primitives/Tabs";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { FOCUS_RING } from "@/components/learner/lesson-shell/identity";
import { cn } from "@/lib/cn";
import { CapabilityLinks } from "@/components/learning-experience/CapabilityLinks";
import { DEFAULT_LEARNING_EXPERIENCE_FLAGS, type LearningExperienceFlags } from "@/lib/learning-experience/feature-disabled";

const TAB_LABEL_KEY: Record<WorkTab, string> = {
  today: "tabToday",
  upcoming: "tabUpcoming",
  "needs-a-look": "tabNeedsLook",
  done: "tabDone",
};

export function WorkFeedClient({
  learnerId,
  learningExperienceFlags = DEFAULT_LEARNING_EXPERIENCE_FLAGS,
}: {
  learnerId: string;
  learningExperienceFlags?: LearningExperienceFlags;
}) {
  const t = useTranslations("learner.work");
  const tc = useTranslations("common");
  // The shell already resolved this learner's presentation; inheriting it
  // costs no second read and keeps the density floor (safe_unknown asks for
  // 72px targets) the same here as in the chrome around it.
  const { density } = useLearnerPresentation(learnerId);
  const hitTarget = density.hitTarget;
  const [tab, setTab] = React.useState<WorkTab>("today");
  const feed = useResult(() => getLearnerWork(learnerId, tab), [learnerId, tab]);

  const tabs = WORK_TABS.map((id) => ({ id, label: t(TAB_LABEL_KEY[id] as never) }));
  const rows = feed.status === "success" ? (feed.data?.rows ?? []) : [];
  const sources = feed.status === "success" ? feed.data?.sources : undefined;

  return (
    // <main>: the surface's content landmark, same idiom as home / stages /
    // setup / calm (the client root owns it; the shell renders only chrome).
    <main className="mx-auto max-w-[720px]" data-testid="work-feed-root">
      <h1
        className="font-heading text-[22px] font-bold sm:text-[26px]"
        style={{ color: "var(--learner-warm-ink, #1F1B16)" }}
      >
        {t("title")}
      </h1>
      <p className="mt-1 text-[13.5px] font-semibold" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}>
        {t("subtitle")}
      </p>
      <CapabilityLinks learnerId={learnerId} flags={learningExperienceFlags} />

      <Tabs
        className="mt-4"
        variant="segmented"
        aria-label={t("tabsLabel")}
        items={tabs}
        value={tab}
        onValueChange={(id) => setTab(id as WorkTab)}
      />

      {/* Truthful per-source notes. Never a reason to hide the rest of the
          list, and never shown twice: when the list is empty the same fact is
          already the empty state below. */}
      {sources ? (
        <div aria-live="polite" className="mt-3 flex flex-col gap-1.5">
          {sources.classwork === "not_connected" && rows.length > 0 ? (
            <SourceNote testId="work-classwork-not-connected">{t("notConnectedBody")}</SourceNote>
          ) : null}
          {sources.classwork === "unavailable" ? (
            <SourceNote testId="work-classwork-unavailable">{t("classworkUnavailable")}</SourceNote>
          ) : null}
          {sources.homework === "unavailable" ? (
            <SourceNote testId="work-homework-unavailable">{t("homeworkUnavailable")}</SourceNote>
          ) : null}
          {sources.quizzes === "unavailable" ? (
            <SourceNote testId="work-quizzes-unavailable">{t("quizzesUnavailable")}</SourceNote>
          ) : null}
        </div>
      ) : null}

      <div className="mt-4">
        {feed.status === "loading" ? (
          <Loading label={t("title")} />
        ) : feed.status === "error" ? (
          <ErrorState onRetry={feed.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
        ) : rows.length === 0 ? (
          // An empty list says WHY it is empty when there is a real reason:
          // a school that has not connected its classroom is a fact, not a
          // learner with nothing to do.
          sources?.classwork === "not_connected" ? (
            <EmptyState title={t("notConnectedTitle")} body={t("notConnectedBody")} />
          ) : (
            <EmptyState
              title={tab === "done" ? t("emptyDoneTitle") : t("emptyTitle")}
              body={tab === "done" ? t("emptyDoneBody") : t("emptyBody")}
            />
          )
        ) : (
          <ul aria-label={t("listLabel")} className="flex flex-col gap-2.5" data-testid="work-feed-list">
            {rows.map((row) => (
              <WorkFeedRow key={row.key} row={row} hitTarget={hitTarget} />
            ))}
          </ul>
        )}
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <Link
          href="/learner/homework"
          className={cn("inline-flex items-center rounded-pill bg-white px-5 text-[13.5px] font-extrabold", FOCUS_RING)}
          style={{
            minHeight: Math.max(44, hitTarget),
            border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)",
            color: "#5B4B8A",
          }}
          data-testid="work-add-homework"
        >
          {t("addHomework")}
        </Link>
        <Link
          href="/learner/quizzes"
          className={cn("inline-flex items-center rounded-pill bg-white px-5 text-[13.5px] font-extrabold", FOCUS_RING)}
          style={{
            minHeight: Math.max(44, hitTarget),
            border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)",
            color: "#5B4B8A",
          }}
        >
          {t("openQuizzes")}
        </Link>
      </div>

      {/* Board 4b footer. Real, and never aria-hidden: it is the one line that
          tells the learner AIVO is practice and the class is where work lands. */}
      <p
        className="mt-5 rounded-[14px] px-4 py-3 text-center text-[12.5px] font-bold"
        style={{
          background: "var(--learner-warm-journey-bg, #F6F1EA)",
          border: "1px solid var(--learner-warm-journey-border, #EDE4D8)",
          color: "var(--learner-warm-ink-soft, #6B6459)",
        }}
        data-testid="work-trust-note"
      >
        {t("trustNote")}
      </p>
    </main>
  );
}

function SourceNote({ children, testId }: { children: React.ReactNode; testId: string }) {
  return (
    <p
      data-testid={testId}
      className="rounded-[12px] px-3.5 py-2 text-[12.5px] font-semibold"
      style={{
        background: "var(--state-degraded-bg, #FFFBEB)",
        color: "var(--state-degraded-fg, #92400E)",
        border: "1px solid var(--state-degraded-bg, #FFFBEB)",
      }}
    >
      {children}
    </p>
  );
}

export function WorkFeedRow({ row, hitTarget }: { row: WorkRow; hitTarget: number }) {
  const t = useTranslations("learner.work");
  const tq = useTranslations("learner.quizzes");
  const tt = useTranslations("tutors");
  const tcw = useTranslations("learner.classwork");
  const format = useFormatter();
  const due = dueDescriptor(row.dueAt);

  // Titles are real content. Only AIVO homework has none on the wire, and the
  // chrome names it by its real subject rather than inventing a worksheet name.
  const subjectLabel = (subject: string | null): string | null => {
    if (!subject) return null;
    const key = `subjects.${subject}`;
    return tt.has(key as never) ? tt(key as never) : subject;
  };
  const homeworkSubject = row.source === "aivo_homework" ? subjectLabel(row.context) : null;
  const title =
    row.source === "aivo_homework"
      ? homeworkSubject
        ? t("homeworkTitle", { subject: homeworkSubject })
        : t("homeworkTitleGeneric")
      : (row.title ?? t("untitled"));

  // Second line: the course for synced work, the subject (and question count)
  // for a quiz, and a plain provenance line for tutor homework. Every part is
  // dropped when the server did not send it, rather than filled in with a
  // zero or a dash.
  const context =
    row.source === "classwork"
      ? row.context
      : row.source === "quiz"
        ? [
            subjectLabel(row.context),
            row.questionCount === null ? null : tq("questions", { count: row.questionCount }),
          ]
            .filter(Boolean)
            .join(" · ")
        : t("homeworkContext");

  return (
    <li
      className="flex flex-wrap items-center gap-2 rounded-[16px] bg-white p-3"
      style={{ border: "1px solid var(--learner-warm-card-border, #EFE8DF)" }}
      data-testid={`work-row-${row.source}`}
    >
      <Link
        href={row.href}
        className={cn("flex min-w-0 flex-1 items-center gap-3 rounded-[12px]", FOCUS_RING)}
        style={{ minHeight: Math.max(44, hitTarget) }}
      >
        {row.source === "classwork" ? (
          <ProviderChip provider={row.provider} className="size-8 text-[13px]" />
        ) : (
          <AivoChip label={t("aivoLabel")} short={t("aivoShort")} />
        )}
        <span className="min-w-0 flex-1">
          <span
            className={cn("block truncate text-[14px] font-extrabold", row.removedAtSource && "opacity-70")}
            style={{ color: "var(--learner-warm-ink, #1F1B16)" }}
          >
            {title}
          </span>
          {context || row.removedAtSource ? (
            <span className="block truncate text-[12px] font-semibold" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}>
              {context}
              {row.removedAtSource ? `${context ? " · " : ""}${t("removedAtSource")}` : ""}
            </span>
          ) : null}
        </span>
      </Link>

      <span className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
        {/* A due chip exists only where a real deadline does. Past due stays
            neutral and calm: it is a date, not an alarm. */}
        {due ? (
          <span
            data-testid="work-due-chip"
            className="inline-flex items-center rounded-pill px-2.5 py-1 text-[11px] font-extrabold"
            style={
              due.tone === "past"
                ? { background: "var(--slate-100, #F1F5F9)", color: "var(--slate-600, #475569)" }
                : { background: "var(--state-degraded-bg, #FFFBEB)", color: "var(--state-degraded-fg, #92400E)" }
            }
          >
            {t(dueCopyKey(due.tone) as never, {
              date: format.dateTime(due.at, { month: "short", day: "numeric" }),
            })}
          </span>
        ) : null}

        {/* THE DUAL-STATUS RULE. The source chip is rendered from the wire's
            own status and from nothing else; null means the school did not
            grant submission read, and the row links out instead. */}
        {row.sourceStatus ? <SourceStatusChip status={row.sourceStatus} /> : null}
        {row.practiceStatus ? <PracticeChip status={row.practiceStatus} /> : null}
        {row.practiceStatus ? null : (
          <span
            data-testid="work-progress-chip"
            className="inline-flex items-center rounded-pill px-2.5 py-1 text-[11px] font-extrabold"
            style={
              row.progress === "done"
                ? { background: "var(--learner-floor-bg, #ECFDF5)", color: "var(--learner-floor-fg, #065F46)" }
                : { background: "var(--brand-wash, #F3EEFE)", color: "var(--brand-800, #5B21B6)" }
            }
          >
            {t(`state.${row.progress}` as never)}
          </span>
        )}
      </span>

      {/* No submission scope, no invented chip: the classroom itself is the
          honest place to check, so the row offers a real link to it. The link
          needs a provider to name, and an unnamed provider would render the
          shared label's dash placeholder, so both have to be real. */}
      {!row.sourceStatus && row.source === "classwork" && row.alternateUrl && row.provider ? (
        <a
          href={row.alternateUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={cn("inline-flex shrink-0 items-center rounded-pill bg-white px-3 text-[11.5px] font-extrabold", FOCUS_RING)}
          style={{
            minHeight: Math.max(44, hitTarget),
            border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)",
            color: "var(--learner-warm-ink-soft, #6B6459)",
          }}
          data-testid="work-check-in-source"
        >
          {tcw("checkInSource", { provider: providerLabel(row.provider) })}
        </a>
      ) : null}
    </li>
  );
}

/**
 * The Aivo chip (board 4b): the counterpart of the provider chip for work
 * that started here rather than in a classroom. The letter is decorative;
 * the accessible name is the word, never the glyph alone.
 */
function AivoChip({ label, short }: { label: string; short: string }) {
  return (
    <span
      className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-[13px] font-extrabold"
      style={{
        background: "var(--brand-wash, #F3EEFE)",
        color: "var(--brand-600, #7C3AED)",
        border: "1px solid var(--brand-600, #7C3AED)",
      }}
      data-testid="work-aivo-chip"
    >
      <span aria-hidden>{short}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}
