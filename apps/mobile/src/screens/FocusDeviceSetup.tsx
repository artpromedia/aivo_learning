import * as React from "react";
import { View, StyleSheet, Platform } from "react-native";
import { Text, TextInput } from "../components/ApprovedType";
import { C, FONT } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { MobileButton, MobileHeader, MobileThemeProvider } from "@mobile/components/mobile-foundation";
import { useFocusAgent } from "@mobile/focus/FocusDeviceAgentProvider";
import type { FocusCapability } from "@mobile/focus/contract";
import {
  INITIAL_SETUP_STEP,
  afterPairAttempt,
  androidTestVerdict,
  iosTestFailureKey,
  normalizePairingCode,
  type AndroidTestVerdict,
  type SetupStep,
} from "@mobile/focus/deviceSetupModel";
import {
  engageFocus,
  getCapabilitySnapshot,
  recordFocusTestResult,
  releaseFocus,
} from "../../modules/lesson-lock";
import {
  getCapability as iosGetCapability,
  isNativeAvailable as iosNativeAvailable,
  presentActivityPicker as iosPresentPicker,
  requestAuthorization as iosRequestAuthorization,
  runShieldTest as iosRunShieldTest,
  toAivoFocusError,
  type IosFocusCapabilityResult,
  type IosShieldTestResult,
} from "../../modules/aivo-focus";

/**
 * FocusDeviceSetup — the learner-device half of the pairing + protection
 * journey (design 1d D01–D13; audit F02/F03/F09). An authorized adult on
 * THIS device enters the code the parent minted (ParentFocus › PairingCard /
 * web FocusPairingPanel), confirms the learner, then sets up and TESTS the
 * device's real protection tier.
 *
 * Reachable pre-login (Login › "Set up this device for a learner") and from
 * Settings — the flow itself never needs an account password on this device:
 * the pairing code plus the parent's confirmation on THEIR device is the
 * authorization (audit F02).
 *
 * TRUTH RULES:
 *  - every protection verdict rendered here is an OS-verified result from
 *    the native modules — a test passes only when engage AND release both
 *    verified (deviceSetupModel.androidTestVerdict; the iOS surface's
 *    full-success gate);
 *  - the child-facing vocabulary never includes tokens or technical enums;
 *  - a managed / Aivo Pad device shows a read-only enrollment card — its
 *    authority comes from server provenance, never from this screen.
 */

