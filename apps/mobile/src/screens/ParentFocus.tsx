import * as React from "react";
import { View, StyleSheet, Platform, Modal } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, colorWithAlpha } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner } from "@mobile/shared";
import type {
  FocusDeviceWire, FocusPairingWire, FocusReleaseWire, FocusSessionsWire,
} from "@/lib/api/wire/focus";
import type { FocusEntitlementWire } from "@/lib/api/wire/billing";
import { useApp, useRouteIntent, useSessionTenantId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useGuardianLearners } from "@mobile/components/LearnerPicker";
import { useTranslations } from "@mobile/i18n";
import { ParentPressable as Pressable, ParentResultBoundary, ParentResultPanel, resultState, type ParentResult } from "@mobile/components/mobile-parent";
import { MobileConnectionBanner, MobileButton } from "@mobile/components/mobile-foundation";
import {
  getProducts, requestPurchase, restorePurchases, finishTransaction, iapSupported,
  showManageSubscriptions, type IapProduct,
} from "@mobile/lib/iap";
import {
  playBillingSupported, getSubscriptionOffers, launchPurchase, queryPurchases,
  openPlaySubscriptions, defaultOfferFor, type PlaySubscriptionProduct,
} from "@mobile/lib/googlePlayBilling";
import { APPLE_ADDON_SKU, GOOGLE_ADDON_SKU, GOOGLE_BASE_PLAN_ID } from "@mobile/lib/storeIdentity";
import { focusReleaseEnabled } from "@mobile/lib/releaseScope";
import {
  capabilityMayClaimDeviceLock, capabilityTruthTier, isFocusCapability,
  type FocusCapability,
} from "@mobile/focus/contract";

/**
 * Parent Focus Center — mobile parity screen (stacked cards, board 1c).
 *
 * Card order: learner picker → entitlement (STORE rails; the store's
 * localized price, never a hardcoded currency) → active session + remote
 * release (truthful FocusReleaseCommandState — "Released ✓" ONLY after the
 * device natively verified the release) → linked devices (capability truth
 * labels; iOS shield COUNTS only) → pairing (the parent-confirmation gate).
 *
 * Copy reuses the SAME parent.focus.* catalog keys as the web Focus Center so
 * the two surfaces can never drift. Web/Stripe checkout is never offered here
 * (store policy); a stripe-origin subscription shows the origin-routed
 * "manage on the web" hint instead. Every purchase/restore success re-reads
 * the SERVER entitlement before claiming activation.
 */

function learnerName(l: Learner): string {
  return `${l.firstName} ${l.lastName}`.trim();
}

const RELEASE_DONE = new Set(["platform_release_verified", "completed"]);
const RELEASE_DEAD = new Set(["timed_out", "failed"]);

