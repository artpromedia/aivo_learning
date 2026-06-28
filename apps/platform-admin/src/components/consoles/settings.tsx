"use client";

import { useEffect, useState } from "react";
import { PageHeader, Card, Badge, Button, DataTable } from "@/components/primitives";
import { DataState } from "@/components/states";
import { cn } from "@/lib/cn";
import * as api from "@/lib/platform-api";
import type {
  Result,
  SessionRow,
  ApiKeyRow,
  WebhookRow,
  IntegrationRow,
  NotificationPref,
} from "@/lib/platform-api/types";

const TABS = [
  { key: "profile", label: "Profile" },
  { key: "sessions", label: "Sessions" },
  { key: "keys", label: "API keys" },
  { key: "webhooks", label: "Webhooks" },
  { key: "integrations", label: "Integrations" },
  { key: "notifications", label: "Notifications" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

function useLoad<T>(fn: () => Promise<Result<T>>, dep: unknown): Result<T> | null {
  const [r, setR] = useState<Result<T> | null>(null);
  useEffect(() => {
    let alive = true;
    setR(null);
    fn().then((x) => alive && setR(x));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dep]);
  return r;
}

export function SettingsConsole({
  operator,
}: {
  operator: { name: string; email: string; role: string };
}) {
  const [tab, setTab] = useState<TabKey>("profile");
  return (
    <div>
      <PageHeader title="Settings" subtitle="Your operator profile, sessions, keys, webhooks, integrations, and notifications." />
      <div className="mb-6 flex flex-wrap gap-1 border-b border-plane-200">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            aria-current={tab === t.key ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 px-4 py-2 text-sm font-semibold transition",
              tab === t.key
                ? "border-aivo-primary text-aivo-primary-dark"
                : "border-transparent text-slate-500 hover:text-ink",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "profile" ? <ProfileTab operator={operator} /> : null}
      {tab === "sessions" ? <SessionsTab /> : null}
      {tab === "keys" ? <KeysTab /> : null}
      {tab === "webhooks" ? <WebhooksTab /> : null}
      {tab === "integrations" ? <IntegrationsTab /> : null}
      {tab === "notifications" ? <NotificationsTab /> : null}
    </div>
  );
}

function ProfileTab({ operator }: { operator: { name: string; email: string; role: string } }) {
  return (
    <Card>
      <h2 className="mb-1 font-heading text-base font-semibold text-ink">Operator profile</h2>
      <p className="mb-4 text-xs text-slate-500">Name and email are managed by your SSO identity provider and are read-only here.</p>
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {[
          ["Name", operator.name],
          ["Email", operator.email],
          ["Platform role", operator.role],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-plane-100 px-3.5 py-3">
            <dt className="text-[11px] uppercase tracking-wide text-slate-400">{k}</dt>
            <dd className="mt-0.5 text-sm font-semibold text-ink">{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function SessionsTab() {
  const [reload, setReload] = useState(0);
  const result = useLoad(api.getActiveSessions, reload);
  return (
    <DataState result={result}>
      {(rows) => (
        <DataTable
          columns={["Device", "IP", "Last seen", "", ""]}
          rows={rows.map((r: SessionRow) => [
            r.device,
            <code key="ip" className="text-xs">{r.ip}</code>,
            r.lastSeen,
            r.current ? <Badge key="c" tone="ok">this session</Badge> : <Badge key="c" tone="neutral">other</Badge>,
            r.current ? (
              <span key="x" className="text-xs text-slate-400">—</span>
            ) : (
              <Button
                key="x"
                variant="ghost"
                onClick={async () => {
                  await api.revokeSession(r.id);
                  setReload((k) => k + 1);
                }}
              >
                Revoke
              </Button>
            ),
          ])}
        />
      )}
    </DataState>
  );
}

function KeysTab() {
  const [reload, setReload] = useState(0);
  const result = useLoad(api.getApiKeys, reload);
  const [secret, setSecret] = useState<string | null>(null);

  async function create() {
    const res = await api.createApiKey({ label: "New key", scope: "read-only" });
    if (res.status === "success" && res.data?.secret) setSecret(res.data.secret);
    setReload((k) => k + 1);
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-xs text-slate-500">Secrets are shown once on creation; only a hash + prefix are stored. Key creation requires step-up.</p>
        <Button onClick={create}>Create key…</Button>
      </div>
      {secret ? (
        <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-800">
          Copy your new secret now — it won&apos;t be shown again: <code className="font-bold">{secret}</code>
        </div>
      ) : null}
      <DataState result={result}>
        {(rows) => (
          <DataTable
            columns={["Label", "Prefix", "Scope", "Created", "Last used", ""]}
            rows={rows.map((r: ApiKeyRow) => [
              r.label,
              <code key="p" className="text-xs">{r.prefix}…</code>,
              <Badge key="s" tone={r.scope === "read-write" ? "warn" : "neutral"}>{r.scope}</Badge>,
              r.createdAt,
              r.lastUsed ?? "never",
              <Button
                key="x"
                variant="ghost"
                onClick={async () => {
                  await api.revokeApiKey(r.id);
                  setReload((k) => k + 1);
                }}
              >
                Revoke
              </Button>,
            ])}
          />
        )}
      </DataState>
    </div>
  );
}

function WebhooksTab() {
  const result = useLoad(api.getWebhooks, 0);
  return (
    <DataState result={result}>
      {(rows) => (
        <DataTable
          columns={["URL", "Events", "Status", "Last delivery"]}
          rows={rows.map((r: WebhookRow) => [
            <code key="u" className="text-xs">{r.url}</code>,
            <code key="e" className="text-xs">{r.events}</code>,
            <Badge key="s" tone={r.status === "active" ? "ok" : "neutral"}>{r.status}</Badge>,
            r.lastDelivery ?? "—",
          ])}
        />
      )}
    </DataState>
  );
}

function IntegrationsTab() {
  const result = useLoad(api.getIntegrations, 0);
  return (
    <div>
      <p className="mb-3 text-xs text-slate-500">Rostering / LMS / SIS / SSO connectors. Connect, sync, and disconnect are step-up-gated and audited; roster PII is minimised and encrypted.</p>
      <DataState result={result}>
        {(rows) => (
          <DataTable
            columns={["Provider", "Type", "Status", "Last sync"]}
            rows={rows.map((r: IntegrationRow) => [
              <span key="p" className="font-semibold text-ink">{r.provider}</span>,
              <Badge key="k" tone="neutral">{r.kind}</Badge>,
              <Badge key="s" tone={r.status === "connected" ? "ok" : r.status === "error" ? "danger" : "neutral"}>{r.status}</Badge>,
              r.lastSync ?? "—",
            ])}
          />
        )}
      </DataState>
    </div>
  );
}

function NotificationsTab() {
  const result = useLoad(api.getNotificationPrefs, 0);
  return (
    <DataState result={result}>
      {(rows) => (
        <Card className="!p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-plane-200 bg-plane-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3 font-semibold">Notification</th>
                <th className="px-4 py-3 text-center font-semibold">Email</th>
                <th className="px-4 py-3 text-center font-semibold">In-app</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-plane-100">
              {rows.map((r: NotificationPref) => (
                <tr key={r.key}>
                  <td className="px-5 py-3 font-semibold text-ink">{r.label}</td>
                  <td className="px-4 py-3 text-center">{r.email ? "✓" : "—"}</td>
                  <td className="px-4 py-3 text-center">{r.inApp ? "✓" : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </DataState>
  );
}
