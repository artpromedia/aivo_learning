"use client";

/**
 * /parent/focus with Focus off for the tenant. New starts, purchase, pairing
 * and policy are gone, but a session that is still holding a learner keeps its
 * release control (rollout never gates release or settlement) and the history
 * stays readable. Deep link `?learner=` is honored against the parent's
 * AUTHORIZED learner list, as in the Focus Center.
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
import { FocusActiveSessionPanel } from "./FocusActiveSessionPanel";
import { FocusSessionHistoryCard } from "./FocusSessionHistoryCard";

export function FocusPausedView({ initialLearnerId }: { initialLearnerId?: string }) {
  const t = useTranslations("parent.focus");
  const tc = useTranslations("common");
  const { status, errorCode, reload, learners, activeLearner, setActiveLearnerId } = useParentLearners();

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

  if (status === "loading") return <Loading label={tc("states.loading")} />;
  if (status === "error") return <ErrorState code={errorCode} onRetry={reload} />;

  const header = (
    <>
      <h1 className="font-heading text-2xl font-bold text-ink">{t("paused.title")}</h1>
      <p className="mt-1 text-sm text-ink-2">{t("paused.body")}</p>
    </>
  );
  if (learners.length === 0 || !activeLearner) {
    return (
      <div>
        {header}
        <div className="mt-5">
          <EmptyState title={t("emptyTitle")} body={t("paused.emptyBody")} />
        </div>
      </div>
    );
  }

  const deviceRows = devices.status === "success" ? (devices.data ?? []) : [];
  const active = sessions.status === "success" ? (sessions.data?.active ?? []) : [];
  const history = sessions.status === "success" ? (sessions.data?.history ?? []) : [];
  // Settled-but-unverified sessions keep their release rails, as in the Focus Center.
  const railSessions = [...active, ...history.filter((row) => row.recoveryRequired === true)];

  return (
    <div data-testid="focus-paused">
      {header}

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
                  "min-h-[44px] rounded-pill border px-4 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action",
                  on ? "border-action bg-action text-white" : "border-default bg-card text-muted-strong hover:bg-surface",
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
          {/* A loading or FAILED session read is never rendered as "no active session". */}
          {(sessions.status === "loading" || devices.status === "loading") && <Loading label={tc("states.loading")} />}
          {sessions.status === "error" && (
            <ErrorState code={sessions.error?.code} onRetry={sessions.reload} />
          )}
          {devices.status === "error" && (
            <ErrorState code={devices.error?.code} onRetry={devices.reload} />
          )}
          {sessions.status === "success" && devices.status !== "loading" && (
            <FocusActiveSessionPanel
              learnerId={learnerId}
              learnerName={learnerName}
              sessions={railSessions}
              devices={deviceRows}
              onChanged={reloadDeviceState}
            />
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {sessions.status === "success" && (
            <FocusSessionHistoryCard history={history} devices={deviceRows} learnerName={learnerName} />
          )}
        </div>
      </div>
    </div>
  );
}
