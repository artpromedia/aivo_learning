"use client";

import * as React from "react";
import Link from "next/link";
import { Card } from "@/components/primitives/Card";
import {
  allocationErrorText,
  cancelAllocation,
  createAllocation,
  deploymentRouteMissing,
  getDistrictDeployment,
  getSchoolDeployment,
  type DistrictDeployment as Deployment,
  type SchoolDeployment,
} from "@/lib/api/commercial/deployment";

type Load =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "denied" }
  | { kind: "error"; message: string }
  | { kind: "ready"; data: Deployment };

const FIELD =
  "mt-1 w-full rounded-[11px] border border-subtle bg-card px-3 py-2 text-[13.5px] text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

const INVITE_LABEL: Record<SchoolDeployment["readiness"]["adminInvite"], string> = {
  none: "No school admin invited",
  queued: "Admin invite queued",
  sent: "Admin invite sent (not yet accepted)",
  accepted: "School admin active",
  failed: "Admin invite failed to send",
  expired: "Admin invite expired",
};
const ROSTER_LABEL: Record<SchoolDeployment["readiness"]["roster"], string> = {
  not_started: "Roster not started",
  importing: "Roster importing",
  partial: "Roster partially imported",
  ready: "Roster ready",
  failed: "Roster import failed",
};

/**
 * "Deploy to schools" — district (scope="district") or one school's slice
 * (scope="school"). Every number and outcome is the server's; buttons follow
 * the server's capabilities and every assignment is re-checked against the
 * seat timeline server-side (a 409 explains which commitments block it).
 */
