"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Badge, Button, Card } from "@/components/primitives";
import { cn } from "@/lib/cn";
import {
  revokeSession,
  createApiKey,
  revokeApiKey,
  createWebhook,
  updateWebhookStatus,
  updateNotificationPrefs,
} from "@/lib/platform-api";
import { useCreateIntent } from "@/lib/use-create-intent";
import type {
  SessionRow,
  ApiKeyRow,
  WebhookRow,
  WebhookDeliveryRow,
  IntegrationRow,
  NotificationPref,
} from "@/lib/platform-api/types";
import { DialogTrap } from "@aivo/overlay-kit";
import { ReadFailure } from "@/components/platform-admin-b/ReadFailure";
import { useSectionSource } from "@/components/ui/SectionState";
import { settingsReadState } from "./read-state";

// Tab KEYS are identifiers (compared, and mapped to `settings.tabs.<key>` in
// the catalogs) — labels are resolved at render, never compared.
const TABS = ["profile", "sessions", "keys", "webhooks", "integrations", "notifications"] as const;
type TabKey = (typeof TABS)[number];

export function SettingsClient({
  operator, sessions, sessionsUnavailable, keys, keysUnavailable, webhooks, webhooksUnavailable,
  integrations, integrationsUnavailable, prefs, prefsUnavailable,
  canManageWebhooks = true, webhookDeliveries = [],
}: {
  operator: { name: string; email: string; role: string };
  sessions: SessionRow[];
  sessionsUnavailable: boolean;
  keys: ApiKeyRow[];
  keysUnavailable: boolean;
  webhooks: WebhookRow[];
  webhooksUnavailable: boolean;
  integrations: IntegrationRow[];
  integrationsUnavailable: boolean;
  prefs: NotificationPref[];
  prefsUnavailable: boolean;
  canManageWebhooks?: boolean;
  webhookDeliveries?: WebhookDeliveryRow[];
}) {
  const router = useRouter();
  const t = useTranslations("settings");
  const retryRead = () => router.refresh();
  const [tab, setTab] = useState<TabKey>("profile");
  const [secret, setSecret] = useState<string | null>(null);
  const [creatingKey, setCreatingKey] = useState(false);
  const notificationLabels: Record<string, string> = {
    security_alerts: t("notifications.categories.securityAlerts"),
    incident_updates: t("notifications.categories.incidentUpdates"),
    billing_events: t("notifications.categories.billingEvents"),
  };
  const integrationStatusLabels: Record<IntegrationRow["status"], string> = {
    connected: t("integrations.statuses.connected"),
    disconnected: t("integrations.statuses.disconnected"),
    error: t("integrations.statuses.error"),
    unknown: t.has("integrations.statuses.unknown") ? t("integrations.statuses.unknown") : "Unknown",
  };
  const scopeLabels = {
    "read-only": t("keys.scopes.read-only"),
    "read-write": t("keys.scopes.read-write"),
  };
  useSectionSource("identity-svc · active sessions", {
    kind: "list",
    status: sessionsUnavailable ? "failed" : "ready",
    freshness: sessionsUnavailable ? "unavailable" : "live",
  }, retryRead);
  useSectionSource("admin-svc · API keys", {
    kind: "list",
    status: keysUnavailable ? "failed" : "ready",
    freshness: keysUnavailable ? "unavailable" : "live",
  }, retryRead);
  useSectionSource("admin-svc · webhooks", {
    kind: "list",
    status: webhooksUnavailable ? "failed" : "ready",
    freshness: webhooksUnavailable ? "unavailable" : "live",
  }, retryRead);
  useSectionSource("admin-svc · notification preferences", {
    kind: "list",
    status: prefsUnavailable ? "failed" : "ready",
    freshness: prefsUnavailable ? "unavailable" : "live",
  }, retryRead);

  // Palette intent: /platform/settings?new=key jumps to the keys tab and opens
  // the real create-key dialog (never a silent mutation on navigation).
  useCreateIntent("key", () => {
    setTab("keys");
    setCreatingKey(true);
  });

  async function newKey(input: { label: string; scope: "read-only" | "read-write" }): Promise<string | null> {
    const res = await createApiKey(input);
    if (res.status !== "success") throw new Error(t("keys.errors.createFailed"));
    // The backend returns the plaintext exactly once, under `plaintext` (or
    // legacy `secret`) at the top level or nested under the created key.
    const plain = res.data?.plaintext ?? res.data?.secret ?? res.data?.key?.plaintext ?? null;
    if (plain) setSecret(plain);
    router.refresh();
    return plain;
  }

  return (
    <div>
    <div className="mb-6 flex flex-wrap gap-1 border-b border-plane-200">
        {TABS.map((key) => (
          <button key={key} onClick={() => setTab(key)} aria-current={tab === key ? "page" : undefined}
            className={cn("-mb-px min-h-10 border-b-2 px-4 py-2 text-sm font-bold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action", tab === key ? "border-action text-ink" : "border-transparent text-slate-500 hover:text-ink")}>
            {t(`tabs.${key}`)}
          </button>
        ))}
      </div>

      {tab === "profile" ? (
        <Card>
          <h2 className="mb-1 font-heading text-base font-semibold text-ink">{t("profile.title")}</h2>
          <p className="mb-4 text-xs text-slate-500">{t("profile.note")}</p>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[[t("profile.name"), operator.name], [t("profile.email"), operator.email], [t("profile.role"), operator.role]].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-plane-100 px-3.5 py-3">
                <dt className="text-xs text-slate-500">{k}</dt>
                <dd className="mt-0.5 text-sm font-semibold text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
      ) : null}

      {tab === "sessions" ? (
        settingsReadState(sessionsUnavailable, sessions.length) === "unavailable" ? (
          <ReadFailure title={t("common.unavailableTitle")} reason={t("common.unavailableBody")} onRetry={retryRead} />
        ) : settingsReadState(sessionsUnavailable, sessions.length) === "empty" ? (
          <p className="rounded-xl border border-plane-100 bg-white p-4 text-sm text-slate-600">{t("sessions.empty")}</p>
        ) : (
        <Card className="!p-0">
          <SimpleTable label={t("sessions.tableLabel")} head={[t("sessions.device"), t("sessions.ip"), t("sessions.lastSeen"), t("sessions.state"), t("common.actions")]}>
            {sessions.map((r) => (
              <tr key={r.id} className="border-t border-plane-100">
                <td className="px-5 py-3 font-semibold text-ink">{r.device}</td>
                <td className="px-4 py-3"><code className="text-xs">{r.ip}</code></td>
                <td className="px-4 py-3 text-slate-500">{r.lastSeen}</td>
                <td className="px-4 py-3">{r.current ? <Badge tone="ok">{t("sessions.thisSession")}</Badge> : <Badge tone="neutral">{t("sessions.otherSession")}</Badge>}</td>
                <td className="px-4 py-3 text-end">{r.current ? <span className="text-xs text-slate-500">—</span> : <Button variant="ghost" onClick={async () => { await revokeSession(r.id); router.refresh(); }}>{t("common.revoke")}</Button>}</td>
              </tr>
            ))}
          </SimpleTable>
        </Card>
        )
      ) : null}

      {tab === "keys" ? (
        settingsReadState(keysUnavailable, keys.length) === "unavailable" ? (
          <ReadFailure title={t("common.unavailableTitle")} reason={t("common.unavailableBody")} onRetry={retryRead} />
        ) : <div>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs text-slate-500">{t("keys.intro")}</p>
            <Button onClick={() => setCreatingKey(true)}>{t("keys.create")}…</Button>
          </div>
          {secret ? (
            <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-800">
              {t("keys.secretNotice")} <code className="font-bold">{secret}</code>
            </div>
          ) : null}
          {settingsReadState(keysUnavailable, keys.length) === "empty" ? (
            <p className="rounded-xl border border-plane-100 bg-white p-4 text-sm text-slate-600">{t("keys.empty")}</p>
          ) : <Card className="!p-0">
            <SimpleTable label={t("keys.tableLabel")} head={[t("keys.label"), t("keys.prefix"), t("keys.scope"), t("keys.created"), t("keys.lastUsed"), t("common.actions")]}>
              {keys.map((r) => (
                <tr key={r.id} className="border-t border-plane-100">
                  <td className="px-5 py-3 font-semibold text-ink">{r.label}</td>
                  <td className="px-4 py-3"><code className="text-xs">{r.prefix}…</code></td>
                  <td className="px-4 py-3"><Badge tone={r.scope === "read-write" ? "warn" : "neutral"}>{scopeLabels[r.scope]}</Badge></td>
                  <td className="px-4 py-3 text-slate-500">{r.createdAt}</td>
                  <td className="px-4 py-3 text-slate-500">{r.lastUsed ?? t("keys.never")}</td>
                  <td className="px-4 py-3 text-end"><Button variant="ghost" onClick={async () => { await revokeApiKey(r.id); router.refresh(); }}>{t("common.revoke")}</Button></td>
                </tr>
              ))}
            </SimpleTable>
          </Card>}
        </div>
      ) : null}

      {tab === "webhooks" ? (
        webhooksUnavailable ? (
          <ReadFailure title={t("common.unavailableTitle")} reason={t("common.unavailableBody")} onRetry={retryRead} />
        ) : <WebhooksTab webhooks={webhooks} canManage={canManageWebhooks} deliveries={webhookDeliveries} />
      ) : null}

      {tab === "integrations" ? (
        integrationsUnavailable ? (
          <ReadFailure title={t("integrations.readFailureTitle")} reason={t("integrations.readFailureReason")} onRetry={() => router.refresh()} />
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-end">
              <Link
                href="/platform/integrations"
                className="text-xs font-extrabold text-action underline hover:text-action/80"
              >
                {t.has("integrations.openConsole") ? t("integrations.openConsole") : "Open Integration Operations"} →
              </Link>
            </div>
            {integrations.length === 0 ? (
              <p className="rounded-xl border border-plane-100 bg-white p-4 text-sm text-slate-600">{t("integrations.empty")}</p>
            ) : (
              <Card className="!p-0">
                <SimpleTable label={t("integrations.tableLabel")} head={[t("integrations.provider"), t("integrations.type"), t("integrations.status"), t("integrations.lastSync")]}>
                  {integrations.map((r) => (
                    <tr key={r.provider} className="border-t border-plane-100">
                      <td className="px-5 py-3 font-semibold text-ink">{r.provider}</td>
                      <td className="px-4 py-3"><Badge tone="neutral">{r.kind}</Badge></td>
                      <td className="px-4 py-3">
                        <Badge tone={r.status === "connected" ? "ok" : r.status === "error" ? "danger" : r.status === "unknown" ? "warn" : "neutral"}>
                          {integrationStatusLabels[r.status]}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-500">{r.lastSync ?? "—"}</td>
                    </tr>
                  ))}
                </SimpleTable>
              </Card>
            )}
          </div>
        )
      ) : null}

      {tab === "notifications" ? (
        prefsUnavailable ? (
          <ReadFailure title={t("common.unavailableTitle")} reason={t("common.unavailableBody")} onRetry={retryRead} />
        ) : <NotificationsTab prefs={prefs} />
      ) : null}

      {creatingKey ? (
        <CreateKeyDialog
          onCancel={() => setCreatingKey(false)}
          onSubmit={async (input) => {
            await newKey(input);
            setCreatingKey(false);
          }}
        />
      ) : null}
    </div>
  );
}

