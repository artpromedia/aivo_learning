"use client";

/**
 * `/staff/caseload` — W4 §4.1 case-manager role home.
 *
 * COMPOSED OVER the same canonical reads as `CaseManagerCenter`
 * (`/staff/me/caseload`): `getStaffCaseload` + `getStaffCaseloadActions`
 * from `@/lib/api/iepCanonical`. The existing center route is untouched —
 * extraction of its internals would destabilize a shipped screen for no
 * data gain, so this home recomposes the READ layer under the W4 layout
 * grammar (headline → KPI grid → next-action queue → honest states) and
 * cross-links the full center for the per-learner evidence-gap fan-out
 * that only it performs.
 *
 * Honesty rules enforced here (w4-spec §10.4, prompt):
 *   - Every KPI number is derived from the rows the reads actually
 *     returned this render — no target numbers, no placeholder counts.
 *   - When the actions read fails, every action-derived KPI renders
 *     `count: null` with the backend's reason (never 0), and a §3.4-style
 *     banner names the failure with a real Retry.
 *   - The queue keeps the server's own ordering (pre-sorted by `dueAt`,
 *     nulls last) and the server's own categorical `severity` — no
 *     client-side blended score.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import {
  getStaffCaseload,
  getStaffCaseloadActions,
  isCanonicalNotEnabled,
  type StaffCaseloadActionWire,
  type StaffCaseloadRowWire,
} from "@/lib/api/iepCanonical";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { LifecycleStateChip } from "@/components/iep-canonical/LifecycleStateChip";
import { WorkQueueTile } from "@/components/iep-canonical/WorkQueueTile";
import {
  DuePill,
  HomeSkeleton,
  PartialReadBanner,
  StaffHomeHeader,
  StaffKpiGrid,
  StaffQueueHeader,
} from "./StaffHomeChrome";

const SEVERITY_COLOR: Record<string, { text: string; bg: string }> = {
  blocking: { text: "#B91C1C", bg: "#FEECEB" },
  required: { text: "#B45309", bg: "#FEF7E6" },
  advisory: { text: "#075985", bg: "#E0F2FE" },
};

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

type Boot = "loading" | "ready" | "not_enabled" | "error";

export function CaseManagerHome() {
  const t = useTranslations("staffIep.homes.caseload");
  const errorText = useErrorText();
  const tCommon = useTranslations("staffIep.homes.common");
  const [boot, setBoot] = React.useState<Boot>("loading");
  const [bootError, setBootError] = React.useState<string | null>(null);
  const [caseload, setCaseload] = React.useState<StaffCaseloadRowWire[]>([]);
  const [actions, setActions] = React.useState<StaffCaseloadActionWire[] | null>(null);
  const [actionsUnavailable, setActionsUnavailable] = React.useState<string | null>(null);
  const [fetchedAt, setFetchedAt] = React.useState<number | null>(null);

  const load = React.useCallback(async () => {
    setBoot("loading");
    setBootError(null);
    setActionsUnavailable(null);

    const [caseloadR, actionsR] = await Promise.all([getStaffCaseload(), getStaffCaseloadActions()]);

    if (caseloadR.status !== "success") {
      if (isCanonicalNotEnabled(caseloadR.error)) {
        setBoot("not_enabled");
        return;
      }
      setBoot("error");
      setBootError(caseloadR.error?.message ?? null);
      return;
    }

    setCaseload(caseloadR.data ?? []);
    if (actionsR.status === "success") {
      setActions(actionsR.data ?? []);
    } else if (isCanonicalNotEnabled(actionsR.error)) {
      setBoot("not_enabled");
      return;
    } else {
      setActions(null);
      setActionsUnavailable(errorText(actionsR.error, tCommon("reasonUnavailable")));
    }
    setFetchedAt(Date.now());
    setBoot("ready");
    // `tCommon` intentionally excluded (fallback copy only) — same rationale
    // as CaseManagerCenter's load callback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  if (boot === "loading") {
    return (
      <div className="mx-auto max-w-[1040px] p-5">
        <HomeSkeleton />
      </div>
    );
  }
  // The honest states keep the page's identity: users should always know
  // WHERE they are, even when the answer is "not enabled here yet".
  if (boot === "not_enabled") {
    return (
      <div className="mx-auto max-w-[1040px] p-5">
        <h1 className="font-heading text-xl font-bold text-ink">{t("title")}</h1>
        <NotEnabledState />
      </div>
    );
  }
  if (boot === "error") {
    return (
      <div className="mx-auto max-w-lg p-5">
        <h1 className="font-heading text-xl font-bold text-ink">{t("title")}</h1>
        <div className="mt-4">
          <ErrorState title={t("loadErrorTitle")} body={bootError ?? undefined} onRetry={load} />
        </div>
      </div>
    );
  }

  const now = Date.now();
  const blockingCount = actions === null ? null : actions.filter((a) => a.severity === "blocking").length;
  const dueSoonCount =
    actions === null
      ? null
      : actions.filter((a) => a.dueAt !== null && new Date(a.dueAt).getTime() - now <= WEEK_MS).length;
  const openCount = actions === null ? null : actions.length;
  const kpiUnavailableReason = actionsUnavailable ?? undefined;

  const rowByLearner = new Map(caseload.map((r) => [r.learnerId, r]));

  return (
    <div className="mx-auto flex max-w-[1040px] flex-col gap-5 p-5">
      <StaffHomeHeader
        title={t("title")}
        subtitle={
          openCount === null
            ? t("subtitleActionsUnavailable", { learners: caseload.length })
            : t("subtitle", { learners: caseload.length, actions: openCount })
        }
        fetchedAt={fetchedAt}
        onRefresh={load}
      />

      {actionsUnavailable && (
        <PartialReadBanner
          text={t("actionsUnavailable", { reason: actionsUnavailable })}
          retryLabel={tCommon("retry")}
          onRetry={load}
        />
      )}

      <StaffKpiGrid>
        <WorkQueueTile
          label={t("kpi.openActions")}
          count={openCount}
          unavailableReason={kpiUnavailableReason}
          deepLink="#staff-cm-queue"
          tone={openCount !== null && openCount > 0 ? "amber" : "neutral"}
        />
        <WorkQueueTile
          label={t("kpi.blocking")}
          count={blockingCount}
          unavailableReason={kpiUnavailableReason}
          deepLink="#staff-cm-queue"
          tone={blockingCount !== null && blockingCount > 0 ? "red" : "neutral"}
        />
        <WorkQueueTile
          label={t("kpi.dueSoon")}
          count={dueSoonCount}
          unavailableReason={kpiUnavailableReason}
          deepLink="#staff-cm-queue"
          tone={dueSoonCount !== null && dueSoonCount > 0 ? "amber" : "neutral"}
        />
        <WorkQueueTile label={t("kpi.caseload")} count={caseload.length} deepLink="#staff-cm-queue" />
      </StaffKpiGrid>

      <section aria-labelledby="staff-cm-queue" className="flex flex-col gap-2.5">
        <StaffQueueHeader id="staff-cm-queue" title={t("queueTitle")} subtitle={t("queueSubtitle")} />

        {caseload.length === 0 ? (
          <EmptyState title={t("emptyTitle")} body={t("emptyBody")} />
        ) : actions !== null && actions.length === 0 ? (
          <EmptyState title={t("allClearTitle")} body={t("allClearBody", { count: caseload.length })} />
        ) : actions === null ? null : (
          <ul className="flex flex-col gap-2">
            {actions.map((a, i) => (
              <ActionRow key={`${a.learnerId}-${a.kind}-${i}`} action={a} caseloadRow={rowByLearner.get(a.learnerId)} now={now} />
            ))}
          </ul>
        )}
      </section>

      <p className="text-[12.5px] text-muted-strong">
        <Link
          href="/staff/me/caseload"
          className="font-extrabold text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t("fullCenterLink")}
        </Link>{" "}
        {t("fullCenterNote")}
      </p>
    </div>
  );
}

function ActionRow({
  action,
  caseloadRow,
  now,
}: {
  action: StaffCaseloadActionWire;
  caseloadRow: StaffCaseloadRowWire | undefined;
  now: number;
}) {
  const t = useTranslations("staffIep.homes.caseload");
  const tCm = useTranslations("iep.canonical.caseManager");
  const tName = useTranslations("iep.canonical");
  const sev = SEVERITY_COLOR[action.severity] ?? SEVERITY_COLOR.advisory;
  const dueMs = action.dueAt === null ? null : new Date(action.dueAt).getTime();
  const urgent = dueMs !== null && dueMs - now <= WEEK_MS;

  return (
    <li className="flex flex-wrap items-center gap-3 rounded-[16px] border border-default bg-card p-4">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-extrabold text-ink">
            {action.learnerName ?? caseloadRow?.learnerName ?? tName("nameUnavailable")}
          </span>
          {caseloadRow ? (
            <LifecycleStateChip state={caseloadRow.lifecycleState} />
          ) : (
            <span className="text-[11px] font-bold text-muted-faint">{tCm("lifecycleUnavailable")}</span>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-[12.5px]">
          <span
            className="inline-flex items-center rounded-pill px-2 py-0.5 text-[10.5px] font-extrabold"
            style={{ color: sev.text, backgroundColor: sev.bg }}
          >
            {tCm(`severity.${action.severity}` as "severity.advisory")}
          </span>
          <span className="text-[10.5px] font-extrabold uppercase tracking-wide text-muted-faint">
            {tCm(`kind.${action.kind}` as "kind.deadline")}
          </span>
          <span className="text-ink-2">{action.description}</span>
        </div>
      </div>
      <div className="flex items-center gap-2.5">
        <DuePill
          label={
            dueMs === null
              ? t("noDueDate")
              : dueMs < now
                ? t("overdue", { date: new Date(dueMs).toLocaleDateString() })
                : t("dueBy", { date: new Date(dueMs).toLocaleDateString() })
          }
          urgent={urgent}
        />
        <Link
          href={`/learners/${encodeURIComponent(action.learnerId)}/iep`}
          className="inline-flex min-h-[40px] items-center rounded-pill bg-primary px-4 text-[12.5px] font-extrabold text-white transition-colors hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {t("openCase")}
        </Link>
      </div>
    </li>
  );
}
