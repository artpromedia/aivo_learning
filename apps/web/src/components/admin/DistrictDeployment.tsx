"use client";

import * as React from "react";
import { Card } from "@/components/primitives/Card";
import { useLocale } from "next-intl";
import * as api from "@/lib/api";
import type { Result } from "@/lib/contracts/types";
import {
  allocateSeats,
  allocationErrorText,
  deploymentRouteMissing,
  getSeatPool,
  type SeatPool,
} from "@/lib/api/commercial/deployment";
import { AdminDataGrid, type AdminGridColumn } from "@/components/admin/ui/AdminDataGrid";
import { AdminNotConfiguredPanel, AdminPermissionDeniedPanel, AdminUnavailablePanel } from "@/components/admin/ui/AdminStatePanels";
import { AdminStatStrip } from "@/components/admin/ui/AdminStatStrip";
import { statValue } from "@/lib/admin-dashboard/grid-state";

type Load =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "denied" }
  | { kind: "error"; message: string }
  | { kind: "ready"; pool: SeatPool; schools: api.DistrictSchoolRow[] };

const FIELD =
  "mt-1 w-full rounded-sm border border-subtle bg-card px-3 py-2 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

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
  const locale = useLocale();
  const numberFormat = new Intl.NumberFormat(locale);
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

  if (load.kind === "loading") {
    return (
      <AdminDataGrid<{ id: string }>
        heading="Assigned now"
        columns={[]}
        state={{ status: "loading" }}
        rowName={() => "School"}
        emptyTitle="No seats are assigned to schools yet."
      />
    );
  }
  if (load.kind === "unavailable") {
    return <AdminNotConfiguredPanel title="School deployment isn&apos;t available yet" body="Seat assignment to schools hasn&apos;t been enabled for your district. No seat numbers are shown until billing can report them accurately." />;
  }
  if (load.kind === "denied") {
    return <AdminPermissionDeniedPanel body="You don&apos;t have access to seat deployment for this district." />;
  }
  if (load.kind === "error") {
    return <AdminUnavailablePanel title={load.message} onRetry={() => void refresh()} />;
  }

  const { pool, schools } = load;
  const tenantId = districtTenantId!;
  const schoolName = (id: string) => schools.find((s) => s.id === id)?.name ?? "School not in your list";
  const allocationRows = pool.allocations.map((a) => ({ ...a, id: a.schoolId, name: schoolName(a.schoolId) }));
  const pendingRows = pool.pending.map((m, i) => ({ ...m, id: `${m.toSchoolId}-${m.effectiveAt}-${i}`, toName: schoolName(m.toSchoolId), fromName: m.fromSchoolId ? schoolName(m.fromSchoolId) : "District pool" }));
  const allocationColumns: AdminGridColumn<(typeof allocationRows)[number]>[] = [
    { key: "school", label: "School", cell: (row) => row.name, cardRole: "title" },
    { key: "assigned", label: "Seats assigned now", cell: (row) => row.allocatedNow.toLocaleString(locale) },
  ];
  const pendingColumns: AdminGridColumn<(typeof pendingRows)[number]>[] = [
    { key: "to", label: "To", cell: (row) => row.toName, cardRole: "title" },
    { key: "from", label: "From", cell: (row) => row.fromName },
    { key: "seats", label: "Seats", cell: (row) => row.seats },
    { key: "effectiveAt", label: "Takes effect", cell: (row) => fmtDate(row.effectiveAt) },
  ];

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

      <AdminStatStrip
        sourceId="district-seat-pool"
        items={([
          ["purchased", "Purchased"],
          ["allocatedNow", "Assigned now"],
          ["futureCommitted", "Committed for later dates"],
          ["used", "In use"],
          ["available", "Available to assign"],
        ] as const).map(([key, label]) => ({
          id: key,
          label,
          value: pool.capacity ? statValue(pool.capacity[key], numberFormat) : null,
        }))}
      />

      {pool.exceptions.length ? (
        <Card padding="lg">
          <div role="alert" data-testid="deployment-exceptions">
            <h2 className="font-heading text-base font-bold text-amber-900">Assignments that can&apos;t be applied</h2>
            <p className="mt-1 text-xs text-muted-strong">
              These committed assignments no longer fit the seat schedule. They aren&apos;t counted as applied; contact Aivo
              support to reconcile them.
            </p>
            <ul className="mt-2 list-disc pl-5 text-xs text-amber-900">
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

      <AdminDataGrid heading="Assigned now" columns={allocationColumns} state={{ status: "ready", rows: allocationRows }} rowName={(row) => row.name} sourceId="district-seat-pool" emptyTitle="No seats are assigned to schools yet." />
      <AdminDataGrid heading="Scheduled for later dates" columns={pendingColumns} state={{ status: "ready", rows: pendingRows }} rowName={(row) => row.toName} sourceId="district-seat-pool" emptyTitle="Nothing scheduled." />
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
        <label className="text-sm font-bold text-muted-strong">School
          <select className={FIELD} value={schoolId} onChange={(e) => setSchoolId(e.target.value)}>
            <option value="">Choose…</option>
            {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="text-sm font-bold text-muted-strong">Seats
          <input className={FIELD} inputMode="numeric" value={seats} onChange={(e) => setSeats(e.target.value)} />
        </label>
        <label className="text-sm font-bold text-muted-strong">Effective date
          <input type="date" className={FIELD} value={effectiveAt} onChange={(e) => setEffectiveAt(e.target.value)} />
        </label>
        <p className="text-xs text-muted sm:col-span-3">
          The server checks this against every seat already committed, including future dates, before saving.
        </p>
        {error ? <p role="alert" className="text-sm font-semibold text-error sm:col-span-3">{error}</p> : null}
        <div className="sm:col-span-3">
          <button type="submit" disabled={busy || schools.length === 0}
            className="rounded-sm bg-action hover:bg-action-hover px-5 py-2.5 font-heading text-sm font-bold text-action-fg disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
            {busy ? "Saving…" : "Assign seats"}
          </button>
        </div>
      </form>
    </Card>
  );
}