/**
 * Real key creation: the operator names the key and picks its scope before the
 * mutation runs (POST /api/admin-svc/api-keys — persisted, audited, plaintext
 * returned once). Replaces the old zero-input "Create key" that silently
 * minted a hardcoded read-only key.
 */
function CreateKeyDialog({
  onCancel,
  onSubmit,
}: {
  onCancel: () => void;
  onSubmit: (input: { label: string; scope: "read-only" | "read-write" }) => Promise<void>;
}) {
  const t = useTranslations("settings");
  const [label, setLabel] = useState("");
  const [scope, setScope] = useState<"read-only" | "read-write">("read-only");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm" onClick={onCancel}>
      <div role="dialog" aria-modal="true" aria-label={t("keys.dialog.title")} className="w-[min(440px,100%)] rounded-xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <DialogTrap onClose={onCancel} />
        <h2 className="font-heading text-lg font-semibold text-ink">{t("keys.dialog.title")}</h2>
        <p className="mt-1.5 text-sm text-slate-500">{t("keys.dialog.description")}</p>
        <label className="mt-4 block text-xs font-bold text-slate-600">{t("keys.dialog.label")}
          <input autoFocus value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t("keys.dialog.labelPlaceholder")} className="mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-sm text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action" />
        </label>
        <label className="mt-3 block text-xs font-bold text-slate-600">{t("keys.scope")}
          <select value={scope} onChange={(e) => setScope(e.target.value as typeof scope)} className="mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-sm text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
            <option value="read-only">{t("keys.scopes.read-only")}</option>
            <option value="read-write">{t("keys.scopes.read-write")}</option>
          </select>
        </label>
        {err ? <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-sm font-semibold text-internal">{err}</div> : null}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onCancel}>{t("common.cancel")}</Button>
          <Button disabled={busy} onClick={async () => {
            if (!label.trim()) { setErr(t("keys.errors.nameRequired")); return; }
            setBusy(true); setErr(null);
            try { await onSubmit({ label: label.trim(), scope }); }
            catch { setErr(t("keys.errors.createFailed")); }
            finally { setBusy(false); }
          }}>{busy ? t("keys.dialog.creating") : t("keys.dialog.create")}</Button>
        </div>
      </div>
    </div>
  );
}

