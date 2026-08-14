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
import {
  getProviderServices,
  logServiceDelivery,
  isCanonicalNotEnabled,
  type LogServiceDeliveryInput,
  type ServiceDeliveryWire,
  type ServicePrescriptionWire,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "./NotEnabledState";
import { Pill } from "./Pill";
import { Freshness } from "./Freshness";
import { SERVICE_SESSION_OUTCOME_META } from "./tokens";

const OUTCOMES: { value: LogServiceDeliveryInput["outcome"]; label: string }[] = [
  { value: "delivered", label: "Delivered" },
  { value: "partial", label: "Partially delivered" },
  { value: "missed_learner_absent", label: "Missed — learner absent" },
  { value: "missed_provider_cancelled", label: "Missed — I cancelled" },
  { value: "missed_school_closed", label: "Missed — school closed" },
  { value: "missed_other", label: "Missed — other reason" },
];

function newSourceEventId() {
  return `web-provider-log-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function ProviderWorkspace() {
  const [week, setWeek] = React.useState<string | undefined>(undefined);
  const r = useResult(() => getProviderServices(week ? { week } : undefined), [week]);
  const [fetchedAt, setFetchedAt] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (r.status === "success") setFetchedAt(Date.now());
  }, [r.status, r.data]);

  if (r.status === "loading") {
    return (
      <div className="mx-auto max-w-[960px] p-5">
        <div aria-hidden className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-[16px] bg-slate-100" />
          ))}
        </div>
      </div>
    );
  }
  if (r.status === "error") {
    if (isCanonicalNotEnabled(r.error)) return <NotEnabledState />;
    return (
      <div className="mx-auto max-w-lg p-5">
        <ErrorState title="Could not load your service workspace" body={r.error?.message} onRetry={r.reload} />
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
          <h1 className="font-heading text-xl font-bold text-ink">Provider workspace</h1>
          <p className="text-[13px] text-muted-faint">
            Your assigned learners, this week&apos;s sessions, and the make-up ledger.
          </p>
        </div>
        <Freshness fetchedAt={fetchedAt} onRefresh={r.reload} />
      </div>

      <div role="note" className="rounded-input border border-default bg-surface px-4 py-2.5 text-[12px] font-semibold text-muted-strong">
        No fee schedule exists in this account — session cost, billing amounts, and reimbursement figures are never
        shown on this screen because none is ever sent to it.
      </div>

      <WeekPicker week={week} onChange={setWeek} />

      <AssignedLearners prescriptionsByLearner={prescriptionsByLearner} />

      <LogSessionForm prescriptions={data.prescriptions} onLogged={r.reload} />

      <ThisWeekSessions sessions={data.sessions} prescriptionsById={prescriptionsById} />

      <MakeupLedger ledger={data.makeupLedger} prescriptionsById={prescriptionsById} />
    </div>
  );
}

function WeekPicker({ week, onChange }: { week: string | undefined; onChange: (w: string | undefined) => void }) {
  return (
    <div className="flex items-center gap-2">
      <label htmlFor="pw-week" className="text-[12px] font-bold text-ink-2">
        Week starting
      </label>
      <input
        id="pw-week"
        type="date"
        value={week ?? ""}
        onChange={(e) => onChange(e.target.value || undefined)}
        className="rounded-input border border-default bg-card px-2.5 py-1.5 text-[12.5px] text-ink outline-none focus:border-primary"
      />
      {week && (
        <button type="button" onClick={() => onChange(undefined)} className="text-[12px] font-extrabold text-primary underline underline-offset-2">
          Reset to this week
        </button>
      )}
    </div>
  );
}

function AssignedLearners({ prescriptionsByLearner }: { prescriptionsByLearner: Map<string, ServicePrescriptionWire[]> }) {
  const learnerIds = [...prescriptionsByLearner.keys()];
  return (
    <section aria-labelledby="pw-learners-heading" className="flex flex-col gap-2.5">
      <h2 id="pw-learners-heading" className="text-[14px] font-extrabold text-ink">
        Your assigned learners ({learnerIds.length})
      </h2>
      {learnerIds.length === 0 ? (
        <EmptyState
          variant="compact"
          title="No prescriptions assigned to you yet"
          body="Once your district assigns you as a provider on a service prescription, that learner will appear here."
        />
      ) : (
        <ul className="grid gap-2.5 sm:grid-cols-2">
          {learnerIds.map((learnerId) => {
            const rx = prescriptionsByLearner.get(learnerId)!;
            return (
              <li key={learnerId} className="rounded-[16px] border border-default bg-card p-3.5">
                <div className="font-mono text-[12px] font-bold text-ink-2">Learner {learnerId.slice(0, 8)}…</div>
                <ul className="mt-1.5 flex flex-col gap-1">
                  {rx.map((p) => (
                    <li key={p.id} className="text-[12.5px] text-muted-strong">
                      <span className="font-bold text-ink-2">{p.serviceType}</span> — {p.frequencyCount}× {p.frequencyPeriod},{" "}
                      {p.sessionMinutes} min, {p.groupSize.replace(/_/g, " ")}
                    </li>
                  ))}
                </ul>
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
  return (
    <section aria-labelledby="pw-sessions-heading" className="flex flex-col gap-2.5">
      <h2 id="pw-sessions-heading" className="text-[14px] font-extrabold text-ink">
        Sessions this week ({sessions.length})
      </h2>
      {sessions.length === 0 ? (
        <EmptyState variant="compact" title="No sessions logged for this week" body="Log a session below once it happens." />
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
  const meta = SERVICE_SESSION_OUTCOME_META[delivery.outcome] ?? SERVICE_SESSION_OUTCOME_META.missed_other;
  return (
    <li className="rounded-input border border-default bg-card p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <Pill visual={meta} />
        <span className="text-[12.5px] font-bold text-ink-2">{prescription?.serviceType ?? "Unknown service"}</span>
        <span className="text-[12px] text-muted-faint">{new Date(delivery.scheduledFor).toLocaleString()}</span>
      </div>
      <div className="mt-1.5 text-[12.5px] text-muted-strong">
        Delivered {delivery.deliveredMinutes} min
        {prescription ? ` of ${prescription.sessionMinutes} prescribed` : ""}
      </div>
      {delivery.cancellationReason && <p className="mt-1 text-[12px] text-muted-faint">Reason: {delivery.cancellationReason}</p>}
      {delivery.makeupRequired && (
        <p className="mt-1.5 text-[12px] font-extrabold text-amber-700">
          ⚠ Make-up owed{delivery.makeupOfDeliveryId ? " — scheduled" : ""}
        </p>
      )}
      {delivery.note && <p className="mt-1 text-[12px] text-muted-faint">Note: {delivery.note}</p>}
    </li>
  );
}

function MakeupLedger({ ledger, prescriptionsById }: { ledger: ServiceDeliveryWire[]; prescriptionsById: Map<string, ServicePrescriptionWire> }) {
  return (
    <section aria-labelledby="pw-makeup-heading" className="flex flex-col gap-2.5">
      <h2 id="pw-makeup-heading" className="text-[14px] font-extrabold text-ink">
        Make-up ledger ({ledger.length} owed)
      </h2>
      {ledger.length === 0 ? (
        <p className="text-[12.5px] font-semibold text-emerald-700">No make-up sessions are owed right now.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {ledger.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-2 rounded-input border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12.5px]">
              <span className="font-extrabold text-amber-800">Owed</span>
              <span className="font-bold text-ink-2">{prescriptionsById.get(d.servicePrescriptionId)?.serviceType ?? "Unknown service"}</span>
              <span className="text-muted-faint">— originally {new Date(d.scheduledFor).toLocaleDateString()}</span>
              <span className="text-muted-faint">learner {d.learnerId.slice(0, 8)}…</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function LogSessionForm({ prescriptions, onLogged }: { prescriptions: ServicePrescriptionWire[]; onLogged: () => void }) {
  const [prescriptionId, setPrescriptionId] = React.useState("");
  const [scheduledFor, setScheduledFor] = React.useState("");
  const [outcome, setOutcome] = React.useState<LogServiceDeliveryInput["outcome"]>("delivered");
  const [deliveredMinutes, setDeliveredMinutes] = React.useState("");
  const [learnerAttended, setLearnerAttended] = React.useState(true);
  const [providerAttended, setProviderAttended] = React.useState(true);
  const [cancellationReason, setCancellationReason] = React.useState("");
  const [note, setNote] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<
    { kind: "success"; makeupRequired: boolean } | { kind: "error"; message: string } | null
  >(null);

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
        note: note || undefined,
        sourceEventId: newSourceEventId(),
      });
      if (res.status === "success" && res.data) {
        // Truth comes back from the server, never from the outcome the caller picked.
        setResult({ kind: "success", makeupRequired: res.data.makeupRequired });
        setScheduledFor("");
        setCancellationReason("");
        setNote("");
        setDeliveredMinutes("");
        onLogged();
      } else {
        setResult({ kind: "error", message: res.error?.message ?? "Could not log this session." });
      }
    } catch {
      setResult({ kind: "error", message: "Could not reach the canonical IEP plane." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="pw-log-heading" className="rounded-[16px] border border-default bg-card p-4">
      <h2 id="pw-log-heading" className="text-[14px] font-extrabold text-ink">
        Log a session
      </h2>
      <form onSubmit={submit} className="mt-3 flex flex-col gap-3">
        <div>
          <label htmlFor="pw-rx" className="block text-[11.5px] font-bold text-ink-2">
            Service prescription
          </label>
          <select
            id="pw-rx"
            value={prescriptionId}
            onChange={(e) => setPrescriptionId(e.target.value)}
            className="mt-1 w-full max-w-md rounded-input border border-default bg-surface px-2.5 py-1.5 text-[12.5px] text-ink outline-none focus:border-primary"
          >
            <option value="">Select a prescription…</option>
            {prescriptions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.serviceType} — learner {p.learnerId.slice(0, 8)}…
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-3">
          <div>
            <label htmlFor="pw-scheduled" className="block text-[11.5px] font-bold text-ink-2">
              Scheduled for
            </label>
            <input
              id="pw-scheduled"
              type="datetime-local"
              value={scheduledFor}
              onChange={(e) => setScheduledFor(e.target.value)}
              className="mt-1 rounded-input border border-default bg-surface px-2.5 py-1.5 text-[12.5px] text-ink outline-none focus:border-primary"
            />
          </div>
          <div>
            <label htmlFor="pw-outcome" className="block text-[11.5px] font-bold text-ink-2">
              Outcome
            </label>
            <select
              id="pw-outcome"
              value={outcome}
              onChange={(e) => setOutcome(e.target.value as LogServiceDeliveryInput["outcome"])}
              className="mt-1 rounded-input border border-default bg-surface px-2.5 py-1.5 text-[12.5px] text-ink outline-none focus:border-primary"
            >
              {OUTCOMES.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="pw-minutes" className="block text-[11.5px] font-bold text-ink-2">
              Delivered minutes
            </label>
            <input
              id="pw-minutes"
              type="number"
              min={0}
              value={deliveredMinutes}
              onChange={(e) => setDeliveredMinutes(e.target.value)}
              className="mt-1 w-24 rounded-input border border-default bg-surface px-2.5 py-1.5 text-[12.5px] text-ink outline-none focus:border-primary"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-1.5 text-[12.5px] font-bold text-ink-2">
            <input type="checkbox" checked={learnerAttended} onChange={(e) => setLearnerAttended(e.target.checked)} />
            Learner attended
          </label>
          <label className="flex items-center gap-1.5 text-[12.5px] font-bold text-ink-2">
            <input type="checkbox" checked={providerAttended} onChange={(e) => setProviderAttended(e.target.checked)} />
            I attended
          </label>
        </div>

        {missed && (
          <div>
            <label htmlFor="pw-cancel-reason" className="block text-[11.5px] font-bold text-ink-2">
              Reason (recorded on this session)
            </label>
            <input
              id="pw-cancel-reason"
              value={cancellationReason}
              onChange={(e) => setCancellationReason(e.target.value)}
              className="mt-1 w-full max-w-md rounded-input border border-default bg-surface px-2.5 py-1.5 text-[12.5px] text-ink outline-none focus:border-primary"
            />
            {outcome === "missed_provider_cancelled" && (
              <p className="mt-1 text-[11.5px] text-amber-700">
                Cancelling as the provider always creates a make-up obligation — this is enforced by the server, not
                by this checkbox.
              </p>
            )}
          </div>
        )}

        <div>
          <label htmlFor="pw-note" className="block text-[11.5px] font-bold text-ink-2">
            Fidelity note (optional)
          </label>
          <textarea
            id="pw-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            className="mt-1 w-full max-w-md rounded-input border border-default bg-surface px-2.5 py-1.5 text-[12.5px] text-ink outline-none focus:border-primary"
          />
        </div>

        <button
          type="submit"
          disabled={busy || !prescriptionId || !scheduledFor}
          className="w-fit rounded-input bg-primary px-4 py-2 text-[13px] font-extrabold text-white disabled:opacity-50"
        >
          {busy ? "Logging…" : "Log session"}
        </button>
      </form>

      {result?.kind === "success" && (
        <p role="status" className="mt-2.5 text-[12.5px] font-bold text-emerald-700">
          Session recorded.{" "}
          {result.makeupRequired
            ? "A make-up session is now owed for this delivery."
            : "No make-up obligation was created for this delivery."}
        </p>
      )}
      {result?.kind === "error" && (
        <p role="alert" className="mt-2.5 text-[12.5px] font-bold text-error">
          {result.message}
        </p>
      )}
    </section>
  );
}
