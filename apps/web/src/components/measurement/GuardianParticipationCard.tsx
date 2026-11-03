"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { MeasurementParticipation } from "@/lib/api/measurement";
import { useResult } from "@/lib/api/useResult";
import { ConfirmDialog } from "@/components/states/ConfirmDialog";
import { Loading } from "@/components/states/Loading";

const EVIDENCE_CLASSES = [
  "independent",
  "supported",
  "barrier",
  "unassessed",
] as const;

const STAGE_LABELS: Record<string, string> = {
  eligible: "measurementStages.eligible",
  invited: "measurementStages.invited",
  consented: "measurementStages.consented",
  enrolled: "measurementStages.enrolled",
  activated: "measurementStages.activated",
  assessed: "measurementStages.assessed",
  retained: "measurementStages.retained",
};
const EXIT_LABELS: Record<string, string> = {
  withdrawn: "measurementExits.withdrawn",
  excluded: "measurementExits.excluded",
  lost_to_follow_up: "measurementExits.lostToFollowUp",
};

function purposeLabel(
  purpose: MeasurementParticipation["protocol"]["purpose"],
  t: (key: string) => string,
  labels: (key: string) => string,
) {
  return purpose === "operational_pilot"
    ? t("operationalPilot")
    : purpose === "research_study" ? t("researchStudy") : labels("other");
}

function translatedLabel(value: string, labels: Record<string, string>, t: (key: string) => string) {
  return t(labels[value] ?? "other");
}

function conflictCode(code: string) {
  return code === "SVC_409" || code === "ILLEGAL_TRANSITION" || code === "VERSION_CONFLICT";
}