function WebhooksTab({
  webhooks,
  canManage = true,
  deliveries = [],
}: {
  webhooks: WebhookRow[];
  canManage?: boolean;
  deliveries?: WebhookDeliveryRow[];
}) {
  const t = useTranslations("settings");
  const webhookStatusLabels = {
    active: t("webhooks.statuses.active"),
    paused: t("webhooks.statuses.paused"),
  };
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState("audit.*");
  const [busy, setBusy] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [toggleNotice, setToggleNotice] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);

  async function create() {
    if (!canManage) return;
    setErr(null);
    if (!/^https:\/\/.+/i.test(url.trim())) return setErr(t("webhooks.errors.invalidUrl"));
    if (!events.trim()) return setErr(t("webhooks.errors.eventRequired"));
    setBusy(true);
    const res = await createWebhook({ url: url.trim(), events: events.trim() });
    setBusy(false);
    if (res.status === "success") {
      if (res.data?.secret) setSecret(res.data.secret);
      setAdding(false);
      setUrl("");
      setEvents("audit.*");
      router.refresh();
    } else if (res.status === "error") {
      setErr(res.error === "NETWORK" ? t("webhooks.errors.network") : t("webhooks.errors.createFailed", { code: res.error }));
    }
  }

  async function toggleStatus(row: WebhookRow) {
    if (!canManage) return;
    setErr(null);
    setToggleNotice(null);
    setTogglingId(row.id);
    const nextActive = row.status !== "active";
    const res = await updateWebhookStatus(row.id, nextActive);
    setTogglingId(null);
    if (res.status === "success") {
      setToggleNotice(
        nextActive
          ? t.has("webhooks.resumedNotice")
            ? t("webhooks.resumedNotice", { url: row.url })
            : `Resumed webhook ${row.url}`
          : t.has("webhooks.pausedNotice")
            ? t("webhooks.pausedNotice", { url: row.url })
            : `Paused webhook ${row.url}`,
      );
      router.refresh();
    } else if (res.status === "error") {
      setErr(res.error === "NETWORK" ? t("webhooks.errors.network") : t("webhooks.errors.createFailed", { code: res.error }));
    }
  }

  const FIELD =
    "w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-sm text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          {canManage
            ? t("webhooks.intro")
            : t.has("webhooks.readOnlyIntro")
              ? t("webhooks.readOnlyIntro")
              : "Read-only view: webhook creation and toggles require Settings Manage permissions."}
        </p>
        {canManage && !adding ? <Button onClick={() => { setAdding(true); setErr(null); }}>{t("webhooks.add")}…</Button> : null}
      </div>

      {secret ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-800">
          {t("webhooks.secretNotice")} <code className="font-bold">{secret}</code>
        </div>
      ) : null}

      {toggleNotice ? (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
          {toggleNotice}
        </div>
      ) : null}

      {err && !adding ? (
        <div className="rounded-xl bg-internal-soft px-3 py-2 text-sm font-semibold text-internal">{err}</div>
      ) : null}

      {canManage && adding ? (
        <Card>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-bold text-slate-600">{t("webhooks.endpoint")}
              <input autoFocus value={url} onChange={(e) => setUrl(e.target.value)} placeholder={t("webhooks.endpointPlaceholder")} className={`mt-1 ${FIELD}`} />
            </label>
            <label className="block text-xs font-bold text-slate-600">{t("webhooks.events")}
              <input value={events} onChange={(e) => setEvents(e.target.value)} placeholder={t("webhooks.eventsPlaceholder")} className={`mt-1 ${FIELD}`} />
            </label>
          </div>
          {err ? <div className="mt-3 rounded-xl bg-internal-soft px-3 py-2 text-sm font-semibold text-internal">{err}</div> : null}
          <div className="mt-4 flex justify-end gap-2.5">
            <Button variant="ghost" onClick={() => { setAdding(false); setErr(null); }}>{t("common.cancel")}</Button>
            <Button onClick={create} disabled={busy}>{busy ? t("webhooks.creating") : t("webhooks.create")}</Button>
          </div>
        </Card>
      ) : null}

      {settingsReadState(false, webhooks.length) === "empty" ? (
        <p className="rounded-xl border border-plane-100 bg-white p-4 text-sm text-slate-600">{t("webhooks.empty")}</p>
      ) : <Card className="!p-0">
        <SimpleTable
          label={t("webhooks.tableLabel")}
          head={
            canManage
              ? [t("webhooks.url"), t("webhooks.events"), t("webhooks.status"), t("webhooks.lastDelivery"), t("common.actions")]
              : [t("webhooks.url"), t("webhooks.events"), t("webhooks.status"), t("webhooks.lastDelivery")]
          }
        >
          {webhooks.map((r) => (
            <tr key={r.id} className="border-t border-plane-100">
              <td className="px-5 py-3"><code className="text-xs">{r.url}</code></td>
              <td className="px-4 py-3"><code className="text-xs">{r.events}</code></td>
              <td className="px-4 py-3"><Badge tone={r.status === "active" ? "ok" : "neutral"}>{webhookStatusLabels[r.status]}</Badge></td>
              <td className="px-4 py-3 text-slate-500">{r.lastDelivery ?? "—"}</td>
              {canManage ? (
                <td className="px-4 py-3 text-end">
                  <Button
                    variant="ghost"
                    disabled={togglingId === r.id}
                    onClick={() => toggleStatus(r)}
                  >
                    {togglingId === r.id
                      ? t.has("webhooks.updating") ? t("webhooks.updating") : "Updating…"
                      : r.status === "active"
                        ? t.has("webhooks.pauseAction") ? t("webhooks.pauseAction") : "Pause"
                        : t.has("webhooks.resumeAction") ? t("webhooks.resumeAction") : "Resume"}
                  </Button>
                </td>
              ) : null}
            </tr>
          ))}
        </SimpleTable>
      </Card>}

      {deliveries.length > 0 ? (
        <Card className="!p-0">
          <div className="border-b border-plane-100 px-5 py-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
              {t.has("webhooks.deliveriesTitle") ? t("webhooks.deliveriesTitle") : "Recent deliveries"}
            </h3>
          </div>
          <SimpleTable
            label={t.has("webhooks.deliveriesTableLabel") ? t("webhooks.deliveriesTableLabel") : "Recent webhook deliveries"}
            head={[
              t.has("webhooks.deliveryEvent") ? t("webhooks.deliveryEvent") : "Event",
              t.has("webhooks.deliveryStatus") ? t("webhooks.deliveryStatus") : "HTTP status",
              t.has("webhooks.deliveryWebhook") ? t("webhooks.deliveryWebhook") : "Webhook",
              t.has("webhooks.deliveryTime") ? t("webhooks.deliveryTime") : "Delivered",
            ]}
          >
            {deliveries.map((d) => (
              <tr key={d.id} className="border-t border-plane-100">
                <td className="px-5 py-2.5"><code className="text-xs">{d.event}</code></td>
                <td className="px-4 py-2.5">
                  <Badge tone={d.responseStatus != null && d.responseStatus >= 200 && d.responseStatus < 300 ? "ok" : "danger"}>
                    {d.responseStatus ?? "—"}
                  </Badge>
                </td>
                <td className="px-4 py-2.5 text-slate-500"><code className="text-xs">{d.webhookId}</code></td>
                <td className="px-4 py-2.5 text-slate-500">{d.deliveredAt}</td>
              </tr>
            ))}
          </SimpleTable>
        </Card>
      ) : null}
    </div>
  );
}