export function ParentFocus({ tablet: _tablet }: { tablet?: boolean }) {
  const t = useTranslations("parent.focus");
  const intent = useRouteIntent("parent-focus");
  // Guardian-scoped roster: a parent sees their own learners; a caregiver
  // sees ONLY learners from ACCEPTED access grants — never the parent roster.
  const scoped = useGuardianLearners();
  const [pickedLearner, setPickedLearner] = React.useState<string | null>(
    typeof intent?.query?.learner === "string" ? intent.query.learner : null,
  );

  return (
    <View style={s.page}>
      <Text style={s.h1} accessibilityRole="header">{t("title")}</Text>
      <Text style={s.sub}>{t("subtitle")}</Text>
      {((): React.ReactNode => {
          if (scoped.loading) return <Text style={s.hint}>{t("entitlement.state.restoring")}</Text>;
          const list = scoped.list;
          const activeId = pickedLearner ?? list[0]?.id ?? null;
          const learner = list.find((l) => l.id === activeId) ?? list[0];
          if (!learner) return <Text style={s.hint}>{t("emptyBody")}</Text>;
          return (
            <View style={{ gap: 12 }}>
              {list.length > 1 ? (
                <View style={s.pickerRow}>
                  {list.map((l) => (
                    <Pressable
                      key={l.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: l.id === learner.id }}
                      onPress={() => setPickedLearner(l.id)}
                      style={[s.chip, l.id === learner.id && s.chipOn]}
                    >
                      <Text style={[s.chipText, l.id === learner.id && s.chipTextOn]}>{learnerName(l)}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
              <LearnerFocusCards key={learner.id} learner={learner} />
            </View>
          );
      })()}
    </View>
  );
}

function LearnerFocusCards({ learner }: { learner: Learner }) {
  const [bump, setBump] = React.useState(0);
  const [devices, setDevices] = React.useState<FocusDeviceWire[]>([]);
  const refreshAll = React.useCallback(() => setBump((n) => n + 1), []);
  const handleDevicesLoaded = React.useCallback((rows: FocusDeviceWire[]) => {
    setDevices((prev) => (prev === rows || (prev.length === 0 && rows.length === 0) ? prev : rows));
  }, []);
  return (
    <View style={{ gap: 12 }}>
      <EntitlementCard learner={learner} bump={bump} onChanged={refreshAll} />
      <SessionCard learner={learner} devices={devices} bump={bump} onChanged={refreshAll} />
      <DevicesCard learner={learner} bump={bump} onDevicesLoaded={handleDevicesLoaded} />
      <PairingCard learner={learner} onLinked={refreshAll} />
    </View>
  );
}

/* ------------------------------ entitlement ------------------------------ */

function EntitlementCard({
  learner, bump, onChanged,
}: {
  learner: Learner;
  bump: number;
  onChanged: () => void;
}) {
  const t = useTranslations("parent.focus");
  const tm = useTranslations("mobile.pages.parentFocus");
  const mp = useTranslations("mobileParent");
  const foundation = useTranslations("mobileFoundation");
  const tid = useSessionTenantId();
  const { setScreen } = useApp();
  const entR = useData<FocusEntitlementWire | undefined>(
    () => api.getFocusEntitlement(learner.id),
    [learner.id, bump],
    undefined as never,
  );
  const [busy, setBusy] = React.useState<null | "purchase" | "restore" | "manage">(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [confirming, setConfirming] = React.useState(false);
  const [appleProduct, setAppleProduct] = React.useState<IapProduct | null>(null);
  const [playProduct, setPlayProduct] = React.useState<PlaySubscriptionProduct | null>(null);

  const ent = entR.status === "success" ? entR.data : undefined;
  const granted = Boolean(ent?.resolution.granted);
  const source = ent?.resolution.source ?? "none";
  const storeRail = Platform.OS === "ios" ? iapSupported() : playBillingSupported();
  // false when this build's release profile excludes the Focus add-on.
  // A plain boolean (not the SKU object) so it is referentially stable and
  // can sit in the effect's dependency array without re-running every render.
  const focusInRelease = focusReleaseEnabled();

  // Load the STORE's localized price — never a hardcoded currency on mobile.
  //
  // RELEASE SCOPE: `focusReleaseEnabled()` is false in the first release, which has no
  // App Store Connect / Play record for the Focus product. Asking the store for
  // an id it does not know returns an empty result on iOS and an error on Play,
  // so the request is not made at all. This screen is already unreachable there
  // (nav.ts, destinations.ts and App.tsx all gate it); this is the last line of
  // defence — the paywall cannot transact even if something mounts it.
  React.useEffect(() => {
    let alive = true;
    if (granted || !storeRail || !focusInRelease) return;
    if (Platform.OS === "ios") {
      void getProducts([APPLE_ADDON_SKU.focus]).then((r) => {
        if (alive && r.ok) setAppleProduct(r.value.find((p) => p.sku === APPLE_ADDON_SKU.focus) ?? null);
      });
    } else {
      void getSubscriptionOffers([GOOGLE_ADDON_SKU.focus]).then((r) => {
        if (alive && r.ok) setPlayProduct(r.value.find((p) => p.sku === GOOGLE_ADDON_SKU.focus) ?? null);
      });
    }
    return () => { alive = false; };
  }, [granted, storeRail, focusInRelease]);

  /** Success screens re-read the SERVER entitlement before claiming activation. */
  const confirmActivation = React.useCallback(async (): Promise<boolean> => {
    setConfirming(true);
    try {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const fresh = await api.getFocusEntitlement(learner.id);
        if (fresh.status === "success" && fresh.data?.resolution.granted) return true;
        await new Promise((res) => setTimeout(res, 1500 * (attempt + 1)));
      }
      return false;
    } finally {
      setConfirming(false);
      onChanged();
    }
  }, [learner.id, onChanged]);

  const purchase = React.useCallback(async () => {
    if (busy) return;
    setBusy("purchase"); setError(null); setNotice(null);
    try {
      if (Platform.OS === "ios") {
        if (!focusInRelease) return;
        const p = await requestPurchase(APPLE_ADDON_SKU.focus);
        if (!p.ok) { if (p.code !== "E_USER_CANCELLED") setError(tm("purchaseFailed")); return; }
        const verify = await api.verifyAppleAddonPurchase(tid, "focus", learner.id, p.value.signedTransaction);
        if (verify.status !== "success") { setError(tm("verifyFailed")); return; }
        await finishTransaction(p.value);
      } else {
        const offer = playProduct ? defaultOfferFor(playProduct, GOOGLE_BASE_PLAN_ID) : null;
        if (!focusInRelease) return;
        const p = await launchPurchase(GOOGLE_ADDON_SKU.focus, offer?.offerToken);
        if (!p.ok) { if (p.code !== "E_USER_CANCELLED") setError(tm("purchaseFailed")); return; }
        const verify = await api.verifyGoogleAddonPurchase(
          tid, "focus", learner.id, p.value.purchaseToken, GOOGLE_ADDON_SKU.focus, true,
        );
        if (verify.status !== "success") { setError(tm("verifyFailed")); return; }
        if (verify.data?.pending) { setNotice(tm("pendingStore")); return; }
      }
      const active = await confirmActivation();
      setNotice(active ? mp("parentFocus.activated", { learner: learnerName(learner) }) : t("entitlement.confirmSlow"));
    } finally {
      setBusy(null);
    }
  }, [busy, tid, learner, playProduct, t, tm, mp, confirmActivation, focusInRelease]);

  const restore = React.useCallback(async () => {
    if (busy) return;
    setBusy("restore"); setError(null); setNotice(null);
    try {
      if (Platform.OS === "ios") {
        const purchases = await restorePurchases();
        if (!purchases.ok) { setError(tm("restoreFailed")); return; }
        const focus = purchases.value.filter((p) => p.productId === APPLE_ADDON_SKU.focus);
        if (focus.length === 0) { setNotice(t("entitlement.state.restore_empty")); return; }
        const res = await api.restoreApplePurchases(tid, focus.map((p) => p.signedTransaction));
        if (res.status !== "success") { setError(tm("restoreFailed")); return; }
        for (const p of focus) await finishTransaction(p);
      } else {
        const purchases = await queryPurchases();
        if (!purchases.ok) { setError(tm("restoreFailed")); return; }
        const focus = purchases.value.filter((p) => p.productId === GOOGLE_ADDON_SKU.focus);
        if (focus.length === 0) { setNotice(t("entitlement.state.restore_empty")); return; }
        const res = await api.restoreGooglePurchases(tid, focus.map((p) => p.purchaseToken));
        if (res.status !== "success") { setError(tm("restoreFailed")); return; }
      }
      const active = await confirmActivation();
      setNotice(active ? mp("parentFocus.restored", { learner: learnerName(learner) }) : t("entitlement.state.reconciliation_delayed"));
    } finally {
      setBusy(null);
    }
  }, [busy, tid, learner, t, tm, mp, confirmActivation]);

  const manage = React.useCallback(async () => {
    if (busy) return;
    setBusy("manage");
    try {
      // Origin-routed management: each rail's subscription is managed there.
      if (source === "apple" && Platform.OS === "ios") await showManageSubscriptions();
      else if (source === "google" && Platform.OS === "android") await openPlaySubscriptions(GOOGLE_ADDON_SKU.focus);
      else setScreen("billing");
    } finally {
      setBusy(null);
    }
  }, [busy, source, setScreen]);

  const displayState = ent ? displayStateOf(ent) : "not_purchased";
  const originLabel = source === "none"
    ? mp("common.unavailable")
    : t(`entitlement.origin.${source}` as never);

  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>{t("entitlement.title")}</Text>
      {source === "none" ? <Text style={s.body}>{foundation("unavailableBody")}</Text> : null}
      <ParentResultBoundary result={entR} isEmpty={() => false}>
        {() => (
          <View style={{ gap: 8 }}>
            <Text style={s.stateLine}>{t(`entitlement.state.${displayState}` as never)}</Text>
            <Text style={s.body}>
              {t(`entitlement.stateBody.${displayState}` as never, {
                learner: learnerName(learner), date: "", origin: originLabel,
              })}
            </Text>
            {confirming ? <Text style={s.hint} accessibilityLiveRegion="polite">{t("entitlement.confirming")}</Text> : null}
            {notice ? <Text style={s.notice} accessibilityLiveRegion="polite">{notice}</Text> : null}
            {error ? <Text style={s.error} accessibilityLiveRegion="assertive">{error}</Text> : null}
            {source === "device_included" ? (
              // Aivo Pad inclusion: no purchase, no restore, no charge — ever.
              <Text style={s.hint}>{t("entitlement.padIncludedNote")}</Text>
            ) : granted ? (
              <View style={{ gap: 8 }}>
                <Text style={s.hint}>{t("entitlement.cancelIndependent")}</Text>
                <MobileButton variant="outline"
                  label={source === "stripe"
                    ? t("entitlement.manageWeb")
                    : t("entitlement.manageStore", { origin: originLabel })}
                  onPress={manage}
                />
              </View>
            ) : storeRail ? (
              <View style={{ gap: 8 }}>
                <Text style={s.price}>
                  {Platform.OS === "ios"
                    ? appleProduct
                      ? tm("storePrice", { price: appleProduct.localizedPrice })
                      : tm("priceLoading")
                    : playProduct
                      ? tm("storePrice", {
                          price: defaultOfferFor(playProduct, GOOGLE_BASE_PLAN_ID)?.recurringPrice ?? "",
                        })
                      : tm("priceLoading")}
                </Text>
                <Text style={s.hint}>{t("addonCard.noTrial")}</Text>
                <Text style={s.hint}>{t("addonCard.cancelIndependence")}</Text>
                <MobileButton
                  label={busy === "purchase" ? tm("purchasing") : tm("purchaseCta")}
                  onPress={purchase}
                />
                <MobileButton variant="outline"
                  label={busy === "restore" ? tm("restoring") : tm("restoreCta")}
                  onPress={restore}
                />
              </View>
            ) : (
              <Text style={s.hint}>{tm("storeUnavailable")}</Text>
            )}
          </View>
        )}
      </ParentResultBoundary>
    </View>
  );
}

function displayStateOf(ent: FocusEntitlementWire): string {
  const r = ent.resolution;
  if (r.granted && r.source === "device_included") return "included_on_aivo_pad";
  if (r.granted && r.status === "grace") return "grace_period";
  if (r.granted && r.status === "billing_retry") return "billing_retry";
  if (r.granted && ent.cancelAtPeriodEnd) return "canceling_at_period_end";
  if (r.granted) return "active";
  if (r.reconciliationDelayed) return "reconciliation_delayed";
  if (r.status === "on_hold") return "play_account_hold";
  if (r.status === "pending") return "pending_purchase";
  if (r.status === "revoked") return "revoked";
  if (r.status === "refunded") return "refunded";
  if (r.status === "expired" || r.status === "canceled") return "expired";
  return "not_purchased";
}

/* ------------------------ active session + release ------------------------ */

function SessionCard({
  learner, devices, bump, onChanged,
}: {
  learner: Learner;
  devices: FocusDeviceWire[];
  bump: number;
  onChanged: () => void;
}) {
  const t = useTranslations("parent.focus");
  const sessionsR = useData<FocusSessionsWire | undefined>(
    () => api.listFocusSessions(learner.id),
    [learner.id, bump],
    undefined as never,
  );
  const [release, setRelease] = React.useState<FocusReleaseWire | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const active = sessionsR.status === "success" ? sessionsR.data?.active?.[0] ?? null : null;
  const activeDeviceName = active
    ? (devices.find((d) => d.id === active.deviceId)?.name ?? t("session.unknownDevice"))
    : t("session.unknownDevice");
  const releaseInFlight = release !== null && !RELEASE_DONE.has(release.state) && !RELEASE_DEAD.has(release.state);

  // Poll the release rail while a command is in flight — the UI reflects only
  // persisted, device-verified states (never optimistic success).
  React.useEffect(() => {
    if (!release || !releaseInFlight) return;
    const timer = setInterval(() => {
      void api.listFocusReleases(learner.id, release.deviceId).then((r) => {
        if (r.status === "success") {
          const fresh = r.data?.find((row) => row.id === release.id);
          if (fresh) {
            setRelease(fresh);
            if (RELEASE_DONE.has(fresh.state)) onChanged();
          }
        }
      });
    }, 3000);
    return () => clearInterval(timer);
  }, [release, releaseInFlight, learner.id, onChanged]);

  const requestRelease = React.useCallback(async () => {
    if (!active || busy || releaseInFlight) return;
    setConfirmOpen(false);
    setBusy(true); setError(null);
    try {
      const res = await api.requestFocusRelease(learner.id, active.deviceId);
      if (res.status === "success" && res.data) setRelease(res.data);
      else setError(t("release.requestFailed"));
    } finally {
      setBusy(false);
    }
  }, [active, busy, releaseInFlight, learner.id, t]);

  if (sessionsR.status !== "success") {
    return (
      <View style={s.card}>
        <Text style={s.cardTitle}>{t("session.title")}</Text>
        <FocusReadState result={sessionsR} />
      </View>
    );
  }

  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>{t("session.title")}</Text>
      {active ? (
        <View style={{ gap: 8 }}>
          <Text style={s.body}>
            {t(`session.type.${active.sessionType}` as never)} · {claimFor(t, active.verifiedCapability)}
          </Text>
          {release ? (
            <Text
              style={RELEASE_DONE.has(release.state) ? s.notice : RELEASE_DEAD.has(release.state) ? s.error : s.hint}
              accessibilityLiveRegion="polite"
            >
              {t(`release.status.${release.state}` as never)}
            </Text>
          ) : null}
          {release && RELEASE_DEAD.has(release.state) ? (
            <>
              <Text style={s.hint}>{t("release.manualRecovery")}</Text>
              <Text style={s.hint}>{t("release.lazyExpiryPromise")}</Text>
            </>
          ) : null}
          {error ? <Text style={s.error} accessibilityLiveRegion="assertive">{error}</Text> : null}
          {!releaseInFlight ? (
            <MobileButton variant="outline"
              label={busy
                ? t("release.requesting")
                : release && RELEASE_DEAD.has(release.state)
                  ? t("release.retry")
                  : t("release.requestCta")}
              onPress={() => setConfirmOpen(true)}
            />
          ) : null}
          <Modal
            visible={confirmOpen}
            transparent
            animationType="fade"
            onRequestClose={() => setConfirmOpen(false)}
          >
            <View style={s.modalBackdrop}>
              <View
                style={s.modalCard}
                accessibilityViewIsModal
                testID="parent-focus-release-confirm-modal"
              >
                <Text style={s.cardTitle} accessibilityRole="header">
                  {t("release.title", { learner: learnerName(learner) })}
                </Text>
                <Text style={s.body}>
                  {t("release.deviceBody", {
                    learner: learnerName(learner),
                    device: activeDeviceName,
                  })}
                </Text>
                <View style={s.modalActions}>
                  <MobileButton
                    testID="parent-focus-release-cancel"
                    variant="outline"
                    label={t("release.cancel")}
                    onPress={() => setConfirmOpen(false)}
                  />
                  <MobileButton
                    testID="parent-focus-release-confirm"
                    label={t("release.confirm")}
                    onPress={() => void requestRelease()}
                  />
                </View>
              </View>
            </View>
          </Modal>
        </View>
      ) : (
        <Text style={s.hint}>{t("session.noneActive", { learner: learnerName(learner) })}</Text>
      )}
    </View>
  );
}

function claimFor(t: ReturnType<typeof useTranslations>, capability: string | null): string {
  // Truth matrix (board 1a), decided by the CONTRACT helpers — never local
  // string comparisons: "Device locked" only for verified lock-task tiers,
  // tier 3 = pinned (exitable), tier 4 = shields, everything else guard-only.
  if (!capability || !isFocusCapability(capability)) return t("session.claim.guardOnly");
  const cap: FocusCapability = capability;
  if (capabilityMayClaimDeviceLock(cap)) return t("session.claim.deviceLocked");
  const tier = capabilityTruthTier(cap);
  if (tier === 3) return t("session.claim.pinned");
  if (tier === 4) return t("session.claim.shields");
  return t("session.claim.guardOnly");
}

/* -------------------------------- devices --------------------------------- */

function DevicesCard({
  learner, bump, onDevicesLoaded,
}: {
  learner: Learner;
  bump: number;
  onDevicesLoaded?: (rows: FocusDeviceWire[]) => void;
}) {
  const t = useTranslations("parent.focus");
  const tc = useTranslations("focus.capability");
  const ts = useTranslations("focus.capabilityStatus");
  const devicesR = useData<FocusDeviceWire[]>(
    () => api.listFocusDevices(learner.id),
    [learner.id, bump],
    [],
  );
  React.useEffect(() => {
    if (devicesR.status === "success" && Array.isArray(devicesR.data)) {
      onDevicesLoaded?.(devicesR.data);
    }
  }, [devicesR.status, devicesR.data, onDevicesLoaded]);
  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>{t("devices.title")}</Text>
      <ParentResultBoundary result={devicesR} isEmpty={(rows) => (rows ?? []).length === 0}>
        {(rows) => (
          <View style={{ gap: 10 }}>
            {rows.map((d) => (
              <View key={d.id} style={s.deviceRow}>
                <Text style={s.deviceName}>{d.name}</Text>
                <Text style={s.body}>
                  {d.capabilityStatus === "verified"
                    ? tc(d.capability as never)
                    : ts(d.capabilityStatus as never)}
                </Text>
                {d.managementMode === "aivo_pad" ? (
                  <Text style={s.hint}>{t("devices.padIncluded")}</Text>
                ) : null}
                {d.platform === "ios" && d.iosSelection ? (
                  <Text style={s.hint}>
                    {t("devices.ios.shieldCounts", {
                      apps: d.iosSelection.apps,
                      categories: d.iosSelection.categories,
                      websites: d.iosSelection.domains,
                    })}
                  </Text>
                ) : null}
                {d.platform === "ios" ? (
                  <Text style={s.hint}>{t("devices.ios.privacyNote")}</Text>
                ) : null}
                {d.platform === "android" && isFocusCapability(d.capability) &&
                 capabilityTruthTier(d.capability) === 3 ? (
                  <Text style={s.hint}>{t("devices.android.pinnedHonest")}</Text>
                ) : null}
                <Text style={s.meta}>
                  {t("devices.lastTest")}: {d.lastFocusTestPassed === true
                    ? t("devices.testPassed", { when: shortDate(d.lastFocusTestAt) })
                    : d.lastFocusTestPassed === false
                      ? t("devices.testFailed", { when: shortDate(d.lastFocusTestAt) })
                      : t("devices.testNotRun")}
                </Text>
              </View>
            ))}
          </View>
        )}
      </ParentResultBoundary>
    </View>
  );
}

function shortDate(iso: string | null): string {
  if (!iso) return "";
  try { return new Date(iso).toLocaleDateString(); } catch { return ""; }
}

/* -------------------------------- pairing --------------------------------- */

function PairingCard({ learner, onLinked }: { learner: Learner; onLinked: () => void }) {
  const t = useTranslations("parent.focus");
  const [bump, setBump] = React.useState(0);
  const pairingsR = useData<FocusPairingWire[]>(
    () => api.listFocusPairings(learner.id),
    [learner.id, bump],
    [],
  );
  const [minted, setMinted] = React.useState<{ code: string; expiresAt: string } | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const rows = pairingsR.status === "success" ? pairingsR.data ?? [] : [];
  const pending = rows.find((p) => p.state === "device_connected");
  const waiting = rows.find((p) => ["code_minted", "waiting"].includes(p.state));

  // While a code is outstanding, poll so the parent-confirmation gate appears
  // the moment the device connects.
  React.useEffect(() => {
    if (!minted && !waiting) return;
    const timer = setInterval(() => setBump((n) => n + 1), 4000);
    return () => clearInterval(timer);
  }, [minted, waiting]);

  const mint = React.useCallback(async () => {
    if (busy) return;
    setBusy("mint"); setError(null);
    try {
      const res = await api.mintFocusPairingCode(learner.id);
      if (res.status === "success") {
        if (res.data) setMinted({ code: res.data.code, expiresAt: res.data.pairing.expiresAt });
        setBump((n) => n + 1);
      } else {
        setError(t("pairing.state.denied"));
      }
    } finally {
      setBusy(null);
    }
  }, [busy, learner.id, t]);

  const resolve = React.useCallback(
    async (pairingId: string, action: "confirm" | "decline", confirmReassign?: boolean) => {
      if (busy) return;
      setBusy(action); setError(null);
      try {
        const res = await api.resolveFocusPairing(learner.id, pairingId, action, confirmReassign);
        if (res.status === "success") {
          setMinted(null);
          setBump((n) => n + 1);
          if (action === "confirm") onLinked();
        } else if (res.error?.code === "REASSIGN_CONFIRMATION_REQUIRED") {
          setError(t("pairing.reassignExplicit"));
        } else {
          setError(t("pairing.state.denied"));
        }
      } finally {
        setBusy(null);
      }
    },
    [busy, learner.id, onLinked, t],
  );

  if (pairingsR.status !== "success") {
    return (
      <View style={s.card}>
        <Text style={s.cardTitle}>{t("pairing.title")}</Text>
        <Text style={s.hint}>{t("pairing.subtitle", { learner: learnerName(learner) })}</Text>
        <FocusReadState result={pairingsR} />
      </View>
    );
  }

  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>{t("pairing.title")}</Text>
      <Text style={s.hint}>{t("pairing.subtitle", { learner: learnerName(learner) })}</Text>
      {pending ? (
        <View style={{ gap: 8, marginTop: 8 }}>
          <Text style={s.body}>
            {t("pairing.connectedTitle", { device: pending.device?.name ?? t("devices.title") })}
          </Text>
          <Text style={s.hint}>
            {t("pairing.connectedMeta", {
              platform: t(`pairing.platform.${pending.device?.platform ?? "android"}` as never),
            })}
          </Text>
          {pending.reassignFromLearnerId ? (
            <Text style={s.error}>{t("pairing.reassignNotice")}</Text>
          ) : null}
          {error ? <Text style={s.error} accessibilityLiveRegion="assertive">{error}</Text> : null}
          <MobileButton
            label={busy === "confirm"
              ? t("pairing.confirming")
              : pending.reassignFromLearnerId
                ? t("pairing.confirmReassignCta")
                : t("pairing.confirmCta")}
            onPress={() => resolve(pending.id, "confirm", pending.reassignFromLearnerId ? true : undefined)}
          />
          <MobileButton variant="outline" label={t("pairing.declineCta")} onPress={() => resolve(pending.id, "decline")} />
        </View>
      ) : minted ? (
        <View style={{ gap: 8, marginTop: 8 }}>
          <Text style={s.hint}>{t("pairing.codeIntro")}</Text>
          <Text style={s.code} accessibilityLabel={t("pairing.codeA11y", { code: minted.code })}>
            {minted.code}
          </Text>
          <Text style={s.hint}>{t("pairing.expiresAt", { time: shortTime(minted.expiresAt) })}</Text>
          <Text style={s.hint}>{t("pairing.waitingHint")}</Text>
        </View>
      ) : (
        <View style={{ marginTop: 8 }}>
          {error ? <Text style={s.error}>{error}</Text> : null}
          <MobileButton
            label={busy === "mint" ? t("pairing.minting") : t("pairing.mintCta")}
            onPress={mint}
          />
        </View>
      )}
    </View>
  );
}

