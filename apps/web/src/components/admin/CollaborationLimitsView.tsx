"use client";

import * as React from "react";
import * as api from "@/lib/api";
import type { ContractCollaborationLimits, CollaborationSeatRole } from "@/lib/contracts/types";

type RoleField =
  | "parentsPerLearner"
  | "caregiversPerLearner"
  | "parentInvitedTherapistsPerLearner"
  | "parentInvitedTeachersPerLearner";

const ROLE_FIELDS: { field: RoleField; label: string; allow: keyof ContractCollaborationLimits["allow"] }[] = [
  { field: "parentsPerLearner", label: "Parents / guardians", allow: "allowParentInvitations" },
  { field: "caregiversPerLearner", label: "Caregivers", allow: "allowCaregiverInvitations" },
  { field: "parentInvitedTherapistsPerLearner", label: "Parent-invited therapists", allow: "allowTherapistInvitations" },
  { field: "parentInvitedTeachersPerLearner", label: "Parent-invited teachers", allow: "allowTeacherInvitations" },
];

interface RowState {
  value: string; // "" while unset; numeric string otherwise
  unlimited: boolean;
  allow: boolean;
}

const blankRow = (): RowState => ({ value: "", unlimited: false, allow: true });

/**
 * Platform-admin tool to provision an Enterprise contract's per-learner
 * collaboration limits. Every role must be explicitly set (a number or
 * "Unlimited") before saving — Enterprise is never silently unlimited.
 */
