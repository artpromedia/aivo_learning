"use client";

import { useState } from "react";
import { Card, Button } from "@/components/primitives";
import { getContractCollaborationLimits, setContractCollaborationLimits } from "@/lib/platform-api";
import type { ContractCollaborationLimits } from "@/lib/platform-api/types";

type CollabRoleField =
  | "parentsPerLearner"
  | "caregiversPerLearner"
  | "parentInvitedTherapistsPerLearner"
  | "parentInvitedTeachersPerLearner";

const COLLAB_ROLE_FIELDS: { field: CollabRoleField; label: string; allow: keyof ContractCollaborationLimits["allow"] }[] = [
  { field: "parentsPerLearner", label: "Parents / guardians", allow: "allowParentInvitations" },
  { field: "caregiversPerLearner", label: "Caregivers", allow: "allowCaregiverInvitations" },
  { field: "parentInvitedTherapistsPerLearner", label: "Parent-invited therapists", allow: "allowTherapistInvitations" },
  { field: "parentInvitedTeachersPerLearner", label: "Parent-invited teachers", allow: "allowTeacherInvitations" },
];

interface CollabRowState { value: string; unlimited: boolean; allow: boolean }
const blank = (): CollabRowState => ({ value: "", unlimited: false, allow: true });

function rowFrom(c: ContractCollaborationLimits, field: CollabRoleField, allowKey: keyof ContractCollaborationLimits["allow"]): CollabRowState {
  const v = c.limits[field];
  return { value: v === null || v === undefined ? "" : String(v), unlimited: v === null, allow: c.allow[allowKey] };
}

export function CollaborationLimitsClient({ canManage }: { canManage: boolean }) {
  const [contractId, setContractId] = useState("");
  const [loaded, setLoaded] = useState<ContractCollaborationLimits | null>(null);
  const [rows, setRows] = useState<Record<CollabRoleField, CollabRowState>>({
    parentsPerLearner: blank(), caregiversPerLearner: blank(),
    parentInvitedTherapistsPerLearner: blank(), parentInvitedTeachersPerLearner: blank(),
  });
  const [version, setVersion] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const apply = (c: ContractCollaborationLimits) => {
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
    setBusy(true); setMsg(null);
    const res = await getContractCollaborationLimits(id);
    setBusy(false);
    if (res.status !== "success") { setMsg({ kind: "err", text: res.status === "error" ? res.error : "Could not load the contract." }); return; }
    apply(res.data);
  };

  const save = async () => {
    const id = contractId.trim();
    if (!id) return;
    const limits: ContractCollaborationLimits["limits"] = {
      parentsPerLearner: 0, caregiversPerLearner: 0, parentInvitedTherapistsPerLearner: 0, parentInvitedTeachersPerLearner: 0,
    };
    const allow: ContractCollaborationLimits["allow"] = {
      allowParentInvitations: true, allowCaregiverInvitations: true, allowTeacherInvitations: true, allowTherapistInvitations: true,
    };
    for (const { field, allow: allowKey, label } of COLLAB_ROLE_FIELDS) {
      const r = rows[field];
      allow[allowKey] = r.allow;
      if (r.unlimited) { limits[field] = null; continue; }
      if (r.value === "" || !/^\d+$/.test(r.value)) { setMsg({ kind: "err", text: `Set a number (or Unlimited) for “${label}”.` }); return; }
      limits[field] = Number(r.value);
    }
    setBusy(true); setMsg(null);
    const res = await setContractCollaborationLimits(id, { limits, allow, contractVersion: version.trim() || undefined });
    setBusy(false);
    if (res.status !== "success") { setMsg({ kind: "err", text: res.status === "error" ? res.error : "Could not save." }); return; }
    apply(res.data);
    setMsg({ kind: "ok", text: "Collaboration limits provisioned." });
  };

  return (
    <div>
      <Card className="mb-4">
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex-1">
            <span className="mb-1 block text-xs font-semibold text-slate-500">Enterprise contract ID</span>
            <input aria-label="Contract ID" value={contractId} onChange={(e) => setContractId(e.target.value)} placeholder="contract uuid"
              className="h-10 w-full rounded-lg border border-plane-200 px-3 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-aivo-primary/30" />
          </label>
          <Button variant="ghost" onClick={load} disabled={busy}>Load</Button>
        </div>
        {loaded ? (
          <p className="mt-2 text-xs text-slate-500">{loaded.organizationName ?? "Contract"} — {loaded.collaborationLimitsProvisioned ? "provisioned" : "not yet provisioned"}</p>
        ) : null}
      </Card>

      <Card>
        <div className="space-y-3">
          {COLLAB_ROLE_FIELDS.map(({ field, label }) => {
            const r = rows[field];
            return (
              <div key={field} className="flex flex-wrap items-center gap-3 rounded-lg border border-plane-100 p-3">
                <span className="w-48 text-sm font-semibold text-ink">{label}</span>
                <input type="number" min={0} aria-label={`${label} per learner`} value={r.value} disabled={r.unlimited || !canManage}
                  onChange={(e) => setRows((s) => ({ ...s, [field]: { ...s[field], value: e.target.value } }))}
                  className="h-9 w-24 rounded-md border border-plane-200 px-2 text-sm text-ink disabled:bg-plane-50" />
                <label className="flex items-center gap-1.5 text-xs text-slate-600">
                  <input type="checkbox" checked={r.unlimited} disabled={!canManage} onChange={(e) => setRows((s) => ({ ...s, [field]: { ...s[field], unlimited: e.target.checked } }))} /> Unlimited
                </label>
                <label className="flex items-center gap-1.5 text-xs text-slate-600">
                  <input type="checkbox" checked={r.allow} disabled={!canManage} onChange={(e) => setRows((s) => ({ ...s, [field]: { ...s[field], allow: e.target.checked } }))} /> Allow invitations
                </label>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex items-center gap-2">
          <input aria-label="Contract version" value={version} onChange={(e) => setVersion(e.target.value)} placeholder="Contract version (optional)" disabled={!canManage}
            className="h-9 flex-1 rounded-md border border-plane-200 px-2 text-sm text-ink" />
          <Button onClick={save} disabled={busy || !loaded || !canManage}>Save limits</Button>
        </div>

        {msg ? (
          <div role={msg.kind === "err" ? "alert" : undefined}
            className={`mt-3 rounded-lg px-3 py-2 text-sm font-semibold ${msg.kind === "ok" ? "bg-emerald-50 text-emerald-700" : "bg-internal-soft text-internal"}`}>
            {msg.text}
          </div>
        ) : null}
      </Card>
    </div>
  );
}
