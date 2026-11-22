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
  STAFF_LINK,
  STAFF_PRIMARY_BUTTON,
  STAFF_SECONDARY_BUTTON,
  StaffChip,
  StaffNotice,
  StaffPage,
  StaffPageHeader,
  StaffSection,
  StaffStateBlock,
  type StaffTone,
} from "@/components/staff-iep/ui/StaffPage";
import {
  getStaffCaseload,
  getStaffCaseloadActions,
  isCanonicalNotEnabled,
  isCanonicalRetired,
  type StaffCaseloadActionWire,
  type StaffCaseloadRowWire,
} from "@/lib/api/iepCanonical";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { LifecycleStateChip } from "@/components/iep-canonical/LifecycleStateChip";
import { Freshness } from "@/components/iep-canonical/Freshness";
import { WorkQueueTile } from "@/components/iep-canonical/WorkQueueTile";
import {
  StaffKpiGrid,
} from "./StaffHomeChrome";

function isUnauthorizedError(error?: { code: string; ref?: string }): boolean {
  if (!error) return false;
  return (
    error.code === "SVC_401" ||
    error.code === "UNAUTHENTICATED" ||
    error.code === "UNAUTHORIZED" ||
    error.ref === "AIVO-IEP-CANONICAL-401"
  );
}

function isForbiddenError(error?: { code: string; ref?: string }): boolean {
  if (!error) return false;
  return (
    error.code === "SVC_403" ||
    error.code === "FORBIDDEN" ||
    error.code === "IEP_CAPABILITY_REQUIRED" ||
    error.ref === "AIVO-IEP-CANONICAL-403"
  );
}

const SEVERITY_TONE: Record<string, StaffTone> = {
  blocking: "danger",
  required: "warning",
  advisory: "info",
};

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

type Boot = "loading" | "ready" | "not_enabled" | "retired" | "unauthenticated" | "denied" | "error";