function NotificationsTab({ prefs }: { prefs: NotificationPref[] }) {
  const t = useTranslations("settings");
  const notificationLabels: Record<string, string> = {
    security_alerts: t("notifications.categories.securityAlerts"),
    incident_updates: t("notifications.categories.incidentUpdates"),
    billing_events: t("notifications.categories.billingEvents"),
  };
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
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">{t("notifications.intro")}</p>
        <div className="flex items-center gap-2.5">
          {saved ? <span role="status" className="text-xs font-semibold text-emerald-600">{t("notifications.saved")}</span> : null}
        <Button onClick={save} disabled={busy || rows.length === 0}>{busy ? t("notifications.saving") : t("notifications.save")}</Button>
        </div>
      </div>
      {settingsReadState(false, rows.length) === "empty" ? (
        <p className="rounded-xl border border-plane-100 bg-white p-4 text-sm text-slate-600">{t("notifications.empty")}</p>
      ) : <Card className="!p-0">
        <SimpleTable label={t("notifications.tableLabel")} head={[t("notifications.notification"), t("notifications.email"), t("notifications.inApp")]}>
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-plane-100">
              <td className="px-5 py-3 font-semibold text-ink">{notificationLabels[r.key] ?? r.label}</td>
              <td className="px-4 py-3">
                <input type="checkbox" aria-label={t("notifications.channelLabel", { label: notificationLabels[r.key] ?? r.label, channel: t("notifications.email") })} checked={r.email} onChange={() => toggle(r.key, "email")} className="h-6 w-6 accent-action" />
              </td>
              <td className="px-4 py-3">
                <input type="checkbox" aria-label={t("notifications.channelLabel", { label: notificationLabels[r.key] ?? r.label, channel: t("notifications.inApp") })} checked={r.inApp} onChange={() => toggle(r.key, "inApp")} className="h-6 w-6 accent-action" />
              </td>
            </tr>
          ))}
        </SimpleTable>
      </Card>}
    </div>
  );
}

function SimpleTable({ head, label, children }: { head: string[]; label: string; children: React.ReactNode }) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className="overflow-x-auto rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-plane-100 bg-plane-50 text-xs text-slate-500">
            {head.map((h, i) => <th key={i} className={cn("px-4 py-[11px] font-extrabold text-start", i === 0 ? "ps-5" : "")}>{h}</th>)}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
