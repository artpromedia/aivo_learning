"use client";

import { useState } from "react";
import { Badge, Button } from "@/components/primitives";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { EntityCell } from "@/components/ui/StatStrip";
import { ProgressBar } from "@/components/ui/charts";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { createPilot } from "@/lib/platform-api";
import type { PilotStatusRow } from "@/lib/platform-api/types";

const statusTone = (s: PilotStatusRow["status"]): "ok" | "warn" | "danger" =>
  s === "active" ? "ok" : s === "expired" ? "warn" : "danger";

const mono = (name: string | null) =>
  (name ?? "Pilot").split(/\s+/).map((w) => w[0]).filter(Boolean).join("").slice(0, 2).toUpperCase() || "PL";
const color = (seed: string) => {
  const palette = ["#7C3AED", "#06B6D4", "#10B981", "#F59E0B", "#EC4899", "#6366F1", "#0EA5E9"];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return palette[h % palette.length];
};
const fmtDate = (iso: string | null) => (iso ? iso.slice(0, 10) : "—");

const FIELD =
  "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20";

type OrgType = "district" | "nonprofit" | "foundation";

interface PilotInput {
  districtName: string;
  adminName: string;
  adminEmail: string;
  seatLimit?: number;
  durationDays?: number;
  orgType: OrgType;
}