export function FocusDeviceSetup({ onDone }: { onDone?: () => void }) {
  const t = useTranslations("parent.focus.deviceSetup");
  const agent = useFocusAgent();
  const [step, setStep] = React.useState<SetupStep>(
    // An already-enrolled device (Pad zero-touch or a previous pairing)
    // skips straight to the protection stage.
    agent.enrolled ? { step: "protection" } : INITIAL_SETUP_STEP,
  );
  const [code, setCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const submit = React.useCallback(async () => {
    const normalized = normalizePairingCode(code);
    if (busy || normalized.length === 0) return;
    setBusy(true);
    try {
      const result = await agent.pairDevice(normalized);
      setStep(afterPairAttempt(result));
    } finally {
      setBusy(false);
    }
  }, [busy, code, agent]);

  return (
    <MobileThemeProvider tone="adult">
      <View style={s.page} testID="focus-device-setup-root">
      <MobileHeader title={t("title")} />
      {step.step === "enter_code" ? (
        <View style={s.card}>
          <Text style={s.body}>{t("subtitle")}</Text>
          <Text style={s.label}>{t("codeLabel")}</Text>
          <TextInput
            style={s.codeInput}
            value={code}
            onChangeText={setCode}
            autoCapitalize="characters"
            autoCorrect={false}
            autoFocus
            accessibilityLabel={t("codeLabel")}
            placeholder={t("codePlaceholder")}
            placeholderTextColor={C.muted}
            testID="focus-setup-code"
          />
          {step.error ? (
            <Text style={s.error} accessibilityLiveRegion="assertive">
              {t(`error.${step.error.key}` as never)}
              {step.error.sameCodeRetry ? ` ${t("error.retrySame")}` : ""}
            </Text>
          ) : null}
          <MobileButton
            label={busy ? t("connecting") : t("codeContinue")}
            onPress={submit}
          />
        </View>
      ) : null}

      {step.step === "waiting_confirm" ? (
        <View style={s.card}>
          <Text style={s.cardTitle}>
            {step.learnerFirstName
              ? t("waiting.title", { learner: step.learnerFirstName })
              : t("waiting.titleNoName")}
          </Text>
          <Text style={s.body}>{t("waiting.body")}</Text>
          <MobileButton
            label={t("waiting.continue")}
            onPress={() => setStep({ step: "protection" })}
          />
        </View>
      ) : null}

      {step.step === "protection" ? (
        <ProtectionSetupCard
          onReady={() => setStep({ step: "ready" })}
          sync={agent.sync}
          managementMode={agent.capabilityReport?.managementMode ?? null}
        />
      ) : null}

      {step.step === "ready" ? (
        <View style={s.card}>
          <Text style={s.cardTitle}>{t("ready.title")}</Text>
          <Text style={s.body}>{t("ready.body")}</Text>
          {onDone ? <MobileButton label={t("ready.done")} onPress={onDone} /> : null}
        </View>
      ) : null}
      </View>
    </MobileThemeProvider>
  );
}

/* ------------------------- protection stage ------------------------- */

function ProtectionSetupCard({
  onReady, sync, managementMode,
}: {
  onReady: () => void;
  sync: () => Promise<void>;
  managementMode: string | null;
}) {
  const t = useTranslations("parent.focus.deviceSetup");
  if (managementMode === "aivo_pad") {
    // D12: read-only — Pad authority is server enrollment provenance (F07);
    // nothing on this screen can grant or test it into existence.
    return (
      <View style={s.card}>
        <Text style={s.cardTitle}>{t("protection.pad.title")}</Text>
        <Text style={s.body}>{t("protection.pad.body")}</Text>
        <MobileButton label={t("protection.continue")} onPress={onReady} />
      </View>
    );
  }
  if (Platform.OS === "android") return <AndroidProtectionCard onReady={onReady} sync={sync} />;
  if (Platform.OS === "ios") return <IosProtectionCard onReady={onReady} sync={sync} />;
  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>{t("protection.title")}</Text>
      <Text style={s.body}>{t("protection.moduleAbsent")}</Text>
      <MobileButton label={t("protection.continue")} onPress={onReady} />
    </View>
  );
}

/**
 * Android (D10–D11): a REAL lock-and-release test through the same native
 * primitives sessions use. Managed devices prove LOCKED; personal devices go
 * through the OS pinning confirmation (decline = a supported choice — shown
 * as "not now", retryable, never an error and never a pass). The verdict is
 * recorded natively (recordFocusTestResult — keyed to build/patch/owner,
 * F09) and synced so the parent's device card shows the honest result.
 */
