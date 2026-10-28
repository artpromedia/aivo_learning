"use client";

/**
 * W4 §5.5 Overview tab — lifecycle card (six authored phases over the REAL
 * 15-state lifecycle), the "waiting on" card (built only from real reads:
 * open timeline deadlines, pending consents, unsigned required signatures,
 * open recommendations), a team summary, and the upcoming meeting.
 *
 * §5.5 elements NOT shipped here (no wire behind them): the "Recent
 * activity" feed (no audit/activity read model is exposed to the client)
 * and the parent-action callout (no family-portal engagement read exists).
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations, useLocale } from "next-intl";
import { LifecycleStateChip } from "@/components/iep-canonical/LifecycleStateChip";
import { MEETING_TYPE_LABELS, TEAM_ROLE_LABELS } from "@/components/iep-canonical/tokens";
import type { CaseRecord, CaseSlice } from "./caseRecord";
import { LIFECYCLE_PHASES, phaseIndexFor, type CaseTabId } from "./nextAction";
import { fmtDate, fmtDateTime } from "./fmt";

const SEVERITY_DOT: Record<string, string> = {
  blocking: "#EF4444",
  required: "#F59E0B",
  advisory: "#94A3B8",
};

function Card({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="rounded-card border border-default bg-card p-3.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[12px] font-extrabold uppercase tracking-wide text-muted">{title}</h2>
        {action}
      </div>
      <div className="mt-2.5">{children}</div>
    </section>
  );
}

function SliceUnavailable({ label, error }: { label: string; error: { message: string } }) {
  const t = useTranslations("staffIep.case");
  return (
    <p className="text-[12px] font-semibold text-muted" role="status">
      {t("sliceUnavailable", { section: label, reason: error.message })}
    </p>
  );
}

interface WaitingRow {
  key: string;
  severity: "blocking" | "required" | "advisory";
  text: string;
  tag: string;
}

export function OverviewTab({
  record,
  onSwitchTab,
}: {
  record: CaseRecord;
  onSwitchTab: (tab: CaseTabId) => void;
}) {
  const t = useTranslations("staffIep.case.overview");
  const locale = useLocale();
  const tCase = useTranslations("staffIep.case");
  const state = record.plan.lifecycleState;
  const phaseIdx = phaseIndexFor(state);

  // ---- waiting-on rows, from real reads only -------------------------------
  const rows: WaitingRow[] = [];
  if (record.timeline.ok) {
    for (const d of record.timeline.data.open) {
      rows.push({
        key: `deadline-${d.ruleId}-${d.startedByEventId}`,
        severity: d.severity,
        text: d.description,
        tag: d.overdue
          ? t("waiting.overdueTag", { date: fmtDate(d.dueDate, locale) ?? d.dueDate })
          : t("waiting.dueTag", { date: fmtDate(d.dueDate, locale) ?? d.dueDate }),
      });
    }
  }
  if (record.consents.ok) {
    for (const c of record.consents.data.filter((c) => c.state === "pending")) {
      rows.push({
        key: `consent-${c.id}`,
        severity: "required",
        text: t("waiting.consentPending", { kind: c.kind.replace(/_/g, " ") }),
        tag: t("waiting.familyDecides"),
      });
    }
  }
  if (record.signatureStatus?.ok) {
    const unsigned = record.signatureStatus.data.required.filter((s) => !s.signed);
    if (unsigned.length > 0) {
      rows.push({
        key: "signatures",
        severity: "required",
        text: t("waiting.unsignedLines", { count: unsigned.length }),
        tag: t("waiting.signaturesTag"),
      });
    }
  }
  if (record.recommendations.ok) {
    for (const r of record.recommendations.data.filter((r) => r.state === "open" || r.state === "in_review")) {
      rows.push({
        key: `rec-${r.id}`,
        severity: "advisory",
        text: r.title,
        tag: t("waiting.recommendationTag"),
      });
    }
  }
  const waitingSliceErrors: { label: string; slice: CaseSlice<unknown> }[] = (
    [
      { label: t("waiting.sliceDeadlines"), slice: record.timeline as CaseSlice<unknown> },
      { label: t("waiting.sliceConsents"), slice: record.consents as CaseSlice<unknown> },
      { label: t("waiting.sliceRecommendations"), slice: record.recommendations as CaseSlice<unknown> },
    ] as const
  ).filter((s) => !s.slice.ok);

  // ---- team summary --------------------------------------------------------
  const activeTeam = record.team.ok ? record.team.data.filter((m) => m.state === "active") : [];

  // ---- upcoming meeting ----------------------------------------------------
  const upcoming = record.meetings.ok
    ? record.meetings.data
        .filter((m) => (m.status === "proposed" || m.status === "scheduled") && m.agreedTime)
        .sort((a, b) => (a.agreedTime ?? "").localeCompare(b.agreedTime ?? ""))[0] ?? null
    : null;

  return (
    <div className="flex flex-col gap-3.5">
      <Card title={t("lifecycle")}>
        <div className="flex flex-wrap items-center gap-1.5" role="list" aria-label={t("lifecycle")}>
          {LIFECYCLE_PHASES.map((phase, i) => {
            const status = phaseIdx === -1 ? "future" : i < phaseIdx ? "done" : i === phaseIdx ? "current" : "future";
            const style =
              status === "done"
                ? { color: "#047857", backgroundColor: "#ECFDF5", borderColor: "#A7F3D0" }
                : status === "current"
                  ? { color: "var(--brand-800)", backgroundColor: "var(--brand-100)", borderColor: "var(--brand-300)" }
                  : { color: "var(--slate-500)", backgroundColor: "var(--slate-50)", borderColor: "var(--slate-200)" };
            return (
              <span
                key={phase.key}
                role="listitem"
                className={`inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-1 text-[11px] ${status === "current" ? "font-extrabold" : "font-bold"}`}
                style={style}
              >
                <span aria-hidden="true">{status === "done" ? "✓" : i + 1}</span>
                {t(`phases.${phase.key}`)}
              </span>
            );
          })}
        </div>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-[12px] font-semibold text-ink-2">
          <span>{t("detailedState")}</span>
          <LifecycleStateChip state={state} />
          <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-[11px] text-muted">{state}</code>
        </p>
      </Card>

      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        <Card title={t("waitingOn")}>
          {rows.length === 0 && waitingSliceErrors.length === 0 && (
            <p className="text-[12.5px] font-semibold text-muted">{t("nothingWaiting")}</p>
          )}
          <ul className="flex flex-col gap-2">
            {rows.map((row) => (
              <li key={row.key} className="flex items-center justify-between gap-2 text-[12.5px] font-semibold text-ink-2">
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="inline-block size-[9px] shrink-0 rounded-full"
                    style={{ backgroundColor: SEVERITY_DOT[row.severity] }}
                  />
                  <span className="min-w-0">{row.text}</span>
                </span>
                <span className="shrink-0 text-[11px] font-bold text-muted">
                  {tCase(`severity.${row.severity}`)} · {row.tag}
                </span>
              </li>
            ))}
          </ul>
          {waitingSliceErrors.map((s, i) => (
            <div key={i} className="mt-2">
              <SliceUnavailable label={s.label} error={s.slice.ok ? { message: "" } : s.slice.error} />
            </div>
          ))}
        </Card>

        <Card
          title={t("team")}
          action={
            <button
              type="button"
              className="text-[11.5px] font-extrabold text-primary underline underline-offset-2"
              onClick={() => onSwitchTab("team")}
            >
              {t("allDecisions")}
            </button>
          }
        >
          {!record.team.ok ? (
            <SliceUnavailable label={t("team")} error={record.team.error} />
          ) : activeTeam.length === 0 ? (
            <p className="text-[12.5px] font-semibold text-muted">{t("noTeam")}</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {activeTeam.slice(0, 6).map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 text-[12.5px] font-semibold text-ink-2">
                  <span>{TEAM_ROLE_LABELS[m.role] ?? m.role}</span>
                  <span className="text-[11px] font-bold text-muted">
                    {[
                      m.canApprove ? t("teamFlags.approves") : null,
                      m.canConsent ? t("teamFlags.consentAuthority") : null,
                      m.signatureRequired ? t("teamFlags.signs") : null,
                      m.advisory ? t("teamFlags.advisory") : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title={t("upcomingMeeting")}>
        {!record.meetings.ok ? (
          <SliceUnavailable label={t("upcomingMeeting")} error={record.meetings.error} />
        ) : upcoming ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[13px] font-bold text-ink">
                {MEETING_TYPE_LABELS[upcoming.meetingType] ?? upcoming.meetingType.replace(/_/g, " ")}
              </div>
              <div className="text-[12px] font-semibold text-muted">
                {fmtDateTime(upcoming.agreedTime, locale) ?? t("meetingTimeUnset")} · {upcoming.status}
              </div>
            </div>
            <Link
              href={`/learners/${encodeURIComponent(record.learnerId)}/iep/meetings/${encodeURIComponent(upcoming.id)}`}
              className="rounded-pill border px-3 py-1.5 text-[12px] font-extrabold"
              style={{ backgroundColor: "var(--brand-50)", borderColor: "var(--brand-200)", color: "var(--brand-800)" }}
            >
              {t("openMeeting")}
            </Link>
          </div>
        ) : (
          <p className="text-[12.5px] font-semibold text-muted">{t("noUpcomingMeeting")}</p>
        )}
      </Card>
    </div>
  );
}