export function CollaborationLimitsView() {
  const [contractId, setContractId] = React.useState("");
  const [loaded, setLoaded] = React.useState<ContractCollaborationLimits | null>(null);
  const [rows, setRows] = React.useState<Record<RoleField, RowState>>({
    parentsPerLearner: blankRow(),
    caregiversPerLearner: blankRow(),
    parentInvitedTherapistsPerLearner: blankRow(),
    parentInvitedTeachersPerLearner: blankRow(),
  });
  const [version, setVersion] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const applyLoaded = (c: ContractCollaborationLimits) => {
    setLoaded(c);
    setVersion(c.contractVersion ?? "");
    setRows({
      parentsPerLearner: rowFrom(c, "parentsPerLearner", "allowParentInvitations"),
      caregiversPerLearner: rowFrom(c, "caregiversPerLearner", "allowCaregiverInvitations"),
      parentInvitedTherapistsPerLearner: rowFrom(c, "parentInvitedTherapistsPerLearner", "allowTherapistInvitations"),
      parentInvitedTeachersPerLearner: rowFrom(c, "parentInvitedTeachersPerLearner", "allowTeacherInvitations"),
    });
  };

  const load = async () => {
    const id = contractId.trim();
    if (!id) return;
    setBusy(true);
    setMsg(null);
    const res = await api.getContractCollaborationLimits(id);
    setBusy(false);
    if (res.status !== "success" || !res.data) {
      setMsg({ kind: "err", text: res.error?.message ?? "Could not load the contract." });
      return;
    }
    applyLoaded(res.data);
  };

  const save = async () => {
    const id = contractId.trim();
    if (!id) return;
    // Each role must be explicitly resolved: unlimited, or a non-negative int.
    const limits: ContractCollaborationLimits["limits"] = {
      parentsPerLearner: 0,
      caregiversPerLearner: 0,
      parentInvitedTherapistsPerLearner: 0,
      parentInvitedTeachersPerLearner: 0,
    };
    const allow: ContractCollaborationLimits["allow"] = {
      allowParentInvitations: true,
      allowCaregiverInvitations: true,
      allowTeacherInvitations: true,
      allowTherapistInvitations: true,
    };
    for (const { field, allow: allowKey } of ROLE_FIELDS) {
      const r = rows[field];
      allow[allowKey] = r.allow;
      if (r.unlimited) {
        limits[field] = null;
        continue;
      }
      if (r.value === "" || !/^\d+$/.test(r.value)) {
        setMsg({ kind: "err", text: `Set a number (or Unlimited) for "${labelFor(field)}".` });
        return;
      }
      limits[field] = Number(r.value);
    }
    setBusy(true);
    setMsg(null);
    const res = await api.setContractCollaborationLimits(id, {
      limits,
      allow,
      contractVersion: version.trim() || undefined,
    });
    setBusy(false);
    if (res.status !== "success" || !res.data) {
      setMsg({ kind: "err", text: res.error?.message ?? "Could not save." });
      return;
    }
    applyLoaded(res.data);
    setMsg({ kind: "ok", text: "Collaboration limits provisioned." });
  };

  return (
    <div className="mx-auto max-w-2xl p-6">
      <h1 className="text-xl font-bold text-ink">Enterprise collaboration limits</h1>
      <p className="mt-1 text-sm text-muted">
        Per-learner care-team seats for an Enterprise contract. Every role must be set explicitly —
        choose a number or “Unlimited”. Until a contract is provisioned, the resolver denies
        parent-managed invitations (never silently unlimited).
      </p>

      <div className="mt-4 flex gap-2">
        <input
          aria-label="Contract ID"
          value={contractId}
          onChange={(e) => setContractId(e.target.value)}
          placeholder="Enterprise contract ID (uuid)"
          className="h-10 flex-1 rounded-lg border border-subtle px-3 text-sm"
        />
        <button
          type="button"
          onClick={load}
          disabled={busy}
          className="h-10 rounded-lg border border-default px-4 text-sm font-bold disabled:opacity-60"
        >
          Load
        </button>
      </div>

      {loaded && (
        <p className="mt-2 text-xs text-muted">
          {loaded.organizationName ?? "Contract"} —{" "}
          {loaded.collaborationLimitsProvisioned ? "provisioned" : "not yet provisioned"}
        </p>
      )}

      <div className="mt-4 space-y-3">
        {ROLE_FIELDS.map(({ field, label }) => {
          const r = rows[field];
          return (
            <div key={field} className="flex flex-wrap items-center gap-3 rounded-lg border border-default p-3">
              <span className="w-48 text-sm font-bold text-ink">{label}</span>
              <input
                type="number"
                min={0}
                aria-label={`${label} per learner`}
                value={r.value}
                disabled={r.unlimited}
                onChange={(e) => setRows((s) => ({ ...s, [field]: { ...s[field], value: e.target.value } }))}
                className="h-9 w-24 rounded-md border border-subtle px-2 text-sm disabled:bg-surface"
              />
              <label className="flex items-center gap-1.5 text-xs text-muted-strong">
                <input
                  type="checkbox"
                  checked={r.unlimited}
                  onChange={(e) => setRows((s) => ({ ...s, [field]: { ...s[field], unlimited: e.target.checked } }))}
                />
                Unlimited
              </label>
              <label className="flex items-center gap-1.5 text-xs text-muted-strong">
                <input
                  type="checkbox"
                  checked={r.allow}
                  onChange={(e) => setRows((s) => ({ ...s, [field]: { ...s[field], allow: e.target.checked } }))}
                />
                Allow invitations
              </label>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex items-center gap-2">
        <input
          aria-label="Contract version"
          value={version}
          onChange={(e) => setVersion(e.target.value)}
          placeholder="Contract version (optional)"
          className="h-9 flex-1 rounded-md border border-subtle px-2 text-sm"
        />
        <button
          type="button"
          onClick={save}
          disabled={busy || !loaded}
          className="h-9 rounded-md bg-gradient-primary px-4 text-sm font-bold text-white disabled:opacity-60"
        >
          Save limits
        </button>
      </div>

      {msg && (
        <div
          role={msg.kind === "err" ? "alert" : undefined}
          className={`mt-3 rounded-lg px-3 py-2 text-sm font-semibold ${
            msg.kind === "ok" ? "bg-emerald-50 text-teal-700" : "bg-red-50 text-red-700"
          }`}
        >
          {msg.text}
        </div>
      )}
    </div>
  );
}

function rowFrom(
  c: ContractCollaborationLimits,
  field: RoleField,
  allowKey: keyof ContractCollaborationLimits["allow"],
): RowState {
  const v = c.limits[field];
  return {
    value: v === null || v === undefined ? "" : String(v),
    unlimited: v === null,
    allow: c.allow[allowKey],
  };
}

function labelFor(field: RoleField): string {
  return ROLE_FIELDS.find((r) => r.field === field)?.label ?? field;
}