function AndroidProtectionCard({ onReady, sync }: { onReady: () => void; sync: () => Promise<void> }) {
  const t = useTranslations("parent.focus.deviceSetup");
  const snapshot = React.useMemo(() => getCapabilitySnapshot(), []);
  const managed = snapshot?.isDeviceOwner === true;
  const [testing, setTesting] = React.useState(false);
  const [verdict, setVerdict] = React.useState<AndroidTestVerdict | null>(null);

  const runTest = React.useCallback(async () => {
    if (testing) return;
    setTesting(true);
    setVerdict(null);
    try {
      // Typed against the contract mirror so the tier literals are
      // drift-locked against the FocusCapability union (truth-lint rule B).
      const requested: FocusCapability = managed ? "managed_android_lock_task" : "android_screen_pinning";
      // The test rides the SAME native duration safety as a session: a
      // bound operation with a short deadline, so an interrupted test
      // self-releases through the native watchdog/reconcile (F09).
      const engage = await engageFocus(requested, {
        operationId: `protection-test-${Date.now()}`,
        deadlineEpochMs: Date.now() + 2 * 60_000,
      });
      let releaseReleased = false;
      let releaseVerified = false;
      try {
        const release = await releaseFocus();
        releaseReleased = release.released;
        releaseVerified = release.verified;
      } catch {
        // Typed native release failure: verdict stays release_failed when
        // the engage had verified; the state itself is re-read below.
      }
      const result = androidTestVerdict({
        requestedManaged: managed,
        engageVerified: engage.verified,
        engagedState: engage.lockTaskModeState,
        releaseReleased,
        releaseVerified,
      });
      setVerdict(result);
      // Persist the REAL outcome natively (never upgraded, invalidated on
      // build/patch/owner change) and sync so the server report reflects it.
      recordFocusTestResult(result.passed, result.testedCapability);
      await sync().catch(() => {});
    } finally {
      setTesting(false);
    }
  }, [testing, managed, sync]);

  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>{t("protection.title")}</Text>
      <Text style={s.body}>
        {managed ? t("protection.bodyAndroidManaged") : t("protection.bodyAndroid")}
      </Text>
      {verdict ? (
        <Text
          style={verdict.passed ? s.notice : verdict.failure === "cancelled_or_pending" ? s.hint : s.error}
          accessibilityLiveRegion="polite"
          testID="focus-setup-android-verdict"
        >
          {verdict.passed
            ? t("protection.result.passed")
            : verdict.failure === "cancelled_or_pending"
              ? t("protection.result.cancelled")
              : verdict.failure === "release_failed"
                ? t("protection.result.releaseFailed")
                : t("protection.result.engageFailed")}
        </Text>
      ) : null}
      <MobileButton
        label={testing ? t("protection.testing") : verdict ? t("protection.testAgainCta") : t("protection.testCta")}
        onPress={runTest}
      />
      <MobileButton
        variant="outline"
        label={verdict?.passed ? t("protection.continue") : t("protection.skip")}
        onPress={onReady}
      />
    </View>
  );
}

/**
 * iOS (D05–D09): authorization → app/website choices → the bounded shield
 * self-test (Code 4's honest verdict: read-back + schedule + extension +
 * verified clear). Every state rendered is the OS's answer; a missing
 * native module (Expo Go) gets honest in-app-only guidance.
 */
