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
import { Sparkles } from "lucide-react";
import {
  STAFF_PRIMARY_BUTTON,
  STAFF_SECONDARY_BUTTON,
  StaffNotice,
  StaffPage,
  StaffPageHeader,
  StaffSplit,
  StaffStateBlock,
} from "@/components/staff-iep/ui/StaffPage";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { LifecycleStateChip } from "@/components/iep-canonical/LifecycleStateChip";
import { useResult } from "@/lib/api/useResult";
import { useLearnerNames } from "@/lib/api/useLearnerNames";
import { isCanonicalNotEnabled, isCanonicalRetired } from "@/lib/api/iepCanonical";
import { loadCaseRecord, isCaseAccessDenied, isCaseUnauthorized, type CaseRecord } from "./caseRecord";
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

/** Which sub-reads participate in the §3.4 degraded-data banner, with their i18n label keys or plain fallback label. */
function failedSlices(record: CaseRecord): ({ key: string } | { label: string })[] {
  const entries: ({ key: string; ok: boolean } | { label: string; ok: boolean })[] = [
    { key: "versions", ok: record.versions.ok },
    { key: "planContent", ok: record.renderedVersion === null || record.renderedVersion.ok },
    { key: "signatures", ok: record.signatureStatus === null || record.signatureStatus.ok },
    { key: "consents", ok: record.consents.ok },
    { key: "meetings", ok: record.meetings.ok },
    { key: "recommendations", ok: record.recommendations.ok },
    { key: "notices", ok: record.notices.ok },
    { key: "team", ok: record.team.ok },
    { key: "deadlines", ok: record.timeline.ok },
    { label: "implementation status", ok: record.implementation.ok },
  ];
  return entries
    .filter((e) => !e.ok)
    .map((e) => ("key" in e ? { key: e.key } : { label: e.label }));
}

