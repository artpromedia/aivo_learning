"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, Card } from "@/components/primitives";
import { cn } from "@/lib/cn";
import { revokeSession, createApiKey, revokeApiKey, updateNotificationPrefs } from "@/lib/platform-api";
import type { SessionRow, ApiKeyRow, WebhookRow, IntegrationRow, NotificationPref } from "@/lib/platform-api/types";

const TABS = [
  { key: "profile", label: "Profile" },
  { key: "sessions", label: "Sessions" },
  { key: "keys", label: "API keys" },
  { key: "webhooks", label: "Webhooks" },
  { key: "integrations", label: "Integrations" },
  { key: "notifications", label: "Notifications" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

export function SettingsClient({
  operator, sessions, keys, webhooks, integrations, prefs,
}: {
  operator: { name: string; email: string; role: string };
  sessions: SessionRow[];
  keys: ApiKeyRow[];
  webhooks: WebhookRow[];
  integrations: IntegrationRow[];
  prefs: NotificationPref[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>("profile");
  const [secret, setSecret] = useState<string | null>(null);

  async function newKey() {
    const res = await createApiKey({ label: "New key", scope: "read-only" });
    if (res.status === "success" && res.data?.secret) setSecret(res.data.secret);
    router.refresh();
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap gap-1 border-b border-plane-200">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} aria-current={tab === t.key ? "page" : undefined}
            className={cn("-mb-px border-b-2 px-4 py-2 text-[13px] font-bold transition", tab === t.key ? "border-aivo-primary text-aivo-primary" : "border-transparent text-slate-400 hover:text-ink")}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === "profile" ? (
        <Card>
          <h2 className="mb-1 font-heading text-base font-semibold text-ink">Operator profile</h2>
          <p className="mb-4 text-xs text-slate-500">Name and email are managed by your SSO identity provider and are read-only here.</p>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[["Name", operator.name], ["Email", operator.email], ["Platform role", operator.role]].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-plane-100 px-3.5 py-3">
                <dt className="text-[11px] uppercase tracking-wide text-slate-400">{k}</dt>
                <dd className="mt-0.5 text-sm font-semibold text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
      ) : null}

      {tab === "sessions" ? (
        <Card className="!p-0">
          <SimpleTable head={["Device", "IP", "Last seen", "", ""]}>
            {sessions.map((r) => (
              <tr key={r.id} className="border-t border-plane-100">
                <td className="px-5 py-3 font-semibold text-ink">{r.device}</td>
                <td className="px-4 py-3"><code className="text-[12px]">{r.ip}</code></td>
                <td className="px-4 py-3 text-slate-400">{r.lastSeen}</td>
                <td className="px-4 py-3">{r.current ? <Badge tone="ok">this session</Badge> : <Badge tone="neutral">other</Badge>}</td>
                <td className="px-4 py-3 text-right">{r.current ? <span className="text-xs text-slate-400">—</span> : <Button variant="ghost" onClick={async () => { await revokeSession(r.id); router.refresh(); }}>Revoke</Button>}</td>
              </tr>
            ))}
          </SimpleTable>
        </Card>
      ) : null}

      {tab === "keys" ? (
        <div>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs text-slate-500">Secrets are shown once on creation; only a hash + prefix are stored. Key creation requires step-up.</p>
            <Button onClick={newKey}>Create key…</Button>
          </div>
          {secret ? (
            <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-800">
              Copy your new secret now — it won&apos;t be shown again: <code className="font-bold">{secret}</code>
            </div>
          ) : null}
          <Card className="!p-0">
            <SimpleTable head={["Label", "Prefix", "Scope", "Created", "Last used", ""]}>
              {keys.map((r) => (
                <tr key={r.id} className="border-t border-plane-100">
                  <td className="px-5 py-3 font-semibold text-ink">{r.label}</td>
                  <td className="px-4 py-3"><code className="text-[12px]">{r.prefix}…</code></td>
                  <td className="px-4 py-3"><Badge tone={r.scope === "read-write" ? "warn" : "neutral"}>{r.scope}</Badge></td>
                  <td className="px-4 py-3 text-slate-400">{r.createdAt}</td>
                  <td className="px-4 py-3 text-slate-400">{r.lastUsed ?? "never"}</td>
                  <td className="px-4 py-3 text-right"><Button variant="ghost" onClick={async () => { await revokeApiKey(r.id); router.refresh(); }}>Revoke</Button></td>
                </tr>
              ))}
            </SimpleTable>
          </Card>
        </div>
      ) : null}

      {tab === "webhooks" ? (
        <Card className="!p-0">
          <SimpleTable head={["URL", "Events", "Status", "Last delivery"]}>
            {webhooks.map((r) => (
              <tr key={r.id} className="border-t border-plane-100">
                <td className="px-5 py-3"><code className="text-[12px]">{r.url}</code></td>
                <td className="px-4 py-3"><code className="text-[12px]">{r.events}</code></td>
                <td className="px-4 py-3"><Badge tone={r.status === "active" ? "ok" : "neutral"}>{r.status}</Badge></td>
                <td className="px-4 py-3 text-slate-400">{r.lastDelivery ?? "—"}</td>
              </tr>
            ))}
          </SimpleTable>
        </Card>
      ) : null}

      {tab === "integrations" ? (
        <Card className="!p-0">
          <SimpleTable head={["Provider", "Type", "Status", "Last sync"]}>
            {integrations.map((r) => (
              <tr key={r.provider} className="border-t border-plane-100">
                <td className="px-5 py-3 font-semibold text-ink">{r.provider}</td>
                <td className="px-4 py-3"><Badge tone="neutral">{r.kind}</Badge></td>
                <td className="px-4 py-3"><Badge tone={r.status === "connected" ? "ok" : r.status === "error" ? "danger" : "neutral"}>{r.status}</Badge></td>
                <td className="px-4 py-3 text-slate-400">{r.lastSync ?? "—"}</td>
              </tr>
            ))}
          </SimpleTable>
        </Card>
      ) : null}

      {tab === "notifications" ? <NotificationsTab prefs={prefs} /> : null}
    </div>
  );
}

function NotificationsTab({ prefs }: { prefs: NotificationPref[] }) {
  const router = useRouter();
  const [rows, setRows] = useState<NotificationPref[]>(prefs);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  const toggle = (key: string, channel: "email" | "inApp") => {
    setSaved(false);
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, [channel]: !r[channel] } : r)));
  };

  async function save() {
    setBusy(true);
    setSaved(false);
    const res = await updateNotificationPrefs(rows.map((r) => ({ key: r.key, email: r.email, inApp: r.inApp })));
    setBusy(false);
    if (res.status === "success") {
      setSaved(true);
      router.refresh();
    }
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <p className="text-xs text-slate-500">Choose how you&apos;re notified for each category. Changes are saved per operator.</p>
        <div className="flex items-center gap-2.5">
          {saved ? <span className="text-xs font-semibold text-emerald-600">Saved</span> : null}
          <Button onClick={save} disabled={busy}>{busy ? "Saving…" : "Save preferences"}</Button>
        </div>
      </div>
      <Card className="!p-0">
        <SimpleTable head={["Notification", "Email", "In-app"]}>
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-plane-100">
              <td className="px-5 py-3 font-semibold text-ink">{r.label}</td>
              <td className="px-4 py-3">
                <input type="checkbox" aria-label={`${r.label} email`} checked={r.email} onChange={() => toggle(r.key, "email")} className="h-4 w-4 accent-aivo-primary" />
              </td>
              <td className="px-4 py-3">
                <input type="checkbox" aria-label={`${r.label} in-app`} checked={r.inApp} onChange={() => toggle(r.key, "inApp")} className="h-4 w-4 accent-aivo-primary" />
              </td>
            </tr>
          ))}
        </SimpleTable>
      </Card>
    </div>
  );
}

function SimpleTable({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <table className="w-full text-[13px]">
      <thead>
        <tr className="border-b border-plane-100 bg-plane-50 text-[10.5px] uppercase tracking-[0.06em] text-slate-400">
          {head.map((h, i) => <th key={i} className={cn("px-4 py-[11px] font-extrabold", i === 0 ? "pl-5 text-left" : "text-left")}>{h}</th>)}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}
