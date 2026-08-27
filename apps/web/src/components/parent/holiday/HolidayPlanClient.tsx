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
import { useResult } from "@/lib/api/useResult";
import {
  activateHolidayPlan,
  approveHolidayPlan,
  archiveHolidayPlan,
  createHolidayPlanDraft,
  getHolidayEligibility,
  getHolidayPlan,
  listHolidayPlans,
  markHolidayPlanItemParent,
  pauseHolidayPlan,
  previewHolidayPlan,
  replanHolidayPlan,
  resumeHolidayPlan,
  type HolidayActivity,
  type HolidayPlan,
  type HolidayPlanDay,
  type HolidayPlanPreview,
  type HolidayPreferences,
} from "@/lib/api/holiday";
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
const SUBJECTS = ["math", "reading", "writing", "science"] as const;
const FOCUS_MODES = ["review", "maintain", "prepare", "balanced"] as const;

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
  onPreview,
}: {
  learnerId: string;
  breakId: string;
  onPreview: (preview: HolidayPlanPreview, prefs: Partial<HolidayPreferences>) => void;
}) {
  const t = useTranslations("parent.holiday");
  const { toast } = useToast();
  const [days, setDays] = React.useState<string[]>([...WEEKDAYS]);
  const [minutes, setMinutes] = React.useState(20);
  const [subjects, setSubjects] = React.useState<string[]>(["math", "reading"]);
  const [focus, setFocus] = React.useState<(typeof FOCUS_MODES)[number]>("balanced");
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState<string | null>(null);

  const toggle = (list: string[], v: string, set: (next: string[]) => void) =>
    set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const prefs: Partial<HolidayPreferences> = {
    availableDays: days,
    maxMinutesPerDay: minutes,
    emphasizeSubjects: subjects,
    excludeSubjects: SUBJECTS.filter((s) => !subjects.includes(s)),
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
    setFailed(r.error?.message || t("previewFailedBody"));
    toast(r.error?.message || t("previewFailedBody"), { tone: "error" });
  };

  const chip = (active: boolean) =>
    cn(
      "min-h-[44px] rounded-pill border px-4 py-2 text-[13px] font-extrabold transition-colors",
      active ? "border-primary bg-primary/10 text-primary" : "border-default bg-card text-muted-strong hover:bg-surface",
    );

  return (
    <Card className="mt-4 p-5">
      <h2 className="font-heading text-lg font-bold text-ink">{t("wizard.timeHeading")}</h2>
      <p className="mt-1 text-[13px] font-semibold text-muted">{t("wizard.timeSub")}</p>

      <p className="mt-4 text-[12px] font-extrabold uppercase tracking-wide text-muted">{t("wizard.daysLabel")}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className={chip(WEEKDAYS.every((d) => days.includes(d)))} aria-pressed={WEEKDAYS.every((d) => days.includes(d))} onClick={() => setDays(WEEKDAYS.every((d) => days.includes(d)) ? days.filter((d) => !WEEKDAYS.includes(d)) : [...new Set([...days, ...WEEKDAYS])])}>
          {t("wizard.weekdays")}
        </button>
        <button type="button" className={chip(WEEKEND.every((d) => days.includes(d)))} aria-pressed={WEEKEND.every((d) => days.includes(d))} onClick={() => setDays(WEEKEND.every((d) => days.includes(d)) ? days.filter((d) => !WEEKEND.includes(d)) : [...new Set([...days, ...WEEKEND])])}>
          {t("wizard.weekends")}
        </button>
      </div>

      <p className="mt-4 text-[12px] font-extrabold uppercase tracking-wide text-muted">{t("wizard.minutesLabel")}</p>
      <div className="mt-2 flex items-center gap-3">
        <Button variant="ghost" size="sm" aria-label={t("wizard.lessMinutes")} onClick={() => setMinutes((m) => Math.max(5, m - 5))}>−</Button>
        <span className="min-w-[84px] text-center font-heading text-lg font-bold text-ink">{t("wizard.minutesValue", { minutes })}</span>
        <Button variant="ghost" size="sm" aria-label={t("wizard.moreMinutes")} onClick={() => setMinutes((m) => Math.min(90, m + 5))}>+</Button>
      </div>
      <p className="mt-1 text-[12px] font-semibold text-muted">{t("wizard.minutesNote")}</p>

      <p className="mt-4 text-[12px] font-extrabold uppercase tracking-wide text-muted">{t("wizard.subjectsLabel")}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {SUBJECTS.map((s) => (
          <button key={s} type="button" className={chip(subjects.includes(s))} aria-pressed={subjects.includes(s)} onClick={() => toggle(subjects, s, setSubjects)}>
            {t(`subjects.${s}`)}
          </button>
        ))}
      </div>
      <p className="mt-1 text-[12px] font-semibold text-muted">{t("wizard.subjectsNote")}</p>

      <p className="mt-4 text-[12px] font-extrabold uppercase tracking-wide text-muted">{t("wizard.focusLabel")}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {FOCUS_MODES.map((f) => (
          <button key={f} type="button" className={chip(focus === f)} aria-pressed={focus === f} onClick={() => setFocus(f)}>
            {t(`focus.${f}`)}
          </button>
        ))}
      </div>

      {failed && (
        <div role="alert" className="mt-4 rounded-[14px] border border-red-200 bg-red-50 px-3.5 py-3 text-[13px] font-semibold text-red-800">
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
  preview,
  prefs,
  onCreated,
}: {
  learnerId: string;
  breakId: string;
  preview: HolidayPlanPreview;
  prefs: Partial<HolidayPreferences>;
  onCreated: (plan: HolidayPlan) => void;
}) {
  const t = useTranslations("parent.holiday");
  const { toast } = useToast();
  const [busy, setBusy] = React.useState(false);

  const create = async () => {
    setBusy(true);
    const r = await createHolidayPlanDraft(learnerId, {
      breakId,
      preferences: prefs,
      days: preview.days,
      provenance: preview.provenance,
      workloadWarning: preview.workloadWarning,
      generationPolicyVersion: preview.generationPolicyVersion,
    });
    setBusy(false);
    if (r.status === "success" && r.data) {
      toast(t("draftSavedToast"), { tone: "success" });
      onCreated(r.data);
    } else {
      toast(r.error?.message || t("draftFailedToast"), { tone: "error" });
    }
  };

  return (
    <Card className="mt-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-lg font-bold text-ink">{t("preview.heading", { breakName: preview.breakRef.name })}</h2>
        <p className="text-[13px] font-bold text-muted">
          {t("preview.totals", {
            minutes: preview.totals.plannedMinutes,
            activeDays: preview.totals.activeDays,
            restDays: preview.totals.restDays,
          })}
        </p>
      </div>
      {preview.workloadWarning && (
        <div className="mt-3 rounded-[14px] border border-amber-200 bg-amber-50 px-3.5 py-3 text-[13px] font-semibold text-amber-800">
          {t("preview.workloadWarning")}
        </div>
      )}
      <DayList days={preview.days} />
      {preview.provenance.recommendationInputs.length > 0 && (
        <div className="mt-4 rounded-[14px] border border-default bg-surface px-3.5 py-3">
          <p className="text-[12px] font-extrabold uppercase tracking-wide text-muted">{t("preview.builtFrom")}</p>
          <ul className="mt-1 list-inside list-disc text-[13px] font-semibold text-muted-strong">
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

function DayList({ days, renderActions }: { days: HolidayPlanDay[]; renderActions?: (a: HolidayActivity) => React.ReactNode }) {
  const t = useTranslations("parent.holiday");
  return (
    <ol className="mt-4 flex flex-col gap-2.5">
      {days.map((d) => (
        <li key={d.date} className="rounded-[14px] border border-default bg-card px-3.5 py-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-extrabold text-ink">{fmtDate(d.date)}</p>
            <p className="text-[12px] font-bold text-muted">
              {d.kind === "rest" ? t("day.rest") : d.kind === "offline" ? t("day.offline") : t("day.minutes", { minutes: d.activities.reduce((s, a) => s + a.minutes, 0) })}
            </p>
          </div>
          {d.activities.length > 0 && (
            <ul className="mt-1.5 flex flex-col gap-1.5">
              {d.activities.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] font-semibold text-muted-strong">
                  <span className="font-extrabold text-ink">{a.objectiveText || t(`subjects.${a.subject}` as never) || a.subject}</span>
                  <span>{t("day.activityMeta", { subject: a.subject, type: a.activityType, minutes: a.minutes })}</span>
                  {a.optional && <span className="rounded-pill bg-slate-100 px-2 py-0.5 text-[11px] font-extrabold text-slate-600">{t("day.optional")}</span>}
                  {a.status !== "planned" && <span className="rounded-pill bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-700">{t(`itemStatus.${a.status}`)}</span>}
                  {renderActions?.(a)}
                </li>
              ))}
            </ul>
          )}
          {d.activities.length === 0 && <p className="mt-1 text-[12.5px] font-semibold text-muted">{t("day.nothingPlanned")}</p>}
        </li>
      ))}
    </ol>
  );
}

/* ------------------------------- Plan view ------------------------------- */

function PlanView({ learnerId, planId, onChanged }: { learnerId: string; planId: string; onChanged: () => void }) {
  const t = useTranslations("parent.holiday");
  const { toast } = useToast();
  const plan = useResult(() => getHolidayPlan(learnerId, planId), [learnerId, planId]);
  const [confirm, setConfirm] = React.useState<"end" | "replan" | null>(null);
  const [busy, setBusy] = React.useState(false);

  const run = async (fn: () => Promise<{ status: string; error?: { message: string } }>, okKey: string) => {
    setBusy(true);
    const r = await fn();
    setBusy(false);
    if (r.status === "success") {
      toast(t(okKey), { tone: "success" });
      plan.reload();
      onChanged();
    } else {
      toast(r.error?.message || t("actionFailedToast"), { tone: "error" });
    }
  };

  return (
    <DataStateBoundary result={plan} onRetry={plan.reload} loadingLabel={t("loading")}>
      {(p) => {
        const readOnly = !!p.readOnly;
        const today = todayIso();
        const todayDay = p.days.find((d) => d.date === today) ?? null;
        const mark = (a: HolidayActivity, action: "complete" | "skip") =>
          run(
            () =>
              markHolidayPlanItemParent(learnerId, p.id, a.id, {
                action,
                idempotencyKey: `parent-${action}|${a.id}|${today}`,
              }),
            action === "complete" ? "markedDoneToast" : "markedSkippedToast",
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
              <p className="text-[13px] font-bold text-muted">
                {t("plan.range", { start: fmtDate(p.breakRef.startDate), end: fmtDate(p.breakRef.endDate), version: p.version })}
              </p>
            </div>

            {p.status === "PAUSED" && (
              <div className="mt-3 rounded-[14px] border border-amber-200 bg-amber-50 px-3.5 py-3 text-[13px] font-semibold text-amber-800">
                <p className="font-extrabold">{t("plan.pausedTitle")}</p>
                <p className="mt-0.5">{t("plan.pausedBody")}</p>
              </div>
            )}
            {p.workloadWarning && (
              <div className="mt-3 rounded-[14px] border border-amber-200 bg-amber-50 px-3.5 py-3 text-[13px] font-semibold text-amber-800">
                {t("preview.workloadWarning")}
              </div>
            )}

            {p.status === "ACTIVE" && todayDay && (
              <Card className="mt-4 p-4">
                <p className="text-[12px] font-extrabold uppercase tracking-wide text-muted">{t("plan.todayHeading")}</p>
                {todayDay.activities.length === 0 ? (
                  <p className="mt-1 text-[13.5px] font-semibold text-muted-strong">
                    {todayDay.kind === "offline" ? t("day.offline") : t("plan.todayRest")}
                  </p>
                ) : (
                  <ul className="mt-2 flex flex-col gap-2">
                    {todayDay.activities.map((a) => (
                      <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-default bg-surface px-3 py-2.5">
                        <div>
                          <p className="text-[14px] font-extrabold text-ink">{a.objectiveText || a.subject}</p>
                          <p className="text-[12.5px] font-semibold text-muted">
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
                <p className="mt-2.5 text-[12px] font-semibold text-muted">{t("plan.learnerNote")}</p>
              </Card>
            )}

            <h3 className="mt-5 font-heading text-[15px] font-bold text-ink">{t("plan.wholeBreak")}</h3>
            <DayList days={p.days} />

            {p.provenance.recommendationInputs.length > 0 && (
              <div className="mt-4 rounded-[14px] border border-default bg-surface px-3.5 py-3">
                <p className="text-[12px] font-extrabold uppercase tracking-wide text-muted">{t("preview.builtFrom")}</p>
                <ul className="mt-1 list-inside list-disc text-[13px] font-semibold text-muted-strong">
                  {p.provenance.recommendationInputs.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            )}

            {!readOnly && (
              <div className="mt-5 flex flex-wrap gap-2.5">
                {p.status === "DRAFT" && (
                  <Button disabled={busy} onClick={() => run(() => approveHolidayPlan(learnerId, p.id, { expectedVersion: p.version }), "approvedToast")}>
                    {t("plan.approve")}
                  </Button>
                )}
                {p.status === "APPROVED" && (
                  <Button disabled={busy} onClick={() => run(() => activateHolidayPlan(learnerId, p.id), "activatedToast")}>
                    {t("plan.activate")}
                  </Button>
                )}
                {p.status === "ACTIVE" && (
                  <Button variant="secondary" disabled={busy} onClick={() => run(() => pauseHolidayPlan(learnerId, p.id), "pausedToast")}>
                    {t("plan.pause")}
                  </Button>
                )}
                {p.status === "PAUSED" && (
                  <Button disabled={busy} onClick={() => run(() => resumeHolidayPlan(learnerId, p.id), "resumedToast")}>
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
              <h2 className="font-heading text-lg font-bold text-ink">{t("summary.heading", { breakName: p.breakRef.name })}</h2>
              <StatusBadge state="HOLIDAY_PLAN_ENDED" />
            </div>
            <dl className="mt-3 grid gap-3 sm:grid-cols-3">
              <div className="rounded-[14px] border border-default bg-surface px-3.5 py-3">
                <dt className="text-[12px] font-extrabold uppercase tracking-wide text-muted">{t("summary.activities")}</dt>
                <dd className="mt-0.5 font-heading text-lg font-bold text-ink">{t("summary.activitiesValue", { done: done.length, total: all.length })}</dd>
                <dd className="text-[12.5px] font-semibold text-muted">{t("summary.skippedNote", { skipped })}</dd>
              </div>
              <div className="rounded-[14px] border border-default bg-surface px-3.5 py-3">
                <dt className="text-[12px] font-extrabold uppercase tracking-wide text-muted">{t("summary.time")}</dt>
                <dd className="mt-0.5 font-heading text-lg font-bold text-ink">{t("summary.timeValue", { minutes })}</dd>
              </div>
              <div className="rounded-[14px] border border-default bg-surface px-3.5 py-3">
                <dt className="text-[12px] font-extrabold uppercase tracking-wide text-muted">{t("summary.backToClass")}</dt>
                <dd className="mt-0.5 font-heading text-lg font-bold text-ink">{fmtDate(p.breakRef.endDate)}</dd>
              </div>
            </dl>
            {/* "Stronger", never "mastered" — mastery is confirmed in class. */}
            <p className="mt-3 text-[13px] font-semibold text-muted">{t("summary.strongerNote")}</p>
          </Card>
        );
      }}
    </DataStateBoundary>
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
  const [wizard, setWizard] = React.useState<
    | { step: "prefs" }
    | { step: "preview"; preview: HolidayPlanPreview; prefs: Partial<HolidayPreferences> }
    | null
  >(null);

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
        {assistantEnabled ? (
          <a
            href={`/parent/learners/${learnerId}/holiday/assistant`}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-violet-300 bg-violet-50 px-4 text-[13px] font-extrabold text-violet-800 hover:bg-violet-100"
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
                if (!elig.eligible || !elig.upcomingBreak) {
                  return (
                    <>
                      {ended && <EndedSummary learnerId={learnerId} planId={ended.id} />}
                      <EmptyState
                        title={t(elig.reason === "no_calendar" ? "empty.noCalendarTitle" : "empty.noBreakTitle")}
                        body={t(elig.reason === "no_calendar" ? "empty.noCalendarBody" : "empty.noBreakBody")}
                        variant="compact"
                      />
                    </>
                  );
                }
                const brk = elig.upcomingBreak;
                if (wizard?.step === "prefs") {
                  return (
                    <PreferencesForm
                      learnerId={learnerId}
                      breakId={brk.breakId ?? ""}
                      onPreview={(preview, prefs) => setWizard({ step: "preview", preview, prefs })}
                    />
                  );
                }
                if (wizard?.step === "preview") {
                  return (
                    <PreviewView
                      learnerId={learnerId}
                      breakId={brk.breakId ?? ""}
                      preview={wizard.preview}
                      prefs={wizard.prefs}
                      onCreated={() => {
                        setWizard(null);
                        plans.reload();
                      }}
                    />
                  );
                }
                return (
                  <>
                    {ended && <EndedSummary learnerId={learnerId} planId={ended.id} />}
                    <Card className="mt-4 p-5">
                      <h2 className="font-heading text-lg font-bold text-ink">
                        {t("offer.heading", { breakName: brk.name, start: fmtDate(brk.startDate), end: fmtDate(brk.endDate) })}
                      </h2>
                      <p className="mt-1.5 text-[13.5px] font-semibold leading-relaxed text-muted-strong">{t("offer.body")}</p>
                      <p className="mt-2 text-[12px] font-semibold text-muted">{t("offer.sourceLine")}</p>
                      <div className="mt-4 flex gap-2.5">
                        <Button onClick={() => setWizard({ step: "prefs" })}>{t("offer.plan", { breakName: brk.name })}</Button>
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
