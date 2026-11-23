"use client";

/**
 * Provider Workspace — design_handoff_iep_agent
 * `01-information-architecture.md`-adjacent `/providers/me/services`.
 *
 * Reads `getIepProviderServices` (`GET /api/iep/providers/me/services`,
 * `read-models.ts`) — the provider's OWN prescriptions across every learner
 * they're assigned to (query is `providerId = claims.sub`, never a client-
 * supplied provider id), this week's sessions, and the make-up ledger. This
 * IS the provider-scoped list route the design calls for — no fallback to
 * the learner-scoped service-delivery list was needed.
 *
 * IRON RULES enforced here (see the co-located test file):
 *   1. NO billing amount, fee, or cost figure appears anywhere on this
 *      screen — the wire shape carries none, and the UI states plainly that
 *      no fee schedule exists rather than silently omitting the topic.
 *   2. Missed-learner-absent and missed-provider-cancelled render as
 *      DISTINCT chips with distinct copy — never merged into one "missed".
 *   3. A provider-cancelled session's make-up obligation is read back from
 *      the SERVER'S response (`makeupRequired`), never inferred client-side
 *      from the outcome the caller picked — the server forces this
 *      regardless of what the form sent.
 *   4. Delivered-vs-prescribed is shown per session (minutes delivered vs
 *      the prescription's session length), never blended into one score.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import {
  getProviderServices,
  logServiceDelivery,
  isCanonicalNotEnabled,
  isCanonicalRetired,
  type LogServiceDeliveryInput,
  type ServiceDeliveryWire,
  type ServicePrescriptionWire,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { useLearnerNames } from "@/lib/api/useLearnerNames";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { NotEnabledState } from "./NotEnabledState";
import { Pill } from "./Pill";
import { Freshness } from "./Freshness";
import { ReceiptChip } from "./ReceiptChip";
import { SERVICE_SESSION_OUTCOME_META } from "./tokens";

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

const OUTCOME_VALUES: LogServiceDeliveryInput["outcome"][] = [
  "delivered",
  "partial",
  "missed_learner_absent",
  "missed_provider_cancelled",
  "missed_school_closed",
  "missed_other",
];
/** Maps a wire outcome value to its message key under `providerWorkspace.outcomes.*`. */
const OUTCOME_MESSAGE_KEY: Record<LogServiceDeliveryInput["outcome"], string> = {
  delivered: "delivered",
  partial: "partial",
  missed_learner_absent: "missedLearnerAbsent",
  missed_provider_cancelled: "missedProviderCancelled",
  missed_school_closed: "missedSchoolClosed",
  missed_other: "missedOther",
};

