import * as React from "react";
import { View, Text, Pressable, TextInput, Image, ScrollView, ActivityIndicator, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT_CTA, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { PinPad } from "@mobile/components/PinPad";
import { AssessmentForm } from "@mobile/components/AssessmentForm";
import { Baseline } from "@mobile/screens/Baseline";
import { useTranslations } from "@mobile/i18n";
import { useApp } from "@mobile/AppContext";
import { api, useResult } from "@mobile/shared";
import type { BrainProfile } from "@mobile/shared";

const CLOUD = require("@assets/cloud-coach.png");
const GRADES: { key: string; label: string }[] = [
  { key: "preK", label: "Pre-K (3–4)" }, { key: "k2", label: "K–2 (5–7)" }, { key: "g35", label: "3–5 (8–10)" },
  { key: "g68", label: "6–8 (11–13)" }, { key: "g912", label: "9–12 (14–18)" },
];
const IEPS: { key: string; label: string }[] = [
  { key: "yes", label: "Yes" }, { key: "no", label: "No" }, { key: "unsure", label: "Not sure" },
];

type Phase = "addLearner" | "assessment" | "baseline" | "review" | "pin";

/**
 * First-run onboarding — now a REAL, persisted flow (web parity): creates a
 * guardian-scoped learner, threads its id through the SHARED assessment, shows the
 * derived Brain profile for consent (records approveBrainClone), and persists the
 * stage PIN. Requires an authenticated parent session (token); there is no mock
 * fallback — a 401/echo surfaces as an error rather than fake success.
 */
export function Onboarding({ onDone, onCancel, initialLearnerId, initialName }: { onDone: () => void; onCancel: () => void; initialLearnerId?: string; initialName?: string }) {
  const t = useTranslations("mobile.pages.onboarding");
  // The signed-in guardian is the respondent — their session role is what the
  // assessment submission's `relationship` is attributed to.
  const { role } = useApp();
  // When a guardian arrives from an accepted invite, the learner is already
  // provisioned — skip "add learner" and start at the shared assessment.
  const [phase, setPhase] = React.useState<Phase>(initialLearnerId ? "assessment" : "addLearner");
  const [name, setName] = React.useState(initialName ?? "");
  const [grade, setGrade] = React.useState<string | null>(null);
  const [iep, setIep] = React.useState<string | null>(null);
  const [learnerId, setLearnerId] = React.useState<string>(initialLearnerId ?? "");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState(false);
  const who = name.trim() || t("yourLearner");

  const createLearner = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    setErr(false);
    const res = await api.createLearner({ firstName: name.trim(), grade: grade ?? undefined, iep: iep ?? undefined });
    setBusy(false);
    if (res.status === "success" && res.data) { setLearnerId(res.data.id); setPhase("assessment"); }
    else setErr(true);
  };

  if (phase === "assessment") {
    // The baseline phase is gated behind AssessmentForm's explicit submit
    // tail: onComplete fires only from the submitted panel — i.e. after
    // api.submitAssessment was durably accepted (or the form is showing its
    // honest retry/queued state instead). A section save alone can never
    // advance the flow to "baseline".
    return (
      <View style={{ flex: 1, backgroundColor: "#fff" }}>
        <Header onCancel={onCancel} />
        <AssessmentForm
          learnerId={learnerId}
          learnerName={who}
          respondentRole={role}
          continueLabel={t("startDiscovery")}
          onComplete={() => setPhase("baseline")}
        />
      </View>
    );
  }
  if (phase === "baseline") {
    return (
      <View style={{ flex: 1, backgroundColor: "#fff" }}>
        <Header onCancel={onCancel} />
        <Baseline learnerId={learnerId} name={who} onComplete={() => setPhase("review")} />
      </View>
    );
  }
  if (phase === "review") {
    return <ReviewStep learnerId={learnerId} who={who} onBack={() => setPhase("assessment")} onApproved={() => setPhase("pin")} />;
  }
  if (phase === "pin") {
    return <PinStep learnerId={learnerId} who={who} onDone={onDone} onBack={() => setPhase("review")} />;
  }

  // Phase: add learner
  return (
    <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <View style={s.top}>
        <Text style={s.brand}>AIVO Learning</Text>
        <Pressable onPress={onCancel}><Text style={s.later}>{t("maybeLater")}</Text></Pressable>
      </View>
      <View style={s.card}>
        <View style={s.iconChip}><Icon name="learners" size={18} color={C.primary} /></View>
        <Text style={s.eyebrow}>{t("addLearnerEyebrow")}</Text>
        <Text style={s.title}>{t("whoSupporting")}</Text>
        <Text style={s.sub}>{t("basicsSub")}</Text>

        <Text style={s.label}>{t("firstNameLabel")}</Text>
        <TextInput value={name} onChangeText={setName} placeholder={t("firstNamePlaceholder")} placeholderTextColor={C.slateMutedLight} style={s.input} />

        <Text style={s.label}>{t("gradeBandLabel")}</Text>
        <View style={s.wrap}>{GRADES.map((g) => <Chip key={g.key} label={t(g.key)} active={grade === g.key} onPress={() => setGrade(g.key)} />)}</View>

        <Text style={s.label}>{t("iepLabel")}</Text>
        <View style={s.wrap}>{IEPS.map((o) => <Chip key={o.key} label={t(o.key)} active={iep === o.key} onPress={() => setIep(o.key)} />)}</View>

        <View style={s.privacy}>
          <Icon name="lock" size={14} color={C.teal} />
          <Text style={s.privacyText}>{t("privacy")}</Text>
        </View>
        {err ? <Text style={s.error}>{t("addError")}</Text> : null}
        <Cta label={busy ? t("adding") : `${t("continueToAssessment")}  →`} disabled={!name.trim() || busy} onPress={createLearner} />
      </View>
    </ScrollView>
  );
}

