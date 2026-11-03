"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { MeetingSummaryWire } from "@/lib/api/iepCanonical";
import { getCanonicalFamilyOverview, isCanonicalNotEnabled } from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { FamilyAskAgent } from "@/components/iep-canonical/FamilyAskAgent";
import { loadMeetingQuestions, saveMeetingQuestions } from "./drafts";
import { FamilyPageHeader } from "@/components/family-iep/home/FamilyChrome";

/**
 * W5 §6.7 "Meeting preparation" — built ONLY on what the family-authorized
 * wire actually carries.
 *
 * The guardian-visible meeting read is the family overview's `meetings`
 * array: `{id, meetingType, status, agreedTime, purpose}` (iep-svc
 * `read-models.ts` deliberately projects nothing else for families — the
 * full `GET /meetings/:id` detail, participants, agenda, interpreter and
 * excusal routes are all `requireStaffOnLearner`). So the logistics card
 * renders exactly those fields; attendees / location / agenda / interpreter
 * are NOT invented — an honest note says the full invitation comes from the
 * school. The prep checklist and "questions to ask" prompts are authored
 * guidance (allowed), the goal count comes from the real overview read, and
 * "my questions" live on this device only (and say so). Excusal/consent
 * implications are omitted entirely: no real family-visible field carries
 * them.
 */

const UPCOMING_STATUSES = new Set(["proposed", "scheduled", "rescheduled"]);

/** Pick the real "next" meeting: earliest future agreed time among upcoming
 * statuses; else an upcoming meeting whose time is not set yet; else null. */
export function pickNextMeeting(meetings: MeetingSummaryWire[], now: number = Date.now()): MeetingSummaryWire | null {
  const upcoming = meetings.filter((m) => UPCOMING_STATUSES.has(m.status));
  const timed = upcoming
    .filter((m) => m.agreedTime && !Number.isNaN(Date.parse(m.agreedTime)))
    .filter((m) => Date.parse(m.agreedTime as string) >= now)
    .sort((a, b) => Date.parse(a.agreedTime as string) - Date.parse(b.agreedTime as string));
  if (timed.length > 0) return timed[0]!;
  return upcoming.find((m) => !m.agreedTime) ?? null;
}

function humanize(raw: string): string {
  return raw.replace(/_/g, " ");
}

