/**
 * Phase B — trust before any learner data (A2 board: B1–B5).
 * Multi-export screen file (precedent: screens/AuthScreens.tsx).
 * INVARIANT enforced here and in the machine: no learner API call exists on
 * or above these screens; the CTA on B2 stays disabled until the affirmative
 * checkbox is checked; the B3 toggle defaults OFF.
 */
import * as React from "react";
import { Pressable, View } from "react-native";
import { Text } from "../../../components/ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { Card } from "@mobile/components/ui";
import { useTranslations } from "@mobile/i18n";
import type { ActivationApiClient, ConsentAffirmation } from "../api/activationApi";
import { announce, MIN_TARGET } from "../accessibility/a11y";
import { emitActivationEvent } from "../analytics/events";
import { ActivationScaffold, StepHeading } from "../components/ActivationScaffold";
import { ChoiceCard, ConsentCheck, ToggleRow } from "../components/bits";

type Authority = "parent" | "caregiver" | "professional";

/** B1 — parental authority confirmation. */
export function AuthorityScreen(p: { onConfirmed: (a: Authority) => void; onBack: () => void }) {
  const t = useTranslations("activation.authority");
  const [choice, setChoice] = React.useState<Authority>("parent");
  React.useEffect(() => emitActivationEvent("activation_step_viewed", { step: "authority" }), []);
  return (
    <ActivationScaffold
      testID="act-authority-screen"
      onBack={p.onBack}
      progress={{ current: 1, total: 3, label: t("progress", { current: 1, total: 3 }) }}
      cta={{ label: t("confirm"), onPress: () => p.onConfirmed(choice), testID: "act-authority-confirm" }}
    >
      <StepHeading title={t("title")} sub={t("sub")} />
      <View style={{ gap: 9, marginTop: 18 }} accessibilityRole="radiogroup">
        <ChoiceCard title={t("parent")} sub={t("parentSub")} selected={choice === "parent"} onPress={() => setChoice("parent")} testID="act-authority-parent" />
        <ChoiceCard title={t("caregiver")} sub={t("caregiverSub")} selected={choice === "caregiver"} onPress={() => setChoice("caregiver")} testID="act-authority-caregiver" />
        <ChoiceCard title={t("professional")} sub={t("professionalSub")} selected={choice === "professional"} onPress={() => setChoice("professional")} testID="act-authority-professional" />
      </View>
    </ActivationScaffold>
  );
}

/** B2 — COPPA consent with plain-language data-use summary.
 *
 * ADAPTED (see api/activationApi.ts §1): this screen captures the VERSIONED
 * LOCAL AFFIRMATION — nothing is transmitted here, because no learner exists
 * yet and this platform's consent rows are learner-keyed. The server grant
 * happens atomically with learner creation at C1. The invariant the design
 * demands — consent before any learner data — is therefore literal: at this
 * point there is no learner data anywhere.
 */
