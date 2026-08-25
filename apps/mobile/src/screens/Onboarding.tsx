import * as React from "react";
import { View, Text, Pressable, TextInput, Image, ScrollView, ActivityIndicator, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT_CTA, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { PinPad } from "@mobile/components/PinPad";
import { AivoWordmark } from "@mobile/components/AivoWordmark";
import { AssessmentForm } from "@mobile/components/AssessmentForm";
import { Baseline } from "@mobile/screens/Baseline";
import { SchoolStep } from "@mobile/components/onboarding/SchoolStep";
import { PlanStep } from "@mobile/components/onboarding/PlanStep";
import { ContributorsStep } from "@mobile/components/onboarding/ContributorsStep";
import { OfficialRecordStep } from "@mobile/components/onboarding/OfficialRecordStep";
import {
  ONBOARDING_STEPS,
  clearStoredProgress,
  loadResumableProgress,
  loadStoredProgress,
  revalidateStoredStep,
  saveStoredProgress,
  stepIndex,
  type OnboardingStep,
} from "@mobile/components/onboarding/onboardingProgress";
import { secureKeyValueStore } from "@mobile/lib/secureStorage";
import { getAdaptiveOnboardingProjection } from "@/lib/api/onboarding-projection";
import { useTranslations } from "@mobile/i18n";
import { useApp, useSessionUserId } from "@mobile/AppContext";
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

/** Web-sequence parity: addLearner → school → plan → assessment → contributors → officialRecord → baseline → review → pin. */
type Phase = "addLearner" | "school" | "plan" | "assessment" | "contributors" | "officialRecord" | "baseline" | "review" | "pin";

/**
 * First-run onboarding — REAL, persisted flow with full web-sequence parity:
 * creates a guardian-scoped learner, connects the school/curriculum
 * affiliation (identity-svc, skippable → standards fallback), records an
 * EXPLICIT plan choice (Free server-confirmed, or paid via StoreKit/Stripe —
 * the step completes only on server-visible plan state), threads the learner
 * through the SHARED assessment, invites baseline contributors (invite+require
 * saga, skippable), shows the optional official-record station (server-truth
 * status; upload + claim review live on the web — see OfficialRecordStep),
 * runs the adaptive baseline, shows the derived Brain profile for consent
 * (records approveBrainClone), and persists the stage PIN.
 *
 * Progress is device-durable (expo-secure-store, keyed by guardian+learner)
 * and REVALIDATED against server truth on mount — see onboardingProgress.ts.
 * Requires an authenticated parent session; no mock fallback.
 */
export function Onboarding({ onDone, onCancel, initialLearnerId, initialName }: { onDone: () => void; onCancel: () => void; initialLearnerId?: string; initialName?: string }) {
  const t = useTranslations("mobile.pages.onboarding");
  // The signed-in guardian is the respondent — their session role is what the
  // assessment submission's `relationship` is attributed to.
  const { role } = useApp();
  // Fail-closed identity (RS-P1-04): onboarding only renders inside an
  // authenticated parent session, so a missing user is a fabricated session
  // and must throw to the ErrorBoundary — never issue backend calls with "".
  const userId = useSessionUserId();
  // When a guardian arrives from an accepted invite, the learner is already
  // provisioned — skip straight to the shared assessment (the school and plan
  // stations belong to the inviting parent's flow).
  const entry: "full" | "invite" = initialLearnerId ? "invite" : "full";
  const [phase, setPhase] = React.useState<Phase>(initialLearnerId ? "assessment" : "addLearner");
  const [name, setName] = React.useState(initialName ?? "");
  const [grade, setGrade] = React.useState<string | null>(null);
  const [iep, setIep] = React.useState<string | null>(null);
  const [learnerId, setLearnerId] = React.useState<string>(initialLearnerId ?? "");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState(false);
  // True while the stored cursor is being read + revalidated against server
  // truth. Nothing user-visible is claimed during this window.
  const [restoring, setRestoring] = React.useState(true);
  const who = name.trim() || t("yourLearner");

  // ---- resumable progress: load the device cursor, then honor it only as
  // far as the server confirms each completed station (onboardingProgress).
  const freeChosenRef = React.useRef(false);
  React.useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (!userId) return;
        const found = initialLearnerId
          ? await loadStoredProgress(secureKeyValueStore, userId, initialLearnerId).then((state) =>
              state ? { learnerId: initialLearnerId, state } : null,
            )
          : await loadResumableProgress(secureKeyValueStore, userId);
        if (!found || !alive) return;
        // The canonical server projection revalidates the cursor in ONE read;
        // the sequential api.* reads remain the fallback inside the lib.
        const step = await revalidateStoredStep(found.learnerId, found.state, {
          ...api,
          getAdaptiveOnboardingProjection,
        });
        if (!alive) return;
        if (step === "addLearner") {
          if (!initialLearnerId) {
            // The learner behind the cursor no longer resolves — stale record.
            await clearStoredProgress(secureKeyValueStore, userId, found.learnerId);
            return;
          }
          // Invite entry always jumps past addLearner — the learner is
          // provisioned by the inviting parent; a failed learner read here is
          // treated as transient and the assessment re-checks server-side.
          setPhase("assessment");
          return;
        }
        setLearnerId(found.learnerId);
        freeChosenRef.current = found.state.freeChosen === true;
        setPhase(step);
      } finally {
        if (alive) setRestoring(false);
      }
    })();
    return () => {
      alive = false;
    };
    // Mount-only: the cursor is read once per flow entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Advance to `next`, durably recording the cursor (best-effort, non-blocking). */
  const advance = React.useCallback(
    (next: Phase, lid: string, opts?: { freeChosen?: boolean }) => {
      if (opts?.freeChosen !== undefined) freeChosenRef.current = opts.freeChosen;
      setPhase(next);
      void saveStoredProgress(secureKeyValueStore, userId, lid, {
        step: next,
        freeChosen: opts?.freeChosen ?? freeChosenRef.current,
        entry,
      });
    },
    [userId, entry],
  );

  const createLearner = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    setErr(false);
    const res = await api.createLearner({ firstName: name.trim(), grade: grade ?? undefined, iep: iep ?? undefined });
    setBusy(false);
    if (res.status === "success" && res.data) { setLearnerId(res.data.id); advance("school", res.data.id); }
    else setErr(true);
  };

  if (restoring) {
    return (
      <View style={s.restoreWrap} accessibilityLiveRegion="polite">
        <ActivityIndicator color={C.primary} />
        <Text style={s.restoreText}>{t("resuming")}</Text>
      </View>
    );
  }

  if (phase === "school") {
    return (
      <View style={{ flex: 1, backgroundColor: "#fff" }}>
        <Header onCancel={onCancel} />
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <StationBar phase={phase} />
          <View style={s.card}>
            <SchoolStep
              learnerId={learnerId}
              who={who}
              onConfirmed={() => advance("plan", learnerId)}
              onSkip={() => advance("plan", learnerId)}
            />
          </View>
        </ScrollView>
      </View>
    );
  }
  if (phase === "plan") {
    return (
      <View style={{ flex: 1, backgroundColor: "#fff" }}>
        <Header onCancel={onCancel} />
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <StationBar phase={phase} />
          <View style={s.card}>
            <PlanStep
              learnerId={learnerId}
              onDone={({ freeChosen: chosenFree }) => advance("assessment", learnerId, { freeChosen: chosenFree })}
            />
          </View>
        </ScrollView>
      </View>
    );
  }
  if (phase === "contributors") {
    return (
      <View style={{ flex: 1, backgroundColor: "#fff" }}>
        <Header onCancel={onCancel} />
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <StationBar phase={phase} />
          <View style={s.card}>
            <ContributorsStep learnerId={learnerId} who={who} onContinue={() => advance("officialRecord", learnerId)} />
          </View>
        </ScrollView>
      </View>
    );
  }
  if (phase === "officialRecord") {
    return (
      <View style={{ flex: 1, backgroundColor: "#fff" }}>
        <Header onCancel={onCancel} />
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <StationBar phase={phase} />
          <View style={s.card}>
            <OfficialRecordStep learnerId={learnerId} who={who} onContinue={() => advance("baseline", learnerId)} />
          </View>
        </ScrollView>
      </View>
    );
  }
  if (phase === "assessment") {
    // The baseline phase is gated behind AssessmentForm's explicit submit
    // tail: onComplete fires only from the submitted panel — i.e. after
    // api.submitAssessment was durably accepted (or the form is showing its
    // honest retry/queued state instead). A section save alone can never
    // advance the flow to "baseline".
    return (
      <View style={{ flex: 1, backgroundColor: "#fff" }}>
        <Header onCancel={onCancel} />
        <StationBar phase={phase} pad />
        <AssessmentForm
          learnerId={learnerId}
          learnerName={who}
          respondentRole={role}
          continueLabel={t("continueToContributors")}
          onComplete={() => advance("contributors", learnerId)}
        />
      </View>
    );
  }
  if (phase === "baseline") {
    return (
      <View style={{ flex: 1, backgroundColor: "#fff" }}>
        <Header onCancel={onCancel} />
        <StationBar phase={phase} pad />
        <Baseline learnerId={learnerId} name={who} onComplete={() => advance("review", learnerId)} />
      </View>
    );
  }
  if (phase === "review") {
    return (
      <ReviewStep
        learnerId={learnerId}
        who={who}
        onBack={() => setPhase("assessment")}
        onApproved={() => advance("pin", learnerId)}
      />
    );
  }
  if (phase === "pin") {
    return (
      <PinStep
        learnerId={learnerId}
        who={who}
        onDone={() => {
          // Onboarding is complete — the durable cursor has served its purpose.
          void clearStoredProgress(secureKeyValueStore, userId, learnerId);
          onDone();
        }}
        onBack={() => setPhase("review")}
      />
    );
  }

  // Phase: add learner
  return (
    <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <View style={s.top}>
        <AivoWordmark />
        <Pressable onPress={onCancel}><Text style={s.later}>{t("maybeLater")}</Text></Pressable>
      </View>
      <StationBar phase={phase} />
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
        <Cta label={busy ? t("adding") : `${t("continueToSchool")}  →`} disabled={!name.trim() || busy} onPress={createLearner} />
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
      <StationBar phase="review" />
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
      <StationBar phase="pin" />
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
      <AivoWordmark />
      <Pressable onPress={onCancel}><Text style={s.later}>{t("saveExit")}</Text></Pressable>
    </View>
  );
}

