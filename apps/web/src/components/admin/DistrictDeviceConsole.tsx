"use client";

import * as React from "react";
import { TabletSmartphone, Lock, ShieldCheck, RefreshCw, QrCode, AlertTriangle, Eye } from "lucide-react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { capabilityTruthTier, isFocusCapability } from "@aivo/focus-contract";
import * as api from "@/lib/api";
import type { LockSessionView, DeviceEnrollmentView, DeviceEnrollmentMint } from "@/lib/contracts/types";
import * as focusApi from "@/lib/api/focusAdmin";
import type {
  DeviceFleetView,
  FleetDeviceView,
  DevicePolicyConfigWithFocus,
  DevicePolicyViewWithFocus,
  FocusPolicyBlock,
} from "@/lib/api/focusAdmin";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { Button } from "@/components/primitives/Button";
import { Modal } from "@/components/primitives/Modal";
import { useToast } from "@/components/primitives/Toast";

/**
 * DISTRICT device fleet console (/admin/district/devices) — tenant-scoped
 * fleet operations for the org-admin roles holding device:manage. Phase 19
 * truthfulness pass: every rendered value traces to a persisted row served by
 * GET /api/devices (see services/devices/service.ts getFleet) —
 *  - fleet counts / OTA ring percentages / bridge evidence are computed from
 *    devices, device_commands and the PERSISTED mdm_provider distribution
 *    (an unconfigured provider says so; nothing is ever labeled "Synced"
 *    without a command row behind it);
 *  - Focus columns: real learner link, capability verdict from the protection
 *    test, live focus_sessions row, policy identity + applied-drift flag,
 *    command + release lifecycles in their FULL state vocabulary;
 *  - ALL labels are client-side i18n (admin.deviceBilling.* keys) — the
 *    server ships enum keys and ISO timestamps only.
 *
 * DELIBERATELY ABSENT: the cross-tenant fleet console — that is a PLATFORM
 * surface (admin-separation contract) served by /platform/focus-ops in
 * apps/platform-admin over the admin-svc focus-ops namespace.
 */
