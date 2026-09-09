"use client";

/**
 * FocusCenterView — /parent/focus (design board 1c). Composition:
 * learner selector → entitlement card → right-now (active session) →
 * linked devices → pair a device → schedule & limits (policy) → recent
 * activity → security & privacy explainer. Deep link `?learner=` is
 * honored against the parent's AUTHORIZED learner list (never blindly).
 * Desktop uses the 1.35fr/1fr grid from doc 11; phone stacks.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { useParentLearners } from "@/components/parent/ParentLearnerContext";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { cn } from "@/lib/cn";
import { FocusEntitlementCard } from "@/components/parent/focus/FocusEntitlementCard";
import { FocusActiveSessionPanel } from "@/components/parent/focus/FocusActiveSessionPanel";
import { FocusDevicesCard } from "@/components/parent/focus/FocusDevicesCard";
import { FocusPairingPanel } from "@/components/parent/focus/FocusPairingPanel";
import { FocusPolicyCard } from "@/components/parent/focus/FocusPolicyCard";
import { FocusSessionHistoryCard } from "@/components/parent/focus/FocusSessionHistoryCard";
import { FocusPrivacyCard } from "@/components/parent/focus/FocusPrivacyCard";

export function FocusCenterView({
  tenantId,
  initialLearnerId,
  checkoutReturn,
}: {
  tenantId: string;
  /** `?learner=` deep link (also the checkout return target). */
  initialLearnerId?: string;
  /** `?purchase=success|canceled` from the Stripe checkout route. */
  checkoutReturn?: "success" | "canceled" | null;
}) {
  const t = useTranslations("parent.focus");
  const tc = useTranslations("common");
  const { status, learners, activeLearner, setActiveLearnerId } = useParentLearners();

  // Honor the deep link ONCE, and only for an authorized learner.
  const applied = React.useRef(false);
  React.useEffect(() => {
    if (applied.current || !initialLearnerId || status !== "success") return;
    applied.current = true;
    if (learners.some((l) => l.id === initialLearnerId)) setActiveLearnerId(initialLearnerId);
  }, [initialLearnerId, status, learners, setActiveLearnerId]);

  const learnerId = activeLearner?.id ?? "";
  const learnerName = activeLearner?.firstName ?? tc("aLearner");
  const devices = useResult(
    () => (learnerId ? api.listFocusDevices(learnerId) : Promise.resolve({ status: "success" as const, data: [] })),
    [learnerId],
  );
  const sessions = useResult(
    () =>
      learnerId
        ? api.listFocusSessions(learnerId)
        : Promise.resolve({ status: "success" as const, data: { active: [], history: [] } }),
    [learnerId],
  );
  const reloadDeviceState = () => {
    devices.reload();
    sessions.reload();
  };

  // Audit F11: the "right now" panel must stay CURRENT without the parent
  // reloading the page. Bounded, visibility-aware: one refresh a minute,
  // only while this tab is visible, on top of the action-driven reloads.
  const sessionsReload = sessions.reload;
  const devicesReload = devices.reload;
  React.useEffect(() => {
    if (!learnerId) return;
    const tick = () => {
      if (document.visibilityState === "visible") {
        sessionsReload();
        devicesReload();
      }
    };
    const interval = setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [learnerId, sessionsReload, devicesReload]);

  if (status === "loading") return <Loading label={tc("states.loading")} />;
  if (status === "error") return <ErrorState retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  if (learners.length === 0 || !activeLearner) {
    return <EmptyState title={t("emptyTitle")} body={t("emptyBody")} />;
  }

  const deviceRows = devices.status === "success" ? (devices.data ?? []) : [];
  const active = sessions.status === "success" ? (sessions.data?.active ?? []) : [];
  const history = sessions.status === "success" ? (sessions.data?.history ?? []) : [];
  // Settled-but-unverified sessions keep their release/recovery rails: a
  // device that may still be holding the learner is exactly what the rails
  // exist for, and it stopped being "active" BY settling unverified.
  const stranded = history.filter((row) => row.recoveryRequired === true);
  const railSessions = [...active, ...stranded];
  const hasPadDevice = deviceRows.some((d) => d.managementMode === "aivo_pad" || d.entitlementSource === "device_included");

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle")}</p>

      {/* Learner selector (the existing switcher pattern). */}
      {learners.length > 1 && (
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={t("learnerSelector")}>
          {learners.map((l) => {
            const on = l.id === activeLearner.id;
            return (
              <button
                key={l.id}
                type="button"
                aria-pressed={on}
                onClick={() => setActiveLearnerId(l.id)}
                className={cn(
                  "min-h-[44px] rounded-pill border px-4 text-[13px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  on ? "border-primary bg-primary text-white" : "border-default bg-card text-muted-strong hover:bg-surface",
                )}
              >
                {l.firstName}
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-5 grid items-start gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className="flex min-w-0 flex-col gap-4">
          <FocusEntitlementCard
            learnerId={learnerId}
            tenantId={tenantId}
            learnerName={learnerName}
            checkoutReturn={checkoutReturn}
            hasPadDevice={hasPadDevice}
          />
          {/* Audit F11: a loading or FAILED session read is never rendered
              as "no active session" — unknown is its own state. */}
          {sessions.status === "loading" && <Loading label={tc("states.loading")} />}
          {sessions.status === "error" && (
            <ErrorState onRetry={sessions.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
          )}
          {sessions.status === "success" && (
            <FocusActiveSessionPanel
              learnerId={learnerId}
              learnerName={learnerName}
              sessions={railSessions}
              devices={deviceRows}
              onChanged={reloadDeviceState}
            />
          )}
          {devices.status === "loading" && <Loading label={tc("states.loading")} />}
          {devices.status === "error" && (
            <ErrorState onRetry={devices.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
          )}
          {devices.status === "success" && (
            <FocusDevicesCard
              learnerId={learnerId}
              learnerName={learnerName}
              devices={deviceRows}
              history={history}
              onChanged={reloadDeviceState}
            />
          )}
          <FocusPairingPanel learnerId={learnerId} learnerName={learnerName} onLinked={reloadDeviceState} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <FocusPolicyCard learnerId={learnerId} learnerName={learnerName} />
          <FocusSessionHistoryCard history={history} devices={deviceRows} learnerName={learnerName} />
          <FocusPrivacyCard />
        </div>
      </div>
    </div>
  );
}