/** Localized label key (full dotted path) for each of the 9 stations. Reuses
 *  the web stepper's message keys where they exist. */
const STATION_LABEL_KEYS: Record<OnboardingStep, string> = {
  addLearner: "onboarding.steps.addLearner",
  school: "onboarding.steps.school",
  plan: "onboarding.steps.plan",
  assessment: "onboarding.steps.assessment",
  contributors: "mobile.pages.onboarding.stepContributors",
  officialRecord: "mobile.pages.onboarding.stepOfficialRecord",
  baseline: "onboarding.brainReview.stepper.baseline",
  review: "onboarding.brainReview.stepper.review",
  pin: "mobile.pages.onboarding.stepPin",
};

/** Simple 9-station progress: dots plus the current station's localized label. */
function StationBar({ phase, pad }: { phase: OnboardingStep; pad?: boolean }) {
  const t = useTranslations("mobile.pages.onboarding");
  const tAll = useTranslations();
  const current = stepIndex(phase);
  const label = tAll(STATION_LABEL_KEYS[phase]);
  const progressText = t("stepProgress", { current: current + 1, total: ONBOARDING_STEPS.length, label });
  return (
    <View
      style={[s.stations, pad && { paddingHorizontal: 18 }]}
      accessibilityRole="progressbar"
      accessibilityLabel={progressText}
    >
      <View style={s.stationDots}>
        {ONBOARDING_STEPS.map((step, i) => (
          <View
            key={step}
            style={[s.stationDot, i < current && s.stationDotDone, i === current && s.stationDotActive]}
          />
        ))}
      </View>
      <Text style={s.stationLabel}>{progressText}</Text>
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
  // resume gate + 8-station progress bar
  restoreWrap: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, backgroundColor: "#fff", padding: 24 },
  restoreText: { fontSize: 13.5, color: C.slateMuted, fontWeight: "700" },
  stations: { marginBottom: 14 },
  stationDots: { flexDirection: "row", alignItems: "center", gap: 6 },
  stationDot: { flex: 1, height: 5, borderRadius: 3, backgroundColor: C.slateBorder },
  stationDotDone: { backgroundColor: C.teal },
  stationDotActive: { backgroundColor: C.primary },
  stationLabel: { marginTop: 7, fontSize: 11.5, fontWeight: "800", color: C.slateMuted },
});