export function DistrictDeviceConsole() {
  const t = useTranslations("admin.deviceBilling");

  return (
    <div>
      <div className="mb-5">
        <h1 className="flex items-center gap-3 font-heading text-[28px] font-bold text-ink">
          <TabletSmartphone className="size-7 text-primary" aria-hidden />
          {t("title")}
        </h1>
        <p className="max-w-3xl text-sm text-muted-faint">{t("subtitle")}</p>
      </div>
      <DevicesTab />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shared presentation helpers (client-side; the server never builds strings)
// ---------------------------------------------------------------------------

const STATUS_TONE: Record<string, string> = {
  compliant: "bg-emerald-100 text-emerald-700",
  offline: "bg-slate-200 text-slate-600",
  drift: "bg-amber-100 text-amber-700",
  locked: "bg-violet-100 text-violet-700",
  wiped: "bg-rose-100 text-rose-700",
};

const CAP_STATUS_TONE: Record<string, string> = {
  verified: "bg-emerald-100 text-emerald-700",
  testing: "bg-sky-100 text-sky-700",
  setup_incomplete: "bg-slate-200 text-slate-600",
  permission_required: "bg-amber-100 text-amber-700",
  needs_attention: "bg-amber-100 text-amber-700",
  unsupported: "bg-slate-200 text-slate-600",
};

/** Command / release lifecycle tones — the full vocabulary, never collapsed. */
const COMMAND_TONE: Record<string, string> = {
  queued: "bg-slate-200 text-slate-600",
  dispatching: "bg-sky-100 text-sky-700",
  provider_accepted: "bg-sky-100 text-sky-700",
  delivered: "bg-sky-100 text-sky-700",
  device_acknowledged: "bg-violet-100 text-violet-700",
  executing: "bg-violet-100 text-violet-700",
  platform_release_verified: "bg-emerald-100 text-emerald-700",
  completed: "bg-emerald-100 text-emerald-700",
  retrying: "bg-amber-100 text-amber-700",
  timed_out: "bg-rose-100 text-rose-700",
  failed: "bg-rose-100 text-rose-700",
  cancelled: "bg-slate-200 text-slate-600",
  requested: "bg-slate-200 text-slate-600",
};

const hoursSince = (isoDate: string) => Math.max(0, Math.floor((Date.now() - new Date(isoDate).getTime()) / 3_600_000));
const fmt = (isoDate: string | null) => (isoDate ? new Date(isoDate).toLocaleString() : null);

function Pill({ tone, children, title }: { tone: string; children: React.ReactNode; title?: string }) {
  return (
    <span title={title} className={`inline-flex items-center gap-1 whitespace-nowrap rounded-pill px-2 py-0.5 text-[11px] font-extrabold ${tone}`}>
      {children}
    </span>
  );
}

/** Capability cell: honest label (verified → capability, else status) + tier dots. */
function CapabilityBadge({ capability, status, reason }: { capability: string; status: string; reason: string | null }) {
  const tf = useTranslations("admin.deviceBilling.focus");
  const verified = status === "verified" && isFocusCapability(capability);
  const tier = verified && isFocusCapability(capability) ? capabilityTruthTier(capability) : null;
  const filled = tier === null ? 0 : 6 - tier; // tier 1 (strongest) → 5 dots … tier 5 → 1 dot
  const label = verified ? tf(`capability.${capability}`) : tf(`capabilityStatus.${status}`);
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-pill px-2 py-0.5 text-[11px] font-extrabold ${CAP_STATUS_TONE[status] ?? CAP_STATUS_TONE.needs_attention}`}>
      {label}
      {verified && tier !== null ? (
        <span aria-hidden className="tracking-[0.08em]">{"●".repeat(filled)}{"○".repeat(5 - filled)}</span>
      ) : null}
      {status === "needs_attention" && reason ? <span className="font-bold">· {tf(`attentionReason.${reason}`)}</span> : null}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Devices tab — fleet, remote actions, OTA, policy editor, Lesson Lock feed
// ---------------------------------------------------------------------------

function DevicesTab() {
  const t = useTranslations("admin.deviceBilling");
  const errorText = useErrorText();
  const tf = useTranslations("admin.deviceBilling.focus");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const fleet = useResult<DeviceFleetView>(() => focusApi.getFocusFleet(), []);
  const [selected, setSelected] = React.useState<FleetDeviceView | null>(null);
  const [drawer, setDrawer] = React.useState<FleetDeviceView | null>(null);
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
        toast(errorText(r.error, tc("states.errorToast")), { tone: "error" });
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
        toast(errorText(r.error, tc("states.errorToast")), { tone: "error" });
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
        toast(errorText(r.error, t("ota.pushFailed")), { tone: "error" });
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
  const c = data.counts;

  // KPI tiles — labels are i18n; values are the persisted counts. No note is
  // rendered for values the backend cannot honestly compute (empty fleet).
  const kpis = [
    { label: tf("kpi.enrolled"), value: String(c.enrolled), note: c.checkedInPct !== null ? tf("kpi.checkedIn", { pct: c.checkedInPct }) : null, color: "var(--brand-600)" },
    { label: tf("kpi.verified"), value: String(c.verifiedProtection), note: tf("kpi.verifiedNote"), color: "#10B981" },
    { label: tf("kpi.sessions"), value: String(c.activeFocusSessions), note: tf("kpi.sessionsNote"), color: "#0EA5E9" },
    { label: tf("kpi.attention"), value: String(c.needsAttention), note: tf("kpi.attentionNote"), color: "#D97706" },
  ];

  return (
    <div className="grid gap-5">
      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-[18px] border border-default bg-card p-4 shadow-card">
            <div className="text-[12px] font-extrabold text-muted">{k.label}</div>
            <div className="mt-1 font-heading text-[26px] font-bold" style={{ color: k.color }}>{k.value}</div>
            {k.note ? <div className="text-[12px] text-muted-faint">{k.note}</div> : null}
          </div>
        ))}
      </div>

      {/* device table — full Focus column set; technical ids live in the drawer */}
      <div className="overflow-x-auto rounded-[18px] border border-default bg-card shadow-card">
        <table className="w-full min-w-[1180px] text-left text-sm">
          <thead>
            <tr className="border-b border-default text-[11.5px] font-extrabold text-muted">
              <th className="px-3 py-3">{tf("col.device")}</th>
              <th className="px-3 py-3">{tf("col.learner")}</th>
              <th className="px-3 py-3">{tf("col.platform")}</th>
              <th className="px-3 py-3">{tf("col.capability")}</th>
              <th className="px-3 py-3">{tf("col.entitlement")}</th>
              <th className="px-3 py-3">{tf("col.session")}</th>
              <th className="px-3 py-3">{tf("col.policy")}</th>
              <th className="px-3 py-3">{tf("col.verifiedProtection")}</th>
              <th className="px-3 py-3">{tf("col.versions")}</th>
              <th className="px-3 py-3">{tf("col.mdm")}</th>
              <th className="px-3 py-3">{tf("col.command")}</th>
              <th className="px-3 py-3">{tf("col.ota")}</th>
              <th className="px-3 py-3">{tf("col.state")}</th>
              <th className="px-3 py-3">{t("devices.colAction")}</th>
            </tr>
          </thead>
          <tbody>
            {data.devices.map((d) => {
              const lastCommand = d.commands[0] ?? null;
              return (
                <tr key={d.id} className={`border-b border-default/60 align-top last:border-0 ${selected?.id === d.id ? "bg-primary/5" : ""}`}>
                  <td className="px-3 py-2.5">
                    <div className="font-bold text-ink">{d.name}</div>
                    <div className="text-[11.5px] text-muted-faint">{d.serial}</div>
                  </td>
                  <td className="px-3 py-2.5 text-muted-strong">
                    {d.learnerId ? (
                      <span className="font-mono text-[12px]" title={tf("linkedLearner")}>{d.learnerId}</span>
                    ) : d.assignedToLegacy && d.assignedToLegacy !== "Unassigned" ? (
                      <span title={tf("legacyAssigned")}>{d.assignedToLegacy}</span>
                    ) : (
                      <span className="text-muted-faint">{tf("unassigned")}</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-[12px] text-muted-strong">
                    <div>{tf(`platform.${d.platform}`)}</div>
                    <div className="text-muted-faint">{tf(`managementMode.${d.managementMode}`)}</div>
                  </td>
                  <td className="px-3 py-2.5">
                    <CapabilityBadge capability={d.capability} status={d.capabilityStatus} reason={d.needsAttentionReason} />
                  </td>
                  <td className="px-3 py-2.5 text-[12px] text-muted-strong">{tf(`entitlement.${d.entitlementSource}`)}</td>
                  <td className="px-3 py-2.5 text-[12px]">
                    {d.session ? (
                      <div>
                        <Pill tone="bg-violet-100 text-violet-700">{tf("session.active")}</Pill>
                        <div className="mt-0.5 text-muted-faint">{fmt(d.session.startedAt)}</div>
                        <div className="text-muted-faint">{tf("session.deadline", { time: fmt(d.session.localDeadline) ?? "" })}</div>
                      </div>
                    ) : (
                      <span className="text-muted-faint">{tf("session.none")}</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-[12px]">
                    {d.policy ? (
                      <div>
                        <span className="font-bold text-muted-strong">{tf("policy.version", { version: d.policy.version })}</span>
                        {d.policy.drift ? (
                          <Pill tone="bg-amber-100 text-amber-700" title={tf("policy.driftDetail", { applied: d.policy.appliedVersion ?? 0, current: d.policy.version })}>
                            <AlertTriangle className="size-3" aria-hidden /> {tf("policy.drift")}
                          </Pill>
                        ) : d.policy.appliedVersion !== null ? (
                          <div className="text-muted-faint">{tf("policy.applied", { version: d.policy.appliedVersion })}</div>
                        ) : (
                          <div className="text-muted-faint">{tf("policy.notReported")}</div>
                        )}
                      </div>
                    ) : (
                      <span className="text-muted-faint">{tf("policy.none")}</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-[12px]">
                    {d.lastFocusTestAt ? (
                      <div>
                        <Pill tone={d.lastFocusTestPassed ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}>
                          {d.lastFocusTestPassed ? tf("test.passed") : tf("test.failed")}
                        </Pill>
                        <div className="mt-0.5 text-muted-faint">{fmt(d.lastFocusTestAt)}</div>
                      </div>
                    ) : (
                      <span className="text-muted-faint">{tf("test.never")}</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-[11.5px] text-muted-strong">
                    <div>{d.appVersion ? `${tf("versions.app")} ${d.appVersion}` : tf("versions.unknown")}</div>
                    <div className="text-muted-faint">
                      {d.osVersion ? `${tf("versions.os")} ${d.osVersion}` : null}
                      {d.securityPatch ? ` · ${d.securityPatch}` : null}
                    </div>
                    {d.aivoosVersion ? <div className="text-muted-faint">{tf("versions.aivoos")} {d.aivoosVersion}</div> : null}
                  </td>
                  <td className="px-3 py-2.5 text-[12px] text-muted-strong">{tf(`mdm.${d.mdmProvider}`)}</td>
                  <td className="px-3 py-2.5 text-[12px]">
                    {lastCommand ? (
                      <div>
                        <Pill tone={COMMAND_TONE[lastCommand.state] ?? COMMAND_TONE.queued}>{tf(`commandState.${lastCommand.state}`)}</Pill>
                        <div className="mt-0.5 text-muted-faint">{tf(`command.${lastCommand.command}`)}</div>
                      </div>
                    ) : (
                      <span className="text-muted-faint">{tf("command.none")}</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-[12px]">
                    <div className="font-bold text-muted-strong">{tf("ota.ring", { ring: d.otaRing })}</div>
                    <div className="text-muted-faint">{d.otaUpdated ? tf("ota.updated") : tf("ota.pending")}</div>
                  </td>
                  <td className="px-3 py-2.5">
                    <Pill tone={STATUS_TONE[d.status] ?? STATUS_TONE.compliant}>
                      {d.status === "offline" ? tf("status.offlineFor", { hours: hoursSince(d.lastSeenAt) }) : tf(`status.${d.status}`)}
                    </Pill>
                    {d.quarantined ? <div className="mt-1"><Pill tone="bg-rose-100 text-rose-700">{tf("quarantined")}</Pill></div> : null}
                    {d.revokedAt ? <div className="mt-1"><Pill tone="bg-slate-200 text-slate-600">{tf("revoked")}</Pill></div> : null}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex gap-1">
                      <Button variant="ghost" size="sm" onClick={() => setSelected(d)}>{t("devices.manage")}</Button>
                      <Button variant="ghost" size="sm" aria-label={tf("drawer.open")} onClick={() => setDrawer(d)}>
                        <Eye className="size-3.5" aria-hidden />
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-3">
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

        <div className="grid gap-5">
          {/* OTA rings — percentages from real otaRing/otaUpdated evidence */}
          <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
            <div className="font-heading text-base font-bold text-ink">{t("ota.title")}</div>
            <div className="mt-3 grid gap-3">
              {data.rings.map((r) => (
                <div key={r.ring}>
                  <div className="flex items-center justify-between text-[12.5px] font-bold text-muted-strong">
                    <span>{tf(`rings.ring${r.ring}`)}</span>
                    <span>{tf("rings.progress", { updated: r.updated, total: r.total, pct: r.pct })}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${r.pct}%` }} />
                  </div>
                  {r.kind !== "done" ? (
                    <Button variant="ghost" size="sm" className="mt-1.5" disabled={busy} onClick={() => pushOta(r.ring)}>
                      <RefreshCw className="size-3.5" aria-hidden /> {t("ota.push", { ring: r.ring })}
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
            <p className="mt-3 text-[12px] text-muted-faint">{t("ota.rollbackNote")}</p>
          </div>

          {/* MDM channels — persisted provider distribution + honest evidence */}
          <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
            <div className="font-heading text-base font-bold text-ink">{t("bridges.title")}</div>
            <ul className="mt-3 grid gap-2">
              {data.bridges.map((b) => (
                <li key={b.channel} className="text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-muted-strong">{tf(`bridge.${b.channel}`)}</span>
                    {b.configured === false ? (
                      <Pill tone="bg-amber-100 text-amber-700">{tf("bridge.notConfigured")}</Pill>
                    ) : b.lastCommandState ? (
                      <Pill tone={COMMAND_TONE[b.lastCommandState] ?? COMMAND_TONE.queued}>{tf(`commandState.${b.lastCommandState}`)}</Pill>
                    ) : (
                      <Pill tone="bg-slate-200 text-slate-600">{tf("bridge.noCommands")}</Pill>
                    )}
                  </div>
                  <div className="text-[11.5px] text-muted-faint">
                    {tf("bridge.devices", { count: b.deviceCount })}
                    {b.lastCommandAt ? ` · ${tf("bridge.lastCommand", { time: fmt(b.lastCommandAt) ?? "" })}` : ""}
                  </div>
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
      <LockActivity deviceName={new Map(data.devices.map((d) => [d.id, d.name]))} />

      <DeviceDetailDrawer device={drawer} onClose={() => setDrawer(null)} />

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
// Detail drawer — technical identifiers + full command/release timelines
// ---------------------------------------------------------------------------

function DeviceDetailDrawer({ device, onClose }: { device: FleetDeviceView | null; onClose: () => void }) {
  const tf = useTranslations("admin.deviceBilling.focus");
  if (!device) return null;
  const d = device;
  const row = (label: string, value: React.ReactNode) => (
    <div className="flex items-start justify-between gap-3 py-1 text-[12.5px]">
      <span className="shrink-0 font-extrabold text-muted">{label}</span>
      <span className="break-all text-right font-mono text-muted-strong">{value ?? "—"}</span>
    </div>
  );
  return (
    <Modal open onClose={onClose} title={tf("drawer.title", { name: d.name })} size="lg">
      <div className="grid gap-4">
        <section>
          <div className="text-[12px] font-extrabold uppercase tracking-wide text-muted">{tf("drawer.technical")}</div>
          <div className="mt-1 rounded-[12px] border border-default bg-surface/60 p-3">
            {row(tf("drawer.deviceId"), d.id)}
            {row(tf("drawer.serial"), d.serial)}
            {row(tf("col.learner"), d.learnerId ?? tf("unassigned"))}
            {row(tf("drawer.managementMode"), d.managementMode)}
            {row(tf("col.mdm"), d.mdmProvider)}
            {row(tf("drawer.entitlementSource"), d.entitlementSource)}
            {d.policy ? row(tf("drawer.policyChecksum"), `v${d.policy.version} · ${d.policy.checksum.slice(0, 16)}…`) : null}
            {d.policy?.appliedChecksum ? row(tf("drawer.appliedChecksum"), `v${d.policy.appliedVersion} · ${d.policy.appliedChecksum.slice(0, 16)}…`) : null}
            {row(tf("drawer.lastSeen"), fmt(d.lastSeenAt))}
            {row(tf("drawer.lastHeartbeat"), fmt(d.lastHeartbeatAt) ?? tf("drawer.never"))}
          </div>
        </section>

        <section>
          <div className="text-[12px] font-extrabold uppercase tracking-wide text-muted">{tf("drawer.recovery")}</div>
          <div className="mt-1 flex flex-wrap gap-2">
            {d.quarantined ? <Pill tone="bg-rose-100 text-rose-700">{tf("quarantined")}</Pill> : <Pill tone="bg-emerald-100 text-emerald-700">{tf("drawer.notQuarantined")}</Pill>}
            {d.revokedAt ? <Pill tone="bg-slate-200 text-slate-600">{tf("revoked")} · {fmt(d.revokedAt)}</Pill> : null}
            {d.needsAttentionReason ? <Pill tone="bg-amber-100 text-amber-700">{tf(`attentionReason.${d.needsAttentionReason}`)}</Pill> : null}
          </div>
        </section>

        <section>
          <div className="text-[12px] font-extrabold uppercase tracking-wide text-muted">{tf("drawer.commands")}</div>
          {d.commands.length === 0 ? (
            <p className="mt-1 text-[12.5px] text-muted-faint">{tf("command.none")}</p>
          ) : (
            <ul className="mt-1 grid gap-1.5">
              {d.commands.map((cmd) => (
                <li key={cmd.id} className="rounded-[10px] border border-default bg-surface/60 p-2 text-[12px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-ink">{tf(`command.${cmd.command}`)}</span>
                    <Pill tone={COMMAND_TONE[cmd.state] ?? COMMAND_TONE.queued}>{tf(`commandState.${cmd.state}`)}</Pill>
                  </div>
                  <div className="mt-0.5 text-muted-faint">
                    {tf(`bridge.${cmd.channel}`)} · {fmt(cmd.createdAt)}
                    {cmd.acknowledgedAt ? ` · ${tf("drawer.acked", { time: fmt(cmd.acknowledgedAt) ?? "" })}` : ""}
                    {cmd.detail ? ` · ${cmd.detail}` : ""}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <div className="text-[12px] font-extrabold uppercase tracking-wide text-muted">{tf("drawer.releases")}</div>
          {d.releases.length === 0 ? (
            <p className="mt-1 text-[12.5px] text-muted-faint">{tf("drawer.noReleases")}</p>
          ) : (
            <ul className="mt-1 grid gap-1.5">
              {d.releases.map((rel) => (
                <li key={rel.id} className="rounded-[10px] border border-default bg-surface/60 p-2 text-[12px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-ink">{tf(`releaseRole.${rel.requestedRole}`)}</span>
                    <Pill tone={COMMAND_TONE[rel.state] ?? COMMAND_TONE.queued}>{tf(`releaseState.${rel.state}`)}</Pill>
                  </div>
                  <div className="mt-0.5 text-muted-faint">
                    {fmt(rel.requestedAt)}
                    {rel.verifiedAt ? ` · ${tf("drawer.verifiedNative", { time: fmt(rel.verifiedAt) ?? "" })}` : ""}
                    {rel.detail ? ` · ${rel.detail}` : ""}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Modal>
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
  const errorText = useErrorText();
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
  const fmtIso = (iso: string) => new Date(iso).toLocaleString();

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
      else toast(errorText(r.error, t("createFailed")), { tone: "error" });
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
      toast(errorText(r.error, t("cancelFailed")), { tone: "error" });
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
              <p className="mt-1 text-[12.5px] text-muted">{t("codeNote", { expires: fmtIso(minted.enrollment.expiresAt) })}</p>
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
// Policy editor — the canonical PolicyConfig (kiosk + Lesson Lock + windows
// + the AIVO Focus block) with an effective-policy preview per scope
// ---------------------------------------------------------------------------

const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

const PROTECTED_TYPES = ["tutor_lesson", "tutor_homework", "homework", "quiz", "baseline_assessment", "assessment"] as const;
const CAPABILITY_CHOICES = [
  "aivoos_verified",
  "managed_android_lock_task",
  "android_screen_pinning",
  "ios_family_controls",
  "ios_family_controls_guided_access",
  "ios_supervised_single_app",
  "in_app_focus_only",
] as const;
const RELEASE_ROLES = ["parent", "caregiver", "teacher", "district_admin", "platform_support"] as const;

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
  const errorText = useErrorText();
  const tf = useTranslations("admin.deviceBilling.focus");
  const { toast } = useToast();
  const res = useResult<DevicePolicyViewWithFocus[]>(() => focusApi.getDevicePoliciesWithFocus(), []);
  const [scope, setScope] = React.useState("fleet");
  const [config, setConfig] = React.useState<DevicePolicyConfigWithFocus | null>(null);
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

  const set = (patch: Partial<DevicePolicyConfigWithFocus>) => setConfig({ ...config, ...patch });
  const setFocus = (patch: Partial<FocusPolicyBlock>) => setConfig({ ...config, focus: { ...config.focus, ...patch } });
  const windowsValid = config.studyWindows.every((w) => w.days.length > 0 && HHMM.test(w.start) && HHMM.test(w.end) && w.timezone.trim().length > 0);

  const save = async () => {
    if (saving || !windowsValid) return;
    setSaving(true);
    try {
      const cleaned: DevicePolicyConfigWithFocus = {
        ...config,
        kiosk: {
          ...config.kiosk,
          allowedApps: config.kiosk.allowedApps.map((a) => a.trim()).filter(Boolean),
          exitPasscode: config.kiosk.exitPasscode?.trim() ? config.kiosk.exitPasscode.trim() : null,
        },
      };
      const r = await focusApi.updateDevicePolicyWithFocus(scope, cleaned);
      if (r.status === "success" && r.data) {
        toast(t("saved", { version: r.data.version }), { tone: "success" });
        res.reload();
      } else {
        toast(errorText(r.error, t("saveFailed")), { tone: "error" });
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

        {/* AIVO Focus block (Phase 19) */}
        <fieldset className="grid content-start gap-3">
          <legend className="mb-1 text-[12px] font-extrabold uppercase tracking-wide text-muted">{tf("policyFocus.title")}</legend>
          <Toggle label={tf("policyFocus.enabled")} hint={tf("policyFocus.enabledHint")} checked={config.focus.enabled}
            onChange={(v) => setFocus({ enabled: v })} />
          <div className="text-[12px] font-extrabold text-muted">
            {tf("policyFocus.protectedTypes")}
            <div className="mt-1 flex flex-wrap gap-1.5">
              {PROTECTED_TYPES.map((type) => {
                const on = config.focus.protectedSessionTypes.includes(type);
                return (
                  <button
                    key={type} type="button" aria-pressed={on}
                    onClick={() => setFocus({ protectedSessionTypes: on ? config.focus.protectedSessionTypes.filter((x) => x !== type) : [...config.focus.protectedSessionTypes, type] })}
                    className={`rounded-pill px-2.5 py-1 text-[11.5px] font-extrabold ${on ? "bg-primary text-white" : "border border-default bg-card text-muted"}`}
                  >
                    {tf(`sessionType.${type}`)}
                  </button>
                );
              })}
            </div>
          </div>
          <label className="text-[12px] font-extrabold text-muted">
            {tf("policyFocus.requiredCapability")}
            <select value={config.focus.requiredCapability} onChange={(e) => setFocus({ requiredCapability: e.target.value })} className={`${inputCls} max-w-[320px]`}>
              {CAPABILITY_CHOICES.map((cap) => (
                <option key={cap} value={cap}>{tf(`capability.${cap}`)}</option>
              ))}
            </select>
          </label>
          <label className="text-[12px] font-extrabold text-muted">
            {tf("policyFocus.reducedProtection")}
            <select
              value={config.focus.reducedProtectionAllowed}
              onChange={(e) => setFocus({ reducedProtectionAllowed: e.target.value as FocusPolicyBlock["reducedProtectionAllowed"] })}
              className={`${inputCls} max-w-[240px]`}
            >
              <option value="never">{tf("policyFocus.reducedNever")}</option>
              <option value="ask">{tf("policyFocus.reducedAsk")}</option>
              <option value="allow">{tf("policyFocus.reducedAllow")}</option>
            </select>
          </label>
          <label className="text-[12px] font-extrabold text-muted">
            {tf("policyFocus.maxSessionMinutes")}
            <input
              type="number" min={5} max={120}
              value={config.focus.maxSessionMinutes}
              onChange={(e) => setFocus({ maxSessionMinutes: Number(e.target.value) || config.focus.maxSessionMinutes })}
              className={`${inputCls} max-w-[140px]`}
            />
            <span className="mt-0.5 block text-[12px] font-semibold text-muted-faint">{tf("policyFocus.maxSessionMinutesHint")}</span>
          </label>
          <div className="flex flex-wrap gap-3">
            <label className="text-[12px] font-extrabold text-muted">
              {tf("policyFocus.breakCount")}
              <input type="number" min={0} max={10} value={config.focus.breakAllowance.count}
                onChange={(e) => setFocus({ breakAllowance: { ...config.focus.breakAllowance, count: Number(e.target.value) || 0 } })}
                className={`${inputCls} max-w-[110px]`} />
            </label>
            <label className="text-[12px] font-extrabold text-muted">
              {tf("policyFocus.breakMinutes")}
              <input type="number" min={1} max={30} value={config.focus.breakAllowance.minutes}
                onChange={(e) => setFocus({ breakAllowance: { ...config.focus.breakAllowance, minutes: Number(e.target.value) || 1 } })}
                className={`${inputCls} max-w-[110px]`} />
            </label>
          </div>
          <div className="text-[12px] font-extrabold text-muted">
            {tf("policyFocus.releaseRoles")}
            <div className="mt-1 flex flex-wrap gap-1.5">
              {RELEASE_ROLES.map((role) => {
                const on = config.focus.releaseRoles.includes(role);
                return (
                  <button
                    key={role} type="button" aria-pressed={on}
                    onClick={() => setFocus({ releaseRoles: on ? config.focus.releaseRoles.filter((x) => x !== role) : [...config.focus.releaseRoles, role] })}
                    className={`rounded-pill px-2.5 py-1 text-[11.5px] font-extrabold ${on ? "bg-primary text-white" : "border border-default bg-card text-muted"}`}
                  >
                    {tf(`releaseRole.${role}`)}
                  </button>
                );
              })}
            </div>
          </div>
          <Toggle label={tf("policyFocus.screenPinningAllowed")} checked={config.focus.screenPinningAllowed}
            onChange={(v) => setFocus({ screenPinningAllowed: v })} />
          <Toggle label={tf("policyFocus.iosShieldsRequired")} checked={config.focus.iosShieldsRequired}
            onChange={(v) => setFocus({ iosShieldsRequired: v })} />
          <div className="flex flex-wrap gap-3">
            <label className="text-[12px] font-extrabold text-muted">
              {tf("policyFocus.minAppVersion")}
              <input value={config.focus.minAppVersion} maxLength={32}
                onChange={(e) => setFocus({ minAppVersion: e.target.value })} className={`${inputCls} max-w-[140px]`} />
            </label>
            <label className="text-[12px] font-extrabold text-muted">
              {tf("policyFocus.minAivoosVersion")}
              <input value={config.focus.minAivoosVersion} maxLength={32}
                onChange={(e) => setFocus({ minAivoosVersion: e.target.value })} className={`${inputCls} max-w-[140px]`} />
            </label>
          </div>
          <p className="text-[12px] font-semibold text-muted-faint">{tf("policyFocus.a11yNote")}</p>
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

        <EffectivePolicyPreview policies={policies} scope={scope} />
      </div>

      <div className="mt-5 flex justify-end">
        <Button variant="primary" size="sm" disabled={saving || !windowsValid} onClick={save}>{t("save")}</Button>
      </div>
    </div>
  );
}

/**
 * Effective-policy preview: mirrors the server's `effectivePolicyFor`
 * resolution (pool row wins over fleet) using the SAVED policy rows — the
 * panel shows what devices in the selected scope actually pull on next sync,
 * never the unsaved editor state.
 */
function EffectivePolicyPreview({ policies, scope }: { policies: DevicePolicyViewWithFocus[]; scope: string }) {
  const tf = useTranslations("admin.deviceBilling.focus");
  const fleet = policies.find((p) => p.scope === "fleet") ?? null;
  const selected = policies.find((p) => p.scope === scope) ?? null;
  const effective = scope === "fleet" ? fleet : (selected ?? fleet);
  if (!effective) return null;
  const f = effective.config.focus;
  const row = (label: string, value: React.ReactNode) => (
    <div className="flex items-center justify-between gap-3 py-0.5 text-[12.5px]">
      <span className="font-extrabold text-muted">{label}</span>
      <span className="text-right font-bold text-muted-strong">{value}</span>
    </div>
  );
  return (
    <fieldset className="grid content-start gap-2 lg:col-span-2">
      <legend className="mb-1 text-[12px] font-extrabold uppercase tracking-wide text-muted">{tf("preview.title")}</legend>
      <p className="text-[12px] font-semibold text-muted-faint">
        {scope === "fleet" ? tf("preview.fleetGoverns") : selected ? tf("preview.poolGoverns", { scope }) : tf("preview.fleetFallback", { scope })}
      </p>
      <div className="rounded-[12px] border border-default bg-surface/60 p-3">
        {row(tf("preview.version"), `v${effective.version} · ${effective.checksum.slice(0, 12)}…`)}
        {row(tf("policyFocus.enabled"), f.enabled ? tf("preview.on") : tf("preview.off"))}
        {row(tf("policyFocus.protectedTypes"), f.protectedSessionTypes.map((x) => tf(`sessionType.${x}`)).join(", ") || "—")}
        {row(tf("policyFocus.requiredCapability"), tf(`capability.${f.requiredCapability}`))}
        {row(tf("policyFocus.maxSessionMinutes"), String(f.maxSessionMinutes))}
        {row(tf("policyFocus.releaseRoles"), f.releaseRoles.map((x) => tf(`releaseRole.${x}`)).join(", ") || "—")}
        {row(tf("policyFocus.reducedProtection"), tf(`preview.reduced.${f.reducedProtectionAllowed}`))}
      </div>
    </fieldset>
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
  const errorText = useErrorText();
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
        toast(errorText(r.error, t("overrideFailed")), { tone: "error" });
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
