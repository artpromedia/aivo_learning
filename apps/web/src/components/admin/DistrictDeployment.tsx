"use client";

import * as React from "react";
import { Card } from "@/components/primitives/Card";
import * as api from "@/lib/api";
import type { Result } from "@/lib/contracts/types";
import {
  allocateSeats,
  allocationErrorText,
  deploymentRouteMissing,
  getSeatPool,
  type SeatPool,
} from "@/lib/api/commercial/deployment";

type Load =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "denied" }
  | { kind: "error"; message: string }
  | { kind: "ready"; pool: SeatPool; schools: api.DistrictSchoolRow[] };

const FIELD =
  "mt-1 w-full rounded-[11px] border border-subtle bg-card px-3 py-2 text-[13.5px] text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

const EXCEPTION_REASON: Record<string, string> = {
  exceeds_pool_total: "would exceed the seats purchased",
  insufficient_source: "the school it moves seats from no longer has them",
};

const fmtDate = (iso: string) => (iso ? new Date(iso).toLocaleDateString() : "—");

/**
 * District "Deploy to schools". Every number is billing-svc's seat pool; the
 * school picker is the district's canonical school list, and every assignment
 * is re-validated server-side against the full committed timeline (a 409
 * explains that commitments block it, a 422 that the school isn't the
 * district's).
 */