export function CoppaConsentScreen(p: {
  api: Pick<ActivationApiClient, "recordConsentAffirmation" | "getCurrentPolicyVersions">;
  authority: Authority;
  aiProcessingAllowed?: boolean; // re-affirm path may carry a prior choice
  onGranted: (r: ConsentAffirmation) => void;
  onDeclined: () => void;
  onPolicy: () => void;
  onBack: () => void;
}) {
  const t = useTranslations("activation.coppa");
  const [checked, setChecked] = React.useState(false); // affirmative: starts unchecked
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [version, setVersion] = React.useState<string>("");
  React.useEffect(() => {
    emitActivationEvent("activation_step_viewed", { step: "coppa" });
    p.api.getCurrentPolicyVersions().then((v) => setVersion(v.privacy)).catch(() => setVersion(""));
  }, [p.api]);

  const grant = async () => {
    if (!checked) {
      announce(t("errorAnnounce"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await p.api.recordConsentAffirmation({
        authority: p.authority,
        aiProcessingAllowed: p.aiProcessingAllowed ?? false,
      });
      emitActivationEvent("activation_consent_granted", { policyVersion: res.policyVersion, aiAllowed: res.aiProcessingAllowed });
      p.onGranted(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("errorAnnounce"));
      announce(t("errorAnnounce"));
    } finally {
      setBusy(false);
    }
  };

  const rows: Array<{ key: string; good: boolean }> = [
    { key: "collect", good: true },
    { key: "control", good: true },
    { key: "never", good: false },
  ];
  return (
    <ActivationScaffold
      testID="act-coppa-screen"
      onBack={p.onBack}
      progress={{ current: 2, total: 3, label: "2 of 3" }}
      cta={{ label: t("agree"), onPress: grant, disabled: !checked, loading: busy, testID: "act-coppa-agree", accessibilityHint: t("errorAnnounce") }}
      secondary={{
        label: t("notReady"),
        onPress: () => {
          emitActivationEvent("activation_consent_declined", { stage: "coppa" });
          p.onDeclined();
        },
        testID: "act-coppa-decline",
      }}
    >
      <StepHeading title={t("title")} />
      <View style={{ gap: 8, marginTop: 14 }}>
        {rows.map((r) => (
          <View key={r.key} style={{ flexDirection: "row", gap: 10, backgroundColor: C.slateSurface, borderWidth: 1, borderColor: C.borderSoft, borderRadius: RADIUS.lg, padding: 12 }}>
            <Text style={{ fontSize: 13, fontWeight: "800", color: r.good ? C.successInkGreen : C.dangerInk }}>{r.good ? "✓" : "✕"}</Text>
            <Text style={{ flex: 1, fontSize: 12.5, lineHeight: 19, color: C.ink2, fontWeight: "600" }}>{t(r.key)}</Text>
          </View>
        ))}
      </View>
      <Pressable onPress={p.onPolicy} accessibilityRole="link" testID="act-coppa-policy" style={{ minHeight: MIN_TARGET, justifyContent: "center" }}>
        <Text style={{ fontSize: 12, fontWeight: "800", color: C.primary }}>{t("policyLink", { version: version || "…" })}</Text>
      </Pressable>
      <ConsentCheck label={t("checkboxPreLearner")} checked={checked} onToggle={() => setChecked((v) => !v)} testID="act-coppa-checkbox" />
      {error ? (
        <Text accessibilityLiveRegion="polite" style={{ marginTop: 10, fontSize: 12.5, fontWeight: "700", color: C.dangerInk }}>
          {error}
        </Text>
      ) : null}
    </ActivationScaffold>
  );
}

/** B3 — separate third-party AI processing disclosure (toggle OFF by default). */
export function AiDisclosureScreen(p: { onDecided: (allowed: boolean) => void; onBack?: () => void }) {
  const t = useTranslations("activation.ai");
  const [allowed, setAllowed] = React.useState(false);
  React.useEffect(() => emitActivationEvent("activation_step_viewed", { step: "aiDisclosure" }), []);
  const rows = ["who", "what", "why", "kept", "undo"] as const;
  return (
    <ActivationScaffold
      testID="act-ai-screen"
      onBack={p.onBack}
      progress={{ current: 3, total: 3, label: "3 of 3" }}
      cta={{
        label: t("save"),
        onPress: () => {
          if (!allowed) emitActivationEvent("activation_consent_declined", { stage: "ai" });
          p.onDecided(allowed);
        },
        testID: "act-ai-save",
      }}
    >
      <StepHeading title={t("title")} sub={t("sub")} />
      <View style={{ borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.xl, overflow: "hidden", marginTop: 14 }}>
        {rows.map((k, i) => (
          <View key={k} style={{ flexDirection: "row", borderTopWidth: i === 0 ? 0 : 1, borderTopColor: C.borderSoft }}>
            <Text style={{ width: 86, padding: 10, backgroundColor: C.slateSurface, fontSize: 12, fontWeight: "800", color: C.muted }}>{t(k)}</Text>
            <Text style={{ flex: 1, padding: 10, fontSize: 12, lineHeight: 18, fontWeight: "600", color: C.ink2 }}>{t(`${k}Value`)}</Text>
          </View>
        ))}
      </View>
      <View style={{ marginTop: 12 }}>
        <ToggleRow title={t("toggle")} value={allowed} onChange={setAllowed} testID="act-ai-toggle" />
      </View>
    </ActivationScaffold>
  );
}

/** B4 — declined-AI explanation (full experience, first-party models only). */
export function AiDeclinedScreen(p: { learnerName: string | null; onContinue: () => void }) {
  const t = useTranslations("activation.ai");
  return (
    <ActivationScaffold
      testID="act-ai-declined-screen"
      cta={{ label: t("declinedCta"), onPress: p.onContinue, testID: "act-ai-declined-continue" }}
    >
      <StepHeading title={t("declinedTitle")} sub={t("declinedBody", { name: p.learnerName ?? "Your learner" })} />
    </ActivationScaffold>
  );
}

/** B5 — the versioned affirmation record. Honestly labeled: the durable
 * server consent row is written the moment the learner profile is created
 * (C1), and this screen says so — it never presents a local record as one. */
export function ConsentReceiptScreen(p: { receipt: ConsentAffirmation; onContinue: () => void }) {
  const t = useTranslations("activation.receipt");
  const rows: Array<[string, string]> = [
    [t("policyVersion"), `${p.receipt.policyVersion} · ${p.receipt.coppaVersion}`],
    [t("granted"), new Date(p.receipt.affirmedAt).toLocaleString()],
    [t("partnerAi"), p.receipt.aiProcessingAllowed ? t("allowed") : t("notAllowed")],
  ];
  return (
    <ActivationScaffold
      testID="act-receipt-screen"
      cta={{ label: t("continue"), onPress: p.onContinue, testID: "act-receipt-continue" }}
    >
      <Card style={{ marginTop: 20 }} testID="act-receipt-card">
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ fontFamily: FONT.heading, fontWeight: "600", fontSize: 17, color: C.ink }}>{t("title")}</Text>
          <View style={{ backgroundColor: C.successWashStrong, borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 3 }}>
            <Text style={{ fontSize: 10.5, fontWeight: "800", color: C.successInkGreen }}>{t("saved")}</Text>
          </View>
        </View>
        <View style={{ gap: 6, marginTop: 12 }}>
          {rows.map(([k, v]) => (
            <View key={k} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
              <Text style={{ fontSize: 12, fontWeight: "600", color: C.muted }}>{k}</Text>
              <Text style={{ fontSize: 12, fontWeight: "700", color: C.ink2 }}>{v}</Text>
            </View>
          ))}
        </View>
        <Text style={{ marginTop: 8, fontSize: 11.5, fontWeight: "600", color: C.muted, lineHeight: 17 }}>{t("bindingNote")}</Text>
        <Text style={{ marginTop: 8, fontSize: 12, fontWeight: "800", color: C.primary }}>{t("revokeNote")}</Text>
      </Card>
    </ActivationScaffold>
  );
}
