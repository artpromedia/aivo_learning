"use client";

import * as React from "react";
import { TabletSmartphone, Lock, ShieldCheck, RefreshCw, QrCode } from "lucide-react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import type { DeviceFleet, DeviceRowView, DevicePolicyView, DevicePolicyConfig, LockSessionView, DeviceEnrollmentView, DeviceEnrollmentMint } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { Button } from "@/components/primitives/Button";
import { Modal } from "@/components/primitives/Modal";
import { Tabs } from "@/components/primitives/Tabs";
import { useToast } from "@/components/primitives/Toast";

/**
 * Device fleet + international billing console (/admin/devices) — the admin
 * surface PORT-NOTES.md describes, closing the S6 gap. Everything shown is
 * backed by the real backend:
 *  - fleet KPIs / rows / OTA rings / bridges from GET /api/devices;
 *  - remote lock/locate/wipe via POST /api/devices/:id/action (wipe is
 *    confirm-gated; all remote actions are audited server-side);
 *  - the AIVO Pad policy editor over GET/PUT /api/devices/policies — the
 *    canonical PolicyConfig (kiosk + Lesson Lock + study windows +
 *    restrictions); saving bumps the version devices pull on next sync;
 *  - live Lesson Lock activity from GET /api/devices/lock-sessions with the
 *    audited admin override;
 *  - the country→gateway checkout (Stripe / Razorpay / M-Pesa).
 * Copy stays honest: kiosk on iPads goes through MDM Single App Mode; the
 * AIVO Pad enforces natively; nothing here claims more than the code does.
 */