function IosProtectionCard({ onReady, sync }: { onReady: () => void; sync: () => Promise<void> }) {
  const t = useTranslations("parent.focus.deviceSetup");
  const [capability, setCapability] = React.useState<IosFocusCapabilityResult | null>(null);
  const [busy, setBusy] = React.useState<null | "authorize" | "picker" | "test">(null);
  const [authError, setAuthError] = React.useState<string | null>(null);
  const [test, setTest] = React.useState<IosShieldTestResult | null>(null);

  const refresh = React.useCallback(async () => {
    setCapability(await iosGetCapability().catch(() => null));
  }, []);
  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  const authorize = React.useCallback(
    async (mode: "child" | "individual") => {
      if (busy) return;
      setBusy("authorize");
      setAuthError(null);
      try {
        await iosRequestAuthorization(mode);
      } catch (error) {
        const code = toAivoFocusError(error).code;
        setAuthError(
          code === "E_FC_DENIED"
            ? t("protection.ios.authorize.denied")
            : code === "E_FC_RESTRICTED"
              ? t("protection.ios.authorize.restricted")
              : t("protection.ios.authorize.failed"),
        );
      } finally {
        await refresh();
        setBusy(null);
      }
    },
    [busy, refresh, t],
  );

  const pick = React.useCallback(async () => {
    if (busy) return;
    setBusy("picker");
    try {
      await iosPresentPicker();
      // A previous test spoke for a DIFFERENT selection; the native store
      // invalidates its evidence, and the stale local verdict goes with it.
      setTest(null);
    } catch {
      // Cancelled picker: nothing changed — nothing to show.
    } finally {
      await refresh();
      setBusy(null);
    }
  }, [busy, refresh]);

  const runTest = React.useCallback(async () => {
    if (busy) return;
    setBusy("test");
    try {
      setTest(await iosRunShieldTest());
      await sync().catch(() => {});
    } catch (error) {
      const code = toAivoFocusError(error).code;
      setTest({
        passed: false,
        shieldAsserted: false,
        shieldVerified: false,
        monitorScheduled: false,
        extensionResponded: null,
        clearVerified: null,
        checkedAt: Date.now(),
        failureCategory: code === "E_NO_SELECTION" ? "no_selection" : code,
      });
    } finally {
      await refresh();
      setBusy(null);
    }
  }, [busy, refresh, sync]);

  if (!iosNativeAvailable()) {
    return (
      <View style={s.card}>
        <Text style={s.cardTitle}>{t("protection.title")}</Text>
        <Text style={s.body}>{t("protection.moduleAbsent")}</Text>
        <MobileButton label={t("protection.continue")} onPress={onReady} />
      </View>
    );
  }

  const authorized =
    capability?.authorization === "approved_child" || capability?.authorization === "approved_individual";
  const selectionCount = capability?.selection
    ? capability.selection.apps + capability.selection.categories + capability.selection.domains
    : 0;

  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>{t("protection.title")}</Text>
      <Text style={s.body}>{t("protection.bodyIos")}</Text>

      {!authorized ? (
        <View style={{ gap: 8 }}>
          <Text style={s.label}>{t("protection.ios.authorize.title")}</Text>
          <Text style={s.hint}>{t("protection.ios.authorize.body")}</Text>
          {capability?.authorization === "denied" ? (
            <Text style={s.error}>{t("protection.ios.authorize.denied")}</Text>
          ) : capability?.authorization === "restricted" ? (
            <Text style={s.error}>{t("protection.ios.authorize.restricted")}</Text>
          ) : null}
          {authError ? (
            <Text style={s.error} accessibilityLiveRegion="assertive">{authError}</Text>
          ) : null}
          <MobileButton
            label={busy === "authorize" ? t("protection.ios.authorize.working") : t("protection.ios.authorize.childCta")}
            onPress={() => authorize("child")}
          />
          <MobileButton
            variant="outline"
            label={t("protection.ios.authorize.individualCta")}
            onPress={() => authorize("individual")}
          />
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          <Text style={s.notice}>{t("protection.ios.authorize.authorized")}</Text>
          <Text style={s.hint}>
            {selectionCount > 0
              ? t("protection.ios.picker.counts", {
                  apps: capability?.selection?.apps ?? 0,
                  categories: capability?.selection?.categories ?? 0,
                  websites: capability?.selection?.domains ?? 0,
                })
              : t("protection.ios.picker.none")}
          </Text>
          <MobileButton
            variant="outline"
            label={busy === "picker" ? t("protection.ios.picker.working") : t("protection.ios.picker.cta")}
            onPress={pick}
          />
          {test ? (
            <Text
              style={test.passed ? s.notice : s.error}
              accessibilityLiveRegion="polite"
              testID="focus-setup-ios-verdict"
            >
              {test.passed
                ? t("protection.result.iosPassed")
                : test.failureCategory === "no_selection"
                  ? t("protection.ios.picker.none")
                  : t(`protection.result.ios.${iosTestFailureKey(test.failureCategory)}` as never)}
            </Text>
          ) : null}
          {selectionCount > 0 ? (
            <MobileButton
              label={busy === "test" ? t("protection.testing") : test ? t("protection.testAgainCta") : t("protection.ios.testCta")}
              onPress={runTest}
            />
          ) : null}
        </View>
      )}
      <MobileButton
        variant="outline"
        label={test?.passed ? t("protection.continue") : t("protection.skip")}
        onPress={onReady}
      />
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, padding: 16, gap: 12 },
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.borderSoft, borderRadius: 12, padding: 16, gap: 10 },
  cardTitle: { fontFamily: FONT.heading, fontSize: 18, color: C.ink },
  label: { fontFamily: FONT.adult, fontWeight: "800", fontSize: 16, color: C.ink },
  body: { fontFamily: FONT.adult, fontSize: 16, color: C.ink2, lineHeight: 24 },
  hint: { fontFamily: FONT.adult, fontSize: 16, color: C.muted, lineHeight: 24 },
  notice: { fontFamily: FONT.adult, fontWeight: "700", fontSize: 16, color: C.infoInkOcean },
  error: { fontFamily: FONT.adult, fontWeight: "700", fontSize: 16, color: C.dangerInk },
  codeInput: {
    borderWidth: 1.5, borderColor: C.border, borderRadius: 8,
    paddingHorizontal: 14, paddingVertical: 12, fontFamily: FONT.heading,
    fontSize: 22, letterSpacing: 4, color: C.ink, textAlign: "center",
    backgroundColor: C.card, minHeight: 52,
  },
});
