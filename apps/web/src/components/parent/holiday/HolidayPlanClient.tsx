"use client";

/**
 * Parent holiday-learning surface (syllabus-sync S4/S5).
 *
 * Server truth end to end: eligibility, previews, drafts, approvals, item
 * marks, and lifecycle transitions all round-trip family-svc — nothing is
 * claimed before the write commits, and a recommendation-service outage
 * keeps the parent's preferences saved with an honest retry (never a faked
 * plan). Parents own the plan: nothing activates without explicit
 * approval, and the learner surface serves ONLY approved plans.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { SUBJECT_IDS, SUBJECT_NAME_KEYS, subjectDisplayName } from "@/lib/subjects/canonical";
import { useErrorText } from "@/lib/errors/useErrorText";
import { useResult } from "@/lib/api/useResult";
import {
  activateHolidayPlan,
  approveHolidayPlan,
  archiveHolidayPlan,
  createHolidayPlanDraft,
  createLearningPeriod,
  declineHolidayPlan,
  getHolidayEligibility,
  getHolidayPlan,
  listHolidayPlans,
  markHolidayPlanItemParent,
  pauseHolidayPlan,
  previewHolidayPlan,
  replanHolidayPlan,
  resumeHolidayPlan,
  updateHolidayPlanDraft,
  type HolidayActivity,
  type HolidayPlan,
  type HolidayPlanDay,
  type HolidayPlanEditRequest,
  type HolidayPlanPreview,
  type HolidayPreferences,
  type HolidaySelectionBasis,
} from "@/lib/api/holiday";
import {
  LEARNING_PERIOD_GOALS,
  LEARNING_PERIOD_TYPES,
} from "@aivo/aivo-intelligence-contracts";
import { Button } from "@/components/primitives/Button";
import { Card } from "@/components/primitives/Card";
import { useToast } from "@/components/primitives/Toast";
import { ConfirmDialog } from "@/components/states/ConfirmDialog";
import { EmptyState } from "@/components/states/EmptyState";
import { DataStateBoundary } from "@/components/curriculum-truth/DataStateBoundary";
import { StatusBadge } from "@/components/curriculum-truth/StatusBadge";
import type { StateCode } from "@/components/curriculum-truth/states";
import { cn } from "@/lib/cn";

const LIVE_STATUSES = new Set(["DRAFT", "APPROVED", "ACTIVE", "PAUSED"]);
const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday"];
const WEEKEND = ["saturday", "sunday"];
const ALL_DAYS = [...WEEKDAYS, ...WEEKEND];
const FOCUS_MODES = ["review", "maintain", "prepare", "balanced"] as const;

/** §F Q2 → recommendation focus (rest_only never reaches the recommender). */
const GOAL_FOCUS: Record<string, (typeof FOCUS_MODES)[number]> = {
  maintain_routine: "maintain",
  review: "review",
  catch_up: "review",
  prepare_next_unit: "prepare",
  prepare_next_grade: "prepare",
  complete_required_work: "balanced",
  balanced: "balanced",
  project_enrichment: "balanced",
  custom: "balanced",
};

/** The period the wizard is planning against (a real break row). */
interface PeriodRef {
  periodType: string;
  breakId: string;
  name: string;
  startDate: string;
  endDate: string;
}

/** Every date (inclusive) of a period as an all-rest zero-activity payload. */
function restDaysFor(startDate: string, endDate: string): HolidayPlanDay[] {
  const days: HolidayPlanDay[] = [];
  let cur = new Date(`${startDate}T12:00:00Z`);
  const end = new Date(`${endDate}T12:00:00Z`);
  while (cur.getTime() <= end.getTime() && days.length < 400) {
    days.push({ date: cur.toISOString().slice(0, 10), kind: "rest", activities: [] } as HolidayPlanDay);
    cur = new Date(cur.getTime() + 86_400_000);
  }
  return days;
}

function selectionBasisLabel(basis: HolidaySelectionBasis | null | undefined): string | null {
  switch (basis) {
    case "teacher_syllabus":
      return "Next unit in the class plan";
    case "skill_graph":
      return "Next in the skill path";
    case "unmastered_review":
      return "A skill from this term to strengthen";
    default:
      return null;
  }
}

