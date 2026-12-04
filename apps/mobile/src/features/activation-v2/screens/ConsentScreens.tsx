/**
 * Phase B — trust before any learner data (A2 board: B1, B2, B5).
 * Multi-export screen file (precedent: screens/AuthScreens.tsx).
 * INVARIANT enforced here and in the machine: no learner API call exists on
 * or above these screens; the CTA on B2 stays disabled until the affirmative
 * checkbox is checked.
 *
 * ONE consent (product owner decision 2026-12-03): B2 states the data use AND
 * the AI use — AI models create the child's lessons and baseline assessment
 * and work with the assessments the parent provides, and until Aivo's own
 * models are qualified a third-party AI provider runs them (named in the
 * subprocessor list, not in this copy: scripts/check-public-claims.mjs).
 * Agreeing covers third-party AI; the former separate B3 toggle
 * (and its B4 declined screen) is gone. Parents can still turn third-party AI
 * off in Privacy settings.
 */
import * as React from "react";
import { Pressable, View } from "react-native";
import { Text } from "../../../components/ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { Card } from "@mobile/components/ui";
import { useTranslations } from "@mobile/i18n";
import type { ActivationApiClient, ConsentAffirmation } from "../api/activationApi";
import { announce, MIN_TARGET } from "../accessibility/a11y";
import { scopeIncludesThirdPartyAi } from "@/lib/consent/enrollment-ai-consent";
import { emitActivationEvent } from "../analytics/events";
import { ActivationScaffold, StepHeading } from "../components/ActivationScaffold";
import { ChoiceCard, ConsentCheck } from "../components/bits";
import { AiUseDisclosureNative } from "../../../components/consent/AiUseDisclosureNative";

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
      progress={{ current: 1, total: 2, label: t("progress", { current: 1, total: 2 }) }}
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

/** B2 — COPPA consent with plain-language data-use summary and the AI-use
 * disclosure; the one agreement records the enrollment scope, third-party AI
 * included.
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
  onGranted: (r: ConsentAffirmation) => void;
  onDeclined: () => void;
  onPolicy: () => void;
  onBack: () => void;
}) {
  const t = useTranslations("activation.coppa");
  const tAuthority = useTranslations("activation.authority");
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
      const res = await p.api.recordConsentAffirmation({ authority: p.authority });
      emitActivationEvent("activation_consent_granted", { policyVersion: res.policyVersion });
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
      progress={{ current: 2, total: 2, label: tAuthority("progress", { current: 2, total: 2 }) }}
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
      <AiUseDisclosureNative
        testID="act-coppa-ai-disclosure"
        style={{ marginTop: 12, backgroundColor: C.slateSurface, borderWidth: 1, borderColor: C.borderSoft, borderRadius: RADIUS.lg, padding: 12 }}
      />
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

/** B5 — the versioned affirmation record. Honestly labeled: the durable
 * server consent row is written the moment the learner profile is created
 * (C1), and this screen says so — it never presents a local record as one. */
export function ConsentReceiptScreen(p: { receipt: ConsentAffirmation; onContinue: () => void }) {
  const t = useTranslations("activation.receipt");
  const rows: Array<[string, string]> = [
    [t("policyVersion"), `${p.receipt.policyVersion} · ${p.receipt.coppaVersion}`],
    [t("granted"), new Date(p.receipt.affirmedAt).toLocaleString()],
    [t("partnerAi"), scopeIncludesThirdPartyAi(p.receipt.scope) ? t("allowed") : t("notAllowed")],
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