export function DeviceBilling() {
  const t = useTranslations("admin.deviceBilling");
  const [tab, setTab] = React.useState("devices");

  return (
    <div>
      <div className="mb-5">
        <h1 className="flex items-center gap-3 font-heading text-[28px] font-bold text-ink">
          <TabletSmartphone className="size-7 text-primary" aria-hidden />
          {t("title")}
        </h1>
        <p className="max-w-3xl text-sm text-muted-faint">{t("subtitle")}</p>
      </div>
      <Tabs
        items={[
          { id: "devices", label: t("tab.devices") },
          { id: "billing", label: t("tab.billing") },
        ]}
        value={tab}
        onValueChange={setTab}
        aria-label={t("title")}
        className="mb-5"
      />
      {tab === "devices" ? <DevicesTab /> : <BillingTab />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Devices tab — fleet, remote actions, OTA, policy editor, Lesson Lock feed
// ---------------------------------------------------------------------------

const STATUS_TONE: Record<DeviceRowView["statusKind"], string> = {
  compliant: "bg-emerald-100 text-emerald-700",
  offline: "bg-slate-200 text-slate-600",
  drift: "bg-amber-100 text-amber-700",
  locked: "bg-violet-100 text-violet-700",
  wiped: "bg-rose-100 text-rose-700",
};

function DevicesTab() {
  const t = useTranslations("admin.deviceBilling");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const fleet = useResult<DeviceFleet>(() => api.getDeviceFleet(), []);
  const [selected, setSelected] = React.useState<DeviceRowView | null>(null);
  // Both destructive device actions confirm first: wipe (irreversible) and
  // enrollment revocation (kicks the device offline until re-enrolled).
  const [confirming, setConfirming] = React.useState<"wipe" | "revoke" | null>(null);
  const [busy, setBusy] = React.useState(false);

  const act = async (action: "lock" | "locate" | "wipe") => {
    if (!selected || busy) return;
    setBusy(true);
    try {
      const r = await api.deviceRemoteAction(selected.id, action);
      if (r.status === "success") {
        toast(t(`toast.${action}`), { tone: "success" });
        setConfirming(null);
        setSelected(null);
        fleet.reload();
      } else {
        toast(r.error?.message ?? tc("states.errorToast"), { tone: "error" });
      }
    } finally {
      setBusy(false);
    }
  };

  const revokeEnrollment = async () => {
    if (!selected || busy) return;
    setBusy(true);
    try {
      const r = await api.revokeDeviceEnrollment(selected.id);
      if (r.status === "success") {
        toast(t("toast.revoke"), { tone: "success" });
        setConfirming(null);
        setSelected(null);
        fleet.reload();
      } else {
        toast(r.error?.message ?? tc("states.errorToast"), { tone: "error" });
      }
    } finally {
      setBusy(false);
    }
  };

  const pushOta = async (ring: number) => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await api.pushDeviceOta(ring);
      if (r.status === "success" && r.data) {
        toast(t("ota.pushed", { count: r.data.dispatched }), { tone: "success" });
        fleet.reload();
      } else {
        toast(r.error?.message ?? t("ota.pushFailed"), { tone: "error" });
      }
    } finally {
      setBusy(false);
    }
  };

  if (fleet.status === "loading") return <Loading label={tc("states.loading")} />;
  if (fleet.status === "error" || !fleet.data) {
    return <ErrorState onRetry={fleet.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  }
  const data = fleet.data;
  const deviceName = new Map(data.devices.map((d) => [d.id, d.name]));

  return (
    <div className="grid gap-5">
      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {data.kpis.map((k) => (
          <div key={k.label} className="rounded-[18px] border border-default bg-card p-4 shadow-card">
            <div className="text-[12px] font-extrabold text-muted">{k.label}</div>
            <div className="mt-1 font-heading text-[26px] font-bold" style={{ color: k.color }}>{k.value}</div>
            <div className="text-[12px] text-muted-faint">{k.note}</div>
          </div>
        ))}
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[1.5fr_1fr]">
        {/* device table */}
        <div className="rounded-[18px] border border-default bg-card shadow-card">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-default text-[12px] font-extrabold text-muted">
                <th className="px-4 py-3">{t("devices.colDevice")}</th>
                <th className="px-4 py-3">{t("devices.colAssigned")}</th>
                <th className="px-4 py-3">{t("devices.colStatus")}</th>
                <th className="px-4 py-3">{t("devices.colAction")}</th>
              </tr>
            </thead>
            <tbody>
              {data.devices.map((d) => (
                <tr key={d.id} className={`border-b border-default/60 last:border-0 ${selected?.id === d.id ? "bg-primary/5" : ""}`}>
                  <td className="px-4 py-3">
                    <div className="font-bold text-ink">{d.name}</div>
                    <div className="text-[12px] text-muted-faint">{d.serial}</div>
                  </td>
                  <td className="px-4 py-3 text-muted-strong">{d.assignedTo}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-pill px-2.5 py-1 text-[11.5px] font-extrabold ${STATUS_TONE[d.statusKind]}`}>{d.status}</span>
                  </td>
                  <td className="px-4 py-3">
                    <Button variant="ghost" size="sm" onClick={() => setSelected(d)}>{t("devices.manage")}</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid gap-5">
          {/* remote actions */}
          <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
            <div className="font-heading text-base font-bold text-ink">{t("remote.title")}</div>
            <p className="mt-1 text-[13px] text-muted">
              {selected ? t("remote.selected", { name: selected.name }) : t("remote.selectFirst")}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" disabled={!selected || busy} onClick={() => act("lock")}>{t("remote.lock")}</Button>
              <Button variant="secondary" size="sm" disabled={!selected || busy} onClick={() => act("locate")}>{t("remote.locate")}</Button>
              <Button variant="ghost" size="sm" disabled={!selected || busy} onClick={() => setConfirming("revoke")}>{t("remote.revoke")}</Button>
              <Button variant="danger" size="sm" disabled={!selected || busy} onClick={() => setConfirming("wipe")}>{t("remote.wipe")}</Button>
            </div>
          </div>

          <EnrollmentCard />

          {/* OTA rings */}
          <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
            <div className="font-heading text-base font-bold text-ink">{t("ota.title")}</div>
            <div className="mt-3 grid gap-3">
              {data.rings.map((r, i) => (
                <div key={r.name}>
                  <div className="flex items-center justify-between text-[12.5px] font-bold text-muted-strong">
                    <span>{r.name}</span>
                    <span>{r.pct}%</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface">
                    <div className="h-full rounded-full" style={{ width: `${r.pct}%`, background: r.tint }} />
                  </div>
                  {r.kind !== "done" ? (
                    <Button variant="ghost" size="sm" className="mt-1.5" disabled={busy} onClick={() => pushOta(i)}>
                      <RefreshCw className="size-3.5" aria-hidden /> {t("ota.push", { ring: i })}
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
            <p className="mt-3 text-[12px] text-muted-faint">{t("ota.rollbackNote")}</p>
          </div>

          {/* MDM bridges */}
          <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
            <div className="font-heading text-base font-bold text-ink">{t("bridges.title")}</div>
            <ul className="mt-3 grid gap-2">
              {data.bridges.map((b) => (
                <li key={b.name} className="flex items-center justify-between text-sm">
                  <span className="font-bold text-muted-strong">{b.name}</span>
                  <span className={`rounded-pill px-2.5 py-1 text-[11.5px] font-extrabold ${b.synced ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>{b.status}</span>
                </li>
              ))}
            </ul>
            {data.driftCount > 0 ? (
              <p className="mt-3 flex items-center gap-1.5 text-[12.5px] font-bold text-amber-700">
                <ShieldCheck className="size-4" aria-hidden /> {t("bridges.drift", { count: data.driftCount })}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <PolicyEditor />
      <LockActivity deviceName={deviceName} />

      {/* wipe / revoke-enrollment confirms */}
      <Modal
        open={confirming !== null}
        onClose={() => setConfirming(null)}
        title={confirming === "revoke" ? t("remote.revokeConfirm") : t("remote.wipeConfirm")}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setConfirming(null)}>{t("remote.cancel")}</Button>
            {confirming === "revoke" ? (
              <Button variant="primary" size="sm" disabled={busy} onClick={revokeEnrollment}>{t("remote.revokeYes")}</Button>
            ) : (
              <Button variant="danger" size="sm" disabled={busy} onClick={() => act("wipe")}>{t("remote.wipeYes")}</Button>
            )}
          </div>
        }
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Device enrollment — mint one-time codes + the provisioning QR payload
// ---------------------------------------------------------------------------

const ENROLL_STATUS_TONE: Record<DeviceEnrollmentView["status"], string> = {
  pending: "bg-sky-100 text-sky-700",
  redeemed: "bg-emerald-100 text-emerald-700",
  revoked: "bg-slate-200 text-slate-600",
  expired: "bg-amber-100 text-amber-700",
};

function EnrollmentCard() {
  const t = useTranslations("admin.deviceBilling.enroll");
  const { toast } = useToast();
  const res = useResult<DeviceEnrollmentView[]>(() => api.listDeviceEnrollments(), []);
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [pool, setPool] = React.useState("");
  const [ttl, setTtl] = React.useState(60);
  const [minted, setMinted] = React.useState<DeviceEnrollmentMint | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  const rows = res.status === "success" && res.data ? res.data : [];
  const fmt = (iso: string) => new Date(iso).toLocaleString();

  const close = () => {
    // Closing throws the one-time code away — it is intentionally
    // unrecoverable (only the hash exists server-side).
    setOpen(false);
    setMinted(null);
    setName("");
    setPool("");
    setCopied(false);
    res.reload();
  };

  const create = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await api.createDeviceEnrollment({ name: name || undefined, pool: pool || undefined, ttlMinutes: ttl });
      if (r.status === "success" && r.data) setMinted(r.data);
      else toast(r.error?.message ?? t("createFailed"), { tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (id: string) => {
    const r = await api.cancelDeviceEnrollment(id);
    if (r.status === "success") {
      toast(t("cancelled"), { tone: "success" });
      res.reload();
    } else {
      toast(r.error?.message ?? t("cancelFailed"), { tone: "error" });
    }
  };

  const copyPayload = async () => {
    if (!minted) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(minted.provisioning.payload, null, 2));
      setCopied(true);
    } catch {
      /* clipboard denied — the payload is still visible to select manually */
    }
  };

  return (
    <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
      <div className="font-heading text-base font-bold text-ink">{t("title")}</div>
      <p className="mt-1 text-[13px] text-muted">{t("sub")}</p>
      <Button variant="secondary" size="sm" className="mt-3" onClick={() => setOpen(true)}>
        <QrCode className="size-4" aria-hidden /> {t("button")}
      </Button>

      {rows.length > 0 ? (
        <ul className="mt-4 grid gap-2">
          {rows.slice(0, 5).map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-2 text-[12.5px]">
              <span className="min-w-0 truncate font-bold text-muted-strong">
                {e.name}
                {e.pool ? <span className="text-muted-faint"> · {e.pool}</span> : null}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                <span className={`rounded-pill px-2 py-0.5 text-[10.5px] font-extrabold ${ENROLL_STATUS_TONE[e.status]}`}>{t(`status.${e.status}`)}</span>
                {e.status === "pending" ? (
                  <button type="button" onClick={() => cancel(e.id)} className="text-[11.5px] font-extrabold text-muted underline-offset-2 hover:underline">
                    {t("cancel")}
                  </button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      ) : res.status === "success" ? (
        <p className="mt-3 text-[12px] text-muted-faint">{t("pendingEmpty")}</p>
      ) : null}

      <Modal open={open} onClose={close} title={t(minted ? "codeTitle" : "button")} size="lg">
        {minted ? (
          <div>
            <div className="rounded-[14px] border border-primary/25 bg-primary/5 p-5 text-center">
              <div className="font-heading text-[30px] font-bold tracking-[0.12em] text-primary-dark">{minted.code}</div>
              <p className="mt-1 text-[12.5px] text-muted">{t("codeNote", { expires: fmt(minted.enrollment.expiresAt) })}</p>
            </div>
            <div className="mt-4">
              <div className="flex items-center justify-between">
                <div className="text-[13px] font-extrabold text-ink">{t("qrTitle")}</div>
                <Button variant="ghost" size="sm" onClick={copyPayload}>{copied ? t("copied") : t("copy")}</Button>
              </div>
              <pre className="mt-2 max-h-56 overflow-auto rounded-[12px] border border-default bg-surface p-3 text-[11px] leading-relaxed text-muted-strong">
                {JSON.stringify(minted.provisioning.payload, null, 2)}
              </pre>
              <p className="mt-2 text-[12px] text-muted-faint">{t("qrNote")}</p>
              {!minted.provisioning.complete ? (
                <p className="mt-2 text-[12px] font-bold text-amber-700">{t("qrIncomplete")}</p>
              ) : null}
            </div>
            <div className="mt-4 flex justify-end">
              <Button variant="primary" size="sm" onClick={close}>{t("done")}</Button>
            </div>
          </div>
        ) : (
          <div className="grid gap-3">
            <label className="text-[12px] font-extrabold text-muted">
              {t("nameLabel")}
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("namePlaceholder")} className={inputCls} maxLength={80} />
            </label>
            <label className="text-[12px] font-extrabold text-muted">
              {t("poolLabel")}
              <input value={pool} onChange={(e) => setPool(e.target.value)} placeholder={t("poolPlaceholder")} className={inputCls} maxLength={64} />
            </label>
            <label className="text-[12px] font-extrabold text-muted">
              {t("ttlLabel")}
              <select value={ttl} onChange={(e) => setTtl(Number(e.target.value))} className={`${inputCls} max-w-[200px]`}>
                <option value={60}>{t("ttl60")}</option>
                <option value={240}>{t("ttl240")}</option>
                <option value={1440}>{t("ttl1440")}</option>
              </select>
            </label>
            <div className="mt-1 flex justify-end">
              <Button variant="primary" size="sm" disabled={busy} onClick={create}>{t("create")}</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Policy editor — the canonical PolicyConfig (kiosk + Lesson Lock + windows)
// ---------------------------------------------------------------------------

const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start gap-2.5 text-[13px] font-bold text-muted-strong">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-4 accent-primary" />
      <span>
        {label}
        {hint ? <span className="block text-[12px] font-semibold text-muted-faint">{hint}</span> : null}
      </span>
    </label>
  );
}

const inputCls =
  "mt-1 block w-full rounded-[11px] border border-default bg-surface px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

function PolicyEditor() {
  const t = useTranslations("admin.deviceBilling.policy");
  const { toast } = useToast();
  const res = useResult<DevicePolicyView[]>(() => api.getDevicePolicies(), []);
  const [scope, setScope] = React.useState("fleet");
  const [config, setConfig] = React.useState<DevicePolicyConfig | null>(null);
  const [saving, setSaving] = React.useState(false);

  const policies = res.status === "success" && res.data ? res.data : [];
  const current = policies.find((p) => p.scope === scope) ?? null;

  // Seed the editable copy whenever the selected scope's policy arrives.
  React.useEffect(() => {
    if (current) setConfig(structuredClone(current.config));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, current?.version]);

  if (res.status === "loading") return null;
  if (!current || !config) return null;

  const set = (patch: Partial<DevicePolicyConfig>) => setConfig({ ...config, ...patch });
  const windowsValid = config.studyWindows.every((w) => w.days.length > 0 && HHMM.test(w.start) && HHMM.test(w.end) && w.timezone.trim().length > 0);

  const save = async () => {
    if (saving || !windowsValid) return;
    setSaving(true);
    try {
      const cleaned: DevicePolicyConfig = {
        ...config,
        kiosk: {
          ...config.kiosk,
          allowedApps: config.kiosk.allowedApps.map((a) => a.trim()).filter(Boolean),
          exitPasscode: config.kiosk.exitPasscode?.trim() ? config.kiosk.exitPasscode.trim() : null,
        },
      };
      const r = await api.updateDevicePolicy(scope, cleaned);
      if (r.status === "success" && r.data) {
        toast(t("saved", { version: r.data.version }), { tone: "success" });
        res.reload();
      } else {
        toast(r.error?.message ?? t("saveFailed"), { tone: "error" });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 font-heading text-base font-bold text-ink">
            <Lock className="size-4 text-primary" aria-hidden /> {t("title")}
          </div>
          <p className="mt-1 max-w-2xl text-[13px] text-muted">{t("sub")}</p>
        </div>
        <div className="flex items-center gap-3">
          {policies.length > 1 ? (
            <label className="text-[12px] font-extrabold text-muted">
              {t("scope")}
              <select value={scope} onChange={(e) => setScope(e.target.value)} className={inputCls}>
                {policies.map((p) => (
                  <option key={p.scope} value={p.scope}>{p.scope === "fleet" ? t("scopeFleet") : p.scope}</option>
                ))}
              </select>
            </label>
          ) : null}
          <span className="rounded-pill bg-primary/10 px-3 py-1 text-[11.5px] font-extrabold text-primary-dark">
            {t("version", { version: current.version, scope: current.scope === "fleet" ? t("scopeFleet") : current.scope })}
          </span>
        </div>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-2">
        {/* Lesson Lock — the flagship, first */}
        <fieldset className="grid content-start gap-3">
          <legend className="mb-1 text-[12px] font-extrabold uppercase tracking-wide text-muted">{t("lessonLockTitle")}</legend>
          <Toggle label={t("lessonLockEnabled")} hint={t("lessonLockEnabledHint")} checked={config.lessonLock.enabled}
            onChange={(v) => set({ lessonLock: { ...config.lessonLock, enabled: v } })} />
          <Toggle label={t("lockOnSessionStart")} checked={config.lessonLock.lockOnSessionStart}
            onChange={(v) => set({ lessonLock: { ...config.lessonLock, lockOnSessionStart: v } })} />
          <label className="text-[12px] font-extrabold text-muted">
            {t("unlockOn")}
            <select
              value={config.lessonLock.unlockOn}
              onChange={(e) => set({ lessonLock: { ...config.lessonLock, unlockOn: e.target.value as "lesson_complete" | "session_end" } })}
              className={`${inputCls} max-w-[280px]`}
            >
              <option value="lesson_complete">{t("unlockOnLessonComplete")}</option>
              <option value="session_end">{t("unlockOnSessionEnd")}</option>
            </select>
          </label>
          <Toggle label={t("allowTeacherOverride")} checked={config.lessonLock.allowTeacherOverride}
            onChange={(v) => set({ lessonLock: { ...config.lessonLock, allowTeacherOverride: v } })} />
          <label className="text-[12px] font-extrabold text-muted">
            {t("maxSessionMinutes")}
            <input
              type="number" min={1} max={480}
              value={config.lessonLock.maxSessionMinutes ?? ""}
              onChange={(e) => set({ lessonLock: { ...config.lessonLock, maxSessionMinutes: e.target.value ? Number(e.target.value) : null } })}
              className={`${inputCls} max-w-[140px]`}
            />
            <span className="mt-0.5 block text-[12px] font-semibold text-muted-faint">{t("maxSessionMinutesHint")}</span>
          </label>
        </fieldset>

        {/* Kiosk */}
        <fieldset className="grid content-start gap-3">
          <legend className="mb-1 text-[12px] font-extrabold uppercase tracking-wide text-muted">{t("kioskTitle")}</legend>
          <Toggle label={t("kioskEnabled")} hint={t("kioskEnabledHint")} checked={config.kiosk.enabled}
            onChange={(v) => set({ kiosk: { ...config.kiosk, enabled: v } })} />
          <label className="text-[12px] font-extrabold text-muted">
            {t("kioskMode")}
            <select
              value={config.kiosk.mode}
              onChange={(e) => set({ kiosk: { ...config.kiosk, mode: e.target.value as "single_app" | "multi_app" } })}
              className={`${inputCls} max-w-[280px]`}
            >
              <option value="single_app">{t("kioskModeSingle")}</option>
              <option value="multi_app">{t("kioskModeMulti")}</option>
            </select>
          </label>
          <label className="text-[12px] font-extrabold text-muted">
            {t("allowedApps")}
            <input
              value={config.kiosk.allowedApps.join(", ")}
              onChange={(e) => set({ kiosk: { ...config.kiosk, allowedApps: e.target.value.split(",").map((s) => s.trim()) } })}
              className={inputCls}
            />
            <span className="mt-0.5 block text-[12px] font-semibold text-muted-faint">{t("allowedAppsHint")}</span>
          </label>
          <Toggle label={t("lockHome")} checked={config.kiosk.lockHome} onChange={(v) => set({ kiosk: { ...config.kiosk, lockHome: v } })} />
          <Toggle label={t("blockStatusBar")} checked={config.kiosk.blockStatusBar} onChange={(v) => set({ kiosk: { ...config.kiosk, blockStatusBar: v } })} />
          <Toggle label={t("autoLaunch")} checked={config.kiosk.autoLaunch} onChange={(v) => set({ kiosk: { ...config.kiosk, autoLaunch: v } })} />
          <label className="text-[12px] font-extrabold text-muted">
            {t("exitPasscode")}
            <input
              value={config.kiosk.exitPasscode ?? ""}
              onChange={(e) => set({ kiosk: { ...config.kiosk, exitPasscode: e.target.value || null } })}
              className={`${inputCls} max-w-[200px]`}
              minLength={4} maxLength={32}
            />
            <span className="mt-0.5 block text-[12px] font-semibold text-muted-faint">{t("exitPasscodeHint")}</span>
          </label>
        </fieldset>

        {/* Study windows */}
        <fieldset className="grid content-start gap-3">
          <legend className="mb-1 text-[12px] font-extrabold uppercase tracking-wide text-muted">{t("studyWindowsTitle")}</legend>
          <p className="text-[12px] font-semibold text-muted-faint">{t("studyWindowsHint")}</p>
          {config.studyWindows.map((w, i) => (
            <div key={i} className="rounded-[12px] border border-default bg-surface/60 p-3">
              <div className="flex flex-wrap gap-1.5">
                {DAY_KEYS.map((day) => {
                  const on = w.days.includes(day);
                  return (
                    <button
                      key={day} type="button" aria-pressed={on}
                      onClick={() => {
                        const days = on ? w.days.filter((x) => x !== day) : [...w.days, day];
                        const windows = config.studyWindows.map((x, j) => (j === i ? { ...x, days } : x));
                        set({ studyWindows: windows });
                      }}
                      className={`rounded-pill px-2.5 py-1 text-[11.5px] font-extrabold ${on ? "bg-primary text-white" : "bg-card text-muted border border-default"}`}
                    >
                      {t(`days.${day}`)}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 flex flex-wrap items-end gap-3">
                {(["start", "end"] as const).map((field) => (
                  <label key={field} className="text-[12px] font-extrabold text-muted">
                    {t(field === "start" ? "windowStart" : "windowEnd")}
                    <input
                      type="time" value={w[field]}
                      onChange={(e) => set({ studyWindows: config.studyWindows.map((x, j) => (j === i ? { ...x, [field]: e.target.value } : x)) })}
                      className={`${inputCls} max-w-[130px]`}
                    />
                  </label>
                ))}
                <label className="text-[12px] font-extrabold text-muted">
                  {t("windowTimezone")}
                  <input
                    value={w.timezone}
                    onChange={(e) => set({ studyWindows: config.studyWindows.map((x, j) => (j === i ? { ...x, timezone: e.target.value } : x)) })}
                    className={`${inputCls} max-w-[210px]`}
                  />
                </label>
                <Button variant="ghost" size="sm" onClick={() => set({ studyWindows: config.studyWindows.filter((_, j) => j !== i) })}>
                  {t("removeWindow")}
                </Button>
              </div>
            </div>
          ))}
          <Button
            variant="secondary" size="sm" className="justify-self-start"
            onClick={() => set({ studyWindows: [...config.studyWindows, { days: ["mon", "tue", "wed", "thu", "fri"], start: "08:00", end: "18:00", timezone: "America/New_York" }] })}
          >
            {t("addWindow")}
          </Button>
          {!windowsValid ? <p className="text-[12px] font-bold text-error">{t("invalidWindow")}</p> : null}
        </fieldset>

        {/* Restrictions */}
        <fieldset className="grid content-start gap-3">
          <legend className="mb-1 text-[12px] font-extrabold uppercase tracking-wide text-muted">{t("restrictionsTitle")}</legend>
          <p className="text-[12px] font-semibold text-muted-faint">{t("restrictionsHint")}</p>
          <Toggle label={t("restrictCamera")} checked={config.restrictions.camera}
            onChange={(v) => set({ restrictions: { ...config.restrictions, camera: v } })} />
          <Toggle label={t("restrictBluetooth")} checked={config.restrictions.bluetooth}
            onChange={(v) => set({ restrictions: { ...config.restrictions, bluetooth: v } })} />
          <Toggle label={t("restrictUnknownApps")} checked={config.restrictions.installUnknownApps}
            onChange={(v) => set({ restrictions: { ...config.restrictions, installUnknownApps: v } })} />
        </fieldset>
      </div>

      <div className="mt-5 flex justify-end">
        <Button variant="primary" size="sm" disabled={saving || !windowsValid} onClick={save}>{t("save")}</Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Lesson Lock activity feed
// ---------------------------------------------------------------------------

const LOCK_TONE: Record<LockSessionView["state"], string> = {
  locked: "bg-violet-100 text-violet-700",
  completed: "bg-emerald-100 text-emerald-700",
  overridden: "bg-amber-100 text-amber-700",
  expired: "bg-slate-200 text-slate-600",
};

function LockActivity({ deviceName }: { deviceName: Map<string, string> }) {
  const t = useTranslations("admin.deviceBilling.lock");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const res = useResult<LockSessionView[]>(() => api.getLockSessions(), []);
  const [confirming, setConfirming] = React.useState<LockSessionView | null>(null);
  const [busy, setBusy] = React.useState(false);

  const override = async () => {
    if (!confirming || busy) return;
    setBusy(true);
    try {
      const r = await api.overrideLockSession(confirming.id, confirming.deviceId);
      if (r.status === "success") {
        toast(t("overridden"), { tone: "success" });
        setConfirming(null);
        res.reload();
      } else {
        toast(r.error?.message ?? t("overrideFailed"), { tone: "error" });
      }
    } finally {
      setBusy(false);
    }
  };

  const rows = res.status === "success" && res.data ? res.data : [];

  return (
    <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
      <div className="flex items-center gap-2 font-heading text-base font-bold text-ink">
        <Lock className="size-4 text-primary" aria-hidden /> {t("title")}
      </div>
      <p className="mt-1 text-[13px] text-muted">{t("sub")}</p>

      {res.status === "loading" && <Loading label={tc("states.loading")} />}
      {res.status === "error" && (
        <ErrorState onRetry={res.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
      )}
      {res.status === "success" && rows.length === 0 ? (
        <EmptyState variant="compact" icon={<Lock className="size-5" aria-hidden />} title={t("empty")} />
      ) : null}
      {rows.length > 0 ? (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-default text-[12px] font-extrabold text-muted">
                <th className="px-3 py-2">{t("colLearner")}</th>
                <th className="px-3 py-2">{t("colLesson")}</th>
                <th className="px-3 py-2">{t("colDevice")}</th>
                <th className="px-3 py-2">{t("colState")}</th>
                <th className="px-3 py-2">{t("colStarted")}</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className="border-b border-default/60 last:border-0">
                  <td className="px-3 py-2.5 font-bold text-ink">{s.learnerId}</td>
                  <td className="px-3 py-2.5 text-muted-strong">{s.lessonRef}</td>
                  <td className="px-3 py-2.5 text-muted-strong">{deviceName.get(s.deviceId) ?? s.deviceId}</td>
                  <td className="px-3 py-2.5">
                    <span className={`rounded-pill px-2.5 py-1 text-[11.5px] font-extrabold ${LOCK_TONE[s.state]}`}>{t(`state.${s.state}`)}</span>
                  </td>
                  <td className="px-3 py-2.5 text-muted-faint">{new Date(s.startedAt).toLocaleString()}</td>
                  <td className="px-3 py-2.5">
                    {s.state === "locked" ? (
                      <Button variant="ghost" size="sm" onClick={() => setConfirming(s)}>{t("override")}</Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <Modal
        open={confirming !== null}
        onClose={() => setConfirming(null)}
        title={t("overrideConfirm")}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setConfirming(null)}>{tc("actions.cancel")}</Button>
            <Button variant="primary" size="sm" disabled={busy} onClick={override}>{t("overrideYes")}</Button>
          </div>
        }
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Billing tab — country → gateway checkout factory
// ---------------------------------------------------------------------------

function BillingTab() {
  const t = useTranslations("admin.deviceBilling");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [country, setCountry] = React.useState("us");
  const res = useResult(() => api.getCheckout(country), [country]);
  const [busy, setBusy] = React.useState(false);

  const pay = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await api.createCheckout(country);
      if (r.status === "success" && r.data) {
        toast(t("toast.checkout", { gateway: r.data.gateway }), { tone: "success" });
      } else {
        toast(r.error?.message ?? tc("states.errorToast"), { tone: "error" });
      }
    } finally {
      setBusy(false);
    }
  };

  if (res.status === "loading") return <Loading label={tc("states.loading")} />;
  if (res.status === "error" || !res.data) {
    return <ErrorState onRetry={res.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  }
  const opt = res.data;

  return (
    <div className="max-w-xl rounded-[18px] border border-default bg-card p-5 shadow-card">
      <div className="font-heading text-base font-bold text-ink">{t("billing.title")}</div>
      <p className="mt-1 text-[13px] text-muted">{t("billing.sub")}</p>
      <label className="mt-4 block text-[12px] font-extrabold text-muted">
        {t("billing.country")}
        <select value={country} onChange={(e) => setCountry(e.target.value)} className={`${inputCls} max-w-[280px]`}>
          {opt.countries.map((c) => (
            <option key={c.code} value={c.code}>{c.flag} {c.name}</option>
          ))}
        </select>
      </label>
      <div className="mt-4 flex items-center justify-between rounded-[14px] border border-default bg-surface/60 p-4">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-[10px] font-heading text-[11px] font-bold text-white" style={{ background: opt.gateway.bg }}>
            {opt.gateway.mark}
          </span>
          <div>
            <div className="text-sm font-bold text-ink">{opt.gateway.name}</div>
            <div className="text-[12px] text-muted-faint">{opt.gateway.detail}</div>
          </div>
        </div>
        <div className="text-right">
          <div className="font-heading text-lg font-bold text-ink">{opt.price}</div>
          <div className="text-[11.5px] text-muted-faint">{opt.trust}</div>
        </div>
      </div>
      <div className="mt-4 flex justify-end">
        <Button variant="primary" size="sm" disabled={busy} onClick={pay}>{opt.payLabel}</Button>
      </div>
    </div>
  );
}
