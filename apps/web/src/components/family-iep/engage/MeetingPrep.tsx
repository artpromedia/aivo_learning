"use client";

import * as React from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { MeetingSummaryWire } from "@/lib/api/iepCanonical";
import { getCanonicalFamilyOverview, isCanonicalNotEnabled } from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { FamilyAskAgent } from "@/components/iep-canonical/FamilyAskAgent";
import { loadMeetingQuestions, saveMeetingQuestions } from "./drafts";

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
      <div className="p-7">
        <Loading label={tc("loading")} />
      </div>
    );
  }
  if (overviewResult.status === "error") {
    if (isCanonicalNotEnabled(overviewResult.error)) return <NotEnabledState />;
    return (
      <div className="p-7">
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
    <div className="mx-auto flex max-w-[720px] flex-col gap-4 p-5">
      <Link href={`/family/${learnerId}/iep`} className="self-start text-[12.5px] font-extrabold text-primary underline">
        ← {tc("backToPlan")}
      </Link>
      <h1 className="font-heading text-xl font-bold text-ink">{t("title")}</h1>

      {next ? (
        <section aria-label={t("nextLabel")} className="flex flex-col gap-2.5 rounded-card border border-default bg-card p-5">
          <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted">{t("nextLabel")}</div>
          <dl className="flex flex-col gap-2">
            <div>
              <dt className="text-[11px] font-extrabold uppercase tracking-wide text-muted">{t("whenLabel")}</dt>
              <dd className="text-[15px] font-extrabold text-ink">
                {next.agreedTime ? formatWhen(next.agreedTime) : t("timeNotSet")}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-extrabold uppercase tracking-wide text-muted">{t("typeLabel")}</dt>
              <dd className="text-[13px] font-bold text-ink">{humanize(next.meetingType)}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-extrabold uppercase tracking-wide text-muted">{t("statusLabel")}</dt>
              <dd className="text-[13px] font-bold text-ink">{statusLabel(next.status)}</dd>
            </div>
            {next.purpose && (
              <div>
                <dt className="text-[11px] font-extrabold uppercase tracking-wide text-muted">{t("purposeLabel")}</dt>
                <dd className="text-[13px] font-semibold leading-relaxed text-ink-2">{next.purpose}</dd>
              </div>
            )}
          </dl>
          {/* Truthful absence: participants/location/agenda are not on the family wire. */}
          <p className="rounded-input border border-subtle bg-surface px-3 py-2 text-[12px] font-bold text-ink-2">
            {t("detailsNote")}
          </p>
        </section>
      ) : (
        <div role="status" className="flex flex-col gap-2 rounded-card border border-default bg-card p-5">
          <h2 className="text-[15px] font-extrabold text-ink">{t("noneTitle")}</h2>
          <p className="text-[13px] font-semibold leading-relaxed text-ink-2">{t("noneBody")}</p>
        </div>
      )}

      <section className="flex flex-col gap-2.5 rounded-card border border-default bg-card p-4">
        <h2 className="text-[13.5px] font-extrabold text-ink">{t("prepTitle")}</h2>
        <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-[13px] font-semibold leading-relaxed text-ink-2">
          <li>
            {t("prepReadPlan")}{" "}
            <Link href={`/family/${learnerId}/iep`} className="font-extrabold text-primary underline">
              {t("openPlan")}
            </Link>
          </li>
          <li>{goalCount > 0 ? t("prepGoals", { count: goalCount }) : t("prepGoalsUnknown")}</li>
          <li>{t("prepQuestions")}</li>
        </ol>
        <p className="text-[12.5px] font-semibold text-ink-2">{t("rightsNote")}</p>
      </section>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <section className="flex flex-col gap-2 rounded-card border border-default bg-card p-4">
          <h2 className="text-[12px] font-extrabold uppercase tracking-wide text-muted">{t("promptsTitle")}</h2>
          <ul className="flex flex-col gap-1.5 text-[13px] font-bold leading-relaxed text-ink">
            <li>“{t("prompt1")}”</li>
            <li>“{t("prompt2")}”</li>
            <li>“{t("prompt3")}”</li>
          </ul>
        </section>

        <section className="flex flex-col gap-2 rounded-card border border-default bg-card p-4">
          <h2 className="text-[12px] font-extrabold uppercase tracking-wide text-muted">{t("myQuestionsTitle")}</h2>
          <p className="text-[11.5px] font-semibold text-muted">{t("myQuestionsHint")}</p>
          {questions.length > 0 ? (
            <ul className="flex flex-col gap-1.5">
              {questions.map((q, i) => (
                <li key={`${i}-${q}`} className="flex items-start justify-between gap-2 text-[13px] font-bold text-ink">
                  <span className="leading-relaxed">“{q}”</span>
                  <button
                    type="button"
                    onClick={() => setQuestions((prev) => prev.filter((_, j) => j !== i))}
                    className="min-h-[40px] shrink-0 rounded-pill border border-default bg-card px-3 text-[11.5px] font-extrabold text-muted"
                  >
                    {t("removeQuestion")}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[12.5px] font-semibold text-muted">{t("noQuestionsYet")}</p>
          )}
          <label className="flex flex-col gap-1.5 text-[12px] font-extrabold text-ink">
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
              className="rounded-input border border-default bg-surface p-2.5 text-[13px] font-semibold text-ink"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={addQuestion}
              className="min-h-[44px] rounded-pill px-4 text-[12.5px] font-extrabold text-white"
              style={{ backgroundColor: "var(--brand-600)" }}
            >
              {t("addQuestionAction")}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] rounded-pill border border-default bg-card px-4 text-[12.5px] font-extrabold text-ink-2"
            >
              {t("printAction")}
            </button>
          </div>
        </section>
      </div>

      <section className="flex flex-col gap-2 rounded-card border border-default bg-card p-4">
        <h2 className="text-[13.5px] font-extrabold text-ink">{tc("askTitle")}</h2>
        <p className="text-[12.5px] font-semibold leading-relaxed text-ink-2">{tc("askBody")}</p>
        <FamilyAskAgent learnerId={learnerId} baseVersionId={overview.version?.id ?? null} />
      </section>
    </div>
  );
}