export function DistrictDeployment({ scope, schoolId }: { scope: "district" | "school"; schoolId?: string | null }) {
  const [load, setLoad] = React.useState<Load>({ kind: "loading" });
  const [notice, setNotice] = React.useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = React.useState(false);

  const refresh = React.useCallback(async () => {
    if (scope === "school" && !schoolId) return setLoad({ kind: "denied" });
    const r = scope === "district" ? await getDistrictDeployment() : await getSchoolDeployment(schoolId!);
    if (r.status === "success" && r.data) return setLoad({ kind: "ready", data: r.data });
    if (deploymentRouteMissing(r)) return setLoad({ kind: "unavailable" });
    if (r.status === "error" && (r.error?.code === "SVC_403" || r.error?.code === "SCOPE_MISMATCH")) return setLoad({ kind: "denied" });
    setLoad({ kind: "error", message: r.status === "error" ? (r.error?.message ?? "Couldn't load deployment.") : "Couldn't load deployment." });
  }, [scope, schoolId]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  if (load.kind === "loading") return <p role="status" className="text-sm text-muted">Loading deployment…</p>;
  if (load.kind === "unavailable") {
    return (
      <Card padding="lg">
        <div data-testid="deployment-unavailable">
          <h2 className="font-heading text-base font-bold text-ink">School deployment isn&apos;t available yet</h2>
          <p className="mt-1 text-sm text-muted">
            Seat assignment to schools hasn&apos;t been enabled for your district. No seat numbers are shown until billing
            can report them accurately.
          </p>
        </div>
      </Card>
    );
  }
  if (load.kind === "denied") {
    return (
      <Card padding="lg">
        <p role="alert" className="text-sm text-muted-strong">You don&apos;t have access to deployment for this {scope}.</p>
      </Card>
    );
  }
  if (load.kind === "error") {
    return (
      <Card padding="lg">
        <p role="alert" className="text-sm text-error">{load.message}</p>
        <button type="button" onClick={() => void refresh()} className="mt-3 text-sm font-semibold text-primary underline">
          Try again
        </button>
      </Card>
    );
  }

  const d = load.data;
  const canAllocate = scope === "district" && d.capabilities.includes("deployment.allocate");
  const canCancel = scope === "district" && d.capabilities.includes("deployment.cancel");
  const schoolName = (id: string) => d.schools.find((s) => s.schoolId === id)?.name ?? "Unknown school";

  async function mutate(fn: () => Promise<import("@/lib/contracts/types").Result<unknown>>, ok: string) {
    if (busy) return;
    setBusy(true);
    const r = await fn();
    setBusy(false);
    setNotice(r.status === "error" ? { tone: "error", text: allocationErrorText(r) } : { tone: "ok", text: ok });
    await refresh();
  }

  return (
    <div className="flex flex-col gap-5">
      {notice ? (
        <p role={notice.tone === "error" ? "alert" : "status"} className={notice.tone === "error" ? "text-sm font-semibold text-error" : "text-sm font-semibold text-emerald-700"}>
          {notice.text}
        </p>
      ) : null}

      {d.capacity ? (
        <Card padding="lg">
          <h2 className="font-heading text-base font-bold text-ink">Seats</h2>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-5" aria-label="Seat capacity">
            {(
              [
                ["purchased", "Purchased"],
                ["allocatedNow", "Assigned now"],
                ["futureCommitted", "Committed for later dates"],
                ["used", "In use"],
                ["available", "Available to assign"],
              ] as const
            ).map(([k, label]) => (
              <div key={k}>
                <dt className="text-[12px] text-muted">{label}</dt>
                <dd className="font-heading text-xl font-bold tabular-nums text-ink" data-testid={`capacity-${k}`}>
                  {d.capacity![k].toLocaleString()}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-[12px] text-muted">
            “Available” already subtracts seats committed to schools for future dates. As of {d.asOf ? new Date(d.asOf).toLocaleString() : "now"}.
          </p>
        </Card>
      ) : (
        <Card padding="lg">
          <p role="status" className="text-sm text-muted-strong">Seat totals aren&apos;t available right now, so new assignments are paused.</p>
        </Card>
      )}

      {canAllocate && d.capacity ? (
        <AllocationForm
          schools={d.schools}
          busy={busy}
          onSubmit={(input) =>
            mutate(() => createAllocation({ ...input, expectedVersion: d.version }), "Assignment saved. Numbers below are the server's latest.")
          }
        />
      ) : null}

      <section aria-labelledby="schools-heading">
        <h2 id="schools-heading" className="mb-2 font-heading text-base font-bold text-ink">
          {scope === "district" ? "Schools" : "This school"}
        </h2>
        {d.schools.length === 0 ? <p className="text-sm text-muted">No schools in scope.</p> : null}
        <ul className="grid gap-3 md:grid-cols-2">
          {d.schools.map((s) => (
            <li key={s.schoolId}>
              <Card padding="md">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold text-ink">{s.name}</p>
                  {!s.eligible ? <span className="rounded-pill bg-surface px-2 py-0.5 text-[11.5px] font-bold text-muted-strong">Not eligible</span> : null}
                </div>
                {!s.eligible && s.ineligibleReason ? <p className="mt-1 text-[12px] text-muted">{s.ineligibleReason}</p> : null}
                <p className="mt-1 text-[12.5px] text-muted-strong">
                  {s.allocatedNow} assigned now · {s.futureCommitted} committed later · {s.used} in use
                </p>
                <ul className="mt-2 text-[12.5px] text-muted-strong">
                  <li>{INVITE_LABEL[s.readiness.adminInvite]}</li>
                  <li>{ROSTER_LABEL[s.readiness.roster]}</li>
                  <li>{s.readiness.openTasks} open rollout tasks</li>
                </ul>
                {s.readiness.blockers.length ? (
                  <ul className="mt-2 list-disc pl-5 text-[12.5px] text-amber-800" aria-label={`Activation blockers for ${s.name}`}>
                    {s.readiness.blockers.map((b) => <li key={b}>{b}</li>)}
                  </ul>
                ) : null}
                {scope === "school" && (s.readiness.roster === "not_started" || s.readiness.roster === "failed" || s.readiness.roster === "partial") ? (
                  <Link href="/admin/school/import" className="mt-2 inline-block text-[12.5px] font-semibold text-primary underline">
                    Import roster
                  </Link>
                ) : null}
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="allocations-heading">
        <h2 id="allocations-heading" className="mb-2 font-heading text-base font-bold text-ink">Assignments</h2>
        {d.allocations.length === 0 ? <p className="text-sm text-muted">No seat assignments yet.</p> : (
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="text-muted"><th scope="col">School</th><th scope="col">Seats</th><th scope="col">Effective</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {d.allocations.map((a) => (
                <tr key={a.id} className="border-t border-subtle">
                  <td className="py-1.5">{schoolName(a.schoolId)}</td>
                  <td className="tabular-nums">{a.seats}</td>
                  <td>{a.effectiveAt ? new Date(a.effectiveAt).toLocaleDateString() : "—"}</td>
                  <td>
                    {a.status}
                    {a.conflictReason ? <span className="block text-[12px] text-error">{a.conflictReason}</span> : null}
                  </td>
                  <td>
                    {canCancel && a.status === "scheduled" ? (
                      <button type="button" disabled={busy} onClick={() => void mutate(() => cancelAllocation(a.id, d.version), "Assignment cancelled.")}
                        className="text-[12.5px] font-semibold text-error underline disabled:opacity-45">
                        Cancel
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function AllocationForm({
  schools,
  busy,
  onSubmit,
}: {
  schools: SchoolDeployment[];
  busy: boolean;
  onSubmit: (input: { schoolId: string; seats: number; effectiveAt: string; nominateAdminEmail?: string }) => Promise<void>;
}) {
  const eligible = schools.filter((s) => s.eligible);
  const [schoolId, setSchoolId] = React.useState("");
  const [seats, setSeats] = React.useState("");
  const [effectiveAt, setEffectiveAt] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  return (
    <Card padding="lg">
      <form
        aria-label="Assign seats to a school"
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const n = Number(seats);
          if (!schoolId) return setError("Choose a school.");
          if (!Number.isInteger(n) || n <= 0) return setError("Seats must be a whole number above zero.");
          if (!effectiveAt) return setError("Choose the date the seats take effect.");
          if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError("Enter a valid email for the school admin.");
          setError(null);
          void onSubmit({ schoolId, seats: n, effectiveAt, ...(email ? { nominateAdminEmail: email.trim() } : {}) });
        }}
      >
        <h2 className="font-heading text-base font-bold text-ink sm:col-span-2">Deploy to a school</h2>
        <label className="text-[13px] font-bold text-muted-strong">School
          <select className={FIELD} value={schoolId} onChange={(e) => setSchoolId(e.target.value)}>
            <option value="">Choose…</option>
            {eligible.map((s) => <option key={s.schoolId} value={s.schoolId}>{s.name}</option>)}
          </select>
        </label>
        <label className="text-[13px] font-bold text-muted-strong">Seats
          <input className={FIELD} inputMode="numeric" value={seats} onChange={(e) => setSeats(e.target.value)} />
        </label>
        <label className="text-[13px] font-bold text-muted-strong">Effective date
          <input type="date" className={FIELD} value={effectiveAt} onChange={(e) => setEffectiveAt(e.target.value)} />
        </label>
        <label className="text-[13px] font-bold text-muted-strong">School admin to invite (optional)
          <input type="email" className={FIELD} value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <p className="text-[12px] text-muted sm:col-span-2">
          The server checks this against every seat already committed on that date before saving.
        </p>
        {error ? <p role="alert" className="text-sm font-semibold text-error sm:col-span-2">{error}</p> : null}
        <div className="sm:col-span-2">
          <button type="submit" disabled={busy || eligible.length === 0}
            className="rounded-pill bg-gradient-primary px-5 py-2.5 font-heading text-[13.5px] font-bold text-white disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
            {busy ? "Saving…" : "Assign seats"}
          </button>
        </div>
      </form>
    </Card>
  );
}