export function MeetingPrep({ learnerId }: { learnerId: string }) {
  const t = useTranslations("familyIep.engage.meeting");
  const tc = useTranslations("familyIep.engage.common");
  const locale = useLocale();
  const overviewResult = useResult(() => getCanonicalFamilyOverview(learnerId), [learnerId]);

  const [questions, setQuestions] = React.useState<string[]>([]);
  const [newQuestion, setNewQuestion] = React.useState("");
  const restoredRef = React.useRef(false);

  React.useEffect(() => {
    setQuestions(loadMeetingQuestions(learnerId));
    restoredRef.current = true;
  }, [learnerId]);

  React.useEffect(() => {
    if (!restoredRef.current) return;
    saveMeetingQuestions(learnerId, questions);
  }, [learnerId, questions]);

  if (overviewResult.status === "loading") {
    return (
      <div className="mx-auto w-full max-w-[1080px] p-4 py-6 [--focus-ring-color:var(--action-bg)]">
        <Loading label={tc("loading")} />
      </div>
    );
  }
  if (overviewResult.status === "error") {
    if (isCanonicalNotEnabled(overviewResult.error)) return <div className="mx-auto w-full max-w-[1080px] p-4 py-6 [--focus-ring-color:var(--action-bg)]"><NotEnabledState /></div>;
    return (
      <div className="mx-auto w-full max-w-[1080px] rounded-md border border-subtle bg-card p-5 [--focus-ring-color:var(--action-bg)]">
        <ErrorState title={tc("errorTitle")} body={tc("errorBody")} onRetry={overviewResult.reload} />
      </div>
    );
  }
  const overview = overviewResult.data;
  if (!overview) return null;

  const next = pickNextMeeting(overview.meetings);

  function formatWhen(iso: string): string {
    try {
      const parsed = Date.parse(iso);
      if (Number.isNaN(parsed)) return iso;
      return new Intl.DateTimeFormat(locale, { dateStyle: "full", timeStyle: "short" }).format(new Date(parsed));
    } catch {
      return iso;
    }
  }

  function statusLabel(status: string): string {
    if (status === "proposed") return t("statusProposed");
    if (status === "scheduled") return t("statusScheduled");
    if (status === "rescheduled") return t("statusRescheduled");
    return humanize(status);
  }

  function addQuestion() {
    const q = newQuestion.trim();
    if (!q) return;
    setQuestions((prev) => [...prev, q]);
    setNewQuestion("");
  }

  const goalCount = overview.goals.length;

  return (
    <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
      <FamilyPageHeader title={t("title")} backHref={`/family/${learnerId}/iep`} backLabel={tc("backToPlan")} />

      <div className="grid gap-6 lg:grid-cols-12">
      <main className="space-y-4 lg:col-span-8">
      {next ? (
        <section aria-label={t("nextLabel")} className="flex flex-col gap-2.5 rounded-card border border-default bg-card p-5">
          <div className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("nextLabel")}</div>
          <dl className="flex flex-col gap-2">
            <div>
              <dt className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("whenLabel")}</dt>
              <dd className="text-base font-extrabold text-ink">
                {next.agreedTime ? formatWhen(next.agreedTime) : t("timeNotSet")}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("typeLabel")}</dt>
              <dd className="text-sm font-bold text-ink">{humanize(next.meetingType)}</dd>
            </div>
            <div>
              <dt className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("statusLabel")}</dt>
              <dd className="text-sm font-bold text-ink">{statusLabel(next.status)}</dd>
            </div>
            {next.purpose && (
              <div>
                <dt className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("purposeLabel")}</dt>
                <dd className="text-sm font-semibold leading-relaxed text-ink-2">{next.purpose}</dd>
              </div>
            )}
          </dl>
          {/* Truthful absence: participants/location/agenda are not on the family wire. */}
          <p className="rounded-input border border-subtle bg-surface px-3 py-2 text-xs font-bold text-ink-2">
            {t("detailsNote")}
          </p>
        </section>
      ) : (
        <div role="status" className="flex flex-col gap-2 rounded-card border border-default bg-card p-5">
          <h2 className="text-base font-extrabold text-ink">{t("noneTitle")}</h2>
          <p className="text-sm font-semibold leading-relaxed text-ink-2">{t("noneBody")}</p>
        </div>
      )}

      <section className="flex flex-col gap-2.5 rounded-card border border-default bg-card p-4">
        <h2 className="text-sm font-extrabold text-ink">{t("prepTitle")}</h2>
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm font-semibold leading-relaxed text-ink-2">
          <li>
            {t("prepReadPlan")}{" "}
              <Link href={`/family/${learnerId}/iep`} className="font-semibold text-ink underline underline-offset-4 hover:text-action">
              {t("openPlan")}
            </Link>
          </li>
          <li>{goalCount > 0 ? t("prepGoals", { count: goalCount }) : t("prepGoalsUnknown")}</li>
          <li>{t("prepQuestions")}</li>
        </ol>
        <p className="text-xs font-semibold text-ink-2">{t("rightsNote")}</p>
      </section>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <section className="flex flex-col gap-2 rounded-card border border-default bg-card p-4">
          <h2 className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("promptsTitle")}</h2>
          <ul className="flex flex-col gap-1.5 text-sm font-bold leading-relaxed text-ink">
            <li>“{t("prompt1")}”</li>
            <li>“{t("prompt2")}”</li>
            <li>“{t("prompt3")}”</li>
          </ul>
        </section>

        <section className="flex flex-col gap-2 rounded-card border border-default bg-card p-4">
          <h2 className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("myQuestionsTitle")}</h2>
          <p className="text-xs font-semibold text-muted">{t("myQuestionsHint")}</p>
          {questions.length > 0 ? (
            <ul className="flex flex-col gap-1.5">
              {questions.map((q, i) => (
                <li key={`${i}-${q}`} className="flex items-start justify-between gap-2 text-sm font-bold text-ink">
                  <span className="leading-relaxed">“{q}”</span>
                  <button
                    type="button"
                    onClick={() => setQuestions((prev) => prev.filter((_, j) => j !== i))}
                    className="min-h-[40px] shrink-0 rounded-pill border border-default bg-card px-3 text-xs font-extrabold text-muted"
                  >
                    {t("removeQuestion")}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs font-semibold text-muted">{t("noQuestionsYet")}</p>
          )}
          <label className="flex flex-col gap-1.5 text-xs font-extrabold text-ink">
            {t("addQuestionLabel")}
            <textarea
              value={newQuestion}
              onChange={(e) => setNewQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  addQuestion();
                }
              }}
              rows={2}
              className="rounded-input border border-default bg-surface p-2.5 text-sm font-semibold text-ink"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={addQuestion}
              className="inline-flex min-h-[44px] items-center justify-center rounded-sm bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              {t("addQuestionAction")}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] rounded-pill border border-default bg-card px-4 text-xs font-extrabold text-ink-2"
            >
              {t("printAction")}
            </button>
          </div>
        </section>
      </div>

      </main>
      <aside className="space-y-4 lg:col-span-4">
      <section className="flex flex-col gap-2 rounded-md border border-subtle bg-card p-4 sm:p-5">
        <h2 className="text-sm font-extrabold text-ink">{tc("askTitle")}</h2>
        <p className="text-xs font-semibold leading-relaxed text-ink-2">{tc("askBody")}</p>
        <FamilyAskAgent learnerId={learnerId} baseVersionId={overview.version?.id ?? null} />
      </section>
      </aside>
      </div>
    </div>
  );
}
