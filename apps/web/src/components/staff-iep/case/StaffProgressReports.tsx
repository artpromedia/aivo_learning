"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  draftStaffProgressReport,
  listStaffProgressReports,
  releaseStaffProgressReport,
  type StaffProgressReportWire,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import {
  STAFF_INPUT,
  STAFF_LABEL,
  STAFF_PANEL,
  STAFF_PRIMARY_BUTTON,
  STAFF_SECONDARY_BUTTON,
  STAFF_TEXTAREA,
  StaffNotice,
} from "@/components/staff-iep/ui/StaffPage";
import type { CaseGoal } from "./caseRecord";

export function StaffProgressReports({ planId, learnerId, goals }: {
  planId: string;
  learnerId: string;
  goals: CaseGoal[];
}) {
  const t = useTranslations("staffIep.case.reports");
  const tc = useTranslations("common");
  const locale = useLocale();
  const titleId = React.useId();
  const reports = useResult(() => listStaffProgressReports(planId), [planId], { identity: [learnerId, planId] });
  const saving = React.useRef(false);
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<{ ok: boolean; text: string } | null>(null);
  const list = reports.status === "success" && Array.isArray(reports.data)
    ? reports.data.filter(report => report.planId === planId && report.learnerId === learnerId)
    : null;
  const belongsToPlan = (report: StaffProgressReportWire | undefined) =>
    report?.planId === planId && report.learnerId === learnerId;

  async function draft(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const start = String(fields.get("start") ?? "");
    const end = String(fields.get("end") ?? "");
    const label = String(fields.get("label") ?? "").trim();
    const reportGoals = goals
      .map(goal => ({ goalId: goal.id, narrative: String(fields.get(goal.id) ?? "").trim() }))
      .filter(goal => goal.narrative);
    if (!start || !end || start > end || !label || !reportGoals.length) {
      setNotice({ ok: false, text: t("draftInvalid") });
      return;
    }

    saving.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const result = await draftStaffProgressReport(planId, {
        reportingPeriod: { start, end, label },
        goals: reportGoals,
        language: locale,
      });
      const report = result.data;
      if (result.status !== "success" || !report?.id || !report.contentHash || !belongsToPlan(report) || report.releasedAt) {
        setNotice({ ok: false, text: result.error?.code === "missing_snapshot" ? t("missingSnapshot") : t("draftFailed") });
        return;
      }
      setNotice({ ok: true, text: t("draftSaved") });
      form.reset();
      reports.reload();
    } catch {
      setNotice({ ok: false, text: t("draftFailed") });
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  async function release(draft: StaffProgressReportWire) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const result = await releaseStaffProgressReport(draft.id);
      const report = result.data;
      if (result.status !== "success" || report?.id !== draft.id ||
          report.contentHash !== draft.contentHash || !belongsToPlan(report) || !report.releasedAt) {
        setNotice({ ok: false, text: t("releaseFailed") });
        if (result.error?.code === "already_released") reports.reload();
        return;
      }
      setNotice({ ok: true, text: t("releaseSaved") });
      reports.reload();
    } catch {
      setNotice({ ok: false, text: t("releaseFailed") });
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <section className={`${STAFF_PANEL} space-y-4`} aria-labelledby={titleId} data-testid="staff-progress-reports">
      <h2 id={titleId} className="font-heading text-lg font-bold text-ink">{t("title")}</h2>
      {notice && (
        <StaffNotice role={notice.ok ? "status" : "alert"} tone={notice.ok ? "success" : "danger"}>{notice.text}</StaffNotice>
      )}
      {reports.status === "loading" ? (
        <p role="status">{tc("states.loading")}</p>
      ) : list === null ? (
        <StaffNotice
          role="alert"
          tone="danger"
          action={<button type="button" className={STAFF_SECONDARY_BUTTON} onClick={reports.reload}>{tc("actions.tryAgain")}</button>}
        >
          {t("loadFailed")}
        </StaffNotice>
      ) : (
        <>
          {goals.length > 0 && (
            <form onSubmit={draft} className="space-y-3">
              <fieldset disabled={busy || reports.isFetching} className="space-y-3">
                <label className={`${STAFF_LABEL} block`}>
                  {t("periodLabel")}
                  <input type="text" name="label" required className={STAFF_INPUT} />
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className={STAFF_LABEL}>
                    {t("periodStart")}
                    <input type="date" name="start" required className={STAFF_INPUT} />
                  </label>
                  <label className={STAFF_LABEL}>
                    {t("periodEnd")}
                    <input type="date" name="end" required className={STAFF_INPUT} />
                  </label>
                </div>
                {goals.map(goal => (
                  <label key={goal.id} className={`${STAFF_LABEL} block`}>
                    {t("goalNarrative", { goal: goal.statement })}
                    <textarea name={goal.id} className={STAFF_TEXTAREA} />
                  </label>
                ))}
                <button type="submit" className={STAFF_PRIMARY_BUTTON}>{t("saveDraft")}</button>
              </fieldset>
            </form>
          )}
          {list.length === 0 ? <p className="text-sm text-muted">{t("empty")}</p> : (
            <ul className="space-y-2">
              {list.map(report => (
                <li key={report.id} data-staff-report={report.id} className="space-y-2 rounded-card border border-default p-3">
                  <h3 className="font-bold text-ink">{report.reportingPeriodLabel}</h3>
                  <p className="text-sm text-muted">{t(report.releasedAt ? "released" : "draft")}</p>
                  {report.goals.map(({ goalId, narrative }) => {
                    const goal = goals.find(candidate => candidate.id === goalId);
                    return <div key={goalId}>{goal && <p className="font-semibold">{goal.statement}</p>}<p className="text-sm">{narrative}</p></div>;
                  })}
                  {!report.releasedAt && (
                    <button type="button" className={STAFF_PRIMARY_BUTTON} onClick={() => void release(report)} disabled={busy || reports.isFetching}>
                      {t("release")}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