export function GuardianParticipationCard({ learnerId }: { learnerId: string }) {
  const t = useTranslations("measurement");
  const labels = useTranslations("productSuccessLabels");
  const format = useFormatter();
  const result = useResult(() => api.getLearnerMeasurementParticipation(learnerId), [learnerId]);
  const [confirming, setConfirming] = React.useState<MeasurementParticipation | null>(null);
  const [pendingId, setPendingId] = React.useState<string | null>(null);
  const [receiptByParticipant, setReceiptByParticipant] = React.useState<Record<string, unknown>>({});
  const [errorByParticipant, setErrorByParticipant] = React.useState<Record<string, string>>({});
  const [staleParticipantId, setStaleParticipantId] = React.useState<string | null>(null);
  const requestInFlight = React.useRef(false);

  const withdraw = async () => {
    if (!confirming || requestInFlight.current) return;
    const participant = confirming;
    requestInFlight.current = true;
    setPendingId(participant.participantId);
    setErrorByParticipant((current) => ({ ...current, [participant.participantId]: "" }));
    setStaleParticipantId(null);
    try {
      const response = await api.withdrawLearnerMeasurementParticipation(learnerId, participant.participantId);
      const receipt = response.data?.participant;
      if (response.status === "success" && receipt) {
        setReceiptByParticipant((current) => ({
          ...current,
          [participant.participantId]: receipt,
        }));
        setConfirming(null);
      } else if (conflictCode(response.error?.code ?? "")) {
        setStaleParticipantId(participant.participantId);
      } else {
        setErrorByParticipant((current) => ({
          ...current,
          [participant.participantId]: response.error?.code ?? "SERVICE_UNAVAILABLE",
        }));
      }
    } finally {
      requestInFlight.current = false;
      setPendingId(null);
    }
  };

  if (result.status === "loading") {
    return (
      <section data-testid="measurement-participation-card" className="rounded-md border border-default bg-card p-4 sm:p-5">
        <h2 className="mb-3 font-heading text-lg font-bold text-ink">{t("participation")}</h2>
        <Loading label={t("loading")} card={false} />
      </section>
    );
  }

  const participants = result.status === "success" ? result.data?.participants : undefined;
  if (result.status === "error" || !participants) {
    const forbidden = result.error?.code === "SVC_403" || result.error?.code === "FORBIDDEN";
    return (
      <section data-testid="measurement-participation-card" className="rounded-md border border-default bg-card p-4 sm:p-5">
        <h2 className="mb-3 font-heading text-lg font-bold text-ink">{t("participation")}</h2>
        <p role="alert" className="text-sm text-muted">{forbidden ? t("participationForbidden") : t("participationUnavailable")}</p>
        {!forbidden && (
          <button
            type="button"
            onClick={result.reload}
            className="mt-3 min-h-11 rounded-sm border border-default px-4 text-sm font-bold text-ink hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            {t("reloadLatest")}
          </button>
        )}
      </section>
    );
  }

  if (participants.length === 0) return null;

  return (
    <>
      <section data-testid="measurement-participation-card" className="rounded-md border border-default bg-card p-4 sm:p-5">
        <h2 className="mb-4 font-heading text-lg font-bold text-ink">{t("participation")}</h2>
        <div className="space-y-4">
          {participants.map((participant) => {
            const windows = [...new Set(participant.observationCounts.map((item) => item.window))];
            const receipt = receiptByParticipant[participant.participantId];
            const hasReceipt = receipt !== undefined && receipt !== null;
            const receiptRecord = receipt && typeof receipt === "object" ? receipt as Record<string, unknown> : {};
            const receiptExit = typeof receiptRecord.exit === "string" ? receiptRecord.exit : "withdrawn";
            const receiptTime = [receiptRecord.exitAt, receiptRecord.updatedAt, receiptRecord.createdAt]
              .find((value): value is string => typeof value === "string" && !Number.isNaN(Date.parse(value)));
            const errorCode = errorByParticipant[participant.participantId];
            return (
              <article key={participant.participantId} className="rounded-md border border-default p-4">
                <h3 className="font-bold text-ink">{participant.protocol.title}</h3>
                <p className="mt-1 text-sm text-muted">{purposeLabel(participant.protocol.purpose, t, labels)}</p>
                <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="font-semibold text-muted">{t("consentPurpose")}</dt>
                    <dd className="whitespace-pre-wrap text-ink-2">{participant.protocol.consentPurpose ?? t("notReported")}</dd>
                  </div>
                  <div><dt className="font-semibold text-muted">{t("stage")}</dt><dd className="text-ink-2">{translatedLabel(participant.stage, STAGE_LABELS, labels)}</dd></div>
                  <div><dt className="font-semibold text-muted">{t("exit")}</dt><dd className="text-ink-2">{participant.exit ? translatedLabel(participant.exit, EXIT_LABELS, labels) : t("notExited")}</dd></div>
                  {participant.exitReason?.startsWith("guardian_withdrawal") && (
                    <div><dt className="font-semibold text-muted">{t("exitReason")}</dt><dd className="text-ink-2">{labels("guardianWithdrawalReason")}</dd></div>
                  )}
                </dl>
                <div className="mt-4">
                  <h4 className="mb-2 text-sm font-bold text-ink">{t("observations")}</h4>
                  {windows.length === 0 ? (
                    <p className="text-sm text-muted">{t("noObservations")}</p>
                  ) : (
                    <div className="space-y-3">
                      {windows.map((window) => (
                        <div key={window} className="rounded-md bg-surface p-3">
                          <h5 className="mb-2 text-xs font-bold text-muted">{t("window")}: {window}</h5>
                          <dl className="grid gap-2 text-xs sm:grid-cols-2">
                            {EVIDENCE_CLASSES.map((evidenceClass) => {
                              const count = participant.observationCounts.find(
                                (item) => item.window === window && item.evidenceClass === evidenceClass,
                              )?.count;
                              const labelKey = evidenceClass === "barrier"
                                ? "accessBarrier"
                                : evidenceClass === "unassessed" ? "notAssessed" : evidenceClass;
                              return (
                                <div key={evidenceClass} className="flex justify-between gap-3">
                                  <dt className="text-muted">{t(labelKey)}</dt>
                                  <dd className="font-bold text-ink-2">{count === undefined ? t("notReported") : count}</dd>
                                </div>
                              );
                            })}
                          </dl>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                {staleParticipantId === participant.participantId && (
                  <div role="alert" className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                    <p>{t("withdrawStale")}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setStaleParticipantId(null);
                        result.reload();
                      }}
                      className="mt-2 min-h-11 rounded-sm border border-amber-700 px-3 font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                    >
                      {t("reloadLatest")}
                    </button>
                  </div>
                )}
                {errorCode && (
                  <p role="alert" className="mt-3 rounded-md border border-journey-status-failure-border bg-journey-status-failure-bg p-3 text-sm text-journey-status-failure-fg">
                    {errorCode === "SVC_403" || errorCode === "FORBIDDEN"
                      ? t("participationForbidden")
                      : t("withdrawUnavailable")}
                  </p>
                )}
                {hasReceipt && (
                  <div role="status" className="mt-3 rounded-md border border-emerald-300 bg-emerald-50 p-3">
                    <h4 className="text-sm font-bold text-emerald-900">{t("withdrawalRecorded")}</h4>
                    <dl className="mt-2 grid gap-2 text-sm text-emerald-900">
                      <div><dt className="font-semibold">{t("exit")}</dt><dd>{translatedLabel(receiptExit, EXIT_LABELS, labels)}</dd></div>
                      {receiptTime && (
                        <div><dt className="font-semibold">{labels("recordedAt")}</dt><dd><time dateTime={receiptTime}>{format.dateTime(new Date(receiptTime), { dateStyle: "medium", timeStyle: "short" })}</time></dd></div>
                      )}
                      <div><dd>{labels("pastObservationsKept")}</dd></div>
                    </dl>
                  </div>
                )}
                {!participant.exit && !hasReceipt && (
                  <button
                    type="button"
                    disabled={pendingId === participant.participantId}
                    onClick={() => setConfirming(participant)}
                    className="mt-4 min-h-11 rounded-sm bg-action px-4 text-sm font-bold text-action-fg hover:bg-action-hover disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                  >
                    {t("withdraw")}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </section>
      <ConfirmDialog
        open={!!confirming}
        onClose={() => setConfirming(null)}
        onConfirm={withdraw}
        title={t("withdrawTitle")}
        body={t("withdrawBody")}
        confirmLabel={t("confirmWithdraw")}
        cancelLabel={t("cancel")}
        tone="primary"
        loading={!!confirming && pendingId === confirming.participantId}
      />
    </>
  );
}