export function IepCaseWorkspace({ learnerId }: { learnerId: string }) {
  const t = useTranslations("staffIep.case");
  const locale = useLocale();
  const tCommon = useTranslations("common");
  const errorText = useErrorText();
  const r = useResult(() => loadCaseRecord(learnerId), [learnerId], { identity: learnerId });
  const [tab, setTab] = React.useState<CaseTabId>("overview");
  const [agentOpen, setAgentOpen] = React.useState(false);
  const [detailsOpen, setDetailsOpen] = React.useState(false);
  const [saveState, setSaveState] = React.useState<CaseSaveState | null>(null);
  const nameFor = useLearnerNames([learnerId]);

  if (r.status === "loading") {
    return (
      <StaffPage>
        <StaffPageHeader title={t("title")} purpose={t("loading")} />
        <StaffStateBlock kind="loading" title={t("loading")} />
      </StaffPage>
    );
  }

  if (r.status === "error") {
    if (isCanonicalNotEnabled(r.error)) {
      // The honest state keeps the workspace's identity visible.
      return (
        <StaffPage>
          <StaffPageHeader title={t("title")} />
          <NotEnabledState />
        </StaffPage>
      );
    }
    if (isCanonicalRetired(r.error)) {
      return (
        <StaffPage width="default">
          <StaffPageHeader title={t("title")} />
          <StaffNotice role="alert" tone="warning">
            {r.error?.message || "This canonical IEP case route has been retired."}
          </StaffNotice>
        </StaffPage>
      );
    }
    if (isCaseUnauthorized(r.error)) {
      return (
        <StaffPage width="default">
          <StaffPageHeader title={t("title")} />
          <StaffNotice
            role="alert"
            tone="warning"
            action={
              <Link href="/signin" className={STAFF_PRIMARY_BUTTON}>
                Log in again
              </Link>
            }
          >
            Your session has expired. Please log in again to view this learner&apos;s IEP case workspace.
          </StaffNotice>
        </StaffPage>
      );
    }
    if (isCaseAccessDenied(r.error)) {
      // §7.6 — honest permission screen. The plane answers the SAME way for
      // "no such learner" and "not your learner", and so does this screen.
      return (
        <StaffPage width="default">
          <StaffPageHeader title={t("perm.title")} purpose={t("perm.body", { ref: r.error?.ref ?? "—" })} />
          <PermissionDenied
            title={t("perm.title")}
            // The support reference only. `reason` used to interpolate the
            // service's own English into this otherwise reviewed, translated
            // sentence — an English hole in ten languages.
            body={t("perm.body", { ref: r.error?.ref ?? "—" })}
            actionLabel={t("perm.backToCaseload")}
            actionHref="/staff/me/caseload"
          />
        </StaffPage>
      );
    }
    if (r.error?.code === "IEP_CANONICAL_NO_PLAN") {
      return (
        <StaffPage width="default">
          <StaffPageHeader title={t("noPlan.title")} />
          <StaffStateBlock kind="empty" title={t("noPlan.title")} body={t("noPlan.body")} />
        </StaffPage>
      );
    }
    return (
      <StaffPage width="default">
        <StaffPageHeader title={t("title")} />
        <StaffStateBlock kind="unavailable" title={t("loadFailed")} body={tCommon("states.errorBody")} retryLabel={tCommon("actions.tryAgain")} onRetry={r.reload} />
      </StaffPage>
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
    <StaffPage width="wide" className="gap-0">
      <StaffPageHeader
        title={learnerName ?? t("header.nameUnavailable")}
        purpose={versionLine ?? undefined}
        back={{ href: "/staff/me/caseload", label: t("perm.backToCaseload") }}
        meta={
          <>
            <span aria-hidden="true" className="grid size-8 place-items-center rounded-full bg-action/10 text-xs font-bold text-action">{initials ?? "•"}</span>
            <LifecycleStateChip state={state} />
            {record.plan.annualReviewDue && <span>{t("header.annualReview", { date: fmtDate(record.plan.annualReviewDue, locale) ?? record.plan.annualReviewDue })}</span>}
            {record.plan.reevaluationDue && <span>{t("header.reevaluation", { date: fmtDate(record.plan.reevaluationDue, locale) ?? record.plan.reevaluationDue })}</span>}
            <CaseSaveChip state={saveState} />
          </>
        }
        actions={
          <>
            <button
              type="button"
              className={STAFF_SECONDARY_BUTTON}
              aria-expanded={detailsOpen}
              aria-controls="case-status-details"
              onClick={() => setDetailsOpen((v) => !v)}
            >
              {t("header.statusDetails")}
            </button>
            {nextAction &&
              (nextAction.cta.kind === "tab" ? (
                <button type="button" className={STAFF_PRIMARY_BUTTON} onClick={() => setTab((nextAction.cta as { kind: "tab"; tab: CaseTabId }).tab)}>
                  {t(`nextAction.states.${nextAction.key}.cta`)}
                </button>
              ) : (
                <Link href={`/learners/${encodeURIComponent(learnerId)}/iep/evidence`} className={STAFF_PRIMARY_BUTTON}>
                  {t(`nextAction.states.${nextAction.key}.cta`)}
                </Link>
              ))}
          </>
        }
      />

      {/* §5.2 status-details disclosure */}
      {detailsOpen && (
        <div id="case-status-details" className="rounded-card border border-default bg-surface px-4 py-2.5 text-xs font-semibold text-ink-2">
          <div className="flex flex-wrap items-center gap-2">
            <span>{t("disclosure.detailedState")}</span>
            <code className="rounded bg-card px-1.5 py-0.5 font-mono text-xs font-bold text-ink">{state}</code>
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
        <StaffNotice role="alert" tone="warning" className="flex flex-wrap items-center justify-between gap-2">
          <span>
            {t("degradedBanner", {
              sections: degraded.map((d) => ("key" in d ? t(`slices.${d.key}`) : d.label)).join(", "),
            })}
          </span>
          <button type="button" className={STAFF_SECONDARY_BUTTON} onClick={r.reload}>
            {t("retry")}
          </button>
        </StaffNotice>
      )}

      {/* §5.3 next-action bar — label authored, state real */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-x border-b border-default bg-surface px-4 py-2.5"
      >
        <div className="min-w-0">
          <div className="text-xs font-bold text-muted-strong">
            {t("nextAction.overline")}
          </div>
          <div className="text-xs font-bold text-ink">
            {nextAction ? t(`nextAction.states.${nextAction.key}.label`) : t("nextAction.unknown", { state })}
          </div>
          <div className="text-xs font-semibold text-muted-strong">
            {nearestDeadline
              ? nearestDeadline.overdue
                ? t("nextAction.overdue", { date: fmtDate(nearestDeadline.dueDate, locale) ?? nearestDeadline.dueDate, description: nearestDeadline.description })
                : t("nextAction.dueBy", { date: fmtDate(nearestDeadline.dueDate, locale) ?? nearestDeadline.dueDate, description: nearestDeadline.description })
              : record.plan.annualReviewDue
                ? t("header.annualReview", { date: fmtDate(record.plan.annualReviewDue, locale) ?? record.plan.annualReviewDue })
                : t("nextAction.noDeadline")}
          </div>
        </div>
      </div>

      {/* §5.4 tab strip */}
      <nav
        aria-label={t("tabsLabel")}
        tabIndex={0}
        className="flex items-center gap-1 overflow-x-auto rounded-b-card border-x border-b border-default bg-card px-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-action"
      >
        {TAB_ORDER.map((id) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              aria-current={active ? "page" : undefined}
              className={`whitespace-nowrap px-3 py-3 text-xs ${
                active ? "font-extrabold" : "font-semibold text-muted hover:text-ink"
              }`}
              style={active ? { color: "var(--action)", boxShadow: "inset 0 -2.5px 0 var(--action)" } : undefined}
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
          className={`whitespace-nowrap px-3 py-3 text-xs ${agentOpen ? "font-extrabold" : "font-semibold text-muted hover:text-ink"}`}
          style={agentOpen ? { color: "var(--action)", boxShadow: "inset 0 -2.5px 0 var(--action)" } : undefined}
          onClick={() => setAgentOpen((v) => !v)}
        >
          <Sparkles aria-hidden className="mr-1 inline size-3.5" /> {t("agent.toggle")}
        </button>
      </nav>

      {/* tab content + optional agent panel (§5.10) */}
      <StaffSplit
        className="mt-4"
        main={
        <main className="min-w-0">
          <CaseSaveStateProvider onChange={setSaveState}>
            {tab === "overview" && <OverviewTab record={record} onSwitchTab={setTab} />}
            {tab === "plan" && <PlanTab record={record} onSwitchTab={setTab} onRetry={r.reload} />}
            {tab === "progress" && <ProgressTab record={record} onRetry={r.reload} />}
            {tab === "team" && <TeamTab record={record} />}
            {tab === "history" && <HistoryTab record={record} />}
          </CaseSaveStateProvider>
        </main>
        }
        rail={agentOpen ? <AgentPanel learnerId={learnerId} onClose={() => setAgentOpen(false)} /> : undefined}
      />
    </StaffPage>
  );
}
