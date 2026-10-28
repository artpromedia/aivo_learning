"use client";

/**
 * W4 §5 — learner IEP case workspace at `/staff/iep/:learnerId`.
 *
 * One case grammar over the EXISTING canonical plane: case header (§5.1),
 * status-details disclosure (§5.2), next-action bar (§5.3, authored mapping
 * over the wire's real lifecycle state), five-tab strip (§5.4), and the
 * agent panel (§5.10, a labeled entry into the existing Agent workspace).
 *
 * Truthfulness contract:
 *  - every banner comes from a real read outcome (§3.4) — the degraded
 *    banner names exactly which sub-reads failed and offers a real retry;
 *  - the save chip renders ONLY when an embedded surface reports a real
 *    save state (§3.5) — today none do, so no chip renders;
 *  - a 403/404 from the plane renders the honest permission screen (§7.6)
 *    with the service's own reason, and never distinguishes "no such
 *    learner" from "not your learner" (existence must not leak);
 *  - no toasts anywhere — every control navigates, toggles, or dies (§11).
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations, useLocale } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { LifecycleStateChip } from "@/components/iep-canonical/LifecycleStateChip";
import { useResult } from "@/lib/api/useResult";
import { useLearnerNames } from "@/lib/api/useLearnerNames";
import { isCanonicalNotEnabled } from "@/lib/api/iepCanonical";
import { loadCaseRecord, isCaseAccessDenied, type CaseRecord } from "./caseRecord";
import { NEXT_ACTION_BY_STATE, type CaseTabId } from "./nextAction";
import { CaseSaveChip, CaseSaveStateProvider, type CaseSaveState } from "./saveState";
import { OverviewTab } from "./OverviewTab";
import { PlanTab } from "./PlanTab";
import { ProgressTab } from "./ProgressTab";
import { TeamTab } from "./TeamTab";
import { HistoryTab } from "./HistoryTab";
import { AgentPanel } from "./AgentPanel";
import { fmtDate, initialsOf } from "./fmt";

const TAB_ORDER: readonly CaseTabId[] = ["overview", "plan", "progress", "team", "history"];

/** Which sub-reads participate in the §3.4 degraded-data banner, with their i18n label keys. */
function failedSlices(record: CaseRecord): { key: string }[] {
  const entries: { key: string; ok: boolean }[] = [
    { key: "versions", ok: record.versions.ok },
    { key: "planContent", ok: record.renderedVersion === null || record.renderedVersion.ok },
    { key: "signatures", ok: record.signatureStatus === null || record.signatureStatus.ok },
    { key: "consents", ok: record.consents.ok },
    { key: "meetings", ok: record.meetings.ok },
    { key: "recommendations", ok: record.recommendations.ok },
    { key: "notices", ok: record.notices.ok },
    { key: "team", ok: record.team.ok },
    { key: "deadlines", ok: record.timeline.ok },
  ];
  return entries.filter((e) => !e.ok).map((e) => ({ key: e.key }));
}