function newSourceEventId() {
  return `web-provider-log-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function ProviderWorkspace() {
  const t = useTranslations("iep.canonical.providerWorkspace");
  const [week, setWeek] = React.useState<string | undefined>(undefined);
  const r = useResult(() => getProviderServices(week ? { week } : undefined), [week]);
  const [fetchedAt, setFetchedAt] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (r.status === "success") setFetchedAt(Date.now());
  }, [r.status, r.data]);

  const learnerIds = React.useMemo(
    () => [...new Set((r.data?.prescriptions ?? []).map((p) => p.learnerId))],
    [r.data],
  );
  const nameFor = useLearnerNames(learnerIds);

  if (r.status === "loading") {
    return (
      <div className="mx-auto max-w-[960px] p-5">
        <div aria-hidden className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      </div>
    );
  }
  if (r.status === "error") {
    if (isCanonicalNotEnabled(r.error)) return <NotEnabledState />;
    if (isCanonicalRetired(r.error)) {
      return (
        <div className="mx-auto max-w-lg p-5">
          <div role="alert" className="rounded-lg border border-default bg-card p-5">
            <h1 className="text-sm font-extrabold text-ink">This provider service view has been retired</h1>
            <p className="mt-1.5 text-xs text-ink-2">
              {r.error?.message || "This canonical route has been retired."}
            </p>
          </div>
        </div>
      );
    }
    if (isUnauthorizedError(r.error)) {
      return (
        <div className="mx-auto max-w-md p-5">
          <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-5">
            <h1 className="text-sm font-extrabold text-amber-950">Your session has expired</h1>
            <p className="mt-1.5 text-xs text-amber-900">
              Please log in again to load your assigned service prescriptions and log sessions.
            </p>
            <Link
              href="/signin"
              className="mt-3 inline-flex min-h-[40px] items-center rounded-pill bg-primary px-4 text-xs font-extrabold text-white"
            >
              Log in again
            </Link>
          </div>
        </div>
      );
    }
    if (isForbiddenError(r.error)) {
      return (
        <div className="mx-auto max-w-md p-5">
          <PermissionDenied
            title="You don't have access to the provider service workspace"
            body="Your account does not currently hold service provider access for this district. Contact your school administrator if you believe this is an error."
          />
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-lg p-5">
        <ErrorState title={t("errorBootTitle")} onRetry={r.reload} />
      </div>
    );
  }

  const data = r.data;
  if (!data) return null;

  const prescriptionsByLearner = new Map<string, ServicePrescriptionWire[]>();
  for (const p of data.prescriptions) {
    prescriptionsByLearner.set(p.learnerId, [...(prescriptionsByLearner.get(p.learnerId) ?? []), p]);
  }
  const prescriptionsById = new Map(data.prescriptions.map((p) => [p.id, p]));

  return (
    <div className="mx-auto flex max-w-[960px] flex-col gap-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold text-ink">{t("title")}</h1>
          <p className="text-sm text-muted-faint">{t("subtitle")}</p>
        </div>
        <Freshness fetchedAt={fetchedAt} onRefresh={r.reload} />
      </div>

      <div role="note" className="rounded-input border border-default bg-surface px-4 py-2.5 text-xs font-semibold text-muted-strong">
        {t("noFeeNote")}
      </div>

      <WeekPicker week={week} onChange={setWeek} />

      <AssignedLearners prescriptionsByLearner={prescriptionsByLearner} nameFor={nameFor} />

      <LogSessionForm
        prescriptions={data.prescriptions}
        makeupLedger={data.makeupLedger}
        prescriptionsById={prescriptionsById}
        onLogged={r.reload}
        nameFor={nameFor}
      />

      <ThisWeekSessions sessions={data.sessions} prescriptionsById={prescriptionsById} />

      <MakeupLedger ledger={data.makeupLedger} prescriptionsById={prescriptionsById} nameFor={nameFor} />
    </div>
  );
}

function WeekPicker({ week, onChange }: { week: string | undefined; onChange: (w: string | undefined) => void }) {
  const t = useTranslations("iep.canonical.providerWorkspace");
  return (
    <div className="flex items-center gap-2">
      <label htmlFor="pw-week" className="text-xs font-bold text-ink-2">
        {t("weekPickerLabel")}
      </label>
      <input
        id="pw-week"
        type="date"
        value={week ?? ""}
        onChange={(e) => onChange(e.target.value || undefined)}
        className="rounded-input border border-default bg-card px-2.5 py-1.5 text-xs text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
      />
      {week && (
        <button type="button" onClick={() => onChange(undefined)} className="text-xs font-bold text-ink-2 underline underline-offset-2">
          {t("weekPickerReset")}
        </button>
      )}
    </div>
  );
}

function AssignedLearners({
  prescriptionsByLearner,
  nameFor,
}: {
  prescriptionsByLearner: Map<string, ServicePrescriptionWire[]>;
  nameFor: (learnerId: string) => string | null;
}) {
  const t = useTranslations("iep.canonical.providerWorkspace");
  const tName = useTranslations("iep.canonical");
  const learnerIds = [...prescriptionsByLearner.keys()];
  return (
    <section aria-labelledby="pw-learners-heading" className="flex flex-col gap-2.5">
      <h2 id="pw-learners-heading" className="text-sm font-bold text-ink">
        {t("assignedLearnersHeading", { count: learnerIds.length })}
      </h2>
      {learnerIds.length === 0 ? (
        <EmptyState variant="compact" title={t("assignedLearnersEmptyTitle")} body={t("assignedLearnersEmptyBody")} />
      ) : (
        <ul className="grid gap-2.5 sm:grid-cols-2">
          {learnerIds.map((learnerId) => {
            const rx = prescriptionsByLearner.get(learnerId)!;
            const inForce = rx.filter((p) => !p.appliesFromScheduledVersion);
            const scheduled = rx.filter((p) => p.appliesFromScheduledVersion === true);
            return (
              <li key={learnerId} className="rounded-lg border border-default bg-card p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-ink-2">
                    {t("learnerLabel", { name: nameFor(learnerId) ?? tName("nameUnavailable") })}
                  </div>
                  <Link
                    href={`/learners/${encodeURIComponent(learnerId)}/iep`}
                    className="text-xs font-bold text-action underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                  >
                    Open IEP
                  </Link>
                </div>

                {inForce.length > 0 && (
                  <div className="mt-2">
                    <div className="text-xs font-extrabold uppercase tracking-wide text-emerald-800">
                      Current (in force)
                    </div>
                    <ul className="mt-1 flex flex-col gap-1">
                      {inForce.map((p) => (
                        <li key={p.id} className="text-xs text-muted-strong">
                          <span className="font-bold text-ink-2">{p.serviceType}</span> —{" "}
                          {t("sessionSummary", { count: p.frequencyCount, period: p.frequencyPeriod, minutes: p.sessionMinutes, groupSize: p.groupSize.replace(/_/g, " ") })}
                          <span className="ml-1.5 text-xs text-muted">
                            ({p.startDate} – {p.endDate})
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {scheduled.length > 0 && (
                  <div className="mt-2.5 rounded-input border border-sky-200 bg-sky-50/70 p-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-pill bg-sky-100 px-2 py-0.5 text-xs font-extrabold text-sky-900">
                        Upcoming (scheduled version)
                      </span>
                    </div>
                    <ul className="mt-1.5 flex flex-col gap-1">
                      {scheduled.map((p) => (
                        <li key={p.id} className="text-xs text-sky-950">
                          <span className="font-bold">{p.serviceType}</span> —{" "}
                          {t("sessionSummary", { count: p.frequencyCount, period: p.frequencyPeriod, minutes: p.sessionMinutes, groupSize: p.groupSize.replace(/_/g, " ") })}
                          <span className="ml-1.5 text-xs text-sky-800">
                            ({p.startDate} – {p.endDate})
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function ThisWeekSessions({
  sessions,
  prescriptionsById,
}: {
  sessions: ServiceDeliveryWire[];
  prescriptionsById: Map<string, ServicePrescriptionWire>;
}) {
  const t = useTranslations("iep.canonical.providerWorkspace");
  return (
    <section aria-labelledby="pw-sessions-heading" className="flex flex-col gap-2.5">
      <h2 id="pw-sessions-heading" className="text-sm font-bold text-ink">
        {t("sessionsHeading", { count: sessions.length })}
      </h2>
      {sessions.length === 0 ? (
        <EmptyState variant="compact" title={t("sessionsEmptyTitle")} body={t("sessionsEmptyBody")} />
      ) : (
        <ul className="flex flex-col gap-2">
          {sessions.map((s) => (
            <SessionRow key={s.id} delivery={s} prescription={prescriptionsById.get(s.servicePrescriptionId)} />
          ))}
        </ul>
      )}
    </section>
  );
}

function SessionRow({ delivery, prescription }: { delivery: ServiceDeliveryWire; prescription: ServicePrescriptionWire | undefined }) {
  const t = useTranslations("iep.canonical.providerWorkspace");
  const meta = SERVICE_SESSION_OUTCOME_META[delivery.outcome] ?? SERVICE_SESSION_OUTCOME_META.missed_other;
  return (
    <li className="rounded-input border border-default bg-card p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <Pill visual={meta} />
        <span className="text-xs font-bold text-ink-2">{prescription?.serviceType ?? t("unknownService")}</span>
        <span className="text-xs text-muted-faint">{new Date(delivery.scheduledFor).toLocaleString()}</span>
      </div>
      <div className="mt-1.5 text-xs text-muted-strong">
        {t("deliveredMinutes", { minutes: delivery.deliveredMinutes })}
        {prescription ? t("ofPrescribed", { minutes: prescription.sessionMinutes }) : ""}
      </div>
      {delivery.cancellationReason && <p className="mt-1 text-xs text-muted-faint">{t("reasonLine", { reason: delivery.cancellationReason })}</p>}
      {delivery.makeupRequired && (
        <p className="mt-1.5 text-xs font-bold text-amber-700">
          {t("makeupOwedBadge")}
          {delivery.makeupOfDeliveryId ? t("makeupScheduledSuffix") : ""}
        </p>
      )}
      {delivery.note && <p className="mt-1 text-xs text-muted-faint">{t("noteLine", { note: delivery.note })}</p>}
    </li>
  );
}

function MakeupLedger({
  ledger,
  prescriptionsById,
  nameFor,
}: {
  ledger: ServiceDeliveryWire[];
  prescriptionsById: Map<string, ServicePrescriptionWire>;
  nameFor: (learnerId: string) => string | null;
}) {
  const t = useTranslations("iep.canonical.providerWorkspace");
  const tName = useTranslations("iep.canonical");
  return (
    <section aria-labelledby="pw-makeup-heading" className="flex flex-col gap-2.5">
      <h2 id="pw-makeup-heading" className="text-sm font-bold text-ink">
        {t("makeupHeading", { count: ledger.length })}
      </h2>
      {ledger.length === 0 ? (
        <p className="text-xs font-semibold text-emerald-700">{t("makeupEmpty")}</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {ledger.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-2 rounded-input border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs">
              <span className="font-bold text-amber-800">{t("makeupOwedLabel")}</span>
              <span className="font-bold text-ink-2">{prescriptionsById.get(d.servicePrescriptionId)?.serviceType ?? t("unknownService")}</span>
              <span className="text-muted-faint">{t("makeupOriginally", { date: new Date(d.scheduledFor).toLocaleDateString() })}</span>
              <span className="text-muted-faint">{t("makeupLearner", { name: nameFor(d.learnerId) ?? tName("nameUnavailable") })}</span>
              <Link
                href={`/learners/${encodeURIComponent(d.learnerId)}/iep`}
                className="ml-auto font-bold text-action underline underline-offset-2"
              >
                Open IEP
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function LogSessionForm({
  prescriptions,
  makeupLedger,
  prescriptionsById,
  onLogged,
  nameFor,
}: {
  prescriptions: ServicePrescriptionWire[];
  makeupLedger: ServiceDeliveryWire[];
  prescriptionsById: Map<string, ServicePrescriptionWire>;
  onLogged: () => void;
  nameFor: (learnerId: string) => string | null;
}) {
  const t = useTranslations("iep.canonical.providerWorkspace");
  const errorText = useErrorText();
  const tName = useTranslations("iep.canonical");
  const [prescriptionId, setPrescriptionId] = React.useState("");
  const [scheduledFor, setScheduledFor] = React.useState("");
  const [outcome, setOutcome] = React.useState<LogServiceDeliveryInput["outcome"]>("delivered");
  const [deliveredMinutes, setDeliveredMinutes] = React.useState("");
  const [learnerAttended, setLearnerAttended] = React.useState(true);
  const [providerAttended, setProviderAttended] = React.useState(true);
  const [cancellationReason, setCancellationReason] = React.useState("");
  const [selectedGoalIds, setSelectedGoalIds] = React.useState<string[]>([]);
  const [makeupOfDeliveryId, setMakeupOfDeliveryId] = React.useState("");
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<
    | { kind: "success"; makeupRequired: boolean; deliveryId: string; createdAt: string }
    | { kind: "error"; message: string }
    | null
  >(null);

  const inForcePrescriptions = React.useMemo(
    () => prescriptions.filter((p) => !p.appliesFromScheduledVersion),
    [prescriptions],
  );
  const scheduledPrescriptions = React.useMemo(
    () => prescriptions.filter((p) => p.appliesFromScheduledVersion === true),
    [prescriptions],
  );
  const selectedPrescription = React.useMemo(
    () => prescriptions.find((p) => p.id === prescriptionId) ?? null,
    [prescriptions, prescriptionId],
  );
  const eligibleMakeups = React.useMemo(
    () => (selectedPrescription ? makeupLedger.filter((d) => d.learnerId === selectedPrescription.learnerId) : []),
    [selectedPrescription, makeupLedger],
  );

  const onSelectPrescription = (nextId: string) => {
    setPrescriptionId(nextId);
    setSelectedGoalIds([]);
    setMakeupOfDeliveryId("");
  };

  const toggleGoal = (goalId: string) => {
    setSelectedGoalIds((prev) =>
      prev.includes(goalId) ? prev.filter((id) => id !== goalId) : [...prev, goalId],
    );
  };

  const missed = outcome.startsWith("missed_");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prescriptionId || !scheduledFor) return;
    setBusy(true);
    setResult(null);
    try {
      const res = await logServiceDelivery({
        servicePrescriptionId: prescriptionId,
        scheduledFor: new Date(scheduledFor).toISOString(),
        outcome,
        deliveredMinutes: deliveredMinutes ? Number(deliveredMinutes) : missed ? 0 : undefined,
        learnerAttended,
        providerAttended,
        cancellationReason: cancellationReason || undefined,
        makeupOfDeliveryId: makeupOfDeliveryId || undefined,
        goalIds: selectedGoalIds.length > 0 ? selectedGoalIds : undefined,
        note: note || undefined,
        sourceEventId: newSourceEventId(),
      });
      if (res.status === "success" && res.data) {
        // Truth comes back from the server, never from the outcome the caller picked.
        setResult({
          kind: "success",
          makeupRequired: res.data.makeupRequired,
          deliveryId: res.data.id,
          createdAt: res.data.createdAt,
        });
        setScheduledFor("");
        setCancellationReason("");
        setNote("");
        setDeliveredMinutes("");
        setSelectedGoalIds([]);
        setMakeupOfDeliveryId("");
        onLogged();
      } else {
        setResult({ kind: "error", message: errorText(res.error, t("errorLogGeneric")) });
      }
    } catch {
      setResult({ kind: "error", message: t("errorUnreachable") });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="pw-log-heading" className="rounded-lg border border-default bg-card p-4">
      <h2 id="pw-log-heading" className="text-sm font-bold text-ink">
        {t("logFormHeading")}
      </h2>
      <form onSubmit={submit} className="mt-3 flex flex-col gap-3">
        <div>
          <label htmlFor="pw-rx" className="block text-xs font-bold text-ink-2">
            {t("prescriptionLabel")}
          </label>
          <select
            id="pw-rx"
            value={prescriptionId}
            onChange={(e) => onSelectPrescription(e.target.value)}
            className="mt-1 w-full max-w-md rounded-input border border-default bg-surface px-2.5 py-1.5 text-xs text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            <option value="">{t("prescriptionPlaceholder")}</option>
            {inForcePrescriptions.length > 0 && (
              <optgroup label="Current (in-force) prescriptions">
                {inForcePrescriptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {t("prescriptionOption", { service: p.serviceType, name: nameFor(p.learnerId) ?? tName("nameUnavailable") })} ({p.startDate} – {p.endDate})
                  </option>
                ))}
              </optgroup>
            )}
            {scheduledPrescriptions.length > 0 && (
              <optgroup label="Upcoming (scheduled version — not yet in effect)">
                {scheduledPrescriptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    [Upcoming — starts {p.startDate}] {t("prescriptionOption", { service: p.serviceType, name: nameFor(p.learnerId) ?? tName("nameUnavailable") })} ({p.startDate} – {p.endDate})
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          {selectedPrescription?.appliesFromScheduledVersion && (
            <p
              role="note"
              className="mt-2 max-w-md rounded-input border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950"
            >
              Upcoming prescription (scheduled version): effective {selectedPrescription.startDate} – {selectedPrescription.endDate}. Confirm you are not logging a current session against a future prescription.
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-3">
          <div>
            <label htmlFor="pw-scheduled" className="block text-xs font-bold text-ink-2">
              {t("scheduledLabel")}
            </label>
            <input
              id="pw-scheduled"
              type="datetime-local"
              value={scheduledFor}
              onChange={(e) => setScheduledFor(e.target.value)}
              className="mt-1 rounded-input border border-default bg-surface px-2.5 py-1.5 text-xs text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            />
          </div>
          <div>
            <label htmlFor="pw-outcome" className="block text-xs font-bold text-ink-2">
              {t("outcomeLabel")}
            </label>
            <select
              id="pw-outcome"
              value={outcome}
              onChange={(e) => setOutcome(e.target.value as LogServiceDeliveryInput["outcome"])}
              className="mt-1 rounded-input border border-default bg-surface px-2.5 py-1.5 text-xs text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              {OUTCOME_VALUES.map((value) => (
                <option key={value} value={value}>
                  {t(`outcomes.${OUTCOME_MESSAGE_KEY[value]}` as "outcomes.delivered")}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="pw-minutes" className="block text-xs font-bold text-ink-2">
              {t("minutesLabel")}
            </label>
            <input
              id="pw-minutes"
              type="number"
              min={0}
              value={deliveredMinutes}
              onChange={(e) => setDeliveredMinutes(e.target.value)}
              className="mt-1 w-24 rounded-input border border-default bg-surface px-2.5 py-1.5 text-xs text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            />
          </div>
        </div>

        {selectedPrescription && selectedPrescription.goalIds.length > 0 && (
          <fieldset className="flex flex-col gap-1.5 rounded-input border border-default bg-surface p-3 max-w-md">
            <legend className="px-1 text-xs font-bold text-ink-2">
              Goals addressed in this session (optional)
            </legend>
            <div className="flex flex-wrap gap-3">
              {selectedPrescription.goalIds.map((gid, index) => (
                <label key={gid} className="flex items-center gap-1.5 text-xs font-semibold text-ink-2">
                  <input
                    type="checkbox"
                    checked={selectedGoalIds.includes(gid)}
                    onChange={() => toggleGoal(gid)}
                    value={gid}
                  />
                  <span>Goal {index + 1}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {eligibleMakeups.length > 0 && (
          <div>
            <label htmlFor="pw-makeup-of" className="block text-xs font-bold text-ink-2">
              Log as make-up for an owed session (optional)
            </label>
            <select
              id="pw-makeup-of"
              value={makeupOfDeliveryId}
              onChange={(e) => setMakeupOfDeliveryId(e.target.value)}
              className="mt-1 w-full max-w-md rounded-input border border-default bg-surface px-2.5 py-1.5 text-xs text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              <option value="">Not a make-up session</option>
              {eligibleMakeups.map((d) => (
                <option key={d.id} value={d.id}>
                  {prescriptionsById.get(d.servicePrescriptionId)?.serviceType ?? t("unknownService")} — originally{" "}
                  {new Date(d.scheduledFor).toLocaleDateString()} ({d.id.slice(0, 8)})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-1.5 text-xs font-bold text-ink-2">
            <input type="checkbox" checked={learnerAttended} onChange={(e) => setLearnerAttended(e.target.checked)} />
            {t("learnerAttended")}
          </label>
          <label className="flex items-center gap-1.5 text-xs font-bold text-ink-2">
            <input type="checkbox" checked={providerAttended} onChange={(e) => setProviderAttended(e.target.checked)} />
            {t("providerAttended")}
          </label>
        </div>

        {missed && (
          <div>
            <label htmlFor="pw-cancel-reason" className="block text-xs font-bold text-ink-2">
              {t("reasonInputLabel")}
            </label>
            <input
              id="pw-cancel-reason"
              value={cancellationReason}
              onChange={(e) => setCancellationReason(e.target.value)}
              className="mt-1 w-full max-w-md rounded-input border border-default bg-surface px-2.5 py-1.5 text-xs text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            />
            {outcome === "missed_provider_cancelled" && (
              <p className="mt-1 text-xs text-amber-700">{t("cancelNote")}</p>
            )}
          </div>
        )}

        <div>
          <label htmlFor="pw-note" className="block text-xs font-bold text-ink-2">
            {t("noteLabel")}
          </label>
          <textarea
            id="pw-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            className="mt-1 w-full max-w-md rounded-input border border-default bg-surface px-2.5 py-1.5 text-xs text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          />
        </div>

        <button
          type="submit"
          disabled={busy || !prescriptionId || !scheduledFor}
          className="w-fit rounded-input bg-action px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
        >
          {busy ? t("submitBusy") : t("submit")}
        </button>
      </form>

      {result?.kind === "success" && (
        <div role="status" className="mt-2.5 flex flex-wrap items-center gap-2 text-xs font-bold text-emerald-700">
          <span>{result.makeupRequired ? t("successMakeup") : t("successNoMakeup")}</span>
          <ReceiptChip id={result.deliveryId} at={result.createdAt} label="Delivery receipt" />
          <span className="font-mono text-xs text-muted-strong">ID: {result.deliveryId}</span>
        </div>
      )}
      {result?.kind === "error" && (
        <p role="alert" className="mt-2.5 text-xs font-bold text-error">
          {result.message}
        </p>
      )}
    </section>
  );
}
