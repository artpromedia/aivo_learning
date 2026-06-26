"use client";

import { useEffect, useState } from "react";
import { PageHeader, Card, Badge, DataTable, Button } from "@/components/primitives";
import { DataState } from "@/components/states";
import * as api from "@/lib/platform-api";
import type { Result } from "@/lib/platform-api/types";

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