export function IepCaseWorkspace({ learnerId }: { learnerId: string }) {
  const t = useTranslations("staffIep.case");
  const locale = useLocale();
  const tCommon = useTranslations("common");
  const errorText = useErrorText();
  const r = useResult(() => loadCaseRecord(learnerId), [learnerId]);
  const [tab, setTab] = React.useState<CaseTabId>("overview");
  const [agentOpen, setAgentOpen] = React.useState(false);
  const [detailsOpen, setDetailsOpen] = React.useState(false);
  const [saveState, setSaveState] = React.useState<CaseSaveState | null>(null);
  const nameFor = useLearnerNames([learnerId]);

  if (r.status === "loading") {
    return (
      <div className="p-7">
        <Loading label={t("loading")} />
      </div>
    );
  }

  if (r.status === "error") {
    if (isCanonicalNotEnabled(r.error)) {
      // The honest state keeps the workspace's identity visible.
      return (
        <div className="mx-auto max-w-[1080px] p-5">
          <h1 className="font-heading text-xl font-bold text-ink">{t("title")}</h1>
          <NotEnabledState />
        </div>
      );
    }
    if (isCaseAccessDenied(r.error)) {
      // §7.6 — honest permission screen. The plane answers the SAME way for
      // "no such learner" and "not your learner", and so does this screen.
      return (
        <div className="mx-auto max-w-md py-10">
          <PermissionDenied
            title={t("perm.title")}
            // The support reference only. `reason` used to interpolate the
            // service's own English into this otherwise reviewed, translated
            // sentence — an English hole in ten languages.
            body={t("perm.body", { ref: r.error?.ref ?? "—" })}
            actionLabel={t("perm.backToCaseload")}
            actionHref="/staff/me/caseload"
          />
        </div>
      );
    }
    if (r.error?.code === "IEP_CANONICAL_NO_PLAN") {
      return (
        <div className="p-7">
          <EmptyState title={t("noPlan.title")} body={t("noPlan.body")} />
        </div>
      );
    }
    return (
      <div className="p-7">
        <ErrorState title={t("loadFailed")} onRetry={r.reload} />
      </div>
    );
  }

  const record = r.data;
  if (!record) return null;

  const learnerName = record.learnerName ?? nameFor(learnerId);
  const initials = initialsOf(learnerName);
  const state = record.plan.lifecycleState;
  const nextAction = NEXT_ACTION_BY_STATE[state] ?? null;
  const degraded = failedSlices(record);

  const version = record.renderedVersion?.ok ? record.renderedVersion.data : null;
  const versionLine = version
    ? t("header.versionLine", { number: version.versionNumber, state: version.state })
    : record.renderedVersion === null
      ? t("header.noVersion")
      : null;

  // Nearest real deadline for the next-action meta — wire data only.
  const nearestDeadline = record.timeline.ok
    ? [...record.timeline.data.open].sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0] ?? null
    : null;

  const tabLabel = (id: CaseTabId) => (
    <>
      <span className="hidden sm:inline">{t(`tabs.${id}`)}</span>
      <span className="sm:hidden">{t(`tabs.${id}Short`)}</span>
    </>
  );

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-0 p-4 sm:p-5">
      {/* §5.1 case header */}
      <header className="rounded-t-card border border-default bg-card px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className="grid size-[38px] shrink-0 place-items-center rounded-full text-[13px] font-extrabold"
              style={{ backgroundColor: "var(--brand-100)", color: "var(--brand-800)" }}
            >
              {initials ?? "•"}
            </span>
            <div className="min-w-0">
              <h1 className="truncate font-heading text-[14.5px] font-extrabold text-ink">
                {learnerName ?? t("header.nameUnavailable")}
              </h1>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold text-muted">
                <LifecycleStateChip state={state} />
                {versionLine && <span>{versionLine}</span>}
                {record.plan.annualReviewDue && (
                  <span>{t("header.annualReview", { date: fmtDate(record.plan.annualReviewDue, locale) ?? record.plan.annualReviewDue })}</span>
                )}
                {record.plan.reevaluationDue && (
                  <span>{t("header.reevaluation", { date: fmtDate(record.plan.reevaluationDue, locale) ?? record.plan.reevaluationDue })}</span>
                )}
                <button
                  type="button"
                  className="font-extrabold text-primary underline underline-offset-2"
                  aria-expanded={detailsOpen}
                  aria-controls="case-status-details"
                  onClick={() => setDetailsOpen((v) => !v)}
                >
                  {t("header.statusDetails")}
                </button>
              </div>
            </div>
          </div>
          {/* §3.5 — renders ONLY when an embedded surface reported a real save state */}
          <CaseSaveChip state={saveState} />
        </div>
      </header>

      {/* §5.2 status-details disclosure */}
      {detailsOpen && (
        <div id="case-status-details" className="border-x border-b border-default bg-surface px-4 py-2.5 text-[12px] font-semibold text-ink-2">
          <div className="flex flex-wrap items-center gap-2">
            <span>{t("disclosure.detailedState")}</span>
            <code className="rounded bg-card px-1.5 py-0.5 font-mono text-[11px] font-bold text-ink">{state}</code>
            {version && <span className="text-muted">{t("disclosure.versionReason", { reason: version.reason.replace(/_/g, " ") })}</span>}
          </div>
          <div className="mt-1 text-muted">
            {record.timeline.ok ? (
              record.timeline.data.open.length === 0 ? (
                t("disclosure.noOpenDeadlines")
              ) : (
                t("disclosure.deadlineSummary", {
                  blocking: record.timeline.data.open.filter((d) => d.severity === "blocking").length,
                  required: record.timeline.data.open.filter((d) => d.severity === "required").length,
                  advisory: record.timeline.data.open.filter((d) => d.severity === "advisory").length,
                })
              )
            ) : (
              t("disclosure.deadlinesUnavailable", { reason: errorText(record.timeline.error, tCommon("states.errorBody")) })
            )}
          </div>
        </div>
      )}

      {/* §3.4 degraded-data banner — real read outcomes only */}
      {degraded.length > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 border-x border-b px-4 py-2.5 text-[12.5px] font-bold"
          style={{ backgroundColor: "#FFF7E6", borderColor: "#F4D9A6", color: "#8A5A00" }}
        >
          <span>
            {t("degradedBanner", {
              sections: degraded.map((d) => t(`slices.${d.key}`)).join(", "),
            })}
          </span>
          <button
            type="button"
            className="rounded-pill border bg-card px-3 py-1.5 text-[12px] font-extrabold"
            style={{ borderColor: "#F4D9A6", color: "#8A5A00" }}
            onClick={r.reload}
          >
            {t("retry")}
          </button>
        </div>
      )}

      {/* §5.3 next-action bar — label authored, state real */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-x border-b px-4 py-2.5"
        style={{ backgroundColor: "#FFF7ED", borderColor: "#FED7AA" }}
      >
        <div className="min-w-0">
          <div className="text-[11px] font-extrabold uppercase tracking-wide" style={{ color: "#9A3412" }}>
            {t("nextAction.overline")}
          </div>
          <div className="text-[12.5px] font-bold" style={{ color: "#7C2D12" }}>
            {nextAction ? t(`nextAction.states.${nextAction.key}.label`) : t("nextAction.unknown", { state })}
          </div>
          <div className="text-[11.5px] font-semibold" style={{ color: "#9A3412" }}>
            {nearestDeadline
              ? nearestDeadline.overdue
                ? t("nextAction.overdue", { date: fmtDate(nearestDeadline.dueDate, locale) ?? nearestDeadline.dueDate, description: nearestDeadline.description })
                : t("nextAction.dueBy", { date: fmtDate(nearestDeadline.dueDate, locale) ?? nearestDeadline.dueDate, description: nearestDeadline.description })
              : record.plan.annualReviewDue
                ? t("header.annualReview", { date: fmtDate(record.plan.annualReviewDue, locale) ?? record.plan.annualReviewDue })
                : t("nextAction.noDeadline")}
          </div>
        </div>
        {nextAction &&
          (nextAction.cta.kind === "tab" ? (
            <button
              type="button"
              className="rounded-pill px-4 py-2 text-[12.5px] font-extrabold text-white"
              style={{ backgroundColor: "var(--brand-600)", minHeight: 40 }}
              onClick={() => setTab((nextAction.cta as { kind: "tab"; tab: CaseTabId }).tab)}
            >
              {t(`nextAction.states.${nextAction.key}.cta`)}
            </button>
          ) : (
            <Link
              href={`/learners/${encodeURIComponent(learnerId)}/iep/evidence`}
              className="inline-flex items-center rounded-pill px-4 py-2 text-[12.5px] font-extrabold text-white"
              style={{ backgroundColor: "var(--brand-600)", minHeight: 40 }}
            >
              {t(`nextAction.states.${nextAction.key}.cta`)}
            </Link>
          ))}
      </div>

      {/* §5.4 tab strip */}
      <nav
        aria-label={t("tabsLabel")}
        className="flex items-center gap-1 overflow-x-auto rounded-b-card border-x border-b border-default bg-card px-2"
      >
        {TAB_ORDER.map((id) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              aria-current={active ? "page" : undefined}
              className={`whitespace-nowrap px-3 py-3 text-[12.5px] ${
                active ? "font-extrabold" : "font-semibold text-muted hover:text-ink"
              }`}
              style={active ? { color: "var(--brand-800)", boxShadow: "inset 0 -2.5px 0 #7C3AED" } : undefined}
              onClick={() => setTab(id)}
            >
              {tabLabel(id)}
            </button>
          );
        })}
        <span className="flex-1" />
        <button
          type="button"
          aria-pressed={agentOpen}
          className={`whitespace-nowrap px-3 py-3 text-[12.5px] ${agentOpen ? "font-extrabold" : "font-semibold text-muted hover:text-ink"}`}
          style={agentOpen ? { color: "var(--brand-800)", boxShadow: "inset 0 -2.5px 0 #7C3AED" } : undefined}
          onClick={() => setAgentOpen((v) => !v)}
        >
          ✦ {t("agent.toggle")}
        </button>
      </nav>

      {/* tab content + optional agent panel (§5.10) */}
      <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-start">
        <main className="min-w-0 flex-1">
          <CaseSaveStateProvider onChange={setSaveState}>
            {tab === "overview" && <OverviewTab record={record} onSwitchTab={setTab} />}
            {tab === "plan" && <PlanTab record={record} onSwitchTab={setTab} onRetry={r.reload} />}
            {tab === "progress" && <ProgressTab record={record} onRetry={r.reload} />}
            {tab === "team" && <TeamTab record={record} />}
            {tab === "history" && <HistoryTab record={record} />}
          </CaseSaveStateProvider>
        </main>
        {agentOpen && <AgentPanel learnerId={learnerId} onClose={() => setAgentOpen(false)} />}
      </div>
    </div>
  );
}