function fmtDateInTimezone(isoInstant: string, timeZone: string | null | undefined): string {
  const d = new Date(isoInstant);
  if (Number.isNaN(d.getTime())) return String(isoInstant).slice(0, 10);
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone || "America/Chicago",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

function planStateCode(status: string): StateCode {
  switch (status) {
    case "DRAFT":
      return "HOLIDAY_PLAN_DRAFT";
    case "APPROVED":
      return "HOLIDAY_PLAN_APPROVED";
    case "ACTIVE":
      return "HOLIDAY_PLAN_ACTIVE";
    case "PAUSED":
      return "HOLIDAY_PLAN_PAUSED";
    default:
      return "HOLIDAY_PLAN_ENDED";
  }
}

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(`${String(iso).slice(0, 10)}T12:00:00`);
  return Number.isNaN(d.getTime())
    ? String(iso)
    : d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/* ------------------------------- Wizard --------------------------------- */

function PreferencesForm({
  learnerId,
  breakId,
  initialFocus,
  onPreview,
}: {
  learnerId: string;
  breakId: string;
  /** §F: the chosen period goal preselects the recommendation focus. */
  initialFocus?: (typeof FOCUS_MODES)[number];
  onPreview: (preview: HolidayPlanPreview, prefs: Partial<HolidayPreferences>) => void;
}) {
  const t = useTranslations("parent.holiday");
  const tsn = useTranslations("subjectNames");
  const errorText = useErrorText();
  const { toast } = useToast();
  const [days, setDays] = React.useState<string[]>([...WEEKDAYS]);
  const [minutes, setMinutes] = React.useState(20);
  const [restDays, setRestDays] = React.useState<string[]>([]);
  const [subjects, setSubjects] = React.useState<string[]>(["math", "reading"]);
  const [focus, setFocus] = React.useState<(typeof FOCUS_MODES)[number]>(initialFocus ?? "balanced");
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState<string | null>(null);

  const toggle = (list: string[], v: string, set: (next: string[]) => void) =>
    set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const prefs: Partial<HolidayPreferences> = {
    availableDays: days,
    maxMinutesPerDay: minutes,
    restDays,
    emphasizeSubjects: subjects,
    excludeSubjects: SUBJECT_IDS.filter((s) => !subjects.includes(s)),
    focus,
  };

  const preview = async () => {
    setBusy(true);
    setFailed(null);
    const r = await previewHolidayPlan(learnerId, { breakId, preferences: prefs });
    setBusy(false);
    if (r.status === "success" && r.data) {
      onPreview(r.data, prefs);
      return;
    }
    // Preferences are saved server-side even on failure — honest retry copy.
    setFailed(errorText(r.error, t("previewFailedBody")));
    toast(errorText(r.error, t("previewFailedBody")), { tone: "error" });
  };

  const chip = (active: boolean) =>
    cn(
      "min-h-[44px] rounded-pill border px-4 py-2 text-sm font-extrabold transition-colors",
      active ? "border-action bg-surface text-action" : "border-default bg-card text-muted-strong hover:bg-surface",
    );

  return (
    <Card className="mt-4 p-5">
      <h2 className="font-heading text-lg font-bold text-ink">{t("wizard.timeHeading")}</h2>
      <p className="mt-1  font-semibold text-muted">{t("wizard.timeSub")}</p>

      <p className="mt-4 text-xs font-extrabold uppercase tracking-wide text-muted">{t("wizard.daysLabel")}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className={chip(WEEKDAYS.every((d) => days.includes(d)))} aria-pressed={WEEKDAYS.every((d) => days.includes(d))} onClick={() => setDays(WEEKDAYS.every((d) => days.includes(d)) ? days.filter((d) => !WEEKDAYS.includes(d)) : [...new Set([...days, ...WEEKDAYS])])}>
          {t("wizard.weekdays")}
        </button>
        <button type="button" className={chip(WEEKEND.every((d) => days.includes(d)))} aria-pressed={WEEKEND.every((d) => days.includes(d))} onClick={() => setDays(WEEKEND.every((d) => days.includes(d)) ? days.filter((d) => !WEEKEND.includes(d)) : [...new Set([...days, ...WEEKEND])])}>
          {t("wizard.weekends")}
        </button>
      </div>

      <p className="mt-4  font-extrabold uppercase tracking-wide text-muted">{t("wizard.minutesLabel")}</p>
      <div className="mt-2 flex items-center gap-3">
        <Button variant="ghost" size="sm" aria-label={t("wizard.lessMinutes")} onClick={() => setMinutes((m) => Math.max(5, m - 5))}>−</Button>
        <span className="min-w-[84px] text-center font-heading  font-bold text-ink">{t("wizard.minutesValue", { minutes })}</span>
        <Button variant="ghost" size="sm" aria-label={t("wizard.moreMinutes")} onClick={() => setMinutes((m) => Math.min(90, m + 5))}>+</Button>
      </div>
      <p className="mt-1  font-semibold text-muted">{t("wizard.minutesNote")}</p>
      <p className="mt-3  font-extrabold uppercase tracking-wide text-muted">{t("wizard.shortSessionLabel")}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {[5, 10, 15].map((value) => (
          <button
            key={value}
            type="button"
            className={chip(minutes === value)}
            aria-pressed={minutes === value}
            onClick={() => setMinutes(value)}
          >
            {t("wizard.minutesValue", { minutes: value })}
          </button>
        ))}
      </div>
      <p className="mt-4  font-extrabold uppercase tracking-wide text-muted">{t("wizard.restDaysLabel")}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          className={chip(WEEKDAYS.every((day) => restDays.includes(day)))}
          aria-pressed={WEEKDAYS.every((day) => restDays.includes(day))}
          onClick={() => setRestDays(WEEKDAYS.every((day) => restDays.includes(day))
            ? restDays.filter((day) => !WEEKDAYS.includes(day))
            : [...new Set([...restDays, ...WEEKDAYS])])}
        >
          {t("wizard.restWeekdays")}
        </button>
        <button
          type="button"
          className={chip(WEEKEND.every((day) => restDays.includes(day)))}
          aria-pressed={WEEKEND.every((day) => restDays.includes(day))}
          onClick={() => setRestDays(WEEKEND.every((day) => restDays.includes(day))
            ? restDays.filter((day) => !WEEKEND.includes(day))
            : [...new Set([...restDays, ...WEEKEND])])}
        >
          {t("wizard.restWeekends")}
        </button>
        <button
          type="button"
          className={chip(ALL_DAYS.every((day) => restDays.includes(day)))}
          aria-pressed={ALL_DAYS.every((day) => restDays.includes(day))}
          onClick={() => setRestDays(ALL_DAYS.every((day) => restDays.includes(day)) ? [] : ALL_DAYS)}
        >
          {t("wizard.restEveryDay")}
        </button>
      </div>

      <p className="mt-4  font-extrabold uppercase tracking-wide text-muted">{t("wizard.subjectsLabel")}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {SUBJECT_IDS.map((s) => (
          <button key={s} type="button" className={chip(subjects.includes(s))} aria-pressed={subjects.includes(s)} onClick={() => toggle(subjects, s, setSubjects)}>
            {tsn(SUBJECT_NAME_KEYS[s])}
          </button>
        ))}
      </div>
      <p className="mt-1  font-semibold text-muted">{t("wizard.subjectsNote")}</p>

      <p className="mt-4  font-extrabold uppercase tracking-wide text-muted">{t("wizard.focusLabel")}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {FOCUS_MODES.map((f) => (
          <button key={f} type="button" className={chip(focus === f)} aria-pressed={focus === f} onClick={() => setFocus(f)}>
            {t(`focus.${f}`)}
          </button>
        ))}
      </div>

      {failed && (
        <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3  font-semibold text-red-800">
          <p className="font-extrabold">{t("previewFailedTitle")}</p>
          <p className="mt-0.5">{failed}</p>
        </div>
      )}
      <div className="mt-5">
        <Button onClick={preview} disabled={busy || days.length === 0 || subjects.length === 0}>
          {busy ? t("wizard.previewing") : t("wizard.seePlan")}
        </Button>
      </div>
    </Card>
  );
}

function PreviewView({
  learnerId,
  breakId,
  periodType,
  goal,
  preview,
  prefs,
  onCreated,
}: {
  learnerId: string;
  breakId: string;
  /** §F closed-vocabulary provenance tags carried onto the draft. */
  periodType?: string;
  goal?: string;
  preview: HolidayPlanPreview;
  prefs: Partial<HolidayPreferences>;
  onCreated: (plan: HolidayPlan) => void;
}) {
  const t = useTranslations("parent.holiday");
  const errorText = useErrorText();
  const { toast } = useToast();
  const [busy, setBusy] = React.useState(false);

  const create = async () => {
    setBusy(true);
    const r = await createHolidayPlanDraft(learnerId, {
      breakId,
      preferences: prefs,
      days: preview.days.map((d) => ({
        date: d.date,
        kind: d.kind,
        activities: d.activities.map((a) => ({
          subject: a.subject,
          activityType: a.activityType,
          ...(a.objectiveId ? { objectiveId: a.objectiveId } : {}),
          minutes: a.minutes,
          optional: a.optional,
        })),
      })),
      provenance: {
        ...preview.provenance,
        ...(periodType ? { periodType } : {}),
        ...(goal ? { periodGoal: goal } : {}),
      },
      workloadWarning: preview.workloadWarning,
      generationPolicyVersion: preview.generationPolicyVersion,
    });
    setBusy(false);
    if (r.status === "success" && r.data) {
      toast(t("draftSavedToast"), { tone: "success" });
      onCreated(r.data);
    } else {
      toast(errorText(r.error, t("draftFailedToast")), { tone: "error" });
    }
  };

  return (
    <Card className="mt-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading  font-bold text-ink">{t("preview.heading", { breakName: preview.breakRef.name })}</h2>
        <p className="text-sm font-bold text-muted">
          {t("preview.totals", {
            minutes: preview.totals.plannedMinutes,
            activeDays: preview.totals.activeDays,
            restDays: preview.totals.restDays,
          })}
        </p>
      </div>
      {preview.workloadWarning && (
        <div className="mt-3  border border-amber-200 bg-amber-50 px-3.5 py-3  font-semibold text-amber-800">
          {t("preview.workloadWarning")}
        </div>
      )}
      <DayList days={preview.days} />
      {preview.provenance.recommendationInputs.length > 0 && (
        <div className="mt-4  border border-default bg-surface px-3.5 py-3">
          <p className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("preview.builtFrom")}</p>
          <ul className="mt-1 list-inside list-disc  font-semibold text-muted-strong">
            {preview.provenance.recommendationInputs.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-5 flex gap-2.5">
        <Button onClick={create} disabled={busy}>
          {busy ? t("preview.saving") : t("preview.looksGood")}
        </Button>
      </div>
    </Card>
  );
}

/* ------------------------------ Day rendering ---------------------------- */

function DayList({ days, renderActions }: { days: HolidayPlanDay[]; renderActions?: (a: HolidayActivity, dayDate: string) => React.ReactNode }) {
  const t = useTranslations("parent.holiday");
  const tsn = useTranslations("subjectNames");
  return (
    <ol className="mt-4 flex flex-col gap-2.5">
      {days.map((d) => (
        <li key={d.date} className="rounded-lg border border-default bg-card px-3.5 py-2.5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-extrabold text-ink">{fmtDate(d.date)}</p>
            <p className="text-xs font-bold text-muted">
              {d.kind === "rest" ? t("day.rest") : d.kind === "offline" ? t("day.offline") : t("day.minutes", { minutes: d.activities.reduce((s, a) => s + a.minutes, 0) })}
            </p>
          </div>
          {d.activities.length > 0 && (
            <ul className="mt-1.5 flex flex-col gap-2">
              {d.activities.map((a) => {
                const basisChip = selectionBasisLabel(a.selectionBasis);
                return (
                  <li key={a.id} className="flex flex-col gap-1 font-semibold text-muted-strong">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="font-extrabold text-ink">{a.objectiveText || subjectDisplayName(a.subject, tsn)}</span>
                      <span>{t("day.activityMeta", { subject: a.subject, type: a.activityType, minutes: a.minutes })}</span>
                      {basisChip && (
                        <span className="rounded-pill border border-default bg-surface px-2 py-0.5 text-xs font-extrabold text-ink-2">
                          {basisChip}
                        </span>
                      )}
                      {a.optional && <span className="rounded-pill bg-surface px-2 py-0.5 font-extrabold text-muted-strong">{t("day.optional")}</span>}
                      {a.status !== "planned" && <span className="rounded-pill bg-emerald-50 px-2 py-0.5 font-extrabold text-emerald-700">{t(`itemStatus.${a.status}`)}</span>}
                      {renderActions?.(a, d.date)}
                    </div>
                    {a.whySelected ? (
                      <p className="text-xs font-semibold text-muted">{a.whySelected}</p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
          {d.activities.length === 0 && <p className="mt-1  font-semibold text-muted">{t("day.nothingPlanned")}</p>}
        </li>
      ))}
    </ol>
  );
}

/* ------------------------------- Plan view ------------------------------- */

function buildEditDaysPayload(
  days: HolidayPlanDay[],
  mutate: (dayDate: string, activity: HolidayActivity) => { minutes?: number; optional?: boolean } | null,
): HolidayPlanEditRequest["days"] {
  return days.map((d) => {
    if (d.kind !== "activity") {
      return { date: d.date, kind: d.kind, activities: [] };
    }
    const kept: Array<{ id: string; minutes?: number; optional?: boolean }> = [];
    for (const a of d.activities) {
      const next = mutate(d.date, a);
      if (next === null) continue;
      kept.push({
        id: a.id,
        minutes: next.minutes ?? a.minutes,
        optional: next.optional ?? a.optional,
      });
    }
    return {
      date: d.date,
      kind: kept.length === 0 ? "rest" : "activity",
      activities: kept,
    };
  });
}

function PlanView({ learnerId, planId, onChanged }: { learnerId: string; planId: string; onChanged: () => void }) {
  const t = useTranslations("parent.holiday");
  const errorText = useErrorText();
  const { toast } = useToast();
  const plan = useResult(() => getHolidayPlan(learnerId, planId), [learnerId, planId]);
  const [confirm, setConfirm] = React.useState<"end" | "replan" | "decline" | null>(null);
  const [busy, setBusy] = React.useState(false);

  const run = async (
    fn: () => Promise<{ status: string; error?: { message: string } }>,
    toastMessage: string,
    useTranslationKey = true,
  ) => {
    setBusy(true);
    const r = await fn();
    setBusy(false);
    if (r.status === "success") {
      toast(useTranslationKey ? t(toastMessage) : toastMessage, { tone: "success" });
      plan.reload();
      onChanged();
    } else {
      toast(errorText(r.error, t("actionFailedToast")), { tone: "error" });
    }
  };

  return (
    <DataStateBoundary result={plan} onRetry={plan.reload} loadingLabel={t("loading")}>
      {(p) => {
        const readOnly = !!p.readOnly;
        const today = todayIso();
        const todayDay = p.days.find((d) => d.date === today) ?? null;
        const autoStarted =
          p.lifecycle?.activation?.basis === "automatic" ? p.lifecycle.activation : null;

        const mark = (a: HolidayActivity, action: "complete" | "skip") =>
          run(
            () =>
              markHolidayPlanItemParent(learnerId, p.id, a.id, {
                action,
                idempotencyKey: `parent-${action}|${a.id}|${today}`,
              }),
            action === "complete" ? "markedDoneToast" : "markedSkippedToast",
          );

        const editDraft = (
          mutate: (dayDate: string, activity: HolidayActivity) => { minutes?: number; optional?: boolean } | null,
        ) =>
          run(
            () =>
              updateHolidayPlanDraft(learnerId, p.id, {
                expectedVersion: p.version,
                days: buildEditDaysPayload(p.days, mutate),
              }),
            "draftSavedToast",
          );

        return (
          <div className="mt-4">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <h2 className="font-heading text-xl font-bold text-ink">
                  {t("plan.heading", { breakName: p.breakRef.name })}
                </h2>
                <StatusBadge state={planStateCode(p.status)} />
              </div>
              <p className="text-sm font-bold text-muted">
                {t("plan.range", { start: fmtDate(p.breakRef.startDate), end: fmtDate(p.breakRef.endDate), version: p.version })}
              </p>
            </div>

            {autoStarted && (
              <div className="mt-3 rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-3 text-sm font-semibold text-sky-900">
                Started automatically on {fmtDateInTimezone(autoStarted.at, p.breakRef.timezone)}; ends {p.breakRef.endDate}
              </div>
            )}

            {p.proposed && p.status === "DRAFT" && (
              <div className="mt-3 rounded-lg border border-default bg-surface px-3.5 py-3 text-sm font-semibold text-muted-strong">
                {p.proposal?.holidayLearning === "automatic"
                  ? "Proposed for this break — starts automatically on the break's first day unless declined."
                  : "Proposed for this break — waiting for your approval."}
              </div>
            )}

            {p.status === "PAUSED" && (
              <div className="mt-3  border border-amber-200 bg-amber-50 px-3.5 py-3  font-semibold text-amber-800">
                <p className="font-extrabold">{t("plan.pausedTitle")}</p>
                <p className="mt-0.5">{t("plan.pausedBody")}</p>
              </div>
            )}
            {p.workloadWarning && (
              <div className="mt-3  border border-amber-200 bg-amber-50 px-3.5 py-3  font-semibold text-amber-800">
                {t("preview.workloadWarning")}
              </div>
            )}

            {p.status === "ACTIVE" && todayDay && (
              <Card className="mt-4 p-4">
                <p className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("plan.todayHeading")}</p>
                {todayDay.activities.length === 0 ? (
                  <p className="mt-1  font-semibold text-muted-strong">
                    {todayDay.kind === "offline" ? t("day.offline") : t("plan.todayRest")}
                  </p>
                ) : (
                  <ul className="mt-2 flex flex-col gap-2">
                    {todayDay.activities.map((a) => (
                      <li key={a.id} className="flex flex-wrap items-center justify-between gap-2  border border-default bg-surface px-3 py-2.5">
                        <div>
                          <p className="text-sm font-extrabold text-ink">{a.objectiveText || a.subject}</p>
                          <p className="text-xs font-semibold text-muted">
                            {t("day.activityMeta", { subject: a.subject, type: a.activityType, minutes: a.minutes })}
                            {a.status !== "planned" ? ` · ${t(`itemStatus.${a.status}`)}` : ""}
                          </p>
                        </div>
                        {!readOnly && a.status === "planned" && (
                          <div className="flex gap-2">
                            <Button size="sm" variant="secondary" disabled={busy} onClick={() => mark(a, "complete")}>
                              {t("plan.markDone")}
                            </Button>
                            <Button size="sm" variant="ghost" disabled={busy} onClick={() => mark(a, "skip")}>
                              {t("plan.skip")}
                            </Button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-2.5  font-semibold text-muted">{t("plan.learnerNote")}</p>
              </Card>
            )}

            <h3 className="mt-5 font-heading text-base font-bold text-ink">{t("plan.wholeBreak")}</h3>
            <DayList
              days={p.days}
              renderActions={
                !readOnly && p.status === "DRAFT"
                  ? (a) => (
                      <div className="ml-auto flex flex-wrap items-center gap-1.5 text-xs">
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy || a.minutes <= 5}
                          onClick={() =>
                            void editDraft((_d, item) =>
                              item.id === a.id ? { minutes: Math.max(5, item.minutes - 5), optional: item.optional } : { minutes: item.minutes, optional: item.optional },
                            )
                          }
                        >
                          −5m
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() =>
                            void editDraft((_d, item) =>
                              item.id === a.id ? { minutes: item.minutes, optional: !item.optional } : { minutes: item.minutes, optional: item.optional },
                            )
                          }
                        >
                          {a.optional ? "Make core" : "Make optional"}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() =>
                            void editDraft((_d, item) =>
                              item.id === a.id ? null : { minutes: item.minutes, optional: item.optional },
                            )
                          }
                        >
                          Remove
                        </Button>
                      </div>
                    )
                  : undefined
              }
            />

            {p.provenance.recommendationInputs.length > 0 && (
              <div className="mt-4  border border-default bg-surface px-3.5 py-3">
                <p className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("preview.builtFrom")}</p>
                <ul className="mt-1 list-inside list-disc  font-semibold text-muted-strong">
                  {p.provenance.recommendationInputs.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            )}

            {!readOnly && (
              <div className="mt-5 flex flex-wrap gap-2.5">
                {p.status === "DRAFT" && (
                  <>
                    <Button disabled={busy} onClick={() => run(() => approveHolidayPlan(learnerId, p.id, { expectedVersion: p.version }), "approvedToast")}>
                      {t("plan.approve")}
                    </Button>
                    {p.proposed ? (
                      <Button variant="ghost" disabled={busy} onClick={() => setConfirm("decline")}>
                        Decline plan
                      </Button>
                    ) : (
                      <Button variant="ghost" disabled={busy} onClick={() => setConfirm("end")}>
                        {t("plan.end")}
                      </Button>
                    )}
                  </>
                )}
                {p.status === "APPROVED" && (
                  <Button disabled={busy} onClick={() => run(() => activateHolidayPlan(learnerId, p.id), "activatedToast")}>
                    {t("plan.activate")}
                  </Button>
                )}
                {p.status === "ACTIVE" && (
                  <Button variant="secondary" disabled={busy} onClick={() => run(() => pauseHolidayPlan(learnerId, p.id, { expectedVersion: p.version }), "pausedToast")}>
                    {t("plan.pause")}
                  </Button>
                )}
                {p.status === "PAUSED" && (
                  <Button disabled={busy} onClick={() => run(() => resumeHolidayPlan(learnerId, p.id, { expectedVersion: p.version }), "resumedToast")}>
                    {t("plan.resume")}
                  </Button>
                )}
                {(p.status === "ACTIVE" || p.status === "PAUSED") && (
                  <>
                    <Button variant="ghost" disabled={busy} onClick={() => setConfirm("replan")}>
                      {t("plan.replan")}
                    </Button>
                    <Button variant="ghost" disabled={busy} onClick={() => setConfirm("end")}>
                      {t("plan.end")}
                    </Button>
                  </>
                )}
              </div>
            )}

            <ConfirmDialog
              open={confirm === "decline"}
              onClose={() => setConfirm(null)}
              onConfirm={() => {
                setConfirm(null);
                void run(() => declineHolidayPlan(learnerId, p.id), "Holiday plan declined.", false);
              }}
              title="Decline this holiday plan?"
              body="AIVO won't start this break plan or propose another one for the same break."
              confirmLabel="Decline plan"
              cancelLabel={t("plan.endCancel")}
              tone="danger"
            />
            <ConfirmDialog
              open={confirm === "end"}
              onClose={() => setConfirm(null)}
              onConfirm={() => {
                setConfirm(null);
                void run(() => archiveHolidayPlan(learnerId, p.id), "endedToast");
              }}
              title={t("plan.endConfirmTitle")}
              body={t("plan.endConfirmBody")}
              confirmLabel={t("plan.endConfirm")}
              cancelLabel={t("plan.endCancel")}
              tone="danger"
            />
            <ConfirmDialog
              open={confirm === "replan"}
              onClose={() => setConfirm(null)}
              onConfirm={() => {
                setConfirm(null);
                void run(() => replanHolidayPlan(learnerId, p.id, { reason: "parent_requested" }), "replannedToast");
              }}
              title={t("plan.replanConfirmTitle")}
              body={t("plan.replanConfirmBody")}
              confirmLabel={t("plan.replanConfirm")}
              cancelLabel={t("plan.endCancel")}
              tone="primary"
            />
          </div>
        );
      }}
    </DataStateBoundary>
  );
}

/* ------------------------------ Ended summary ---------------------------- */

function EndedSummary({ learnerId, planId }: { learnerId: string; planId: string }) {
  const t = useTranslations("parent.holiday");
  const plan = useResult(() => getHolidayPlan(learnerId, planId), [learnerId, planId]);
  return (
    <DataStateBoundary result={plan} onRetry={plan.reload} loadingLabel={t("loading")}>
      {(p) => {
        const all = p.days.flatMap((d) => d.activities);
        const done = all.filter((a) => a.status === "completed");
        const skipped = all.filter((a) => a.status === "skipped").length;
        const minutes = done.reduce((s, a) => s + a.minutes, 0);
        return (
          <Card className="mt-4 p-5">
            <div className="flex items-center gap-2.5">
              <h2 className="font-heading  font-bold text-ink">{t("summary.heading", { breakName: p.breakRef.name })}</h2>
              <StatusBadge state="HOLIDAY_PLAN_ENDED" />
            </div>
            <dl className="mt-3 grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-default bg-surface px-3.5 py-3">
                <dt className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("summary.activities")}</dt>
                <dd className="mt-0.5 font-heading  font-bold text-ink">{t("summary.activitiesValue", { done: done.length, total: all.length })}</dd>
                <dd className="text-xs font-semibold text-muted">{t("summary.skippedNote", { skipped })}</dd>
              </div>
              <div className="rounded-lg border border-default bg-surface px-3.5 py-3">
                <dt className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("summary.time")}</dt>
                <dd className="mt-0.5 font-heading  font-bold text-ink">{t("summary.timeValue", { minutes })}</dd>
              </div>
              <div className="rounded-lg border border-default bg-surface px-3.5 py-3">
                <dt className="text-xs font-extrabold uppercase tracking-wide text-muted">{t("summary.backToClass")}</dt>
                <dd className="mt-0.5 font-heading  font-bold text-ink">{fmtDate(p.breakRef.endDate)}</dd>
              </div>
            </dl>
            {/* "Stronger", never "mastered" — mastery is confirmed in class. */}
            <p className="mt-3  font-semibold text-muted">{t("summary.strongerNote")}</p>
          </Card>
        );
      }}
    </DataStateBoundary>
  );
}

/* -------------------- §F Q1: What are you planning? ----------------------- */

/**
 * The planner generalizes beyond school breaks (education-contexts §F):
 * Q1 offers every period type — the school break (when one is upcoming)
 * plus family-defined periods, which become REAL break rows on the
 * learner's own calendar via the learning-periods write.
 */
export function PeriodTypeStep({
  learnerId,
  upcomingBreak,
  onChosen,
  onCancel,
}: {
  learnerId: string;
  upcomingBreak: { breakId?: string | null; name: string; startDate: string; endDate: string } | null;
  onChosen: (period: PeriodRef) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("parent.holiday");
  const errorText = useErrorText();
  const { toast } = useToast();
  const [periodType, setPeriodType] = React.useState<string>(
    upcomingBreak ? "school_break" : "family_break",
  );
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");
  const [periodName, setPeriodName] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const family = periodType !== "school_break";
  const datesValid = /^\d{4}-\d{2}-\d{2}$/.test(startDate) && /^\d{4}-\d{2}-\d{2}$/.test(endDate) && startDate <= endDate;

  const next = async () => {
    if (!family) {
      if (!upcomingBreak?.breakId) return;
      onChosen({
        periodType: "school_break",
        breakId: upcomingBreak.breakId,
        name: upcomingBreak.name,
        startDate: upcomingBreak.startDate,
        endDate: upcomingBreak.endDate,
      });
      return;
    }
    if (!datesValid || busy) return;
    setBusy(true);
    const r = await createLearningPeriod(learnerId, {
      periodType,
      ...(periodName.trim() ? { name: periodName.trim() } : {}),
      startDate,
      endDate,
    });
    setBusy(false);
    if (r.status === "success" && r.data) {
      onChosen({
        periodType,
        breakId: r.data.breakId,
        name: r.data.name ?? t(`period.types.${periodType}`),
        startDate: r.data.startDate,
        endDate: r.data.endDate,
      });
    } else {
      toast(errorText(r.error, t("period.createFailed")), { tone: "error" });
    }
  };

  const chip = (active: boolean, disabled = false) =>
    cn(
      "min-h-[44px] rounded-pill border px-4 py-2 text-left text-sm font-extrabold transition-colors",
      disabled
        ? "cursor-not-allowed border-default bg-surface text-muted-faint"
        : active
          ? "border-action bg-surface text-action"
          : "border-default bg-card text-muted-strong hover:bg-surface",
    );

  return (
    <Card className="mt-4 p-5">
      <h2 className="font-heading text-lg font-bold text-ink">{t("period.heading")}</h2>
      <p className="mt-1 text-sm font-semibold text-muted">{t("period.helper")}</p>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={t("period.heading")}>
        {LEARNING_PERIOD_TYPES.map((pt) => {
          const disabled = pt === "school_break" && !upcomingBreak;
          return (
            <button
              key={pt}
              type="button"
              disabled={disabled}
              aria-pressed={periodType === pt}
              onClick={() => setPeriodType(pt)}
              className={chip(periodType === pt, disabled)}
            >
              {t(`period.types.${pt}`)}
              {pt === "school_break" && upcomingBreak ? (
                <span className="ml-1.5 font-semibold text-muted">
                  {upcomingBreak.name} · {fmtDate(upcomingBreak.startDate)}–{fmtDate(upcomingBreak.endDate)}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      {!upcomingBreak && (
        <p className="mt-2 text-xs font-semibold text-muted">{t("period.noSchoolBreak")}</p>
      )}

      {family && (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs font-extrabold uppercase tracking-wide text-muted">
            {t("period.startLabel")}
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-default bg-card px-3 text-sm font-bold normal-case text-ink"
            />
          </label>
          <label className="text-xs font-extrabold uppercase tracking-wide text-muted">
            {t("period.endLabel")}
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-default bg-card px-3 text-sm font-bold normal-case text-ink"
            />
          </label>
          <label className="sm:col-span-2 text-xs font-extrabold uppercase tracking-wide text-muted">
            {t("period.nameLabel")}
            <input
              value={periodName}
              onChange={(e) => setPeriodName(e.target.value)}
              maxLength={120}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-default bg-card px-3 text-sm font-bold normal-case text-ink"
            />
          </label>
        </div>
      )}

      <div className="mt-5 flex gap-2.5">
        <Button onClick={next} disabled={busy || (family ? !datesValid : !upcomingBreak?.breakId)}>
          {busy ? t("period.creating") : t("period.continue")}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          {t("period.cancel")}
        </Button>
      </div>
    </Card>
  );
}

/* ---------------- §F Q2: What should this period accomplish? -------------- */

export function GoalStep({
  learnerId,
  period,
  onGoal,
  onRestCreated,
  onCancel,
}: {
  learnerId: string;
  period: PeriodRef;
  onGoal: (goal: string) => void;
  onRestCreated: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations("parent.holiday");
  const errorText = useErrorText();
  const { toast } = useToast();
  const [goal, setGoal] = React.useState<string>("balanced");
  const [busy, setBusy] = React.useState(false);

  // rest_only: a protected rest period is a FIRST-CLASS outcome — a plan
  // with zero activities, created directly (no recommendation needed).
  const createRestPlan = async () => {
    if (busy) return;
    setBusy(true);
    const r = await createHolidayPlanDraft(learnerId, {
      breakId: period.breakId,
      preferences: {},
      days: restDaysFor(period.startDate, period.endDate),
      provenance: {
        recommendationInputs: [],
        generatedAt: null,
        periodType: period.periodType,
        periodGoal: "rest_only",
      },
    });
    setBusy(false);
    if (r.status === "success" && r.data) {
      toast(t("draftSavedToast"), { tone: "success" });
      onRestCreated();
    } else {
      toast(errorText(r.error, t("draftFailedToast")), { tone: "error" });
    }
  };

  const chip = (active: boolean) =>
    cn(
      "min-h-[44px] rounded-pill border px-4 py-2 text-sm font-extrabold transition-colors",
      active ? "border-action bg-surface text-action" : "border-default bg-card text-muted-strong hover:bg-surface",
    );

  return (
    <Card className="mt-4 p-5">
      <h2 className="font-heading text-lg font-bold text-ink">{t("period.goalHeading")}</h2>
      <p className="mt-1 text-sm font-semibold text-muted">
        {period.name} · {fmtDate(period.startDate)}–{fmtDate(period.endDate)}
      </p>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={t("period.goalHeading")}>
        {LEARNING_PERIOD_GOALS.map((g) => (
          <button key={g} type="button" aria-pressed={goal === g} onClick={() => setGoal(g)} className={chip(goal === g)}>
            {t(`period.goals.${g}`)}
          </button>
        ))}
      </div>
      {goal === "rest_only" && (
        <p className="mt-3 rounded-lg border border-teal-200 bg-teal-50 px-3.5 py-3 text-sm font-semibold text-teal-800">
          {t("period.restNote")}
        </p>
      )}
      <div className="mt-5 flex gap-2.5">
        {goal === "rest_only" ? (
          <Button onClick={createRestPlan} disabled={busy}>
            {busy ? t("period.creating") : t("period.restCreate")}
          </Button>
        ) : (
          <Button onClick={() => onGoal(goal)}>{t("period.continue")}</Button>
        )}
        <Button variant="ghost" onClick={onCancel}>
          {t("period.cancel")}
        </Button>
      </div>
    </Card>
  );
}

/* --------------------------------- Root ---------------------------------- */

export function HolidayPlanClient({
  learnerId,
  assistantEnabled = false,
}: {
  learnerId: string;
  /** Server-resolved planningAssistant && holidayLearningAssistant — off,
   *  the entry point is absent and the hub is unchanged. */
  assistantEnabled?: boolean;
}) {
  const t = useTranslations("parent.holiday");
  const eligibility = useResult(() => getHolidayEligibility(learnerId), [learnerId]);
  const plans = useResult(() => listHolidayPlans(learnerId), [learnerId]);
  // §F wizard: Q1 (period) → Q2 (goal) → prefs → preview. rest_only exits
  // at Q2 with a zero-activity draft.
  const [wizard, setWizard] = React.useState<
    | { step: "period" }
    | { step: "goal"; period: PeriodRef }
    | { step: "prefs"; period: PeriodRef; goal: string }
    | {
        step: "preview";
        period: PeriodRef;
        goal: string;
        preview: HolidayPlanPreview;
        prefs: Partial<HolidayPreferences>;
      }
    | null
  >(null);

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
        {assistantEnabled ? (
          <a
            href={`/parent/learners/${learnerId}/holiday/assistant`}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-default bg-surface px-4 text-sm font-extrabold text-ink-2 hover:bg-surface-hover"
          >
            <span aria-hidden="true">✦</span>
            {t("assistantEntryCta")}
          </a>
        ) : null}
      </div>
      <DataStateBoundary result={plans} onRetry={plans.reload} loadingLabel={t("loading")}>
        {(list) => {
          const live = list.plans.find((p) => LIVE_STATUSES.has(p.status));
          if (live && !wizard) {
            return <PlanView learnerId={learnerId} planId={live.id} onChanged={plans.reload} />;
          }
          const ended = list.plans.find((p) => p.status === "ENDED");

          return (
            <DataStateBoundary result={eligibility} onRetry={eligibility.reload} loadingLabel={t("loading")}>
              {(elig) => {
                // Only a real SCHOOL-side break may wear the wizard's
                // "school break" option — a family-defined §F period on the
                // learner's own calendar (scope LEARNER) is not one.
                const upcoming = elig.eligible ? (elig.upcomingBreak ?? null) : null;
                const brk = upcoming && upcoming.scope !== "LEARNER" ? upcoming : null;
                // §F wizard steps come FIRST: family-defined periods work
                // with or without a school calendar, so ineligibility no
                // longer blocks planning.
                if (wizard?.step === "period") {
                  return (
                    <PeriodTypeStep
                      learnerId={learnerId}
                      upcomingBreak={brk}
                      onCancel={() => setWizard(null)}
                      onChosen={(period) => setWizard({ step: "goal", period })}
                    />
                  );
                }
                if (wizard?.step === "goal") {
                  return (
                    <GoalStep
                      learnerId={learnerId}
                      period={wizard.period}
                      onCancel={() => setWizard(null)}
                      onGoal={(goal) => setWizard({ step: "prefs", period: wizard.period, goal })}
                      onRestCreated={() => {
                        setWizard(null);
                        plans.reload();
                      }}
                    />
                  );
                }
                if (wizard?.step === "prefs") {
                  return (
                    <PreferencesForm
                      learnerId={learnerId}
                      breakId={wizard.period.breakId}
                      initialFocus={GOAL_FOCUS[wizard.goal] ?? "balanced"}
                      onPreview={(preview, prefs) =>
                        setWizard({ step: "preview", period: wizard.period, goal: wizard.goal, preview, prefs })
                      }
                    />
                  );
                }
                if (wizard?.step === "preview") {
                  return (
                    <PreviewView
                      learnerId={learnerId}
                      breakId={wizard.period.breakId}
                      periodType={wizard.period.periodType}
                      goal={wizard.goal}
                      preview={wizard.preview}
                      prefs={wizard.prefs}
                      onCreated={() => {
                        setWizard(null);
                        plans.reload();
                      }}
                    />
                  );
                }
                if (!brk) {
                  // No school break — an honest state WITH a real next
                  // action (§G): a family-defined period is always plannable.
                  return (
                    <>
                      {ended && <EndedSummary learnerId={learnerId} planId={ended.id} />}
                      <EmptyState
                        title={t(elig.reason === "no_calendar" ? "empty.noCalendarTitle" : "empty.noBreakTitle")}
                        body={t(elig.reason === "no_calendar" ? "empty.noCalendarBody" : "empty.noBreakBody")}
                        variant="compact"
                        action={
                          <Button onClick={() => setWizard({ step: "period" })}>
                            {t("period.planFamilyCta")}
                          </Button>
                        }
                      />
                    </>
                  );
                }
                return (
                  <>
                    {ended && <EndedSummary learnerId={learnerId} planId={ended.id} />}
                    <Card className="mt-4 p-5">
                      <h2 className="font-heading text-lg font-bold text-ink">
                        {t("offer.heading", { breakName: brk.name, start: fmtDate(brk.startDate), end: fmtDate(brk.endDate) })}
                      </h2>
                      <p className="mt-1.5 text-sm font-semibold leading-relaxed text-muted-strong">{t("offer.body")}</p>
                      <p className="mt-2 text-xs font-semibold text-muted">{t("offer.sourceLine")}</p>
                      <div className="mt-4 flex gap-2.5">
                        <Button onClick={() => setWizard({ step: "period" })}>{t("offer.plan", { breakName: brk.name })}</Button>
                      </div>
                    </Card>
                  </>
                );
              }}
            </DataStateBoundary>
          );
        }}
      </DataStateBoundary>
    </div>
  );
}
