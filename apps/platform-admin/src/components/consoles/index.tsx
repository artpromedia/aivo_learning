"use client";

import { useEffect, useState } from "react";
import { PageHeader, Card, Badge, DataTable, Button } from "@/components/primitives";
import { DataState } from "@/components/states";
import * as api from "@/lib/platform-api";
import type { Result, ContractCollaborationLimits } from "@/lib/platform-api/types";

function useLoad<T>(fn: () => Promise<Result<T>>): Result<T> | null {
  const [result, setResult] = useState<Result<T> | null>(null);
  useEffect(() => {
    let alive = true;
    fn().then((r) => {
      if (alive) setResult(r);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return result;
}

export function OverviewConsole() {
  const kpis = useLoad(api.getPlatformKpis);
  const health = useLoad(api.getSystemHealth);
  return (
    <div>
      <PageHeader title="Platform overview" subtitle="Cross-tenant operational summary." />
      <DataState result={kpis}>
        {(rows) => (
          <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
            {rows.map((k) => (
              <Card key={k.key}>
                <div className="text-xs uppercase tracking-wide text-slate-400">{k.label}</div>
                <div className="mt-1 text-2xl font-semibold text-ink">{k.value}</div>
                {typeof k.trend === "number" ? (
                  <div className="mt-1 text-xs text-slate-400">{k.trend >= 0 ? "▲" : "▼"} {Math.abs(k.trend)}%</div>
                ) : null}
              </Card>
            ))}
          </div>
        )}
      </DataState>
      <h2 className="mb-3 text-sm font-semibold text-slate-600">System health</h2>
      <DataState result={health}>
        {(rows) => (
          <DataTable
            columns={["Service", "Status", "Latency", "Uptime"]}
            rows={rows.map((r) => [
              r.service,
              <Badge key="s" tone={r.status === "ok" ? "ok" : r.status === "degraded" ? "warn" : "danger"}>{r.status}</Badge>,
              `${r.latencyMs} ms`,
              r.uptime,
            ])}
          />
        )}
      </DataState>
    </div>
  );
}

export function TenantsConsole() {
  const result = useLoad(api.listTenants);
  return (
    <div>
      <PageHeader title="Tenants & districts" subtitle="Cross-tenant provisioning and lifecycle." />
      <DataState result={result}>
        {(rows) => (
          <DataTable
            columns={["Tenant", "Type", "Seats", "Status", "Created"]}
            rows={rows.map((r) => [
              r.name,
              r.type,
              r.seats.toLocaleString(),
              <Badge key="s" tone={r.status === "active" ? "ok" : r.status === "trial" ? "warn" : "danger"}>{r.status}</Badge>,
              r.createdAt,
            ])}
          />
        )}
      </DataState>
    </div>
  );
}

export function ImpersonationConsole() {
  const result = useLoad(api.getImpersonationHistory);
  return (
    <div>
      <PageHeader title="Impersonation" subtitle="Step-up gated. Every session is audited (§12)." />
      <Card className="mb-4">
        <div className="flex items-center justify-between">
          <p className="text-sm text-slate-600">
            Starting impersonation is a high-risk operation: it requires a fresh step-up assertion
            and records actor, subject, reason, ticket, and MFA assurance.
          </p>
          <Button variant="danger">Start impersonation…</Button>
        </div>
      </Card>
      <DataState result={result}>
        {(rows) => (
          <DataTable
            columns={["Actor", "Subject", "Reason", "Started", "Status"]}
            rows={rows.map((r) => [r.actor, r.subject, r.reason, r.startedAt, <Badge key="s" tone={r.status === "active" ? "warn" : "neutral"}>{r.status}</Badge>])}
          />
        )}
      </DataState>
    </div>
  );
}

export function BillingConsole() {
  const result = useLoad(api.listBilling);
  return (
    <div>
      <PageHeader title="Global billing" subtitle="Cross-tenant billing operations." />
      <DataState result={result}>
        {(rows) => (
          <DataTable
            columns={["Tenant", "Plan", "MRR", "Seats", "Status"]}
            rows={rows.map((r) => [r.tenant, r.plan, `$${r.mrr.toLocaleString()}`, r.seats.toLocaleString(), <Badge key="s" tone={r.status === "current" ? "ok" : "danger"}>{r.status}</Badge>])}
          />
        )}
      </DataState>
    </div>
  );
}

export function FeatureFlagsConsole() {
  const result = useLoad(api.listFeatureFlags);
  return (
    <div>
      <PageHeader title="Feature flags" subtitle="Global flags. Writes require step-up (§12)." />
      <DataState result={result}>
        {(rows) => (
          <DataTable
            columns={["Key", "Description", "Scope", "Rollout", "State"]}
            rows={rows.map((r) => [<code key="k">{r.key}</code>, r.description, r.scope, `${r.rollout}%`, <Badge key="s" tone={r.enabled ? "ok" : "neutral"}>{r.enabled ? "on" : "off"}</Badge>])}
          />
        )}
      </DataState>
    </div>
  );
}

export function SecurityConsole() {
  const result = useLoad(api.listSecurityIncidents);
  return (
    <div>
      <PageHeader title="Security operations" subtitle="Incidents, risks, and policy." />
      <DataState result={result}>
        {(rows) => (
          <DataTable
            columns={["Severity", "Title", "Status", "Opened"]}
            rows={rows.map((r) => [<Badge key="s" tone={r.severity === "critical" || r.severity === "high" ? "danger" : r.severity === "medium" ? "warn" : "neutral"}>{r.severity}</Badge>, r.title, r.status, r.openedAt])}
          />
        )}
      </DataState>
    </div>
  );
}

export function AuditConsole() {
  const result = useLoad(api.listAudit);
  return (
    <div>
      <PageHeader title="Global audit" subtitle="Cross-tenant audit trail (hash-chained in audit-svc)." />
      <DataState result={result}>
        {(rows) => (
          <DataTable
            columns={["Time", "Actor", "Action", "Target", "Outcome"]}
            rows={rows.map((r) => [r.occurredAt, r.actor, <code key="a">{r.action}</code>, r.target, <Badge key="o" tone={r.outcome === "success" ? "ok" : "danger"}>{r.outcome}</Badge>])}
          />
        )}
      </DataState>
    </div>
  );
}

export function JobsConsole() {
  const result = useLoad(api.listJobs);
  return (
    <div>
      <PageHeader title="Background jobs" subtitle="Platform schedules and runners." />
      <DataState result={result}>
        {(rows) => (
          <DataTable
            columns={["Job", "Schedule", "Last run", "Status"]}
            rows={rows.map((r) => [r.name, <code key="s">{r.schedule}</code>, r.lastRun, <Badge key="st" tone={r.status === "ok" ? "ok" : r.status === "running" ? "warn" : "danger"}>{r.status}</Badge>])}
          />
        )}
      </DataState>
    </div>
  );
}

export function ComplianceConsole() {
  const result = useLoad(api.listCompliance);
  return (
    <div>
      <PageHeader title="Compliance" subtitle="Frameworks, controls, and evidence." />
      <DataState result={result}>
        {(rows) => (
          <DataTable
            columns={["Framework", "Control", "Status", "Evidence"]}
            rows={rows.map((r) => [r.framework, r.control, <Badge key="s" tone={r.status === "met" ? "ok" : r.status === "gap" ? "danger" : "warn"}>{r.status}</Badge>, r.evidence ?? "—"])}
          />
        )}
      </DataState>
    </div>
  );
}

export function SystemHealthConsole() {
  const result = useLoad(api.getSystemHealth);
  return (
    <div>
      <PageHeader title="System health" subtitle="Service status and infrastructure signals." />
      <DataState result={result}>
        {(rows) => (
          <DataTable
            columns={["Service", "Status", "Latency", "Uptime"]}
            rows={rows.map((r) => [r.service, <Badge key="s" tone={r.status === "ok" ? "ok" : r.status === "degraded" ? "warn" : "danger"}>{r.status}</Badge>, `${r.latencyMs} ms`, r.uptime])}
          />
        )}
      </DataState>
    </div>
  );
}

export function AiGovernanceConsole() {
  const costs = useLoad(api.getAiCosts);
  const incidents = useLoad(api.listSafetyIncidents);
  return (
    <div>
      <PageHeader title="AI governance" subtitle="Per-tenant AI spend, budgets, and safety incidents." />
      <h2 className="mb-3 text-sm font-semibold text-slate-600">AI usage &amp; budgets (24h)</h2>
      <DataState result={costs}>
        {(rows) => (
          <DataTable
            columns={["Tenant", "Type", "Requests", "Est. cost", "Budget"]}
            rows={rows.map((r) => [
              r.tenant,
              r.type,
              r.requests24h.toLocaleString(),
              `$${r.costUsd24h.toFixed(2)}`,
              <Badge key="b" tone={r.exceeded ? "danger" : r.warned ? "warn" : "ok"}>{r.exceeded ? "over cap" : r.warned ? "warning" : "ok"}</Badge>,
            ])}
          />
        )}
      </DataState>
      <h2 className="mb-3 mt-6 text-sm font-semibold text-slate-600">Safety incidents</h2>
      <DataState result={incidents}>
        {(rows) => (
          <DataTable
            columns={["Severity", "Category", "Summary", "Tenant", "Status", "Opened"]}
            rows={rows.map((r) => [
              <Badge key="s" tone={r.severity === "critical" || r.severity === "high" ? "danger" : r.severity === "medium" ? "warn" : "neutral"}>{r.severity}</Badge>,
              r.category,
              r.summary,
              r.tenant ?? "platform-wide",
              r.status,
              r.openedAt,
            ])}
          />
        )}
      </DataState>
    </div>
  );
}

export function SupportConsole() {
  const result = useLoad(api.listSupportTickets);
  return (
    <div>
      <PageHeader title="Platform support" subtitle="Cross-tenant support tooling and escalation." />
      <DataState result={result}>
        {(rows) => (
          <DataTable
            columns={["Ticket", "Subject", "Tenant", "Priority", "Status", "Updated"]}
            rows={rows.map((r) => [
              <code key="t">{r.id}</code>,
              r.subject,
              r.tenant,
              <Badge key="p" tone={r.priority === "urgent" || r.priority === "high" ? "danger" : r.priority === "normal" ? "neutral" : "neutral"}>{r.priority}</Badge>,
              <Badge key="s" tone={r.status === "escalated" ? "danger" : r.status === "closed" ? "ok" : "warn"}>{r.status}</Badge>,
              r.updatedAt,
            ])}
          />
        )}
      </DataState>
    </div>
  );
}

export function ContentConsole() {
  const result = useLoad(api.listContentItems);
  return (
    <div>
      <PageHeader title="Global content administration" subtitle="Platform-wide content library, review, and publishing." />
      <DataState result={result}>
        {(rows) => (
          <DataTable
            columns={["Title", "Kind", "Status", "Owner", "Updated"]}
            rows={rows.map((r) => [
              r.title,
              r.kind,
              <Badge key="s" tone={r.status === "published" ? "ok" : r.status === "in_review" ? "warn" : "neutral"}>{r.status}</Badge>,
              r.owner,
              r.updatedAt,
            ])}
          />
        )}
      </DataState>
    </div>
  );
}

// --- Collaboration limits (Enterprise contract provisioning, PLATFORM_ADMIN) --

type CollabRoleField =
  | "parentsPerLearner"
  | "caregiversPerLearner"
  | "parentInvitedTherapistsPerLearner"
  | "parentInvitedTeachersPerLearner";

const COLLAB_ROLE_FIELDS: {
  field: CollabRoleField;
  label: string;
  allow: keyof ContractCollaborationLimits["allow"];
}[] = [
  { field: "parentsPerLearner", label: "Parents / guardians", allow: "allowParentInvitations" },
  { field: "caregiversPerLearner", label: "Caregivers", allow: "allowCaregiverInvitations" },
  { field: "parentInvitedTherapistsPerLearner", label: "Parent-invited therapists", allow: "allowTherapistInvitations" },
  { field: "parentInvitedTeachersPerLearner", label: "Parent-invited teachers", allow: "allowTeacherInvitations" },
];

interface CollabRowState {
  value: string; // "" while unset; numeric string otherwise
  unlimited: boolean;
  allow: boolean;
}
const blankCollabRow = (): CollabRowState => ({ value: "", unlimited: false, allow: true });

function collabRowFrom(
  c: ContractCollaborationLimits,
  field: CollabRoleField,
  allowKey: keyof ContractCollaborationLimits["allow"],
): CollabRowState {
  const v = c.limits[field];
  return { value: v === null || v === undefined ? "" : String(v), unlimited: v === null, allow: c.allow[allowKey] };
}
function collabLabelFor(field: CollabRoleField): string {
  return COLLAB_ROLE_FIELDS.find((r) => r.field === field)?.label ?? field;
}

export function CollaborationLimitsConsole() {
  const [contractId, setContractId] = useState("");
  const [loaded, setLoaded] = useState<ContractCollaborationLimits | null>(null);
  const [rows, setRows] = useState<Record<CollabRoleField, CollabRowState>>({
    parentsPerLearner: blankCollabRow(),
    caregiversPerLearner: blankCollabRow(),
    parentInvitedTherapistsPerLearner: blankCollabRow(),
    parentInvitedTeachersPerLearner: blankCollabRow(),
  });
  const [version, setVersion] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const applyLoaded = (c: ContractCollaborationLimits) => {
    setLoaded(c);
    setVersion(c.contractVersion ?? "");
    setRows({
      parentsPerLearner: collabRowFrom(c, "parentsPerLearner", "allowParentInvitations"),
      caregiversPerLearner: collabRowFrom(c, "caregiversPerLearner", "allowCaregiverInvitations"),
      parentInvitedTherapistsPerLearner: collabRowFrom(c, "parentInvitedTherapistsPerLearner", "allowTherapistInvitations"),
      parentInvitedTeachersPerLearner: collabRowFrom(c, "parentInvitedTeachersPerLearner", "allowTeacherInvitations"),
    });
  };

  const load = async () => {
    const id = contractId.trim();
    if (!id) return;
    setBusy(true);
    setMsg(null);
    const res = await api.getContractCollaborationLimits(id);
    setBusy(false);
    if (res.status !== "success") {
      setMsg({ kind: "err", text: res.status === "error" ? res.error : "Could not load the contract." });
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
    for (const { field, allow: allowKey } of COLLAB_ROLE_FIELDS) {
      const r = rows[field];
      allow[allowKey] = r.allow;
      if (r.unlimited) {
        limits[field] = null;
        continue;
      }
      if (r.value === "" || !/^\d+$/.test(r.value)) {
        setMsg({ kind: "err", text: `Set a number (or Unlimited) for “${collabLabelFor(field)}”.` });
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
    if (res.status !== "success") {
      setMsg({ kind: "err", text: res.status === "error" ? res.error : "Could not save." });
      return;
    }
    applyLoaded(res.data);
    setMsg({ kind: "ok", text: "Collaboration limits provisioned." });
  };

  return (
    <div>
      <PageHeader
        title="Collaboration limits"
        subtitle="Per-learner care-team seats for an Enterprise contract. Every role must be set explicitly — a number or Unlimited; the resolver denies parent-managed invitations until provisioned (never silently unlimited)."
      />
      <Card className="mb-4">
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex-1">
            <span className="mb-1 block text-xs font-semibold text-slate-500">Enterprise contract ID</span>
            <input
              aria-label="Contract ID"
              value={contractId}
              onChange={(e) => setContractId(e.target.value)}
              placeholder="contract uuid"
              className="h-10 w-full rounded-lg border border-plane-100 px-3 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-plane-500"
            />
          </label>
          <Button variant="ghost" onClick={load} disabled={busy}>Load</Button>
        </div>
        {loaded ? (
          <p className="mt-2 text-xs text-slate-500">
            {loaded.organizationName ?? "Contract"} —{" "}
            {loaded.collaborationLimitsProvisioned ? "provisioned" : "not yet provisioned"}
          </p>
        ) : null}
      </Card>

      <Card>
        <div className="space-y-3">
          {COLLAB_ROLE_FIELDS.map(({ field, label }) => {
            const r = rows[field];
            return (
              <div key={field} className="flex flex-wrap items-center gap-3 rounded-lg border border-plane-100 p-3">
                <span className="w-48 text-sm font-semibold text-ink">{label}</span>
                <input
                  type="number"
                  min={0}
                  aria-label={`${label} per learner`}
                  value={r.value}
                  disabled={r.unlimited}
                  onChange={(e) => setRows((s) => ({ ...s, [field]: { ...s[field], value: e.target.value } }))}
                  className="h-9 w-24 rounded-md border border-plane-100 px-2 text-sm text-ink disabled:bg-plane-50"
                />
                <label className="flex items-center gap-1.5 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={r.unlimited}
                    onChange={(e) => setRows((s) => ({ ...s, [field]: { ...s[field], unlimited: e.target.checked } }))}
                  />
                  Unlimited
                </label>
                <label className="flex items-center gap-1.5 text-xs text-slate-600">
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
            className="h-9 flex-1 rounded-md border border-plane-100 px-2 text-sm text-ink"
          />
          <Button onClick={save} disabled={busy || !loaded}>Save limits</Button>
        </div>

        {msg ? (
          <div
            role={msg.kind === "err" ? "alert" : undefined}
            className={`mt-3 rounded-lg px-3 py-2 text-sm font-semibold ${
              msg.kind === "ok" ? "bg-plane-50 text-plane-700" : "bg-internal-soft text-internal"
            }`}
          >
            {msg.text}
          </div>
        ) : null}
      </Card>
    </div>
  );
}

