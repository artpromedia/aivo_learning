"use client";

/**
 * FocusDevicesCard — the linked-devices list (design board 1c element 4 +
 * doc 03 platform truths). Each row: name · platform icon · capability tier
 * badge (the 9 status labels) · setup state · last sync · last session ·
 * protection-test result, plus per-platform setup detail:
 *  - iOS: COUNTS ONLY ("N apps, N categories, N websites shielded") +
 *    authorization status + last configured + the honest note that app
 *    choices live on the device — identities never reach the server;
 *  - Android: pinning readiness with PINNED honestly distinct from LOCKED,
 *    and the managed-device option gated behind an explicit factory-reset
 *    warning;
 *  - Aivo Pad: included entitlement note.
 * Technical identifiers appear ONLY inside the details drawer. Remove asks
 * for confirmation and explains the server ends active sessions safely first.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { MonitorSmartphone, Smartphone, Tablet, TabletSmartphone } from "lucide-react";
import { capabilityLabelKey } from "@aivo/focus-contract";
import * as api from "@/lib/api";
import type { FocusDeviceWire, FocusSessionWire } from "@/lib/api/wire/focus";
import { Card } from "@/components/primitives/Card";
import { Button } from "@/components/primitives/Button";
import { Modal } from "@/components/primitives/Modal";
import { ConfirmDialog } from "@/components/states/ConfirmDialog";
import { formatDate, formatTime, relativeTime } from "@/lib/time";
import { FocusTierBadge } from "./FocusTierBadge";
import { useFocusRollout, type FocusRolloutUiState } from "./FocusRolloutContext";

function effectiveDeviceCapabilityForUi(d: FocusDeviceWire, rollout: FocusRolloutUiState): string {
  if (d.capability === "unavailable" || d.capability === "in_app_focus_only") return d.capability;
  if (d.managementMode === "aivo_pad" || d.platform === "aivoos") {
    return rollout.focusSessions && rollout.focusSessionV2Protocol ? d.capability : "in_app_focus_only";
  }
  if (d.platform === "ios") {
    return rollout.focusIosShields ? d.capability : "in_app_focus_only";
  }
  if (d.managementMode === "android_device_owner") {
    return rollout.focusManagedAndroid ? d.capability : "in_app_focus_only";
  }
  return rollout.focusAndroidPinning ? d.capability : "in_app_focus_only";
}

function PlatformIcon({ platform, deviceClass }: { platform: string; deviceClass: string }) {
  const cls = "size-[18px] shrink-0 text-muted-strong";
  if (platform === "aivoos" || deviceClass === "aivo_pad") return <TabletSmartphone className={cls} aria-hidden />;
  if (deviceClass === "phone") return <Smartphone className={cls} aria-hidden />;
  if (deviceClass === "tablet") return <Tablet className={cls} aria-hidden />;
  return <MonitorSmartphone className={cls} aria-hidden />;
}

export function FocusDevicesCard({
  learnerId,
  learnerName,
  devices,
  history,
  onChanged,
}: {
  learnerId: string;
  learnerName: string;
  devices: FocusDeviceWire[];
  history: FocusSessionWire[];
  onChanged: () => void;
}) {
  const t = useTranslations("parent.focus.devices");
  const tProtection = useTranslations("parent.focus.deviceSetup.protection");
  const tGlobal = useTranslations();
  const errorText = useErrorText();
  const tPair = useTranslations("parent.focus.pairing");
  const rollout = useFocusRollout();
  const [detailsFor, setDetailsFor] = React.useState<FocusDeviceWire | null>(null);
  const [removeFor, setRemoveFor] = React.useState<FocusDeviceWire | null>(null);
  const [removeBusy, setRemoveBusy] = React.useState(false);
  const [removeError, setRemoveError] = React.useState<string | null>(null);
  const [statusNote, setStatusNote] = React.useState("");

  const remove = async () => {
    if (!removeFor) return;
    setRemoveBusy(true);
    setRemoveError(null);
    const res = await api.removeFocusDevice(learnerId, removeFor.id);
    setRemoveBusy(false);
    if (res.status === "success") {
      setStatusNote(t("removedNote", { device: removeFor.name }));
      setRemoveFor(null);
      onChanged();
      return;
    }
    setRemoveError(errorText(res.error, t("removeFailed")));
  };

  return (
    <Card padding="lg">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-lg font-bold text-ink">{t("title")}</h2>
        <span className="text-xs text-muted-faint">{t("count", { count: devices.length })}</span>
      </div>
      <p role="status" aria-live="polite" className="sr-only">
        {statusNote}
      </p>

      {devices.length === 0 ? (
        <p className="mt-3 text-sm text-muted">{t("empty", { learner: learnerName })}</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {devices.map((d) => {
            const lastSession = history.find((s) => s.deviceId === d.id) ?? null;
            const effectiveCapability = effectiveDeviceCapabilityForUi(d, rollout);
            return (
              // Anchor id supports the /parent/focus#device-<id> deep link (doc 00).
              <li key={d.id} id={`device-${d.id}`} className="scroll-mt-24 rounded-xl border border-default p-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <PlatformIcon platform={d.platform} deviceClass={d.deviceClass} />
                  <span className="text-sm font-extrabold text-ink">{d.name}</span>
                  <FocusTierBadge capability={effectiveCapability} status={d.capabilityStatus} />
                  <span className="rounded-pill bg-surface px-2 py-0.5 text-xs font-extrabold text-muted-strong">
                    {tPair(`state.${d.setupState || "setup_pending"}`)}
                  </span>
                </div>

                <dl className="mt-2 grid gap-x-6 gap-y-1 text-xs text-muted sm:grid-cols-3">
                  <div>
                    <dt className="inline font-bold">{t("lastSync")}: </dt>
                    <dd className="inline">{d.lastHeartbeatAt ? relativeTime(d.lastHeartbeatAt) : t("never")}</dd>
                  </div>
                  <div>
                    <dt className="inline font-bold">{t("lastSession")}: </dt>
                    <dd className="inline">
                      {lastSession ? `${formatDate(lastSession.startedAt)} ${formatTime(lastSession.startedAt)}` : t("never")}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline font-bold">{t("lastTest")}: </dt>
                    <dd className="inline">
                      {d.lastFocusTestAt
                        ? d.lastFocusTestPassed
                          ? t("testPassed", { when: relativeTime(d.lastFocusTestAt) })
                          : t("testFailed", { when: relativeTime(d.lastFocusTestAt) })
                        : t("testNotRun")}
                    </dd>
                  </div>
                </dl>

                {/* Aivo Pad — Focus is included on this device; never charged. */}
                {(d.entitlementSource === "device_included" || d.managementMode === "aivo_pad") && (
                  <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs font-bold text-emerald-800">
                    {t("padIncluded")}
                  </p>
                )}

                {/* iOS — counts ONLY when iOS shields are active; honest guard_only otherwise. */}
                {d.platform === "ios" && (
                  <div className="mt-2 rounded-lg bg-surface px-3 py-2 text-xs text-muted">
                    {rollout.focusIosShields ? (
                      <>
                        <p className="font-bold text-muted-strong">
                          {t("ios.shieldCounts", {
                            apps: d.iosSelection?.apps ?? 0,
                            categories: d.iosSelection?.categories ?? 0,
                            websites: d.iosSelection?.domains ?? 0,
                          })}
                        </p>
                        <p className="mt-0.5">
                          {t("ios.authorization")}: {t(`ios.auth.${d.iosAuthorization ?? "notDetermined"}`)}
                          {d.lastFocusTestAt ? ` · ${t("ios.lastConfigured", { when: relativeTime(d.lastFocusTestAt) })}` : ""}
                        </p>
                        <p className="mt-0.5">{t("ios.privacyNote")}</p>
                      </>
                    ) : (
                      <>
                        <p className="font-bold text-muted-strong">
                          {tGlobal(capabilityLabelKey("in_app_focus_only"))}
                        </p>
                        <p className="mt-0.5">{tProtection("moduleAbsent")}</p>
                      </>
                    )}
                  </div>
                )}

                {/* Android — pinning readiness; PINNED is honestly not LOCKED; managed option gated on focusManagedAndroid. */}
                {d.platform === "android" && (
                  <div className="mt-2 rounded-lg bg-surface px-3 py-2 text-xs text-muted">
                    <p className="font-bold text-muted-strong">
                      {d.lockTaskState === "LOCK_TASK_MODE_LOCKED" && rollout.focusManagedAndroid
                        ? t("android.locked")
                        : d.lockTaskState === "LOCK_TASK_MODE_PINNED" && rollout.focusAndroidPinning
                          ? t("android.pinned")
                          : rollout.focusAndroidPinning
                            ? t("android.pinningReady")
                            : tGlobal(capabilityLabelKey("in_app_focus_only"))}
                    </p>
                    {d.lockTaskState === "LOCK_TASK_MODE_PINNED" && rollout.focusAndroidPinning && (
                      <p className="mt-0.5">{t("android.pinnedHonest")}</p>
                    )}
                    {d.managementMode !== "android_device_owner" && rollout.focusManagedAndroid && (
                      <details className="mt-1">
                        <summary className="cursor-pointer font-bold text-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action">
                          {t("android.managedOption")}
                        </summary>
                        <p className="mt-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 font-bold text-[#92400E]">
                          {t("android.factoryResetWarning")}
                        </p>
                      </details>
                    )}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="ghost" size="sm" className="min-h-[44px]" onClick={() => setDetailsFor(d)}>
                    {t("details")}
                  </Button>
                  <Button variant="ghost" size="sm" className="min-h-[44px] !text-error" onClick={() => setRemoveFor(d)}>
                    {t("remove")}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Details drawer — the ONLY place technical identifiers may appear. */}
      <Modal open={detailsFor !== null} onClose={() => setDetailsFor(null)} title={detailsFor?.name} size="lg">
        {detailsFor && (
          <div className="text-sm text-muted">
            <h3 className="font-heading text-sm font-bold text-ink">{t("drawer.reassignTitle")}</h3>
            <p className="mt-1">{t("drawer.reassignBody")}</p>
            <h3 className="mt-4 font-heading text-sm font-bold text-ink">{t("drawer.technicalTitle")}</h3>
            <dl className="mt-2 grid gap-1.5 font-mono text-xs">
              <div>
                <dt className="inline font-bold">{t("drawer.deviceId")}: </dt>
                <dd className="inline break-all">{detailsFor.id}</dd>
              </div>
              <div>
                <dt className="inline font-bold">{t("drawer.setupState")}: </dt>
                <dd className="inline">{detailsFor.setupState || "—"}</dd>
              </div>
              <div>
                <dt className="inline font-bold">{t("drawer.managementMode")}: </dt>
                <dd className="inline">{detailsFor.managementMode}</dd>
              </div>
              <div>
                <dt className="inline font-bold">{t("drawer.appVersion")}: </dt>
                <dd className="inline">{detailsFor.appVersion || "—"}</dd>
              </div>
              <div>
                <dt className="inline font-bold">{t("drawer.osVersion")}: </dt>
                <dd className="inline">{detailsFor.osVersion || "—"}{detailsFor.aivoosVersion ? ` · AivoOS ${detailsFor.aivoosVersion}` : ""}</dd>
              </div>
              <div>
                <dt className="inline font-bold">{t("drawer.policyApplied")}: </dt>
                <dd className="inline break-all">
                  {detailsFor.policyVersionApplied != null
                    ? `v${detailsFor.policyVersionApplied} · ${detailsFor.policyChecksumApplied ?? ""}`
                    : "—"}
                </dd>
              </div>
              <div>
                <dt className="inline font-bold">{t("drawer.linkedAt")}: </dt>
                <dd className="inline">{formatDate(detailsFor.linkedAt)}</dd>
              </div>
            </dl>
          </div>
        )}
      </Modal>

      {/* Remove — confirmation-first; the SERVER ends sessions safely first. */}
      <ConfirmDialog
        open={removeFor !== null}
        onClose={() => {
          setRemoveFor(null);
          setRemoveError(null);
        }}
        onConfirm={() => void remove()}
        title={t("removeTitle", { device: removeFor?.name ?? "" })}
        body={t("removeBody", { learner: learnerName })}
        confirmLabel={t("removeConfirm")}
        cancelLabel={t("removeCancel")}
        loading={removeBusy}
      />
      {removeError && (
        <p role="alert" className="mt-2 text-sm font-semibold text-error">
          {removeError}
        </p>
      )}
    </Card>
  );
}