export function DistrictDeployment({ districtTenantId }: { districtTenantId: string | null }) {
  const [load, setLoad] = React.useState<Load>({ kind: "loading" });
  const [notice, setNotice] = React.useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = React.useState(false);

  const refresh = React.useCallback(async () => {
    if (!districtTenantId) return setLoad({ kind: "denied" });
    const [r, s] = await Promise.all([getSeatPool(districtTenantId), api.listDistrictSchools()]);
    if (r.status === "success" && r.data) {
      return setLoad({ kind: "ready", pool: r.data, schools: s.status === "success" ? (s.data ?? []) : [] });
    }
    if (deploymentRouteMissing(r)) return setLoad({ kind: "unavailable" });
    if (r.status === "error" && r.error?.code === "SVC_403") return setLoad({ kind: "denied" });
    setLoad({ kind: "error", message: r.status === "error" ? (r.error?.message ?? "Couldn't load seats.") : "Couldn't load seats." });
  }, [districtTenantId]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  if (load.kind === "loading") return <p role="status" className="text-sm text-muted">Loading seats…</p>;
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
        <p role="alert" className="text-sm text-muted-strong">You don&apos;t have access to seat deployment for this district.</p>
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

  const { pool, schools } = load;
  const tenantId = districtTenantId!;
  const schoolName = (id: string) => schools.find((s) => s.id === id)?.name ?? "School not in your list";

  async function mutate(fn: () => Promise<Result<unknown>>, ok: string) {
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

      {pool.capacity ? (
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
                  {pool.capacity![k].toLocaleString()}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-[12px] text-muted">“Available” already subtracts seats committed to schools for future dates.</p>
        </Card>
      ) : (
        <Card padding="lg">
          <p role="status" className="text-sm text-muted-strong">Seat totals aren&apos;t available right now, so new assignments are paused.</p>
        </Card>
      )}

      {pool.exceptions.length ? (
        <Card padding="lg">
          <div role="alert" data-testid="deployment-exceptions">
            <h2 className="font-heading text-base font-bold text-amber-900">Assignments that can&apos;t be applied</h2>
            <p className="mt-1 text-[12.5px] text-muted-strong">
              These committed assignments no longer fit the seat schedule. They aren&apos;t counted as applied; contact AIVO
              support to reconcile them.
            </p>
            <ul className="mt-2 list-disc pl-5 text-[12.5px] text-amber-900">
              {pool.exceptions.map((x, i) => (
                <li key={x.allocationId ?? i}>
                  {x.seats} seats to {schoolName(x.toSchoolId)} from {fmtDate(x.effectiveAt)} — {EXCEPTION_REASON[x.reason] ?? x.reason}
                </li>
              ))}
            </ul>
          </div>
        </Card>
      ) : null}

      {pool.capacity ? (
        <AllocationForm
          schools={schools}
          busy={busy}
          onSubmit={(input) => mutate(() => allocateSeats(tenantId, input), "Assignment saved. Numbers above are the server's latest.")}
        />
      ) : null}

      <section aria-labelledby="schools-heading">
        <h2 id="schools-heading" className="mb-2 font-heading text-base font-bold text-ink">Assigned now</h2>
        {pool.allocations.length === 0 ? <p className="text-sm text-muted">No seats are assigned to schools yet.</p> : (
          <ul className="grid gap-3 md:grid-cols-2">
            {pool.allocations.map((a) => (
              <li key={a.schoolId}>
                <Card padding="md">
                  <p className="font-bold text-ink">{schoolName(a.schoolId)}</p>
                  <p className="mt-1 text-[12.5px] text-muted-strong">{a.allocatedNow.toLocaleString()} seats assigned now</p>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="pending-heading">
        <h2 id="pending-heading" className="mb-2 font-heading text-base font-bold text-ink">Scheduled for later dates</h2>
        {pool.pending.length === 0 ? <p className="text-sm text-muted">Nothing scheduled.</p> : (
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="text-muted"><th scope="col">To</th><th scope="col">From</th><th scope="col">Seats</th><th scope="col">Takes effect</th></tr>
            </thead>
            <tbody>
              {pool.pending.map((m, i) => (
                <tr key={`${m.toSchoolId}-${m.effectiveAt}-${i}`} className="border-t border-subtle">
                  <td className="py-1.5">{schoolName(m.toSchoolId)}</td>
                  <td>{m.fromSchoolId ? schoolName(m.fromSchoolId) : "District pool"}</td>
                  <td className="tabular-nums">{m.seats}</td>
                  <td>{fmtDate(m.effectiveAt)}</td>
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
  schools: api.DistrictSchoolRow[];
  busy: boolean;
  onSubmit: (input: { schoolId: string; seats: number; effectiveAt: string }) => Promise<void>;
}) {
  const [schoolId, setSchoolId] = React.useState("");
  const [seats, setSeats] = React.useState("");
  const [effectiveAt, setEffectiveAt] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  return (
    <Card padding="lg">
      <form
        aria-label="Assign seats to a school"
        className="grid gap-3 sm:grid-cols-3"
        onSubmit={(e) => {
          e.preventDefault();
          const n = Number(seats);
          if (!schoolId) return setError("Choose a school.");
          if (!Number.isInteger(n) || n <= 0) return setError("Seats must be a whole number above zero.");
          if (!effectiveAt) return setError("Choose the date the seats take effect.");
          const at = new Date(`${effectiveAt}T00:00:00`);
          if (Number.isNaN(at.getTime())) return setError("Choose a valid date.");
          setError(null);
          void onSubmit({ schoolId, seats: n, effectiveAt: at.toISOString() });
        }}
      >
        <h2 className="font-heading text-base font-bold text-ink sm:col-span-3">Deploy to a school</h2>
        <label className="text-[13px] font-bold text-muted-strong">School
          <select className={FIELD} value={schoolId} onChange={(e) => setSchoolId(e.target.value)}>
            <option value="">Choose…</option>
            {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="text-[13px] font-bold text-muted-strong">Seats
          <input className={FIELD} inputMode="numeric" value={seats} onChange={(e) => setSeats(e.target.value)} />
        </label>
        <label className="text-[13px] font-bold text-muted-strong">Effective date
          <input type="date" className={FIELD} value={effectiveAt} onChange={(e) => setEffectiveAt(e.target.value)} />
        </label>
        <p className="text-[12px] text-muted sm:col-span-3">
          The server checks this against every seat already committed, including future dates, before saving.
        </p>
        {error ? <p role="alert" className="text-sm font-semibold text-error sm:col-span-3">{error}</p> : null}
        <div className="sm:col-span-3">
          <button type="submit" disabled={busy || schools.length === 0}
            className="rounded-pill bg-gradient-primary px-5 py-2.5 font-heading text-[13.5px] font-bold text-white disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
            {busy ? "Saving…" : "Assign seats"}
          </button>
        </div>
      </form>
    </Card>
  );
}