function NewPilotDialog({
  onCancel,
  onProvision,
}: {
  onCancel: () => void;
  /**
   * Mutation callback the dialog drives. Receives an `attempt` closure that
   * (a) calls createPilot and (b) mutates dialog state for success / errors
   * before returning the Result, then runs it through the step-up wrapper so
   * the StepUpDialog can interpose if needed. The dialog stays open until the
   * attempt closure decides what to do — errors anchor to the offending
   * input, success closes the dialog via `onSuccess`.
   */
  onProvision: (input: PilotInput, hooks: {
    onSuccess: () => void;
    onFieldError: (field: "adminEmail", message: string) => void;
    onBannerError: (message: string) => void;
  }) => Promise<void>;
}) {
  const [orgType, setOrgType] = useState<OrgType>("district");
  const [districtName, setDistrictName] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [seatLimit, setSeatLimit] = useState("");
  const [durationDays, setDurationDays] = useState("180");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<{ adminEmail?: string }>({});
  const digits = (v: string) => v.replace(/[^0-9]/g, "");

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-label="New pilot" className="w-[min(480px,100%)] rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-heading text-lg font-semibold text-ink">New organization / pilot</h2>
        <p className="mt-1.5 text-[13px] text-slate-500">
          Creates the org tenant, allocates seats + the pilot entitlement, and emails the first admin invite — atomically.
          Nonprofit and foundation sponsors get their own tenant type + admin role.
        </p>
        <label className="mt-4 block text-xs font-bold text-slate-600">
          Organization type
          <select value={orgType} onChange={(e) => setOrgType(e.target.value as OrgType)} className={FIELD}>
            <option value="district">District / school pilot</option>
            <option value="nonprofit">Nonprofit</option>
            <option value="foundation">Foundation</option>
          </select>
        </label>
        <label className="mt-3 block text-xs font-bold text-slate-600">
          District / organization name
          <input autoFocus value={districtName} onChange={(e) => setDistrictName(e.target.value)} placeholder="Riverside USD" className={FIELD} />
        </label>
        <label className="mt-3 block text-xs font-bold text-slate-600">
          First admin name
          <input value={adminName} onChange={(e) => setAdminName(e.target.value)} placeholder="Jane Okafor" className={FIELD} />
        </label>
        <label className="mt-3 block text-xs font-bold text-slate-600">
          First admin email
          <input
            value={adminEmail}
            onChange={(e) => {
              setAdminEmail(e.target.value);
              if (fieldErr.adminEmail) setFieldErr((f) => ({ ...f, adminEmail: undefined }));
            }}
            placeholder="admin@district.org"
            aria-invalid={fieldErr.adminEmail ? true : undefined}
            aria-describedby={fieldErr.adminEmail ? "new-pilot-adminEmail-err" : undefined}
            className={`${FIELD} ${fieldErr.adminEmail ? "border-internal focus:border-internal focus:ring-internal/20" : ""}`}
          />
          {fieldErr.adminEmail ? (
            <p id="new-pilot-adminEmail-err" role="alert" className="mt-1.5 text-[12.5px] font-semibold text-internal">
              {fieldErr.adminEmail}
            </p>
          ) : null}
        </label>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="block text-xs font-bold text-slate-600">
            Seat limit
            <input value={seatLimit} onChange={(e) => setSeatLimit(digits(e.target.value))} inputMode="numeric" placeholder="250" className={FIELD} />
          </label>
          <label className="block text-xs font-bold text-slate-600">
            Duration (days)
            <input value={durationDays} onChange={(e) => setDurationDays(digits(e.target.value))} inputMode="numeric" placeholder="180" className={FIELD} />
          </label>
        </div>
        {err ? <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-[13px] font-semibold text-internal">{err}</div> : null}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button
            disabled={busy}
            onClick={async () => {
              if (districtName.trim().length < 2) return setErr("Enter a district / organization name.");
              if (adminName.trim().length < 2) return setErr("Enter the first admin's name.");
              if (!/.+@.+\..+/.test(adminEmail)) {
                setFieldErr({ adminEmail: "Enter a valid admin email." });
                return;
              }
              setBusy(true);
              setErr(null);
              setFieldErr({});
              try {
                await onProvision(
                  {
                    orgType,
                    districtName: districtName.trim(),
                    adminName: adminName.trim(),
                    adminEmail: adminEmail.trim(),
                    seatLimit: seatLimit ? Number(seatLimit) : undefined,
                    durationDays: durationDays ? Number(durationDays) : undefined,
                  },
                  {
                    onSuccess: () => { /* parent closes the dialog */ },
                    onFieldError: (field, message) => setFieldErr({ [field]: message }),
                    onBannerError: (message) => setErr(message),
                  },
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Provisioning…" : "Create"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function PilotDrawer({ pilot, onClose }: { pilot: PilotStatusRow; onClose: () => void }) {
  const Stat = ({ label, value }: { label: string; value: string | number }) => (
    <div className="rounded-xl border border-plane-100 bg-plane-50 px-3.5 py-2.5">
      <div className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">{label}</div>
      <div className="mt-0.5 font-heading text-[17px] font-semibold text-ink">{typeof value === "number" ? value.toLocaleString() : value}</div>
    </div>
  );
  return (
    <div className="fixed inset-0 z-[100] flex justify-end bg-slate-900/40 backdrop-blur-sm" onClick={onClose}>
      <aside className="h-full w-[min(440px,100%)] overflow-y-auto bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between">
          <EntityCell name={pilot.districtName ?? "Pilot"} mono={mono(pilot.districtName)} color={color(pilot.tenantId)} sub={<code className="text-[11px]">{pilot.tenantId}</code>} />
          <Badge tone={statusTone(pilot.status)}>{pilot.status}</Badge>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <Stat label="Plan" value={pilot.plan ?? "—"} />
          <Stat label="Tier" value={pilot.tier ?? "—"} />
          <Stat label="Learners created" value={pilot.learnersCreated} />
          <Stat label="Seats remaining" value={pilot.seatsRemaining ?? "∞"} />
          <Stat label="Parents onboarded" value={pilot.parentsOnboarded} />
          <Stat label="Therapists" value={pilot.therapistsOnboarded} />
        </div>
        <div className="mt-4">
          <ProgressBar
            value={pilot.seatsUsed}
            max={pilot.seatLimit ?? Math.max(pilot.seatsUsed, 1)}
            label="Seat utilization"
            tone="#7C3AED"
            caption={`${pilot.seatsUsed.toLocaleString()} of ${pilot.seatLimit?.toLocaleString() ?? "∞"} seats used`}
          />
        </div>
        <dl className="mt-4 space-y-2 text-[13px]">
          <div className="flex justify-between"><dt className="text-slate-500">Coupon</dt><dd className="font-mono text-[12px] text-ink">{pilot.couponCode ?? "—"}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Redemptions</dt><dd className="font-bold text-ink">{pilot.redemptions}</dd></div>
          <div className="flex justify-between"><dt className="text-slate-500">Expires</dt><dd className="text-ink">{fmtDate(pilot.expiresAt)}</dd></div>
        </dl>
        <div className="mt-5 flex gap-2.5">
          <a href={`/platform/tenants?q=${encodeURIComponent(pilot.districtName ?? pilot.tenantId)}`} className="inline-flex h-[38px] items-center rounded-xl border border-plane-200 bg-white px-4 text-[13px] font-bold text-ink">Open tenant</a>
          <a href="/platform/seats" className="inline-flex h-[38px] items-center rounded-xl border border-plane-200 bg-white px-4 text-[13px] font-bold text-ink">Seat enforcement</a>
        </div>
      </aside>
    </div>
  );
}

export function PilotsClient({ rows, canManage, operator }: { rows: PilotStatusRow[]; canManage: boolean; operator: Operator }) {
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const { run, node } = useStepUp(operator);
  const open = rows.find((r) => r.tenantId === openId) ?? null;

  const columns: Column<PilotStatusRow & { id: string }>[] = [
    { key: "name", label: "Pilot", sortValue: (r) => r.districtName ?? "", cell: (r) => <EntityCell name={r.districtName ?? "Pilot"} mono={mono(r.districtName)} color={color(r.tenantId)} sub={r.plan ?? undefined} /> },
    {
      key: "seats", label: "Seats", align: "right", sortValue: (r) => r.seatsUsed,
      cell: (r) => <span className="tabular-nums text-slate-600">{r.seatsUsed.toLocaleString()}<span className="text-slate-300"> / {r.seatLimit?.toLocaleString() ?? "∞"}</span></span>,
    },
    { key: "learners", label: "Learners", align: "right", sortValue: (r) => r.learnersCreated, cell: (r) => <span className="tabular-nums font-semibold text-ink">{r.learnersCreated.toLocaleString()}</span> },
    { key: "status", label: "Status", sortValue: (r) => r.status, cell: (r) => <Badge tone={statusTone(r.status)}>{r.status}</Badge> },
    { key: "expires", label: "Expires", sortValue: (r) => r.expiresAt ?? "", cell: (r) => <span className="text-slate-400">{fmtDate(r.expiresAt)}</span> },
  ];

  // DataTable requires a stable `id`; the pilot read model keys on tenantId.
  const dataRows = rows.map((r) => ({ ...r, id: r.tenantId }));

  return (
    <>
      {canManage ? (
        <div className="mb-3 flex justify-end">
          <Button onClick={() => setCreating(true)}>New pilot…</Button>
        </div>
      ) : null}
      <DataTable
        heading="Pilots"
        rows={dataRows}
        columns={columns}
        canManage={canManage}
        onRowClick={(r) => setOpenId(r.tenantId)}
        tabs={[
          { label: "Active", predicate: (r) => r.status === "active" },
          { label: "Expired", predicate: (r) => r.status === "expired" },
        ]}
      />
      {open ? <PilotDrawer pilot={open} onClose={() => setOpenId(null)} /> : null}
      {creating ? (
        <NewPilotDialog
          onCancel={() => setCreating(false)}
          onProvision={async (input, hooks) => {
            // Keep the dialog open until we know the outcome — the attempt
            // closure (a) mutates dialog state for field-level / banner errors
            // and (b) closes the dialog on success. Wrapped in `run` so a
            // step-up requirement transparently opens the StepUpDialog and
            // retries when the operator elevates.
            const attempt = async () => {
              const r = await createPilot(input);
              if (r.status === "success") {
                hooks.onSuccess();
                setCreating(false);
              } else if (r.status === "error" && r.error !== "step_up_required") {
                if (r.field === "adminEmail") hooks.onFieldError("adminEmail", r.error);
                else hooks.onBannerError(
                  r.error === "NETWORK" ? "Network error — please retry." : `Provisioning failed (${r.error}).`,
                );
              }
              return r;
            };
            await run("pilot.create", attempt);
          }}
        />
      ) : null}
      {node}
    </>
  );
}