/** Brain review — loads the REAL derived profile, records verifiable COPPA
 *  consent, then flips the Brain-Clone teach gate (web brain-review parity). */
function ReviewStep({ learnerId, who, onBack, onApproved }: { learnerId: string; who: string; onBack: () => void; onApproved: () => void }) {
  const t = useTranslations("mobile.pages.onboarding");
  const brain = useResult(() => api.getBrainProfile(learnerId), [learnerId]);
  const [consent, setConsent] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState(false);

  const approve = async () => {
    if (!consent || busy) return;
    setBusy(true);
    setErr(false);
    // The guardian's on-screen check IS the verifiable-consent action (signed_form).
    // Without a persisted consent row the orchestrator rejects every tutor turn with
    // coppa_consent_required (409), so both writes must succeed before advancing.
    const consentRes = await api.grantConsent(learnerId, undefined, "signed_form");
    if (consentRes.status !== "success") {
      setBusy(false);
      setErr(true);
      return;
    }
    const res = await api.approveBrainClone(learnerId);
    setBusy(false);
    if (res.status === "success") onApproved();
    else setErr(true);
  };

  const b: BrainProfile | undefined = brain.status === "success" ? brain.data : undefined;
  const superpowers = b?.superpowers?.length ? b.superpowers : b?.motivators ?? [];
  const supportAreas = b?.supportAreas ?? [];

  return (
    <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
      <View style={s.card}>
        <Image source={CLOUD} style={s.brain} />
        <Text style={[s.title, { textAlign: "center" }]}>{t("meetBrain", { who })}</Text>
        <Text style={[s.sub, { textAlign: "center" }]}>{t("brainSub")}</Text>

        {brain.status === "loading" ? (
          <View style={{ padding: 24 }}><ActivityIndicator color={C.primary} /></View>
        ) : brain.status === "error" ? (
          <Text style={s.error}>{t("profileError")}</Text>
        ) : (
          <View style={s.brainGrid}>
            <View style={[s.brainCol, { backgroundColor: C.successWash, borderColor: C.successBorder }]}>
              <Text style={[s.brainHead, { color: C.teal }]}>✦ {t("superpowers")}</Text>
              {(superpowers.length ? superpowers : [t("discoverTogether")]).slice(0, 4).map((x, i) => <Text key={`${x}-${i}`} style={s.brainItem}>• {x}</Text>)}
            </View>
            <View style={[s.brainCol, { backgroundColor: C.warnWash, borderColor: C.warnBorderSand }]}>
              <Text style={[s.brainHead, { color: C.warnInk }]}>◇ {t("supportAreas")}</Text>
              {(supportAreas.length ? supportAreas : [t("setDuringLessons")]).slice(0, 4).map((x, i) => <Text key={`${x}-${i}`} style={s.brainItem}>• {x}</Text>)}
            </View>
          </View>
        )}

        <Pressable onPress={() => setConsent((c) => !c)} style={s.consent}>
          <View style={[s.check, consent && { backgroundColor: C.primary, borderColor: C.primary }]}>{consent ? <Icon name="check" size={13} color="#fff" strokeWidth={2.6} /> : null}</View>
          <Text style={s.consentText}>{t("consentText", { who })}</Text>
        </Pressable>
        {err ? <Text style={s.error}>{t("approvalError")}</Text> : null}
        <Cta label={busy ? t("creating") : t("approveCreate")} disabled={!consent || busy} onPress={approve} />
        <Back onPress={onBack} />
      </View>
    </ScrollView>
  );
}