function FocusReadState<T>({ result }: { result: ParentResult<T> }) {
  const state = resultState(result);
  if (!state.kind) return null;
  const code = String(result.error?.code ?? "").toUpperCase();
  const expiredSession = ["401", "SVC_401"].includes(code);
  const kind = state.kind === "error" && !expiredSession ? "unavailable" : state.kind;
  return (
    <View>
      {state.connection
        ? <MobileConnectionBanner {...state.connection} />
        : <ParentResultPanel kind={kind} onRetry={state.onRetry} />}
    </View>
  );
}

function shortTime(iso: string): string {
  try { return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); } catch { return ""; }
}

const s = StyleSheet.create({
  page: { flex: 1, padding: 16, gap: 8 },
  h1: { fontFamily: FONT.heading, fontSize: 22, color: C.ink },
  sub: { fontFamily: FONT.adult, fontSize: 14, color: C.muted, marginBottom: 4 },
  pickerRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8,
    borderWidth: 1.5, borderColor: C.border, backgroundColor: C.card,
    minHeight: 44, justifyContent: "center",
  },
  chipOn: { backgroundColor: C.actionBg, borderColor: C.actionBg },
  chipText: { fontFamily: FONT.adultBold,  fontSize: 14, color: C.ink },
  chipTextOn: { color: C.actionFg },
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.borderSoft, borderRadius: 8, padding: 14, gap: 6 },
  cardTitle: { fontFamily: FONT.heading, fontSize: 16, color: C.ink },
  stateLine: { fontFamily: FONT.adultExtraBold,  fontSize: 14, color: C.ink },
  body: { fontFamily: FONT.adult, fontSize: 14, color: C.ink2, lineHeight: 20 },
  hint: { fontFamily: FONT.adult, fontSize: 12, color: C.muted, lineHeight: 18 },
  meta: { fontFamily: FONT.adult, fontSize: 12, color: C.muted },
  notice: { fontFamily: FONT.adultBold,  fontSize: 12, color: C.infoInkOcean },
  error: { fontFamily: FONT.adultBold,  fontSize: 12, color: C.dangerInk },
  price: { fontFamily: FONT.heading, fontSize: 18, color: C.ink },
  deviceRow: { gap: 3, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border, paddingTop: 8 },
  deviceName: { fontFamily: FONT.adultExtraBold,  fontSize: 14, color: C.ink },
  code: { fontFamily: FONT.heading, fontSize: 28, letterSpacing: 4, color: C.ink, textAlign: "center" },
  modalBackdrop: {
    flex: 1, backgroundColor: colorWithAlpha(C.ink, 0.5),
    justifyContent: "center", alignItems: "center", padding: 20,
  },
  modalCard: {
    width: "100%", maxWidth: 400, backgroundColor: C.card,
    borderRadius: 12, borderWidth: 1, borderColor: C.borderSoft, padding: 18, gap: 12,
  },
  modalActions: { gap: 8, marginTop: 4 },
});