export function CaseManagerHome() {
  const t = useTranslations("staffIep.homes.caseload");
  const errorText = useErrorText();
  const tCommon = useTranslations("staffIep.homes.common");
  const tGlobal = useTranslations("common");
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
      if (isCanonicalRetired(caseloadR.error)) {
        setBoot("retired");
        setBootError(caseloadR.error?.message ?? null);
        return;
      }
      if (isUnauthorizedError(caseloadR.error)) {
        setBoot("unauthenticated");
        return;
      }
      if (isForbiddenError(caseloadR.error)) {
        setBoot("denied");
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
    } else if (isCanonicalRetired(actionsR.error)) {
      setBoot("retired");
      setBootError(actionsR.error?.message ?? null);
      return;
    } else if (isUnauthorizedError(actionsR.error)) {
      setBoot("unauthenticated");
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
      <StaffPage>
        <StaffPageHeader title={t("title")} purpose={t("queueSubtitle")} />
        <StaffStateBlock kind="loading" title={t("title")} />
      </StaffPage>
    );
  }
  // The honest states keep the page's identity: users should always know
  // WHERE they are, even when the answer is "not enabled here yet".
  if (boot === "not_enabled") {
    return (
      <StaffPage>
        <StaffPageHeader title={t("title")} purpose={t("queueSubtitle")} />
        <NotEnabledState />
      </StaffPage>
    );
  }
  if (boot === "retired") {
    return (
      <StaffPage width="default">
        <StaffPageHeader title={t("title")} purpose={t("queueSubtitle")} />
        <StaffNotice role="alert" tone="warning">
          {bootError || "This canonical caseload route has been retired."}
        </StaffNotice>
      </StaffPage>
    );
  }
  if (boot === "unauthenticated") {
    return (
      <StaffPage width="default">
        <StaffPageHeader title={t("title")} purpose={t("queueSubtitle")} />
        <StaffNotice
          role="alert"
          tone="warning"
          action={
            <Link href="/signin" className={STAFF_PRIMARY_BUTTON}>
              Log in again
            </Link>
          }
        >
          Your session has expired. Please log in again to load your caseload.
        </StaffNotice>
      </StaffPage>
    );
  }
  if (boot === "denied") {
    return (
      <StaffPage width="default">
        <StaffPageHeader title={t("title")} purpose={t("queueSubtitle")} />
        <PermissionDenied
          title="You don't have access to the case manager home"
          body="Your account does not currently hold case-manager caseload access. Contact your school administrator if you believe this is an error."
        />
      </StaffPage>
    );
  }
  if (boot === "error") {
    return (
      <StaffPage width="default">
        <StaffPageHeader title={t("title")} purpose={t("queueSubtitle")} />
        <StaffStateBlock
          kind="unavailable"
          title={t("loadErrorTitle")}
          body={bootError ?? undefined}
          retryLabel={tGlobal("actions.tryAgain")}
          onRetry={load}
        />
      </StaffPage>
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
    <StaffPage>
      <StaffPageHeader
        title={t("title")}
        purpose={
          openCount === null
            ? t("subtitleActionsUnavailable", { learners: caseload.length })
            : t("subtitle", { learners: caseload.length, actions: openCount })
        }
        meta={<Freshness fetchedAt={fetchedAt} onRefresh={load} />}
        actions={<button type="button" className={STAFF_SECONDARY_BUTTON} onClick={load}>{tGlobal("actions.tryAgain")}</button>}
      />

      {actionsUnavailable && (
        <StaffNotice
          tone="warning"
          role="alert"
          action={<button type="button" className={STAFF_SECONDARY_BUTTON} onClick={load}>{tGlobal("actions.tryAgain")}</button>}
        >
          {t("actionsUnavailable", { reason: actionsUnavailable })}
        </StaffNotice>
      )}

      <StaffSection bodyClassName="min-w-0">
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
      </StaffSection>

      <StaffSection id="staff-cm-queue" headingId="staff-cm-queue-heading" title={t("queueTitle")} description={t("queueSubtitle")} bodyClassName="min-w-0">

        {caseload.length === 0 ? (
          <StaffStateBlock kind="empty" title={t("emptyTitle")} body={t("emptyBody")} />
        ) : actions !== null && actions.length === 0 ? (
          <StaffStateBlock kind="empty" title={t("allClearTitle")} body={t("allClearBody", { count: caseload.length })} />
        ) : actions === null ? null : (
          <ul className="flex min-w-0 flex-col gap-2">
            {actions.map((a, i) => (
              <ActionRow key={`${a.learnerId}-${a.kind}-${i}`} action={a} caseloadRow={rowByLearner.get(a.learnerId)} now={now} />
            ))}
          </ul>
        )}
      </StaffSection>

      <p className="text-xs text-muted-strong">
        <Link
          href="/staff/me/caseload"
          className={STAFF_LINK}
        >
          {t("fullCenterLink")}
        </Link>{" "}
        {t("fullCenterNote")}
      </p>
    </StaffPage>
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
  const dueMs = action.dueAt === null ? null : new Date(action.dueAt).getTime();
  const urgent = dueMs !== null && dueMs - now <= WEEK_MS;

  return (
    <li className="flex min-w-0 flex-wrap items-center gap-3 rounded-card border border-default bg-card p-4">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-ink">
            {action.learnerName ?? caseloadRow?.learnerName ?? tName("nameUnavailable")}
          </span>
          {caseloadRow ? (
            <LifecycleStateChip state={caseloadRow.lifecycleState} />
          ) : (
            <span className="text-xs font-bold text-muted-strong">{tCm("lifecycleUnavailable")}</span>
          )}
        </div>
        <div className="mt-1 flex min-w-0 flex-wrap items-center gap-2 text-xs">
          <StaffChip tone={SEVERITY_TONE[action.severity] ?? "info"}>
            {tCm(`severity.${action.severity}` as "severity.advisory")}
          </StaffChip>
          <span className="min-w-0 break-words text-xs font-bold text-muted-strong">
            {tCm(`kind.${action.kind}` as "kind.deadline")}
          </span>
          <span className="min-w-0 break-words text-ink-2">{action.description}</span>
        </div>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2.5">
        <StaffChip tone={dueMs !== null && dueMs < now ? "danger" : urgent ? "warning" : "neutral"}>
          {dueMs === null
            ? t("noDueDate")
            : dueMs < now
              ? t("overdue", { date: new Date(dueMs).toLocaleDateString() })
              : t("dueBy", { date: new Date(dueMs).toLocaleDateString() })}
        </StaffChip>
        <Link
          href={`/learners/${encodeURIComponent(action.learnerId)}/iep`}
          className={STAFF_PRIMARY_BUTTON}
        >
          {t("openCase")}
        </Link>
      </div>
    </li>
  );
}