/** Create PIN — persists the learner's stage PIN, then completes onboarding. */
function PinStep({ learnerId, who, onDone, onBack }: { learnerId: string; who: string; onDone: () => void; onBack: () => void }) {
  const t = useTranslations("mobile.pages.onboarding");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState(false);

  const savePin = async (pin: string) => {
    if (busy) return;
    setBusy(true);
    setErr(false);
    const res = await api.setLearnerPin(learnerId, pin);
    setBusy(false);
    if (res.status === "success") onDone();
    else setErr(true);
  };

  return (
    <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
      <View style={s.card}>
        <Image source={CLOUD} style={[s.brain, { width: 86, height: 86 }]} />
        <Text style={[s.title, { textAlign: "center" }]}>{t("createPin", { who })}</Text>
        <Text style={[s.sub, { textAlign: "center", marginBottom: 18 }]}>{t("pinSub", { who })}</Text>
        <PinPad onComplete={savePin} />
        {busy ? <View style={{ marginTop: 12 }}><ActivityIndicator color={C.primary} /></View> : null}
        {err ? <Text style={s.error}>{t("pinError")}</Text> : null}
        <Back onPress={onBack} />
      </View>
    </ScrollView>
  );
}

function Header({ onCancel }: { onCancel: () => void }) {
  const t = useTranslations("mobile.pages.onboarding");
  return (
    <View style={[s.top, { paddingHorizontal: 18, paddingTop: 14 }]}>
      <Text style={s.brand}>AIVO Learning</Text>
      <Pressable onPress={onCancel}><Text style={s.later}>{t("saveExit")}</Text></Pressable>
    </View>
  );
}
function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[s.chip, active && { borderColor: C.primary, backgroundColor: C.primaryWash }]}>
      <Text style={[s.chipText, active && { color: C.primary }]}>{label}</Text>
    </Pressable>
  );
}
function Cta({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={disabled ? undefined : onPress} accessibilityRole="button" style={[s.cta, disabled && { opacity: 0.45 }, !disabled && shadowPurple(10)]}>
      <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.ctaGrad}><Text style={s.ctaText}>{label}</Text></LinearGradient>
    </Pressable>
  );
}
function Back({ onPress }: { onPress: () => void }) {
  const t = useTranslations("mobile.pages.onboarding");
  return <Pressable onPress={onPress} style={s.backWrap}><Text style={s.backText}>{t("back")}</Text></Pressable>;
}

const s = StyleSheet.create({
  scroll: { flexGrow: 1, padding: 18, paddingBottom: 36 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 16 },
  brand: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 18, color: C.primary },
  later: { fontWeight: "800", fontSize: 13.5, color: C.slateMuted },
  card: { backgroundColor: "#fff", borderRadius: RADIUS.card, padding: 20, ...shadow(10) },
  iconChip: { width: 44, height: 44, borderRadius: RADIUS.md, backgroundColor: C.primaryWash, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  eyebrow: { fontWeight: "800", fontSize: 11, color: C.slateMutedLight, letterSpacing: 1, marginBottom: 5 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.slateInk },
  sub: { fontSize: 14, color: C.slateMuted, marginTop: 4, marginBottom: 8, lineHeight: 20, fontFamily: FONT.adultRegular },
  label: { fontWeight: "800", fontSize: 13.5, color: C.slateInk2, marginTop: 16, marginBottom: 9 },
  input: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: "#fff", borderRadius: RADIUS.md, paddingHorizontal: 14, height: 50, fontSize: 15, color: C.slateInk, fontWeight: "600" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  chip: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: "#fff", borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11 },
  chipText: { fontWeight: "800", fontSize: 13.5, color: C.slateInk2 },
  privacy: { flexDirection: "row", alignItems: "center", gap: 9, backgroundColor: C.tealWash, borderRadius: RADIUS.md, padding: 12, marginTop: 18 },
  privacyText: { flex: 1, fontSize: 12.5, color: C.teal, fontWeight: "600" },
  error: { color: C.dangerInk, fontWeight: "700", fontSize: 13.5, marginTop: 12, textAlign: "center" },
  cta: { borderRadius: RADIUS.lg, overflow: "hidden", marginTop: 18 },
  ctaGrad: { height: 52, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  ctaText: { color: "#fff", fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16 },
  backWrap: { alignItems: "center", padding: 14 },
  backText: { fontWeight: "800", fontSize: 14, color: C.slateMuted },
  brain: { width: 110, height: 110, resizeMode: "contain", alignSelf: "center", marginBottom: 6 },
  brainGrid: { flexDirection: "row", gap: 12, marginTop: 14 },
  brainCol: { flex: 1, borderWidth: 1, borderRadius: RADIUS.md, padding: 13 },
  brainHead: { fontWeight: "800", fontSize: 13, marginBottom: 7 },
  brainItem: { fontSize: 12.5, color: C.slateInk2, fontWeight: "600", marginBottom: 3 },
  consent: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 18 },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: C.slateBorder, alignItems: "center", justifyContent: "center" },
  consentText: { flex: 1, fontSize: 13, color: C.slateInk2, fontWeight: "600" },
});
