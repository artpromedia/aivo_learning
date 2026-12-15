import * as React from "react";
import { type ExactGrade } from "@/lib/onboarding/exact-grade";
import { readDob, type DobFields, type DobProblem } from "@/lib/onboarding/dob";
import { dobProblemOf } from "@/lib/onboarding/dob-errors";
import { LEARNER_NAME_MAX_LENGTH } from "@/lib/onboarding/learner-name";
import { DobGradeNative, EMPTY_DOB, type SuggestionPlace } from "@mobile/components/onboarding/DobGradeNative";
import { View, Pressable, ScrollView, ActivityIndicator, StyleSheet } from "react-native";
import { Text, TextInput } from "../components/ApprovedType";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT_CTA, JOURNEY, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { PinPad } from "@mobile/components/PinPad";
import { AivoWordmark } from "@mobile/components/AivoWordmark";
import { AssessmentForm } from "@mobile/components/AssessmentForm";
import { Baseline } from "@mobile/screens/Baseline";
import { opensProfileReview } from "@mobile/lib/baselineOutcome";
import { PlanStep } from "@mobile/components/onboarding/PlanStep";
import { ContributorsStep } from "@mobile/components/onboarding/ContributorsStep";
import { OfficialRecordStep } from "@mobile/components/onboarding/OfficialRecordStep";
import {
  ONBOARDING_STEPS,
  clearPendingLearnerCreate,
  clearStoredProgress,
  loadPendingLearnerCreate,
  loadResumableProgress,
  loadStoredProgress,
  revalidateStoredStep,
  savePendingLearnerCreate,
  saveStoredProgress,
  stationDotStates,
  stepIndex,
  type OnboardingStep,
} from "@mobile/components/onboarding/onboardingProgress";
import { secureKeyValueStore } from "@mobile/lib/secureStorage";
import { getAdaptiveOnboardingProjection } from "@/lib/api/onboarding-projection";
import { submitLearnerCreate, type PendingLearnerCreate } from "@/lib/api/learner-create-operation";
import { parsePendingLearnerCreate, serializePendingLearnerCreate } from "@/lib/api/pending-learner-create";
import type { OnboardingStage } from "@/lib/api/onboarding-projection";
import { useTranslations } from "@mobile/i18n";
import { aiDisclosureEvidenceRef, ENROLLMENT_CONSENT_SCOPE } from "@/lib/consent/enrollment-ai-consent";
import { AiUseDisclosureNative } from "@mobile/components/consent/AiUseDisclosureNative";
import {
  buildLearnerLocationPayload,
  districtChoiceOf,
  normalizeCountry,
  normalizeRegion,
  normalizeUsZip,
  REGION_MAX_LENGTH,
  type DistrictChoice,
} from "@/lib/onboarding/zip";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { rememberDeviceFamily } from "@mobile/familyDevice";
import { PinGate } from "@mobile/screens/PinGate";
import { learnerPinErrorCopy } from "@mobile/lib/learnerPinErrorCopy";
import { api, useResult } from "@mobile/shared";
import type { BrainProfile } from "@mobile/shared";
import { useArrow } from "@mobile/components/DirArrow";
import { CloudCoachArt } from "@mobile/components/CloudCoachArt";
/** FX05 parity: the exact enrolled grade, never a band rounded to its middle grade. */
const IEPS: { key: string; label: string }[] = [
  { key: "yes", label: "Yes" }, { key: "no", label: "No" }, { key: "unsure", label: "Not sure" },
];

/** Web-sequence parity (CTX: the school station left the sequence — the
 *  Parent Assessment's education-context step owns the initial capture):
 *  addLearner → plan → assessment → contributors → officialRecord → baseline → review → pin. */
type Phase = "addLearner" | "plan" | "assessment" | "contributors" | "officialRecord" | "baseline" | "review" | "pin";

/**
 * First-run onboarding — REAL, persisted flow with full web-sequence parity:
 * creates a guardian-scoped learner, records an
 * EXPLICIT plan choice (Free server-confirmed, or paid via StoreKit/Stripe —
 * the step completes only on server-visible plan state), threads the learner
 * through the SHARED assessment, invites baseline contributors (invite+require
 * saga, skippable), shows the optional official-record station (server-truth
 * status, optional document upload and claim review — see OfficialRecordStep),
 * runs the adaptive baseline, shows the derived Brain profile for consent
 * (records approveBrainClone), and persists the stage PIN.
 *
 * Progress is device-durable (expo-secure-store, keyed by guardian+learner)
 * and REVALIDATED against server truth on mount — see onboardingProgress.ts.
 * Requires an authenticated parent session; no mock fallback.
 */
export function Onboarding({
  onDone,
  onCancel,
  initialLearnerId,
  initialName,
  startAt,
}: {
  onDone: () => void;
  onCancel: () => void;
  initialLearnerId?: string;
  initialName?: string;
  startAt?: "consent";
}) {
  const arrow = useArrow();
  const t = useTranslations("mobile.pages.onboarding");
  // FX10/AG5 (web parity): the ZIP sets the curriculum; outside the US, the country and optional region/province.
  const tz = useTranslations("onboarding.addLearner");
  const [zip, setZip] = React.useState("");
  const [outsideUs, setOutsideUs] = React.useState(false);
  const [country, setCountry] = React.useState("");
  const [region, setRegion] = React.useState("");
  const [choice, setChoice] = React.useState<DistrictChoice>({ kind: "none" });
  const [picked, setPicked] = React.useState<string | null>(null);
  const [districtErr, setDistrictErr] = React.useState(false);
  const zip5 = normalizeUsZip(zip);
  const countryCode = normalizeCountry(country);
  const regionState = normalizeRegion(region);
  const placeOk = outsideUs ? countryCode !== null && regionState.ok : zip5 !== null;
  // The signed-in guardian is the respondent — their session role is what the
  // assessment submission's `relationship` is attributed to.
  const { role, navigate } = useApp();
  // Fail-closed identity (RS-P1-04): onboarding only renders inside an
  // authenticated parent session, so a missing user is a fabricated session
  // and must throw to the ErrorBoundary — never issue backend calls with "".
  const userId = useSessionUserId();
  const startAtConsent = startAt === "consent" && Boolean(initialLearnerId);
  // When a guardian arrives from an accepted invite, the learner is already
  // provisioned — skip straight to the shared assessment (the plan station
  // belongs to the inviting parent's flow).
  const entry: "full" | "invite" = initialLearnerId ? "invite" : "full";
  const [phase, setPhase] = React.useState<Phase>(
    startAtConsent ? "baseline" : initialLearnerId ? "assessment" : "addLearner",
  );
  const [name, setName] = React.useState(initialName ?? "");
  const [grade, setGrade] = React.useState<ExactGrade | null>(null);
  const [dob, setDob] = React.useState<DobFields>(EMPTY_DOB);
  const [serverDobProblem, setServerDobProblem] = React.useState<DobProblem | null>(null);
  const dobState = readDob(dob);
  const place: SuggestionPlace = outsideUs ? (countryCode ? { country: countryCode } : null) : zip5 ? { zipCode: zip5 } : null;
  const canCreate = !!name.trim() && dobState.kind === "ok" && !serverDobProblem && !!grade && placeOk;
  const [iep, setIep] = React.useState<string | null>(null);
  const [learnerId, setLearnerId] = React.useState<string>(initialLearnerId ?? "");
  // After a replayed save whose later edits could not be written: the stored name.
  const [correctionNotice, setCorrectionNotice] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState(false);
  const pendingLearnerCreateRef = React.useRef<PendingLearnerCreate | null>(null);
  // A save whose answer was lost is also kept in the persisted onboarding
  // state, so reopening the app retries it with the same operation key
  // instead of creating the child a second time. The save waits for this
  // read, which is why it is a promise and not a flag.
  const pendingLearnerCreateRestored = React.useRef<Promise<void> | null>(null);
  React.useEffect(() => {
    // Entered for a learner who already exists (an invite, or a consent
    // start): this flow never shows the add-learner station, so there is no
    // save to retry and the device store is not read.
    if (initialLearnerId) return;
    pendingLearnerCreateRestored.current = loadPendingLearnerCreate(secureKeyValueStore, userId).then((raw) => {
      if (!pendingLearnerCreateRef.current) pendingLearnerCreateRef.current = parsePendingLearnerCreate(raw);
    });
    // Mount-only: read once per flow entry, like the progress cursor below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // "Maybe later" abandons the draft; its key must not meet a later child.
  const abandonAddLearner = () => {
    pendingLearnerCreateRef.current = null;
    void clearPendingLearnerCreate(secureKeyValueStore, userId);
    onCancel();
  };
  // True while the stored cursor is being read + revalidated against server
  // truth. Nothing user-visible is claimed during this window.
  const [restoring, setRestoring] = React.useState(true);
  // The canonical stage list behind the station bar. null = the projection has
  // not answered, and the bar then claims no completion at all (it shows
  // visited/current/todo) rather than inventing ticks from the step index.
  const [stationStages, setStationStages] = React.useState<OnboardingStage[] | null>(null);
  const who = name.trim() || t("yourLearner");

  // ---- station bar truth: one canonical read, refreshed as the flow moves.
  // A failure leaves `stationStages` null — the bar degrades to honest
  // visited/current/todo instead of showing a ✓ nobody confirmed.
  React.useEffect(() => {
    let alive = true;
    if (!learnerId) {
      setStationStages(null);
      return;
    }
    (async () => {
      try {
        const res = await getAdaptiveOnboardingProjection(learnerId);
        if (!alive) return;
        setStationStages(res.status === "success" && res.data ? res.data.stages : null);
      } catch {
        if (alive) setStationStages(null);
      }
    })();
    return () => {
      alive = false;
    };
  }, [learnerId, phase]);

  // ---- resumable progress: load the device cursor, then honor it only as
  // far as the server confirms each completed station (onboardingProgress).
  const freeChosenRef = React.useRef(false);
  React.useEffect(() => {
    let alive = true;
    if (startAtConsent) {
      setRestoring(false);
      return () => {
        alive = false;
      };
    }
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
    if (!canCreate || busy) return;
    setBusy(true);
    setErr(false);
    await pendingLearnerCreateRestored.current;
    const { result: res, pending, unappliedCorrections } = await submitLearnerCreate(pendingLearnerCreateRef.current, {
      firstName: name.trim(),
      ...(dobState.kind === "ok" ? { dateOfBirth: dobState.dateOfBirth } : {}),
      grade: grade ?? undefined,
      iep: iep ?? undefined,
      ...buildLearnerLocationPayload({
        outsideUs,
        zip5,
        countryCode,
        region: regionState.ok ? regionState.value : undefined,
      }),
    }, api.createLearner);
    pendingLearnerCreateRef.current = pending;
    // RT-02: the new child joins the device's learner picker straight away.
    if (res.status === "success" && role === "parent") void rememberDeviceFamily(userId);
    void savePendingLearnerCreate(secureKeyValueStore, userId, pending ? serializePendingLearnerCreate(pending) : null);
    if (res.status === "success" && res.data && unappliedCorrections?.length) {
      setCorrectionNotice(unappliedCorrections.includes("firstName") ? res.data.firstName : name.trim());
    }
    if (res.status === "success" && res.data && !outsideUs && zip5) {
      const next = districtChoiceOf((await api.resolveAffiliation({ country: "US", postalCode: zip5, ...(grade ? { gradeLevel: grade } : {}) })).data);
      if (next.kind !== "none") {
        setBusy(false);
        setLearnerId(res.data.id);
        setChoice(next);
        setPicked(next.kind === "confirm" ? next.candidate.districtId : null);
        return;
      }
    }
    setBusy(false);
    // Next: Choose-plan. School & curriculum is NOT asked here anymore — the
    // assessment's education-context step is the single initial capture
    // surface (CTX non-duplication).
    if (res.status === "success" && res.data) { setLearnerId(res.data.id); advance("plan", res.data.id); }
    else {
      const dobProblem = res.status === "error" ? dobProblemOf(res.error) : null;
      if (dobProblem) setServerDobProblem(dobProblem);
      else setErr(true);
    }
  };

  if (restoring) {
    return (
      <View style={s.restoreWrap} accessibilityLiveRegion="polite">
        <ActivityIndicator color={C.primary} />
        <Text style={s.restoreText}>{t("resuming")}</Text>
      </View>
    );
  }

  if (phase === "plan") {
    return (
      <View style={{ flex: 1, backgroundColor: C.card }}>
        <Header onCancel={onCancel} />
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <StationBar phase={phase} stages={stationStages} />
          {correctionNotice ? (
            <View style={s.correctionBox} accessibilityLiveRegion="polite" testID="onboarding-corrections-not-applied">
              <Text style={s.correctionText}>{tz("correctionsNotApplied", { name: correctionNotice })}</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => navigate("learner-edit", { detail: { kind: "learner", id: learnerId, title: correctionNotice } })}
                style={s.correctionLink}
                testID="onboarding-corrections-review"
              >
                <Text style={s.correctionLinkText}>{tz("correctionsFix", { name: correctionNotice })}</Text>
              </Pressable>
            </View>
          ) : null}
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
      <View style={{ flex: 1, backgroundColor: C.card }}>
        <Header onCancel={onCancel} />
        <KeyboardAwareScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" bottomOffset={24}>
          <StationBar phase={phase} stages={stationStages} />
          <View style={s.card}>
            <ContributorsStep learnerId={learnerId} who={who} onContinue={() => advance("officialRecord", learnerId)} />
          </View>
        </KeyboardAwareScrollView>
      </View>
    );
  }
  if (phase === "officialRecord") {
    return (
      <View style={{ flex: 1, backgroundColor: C.card }}>
        <Header onCancel={onCancel} />
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <StationBar phase={phase} stages={stationStages} />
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
    //
    // Every family is then offered the contributor station, as on web. It
    // requires nobody and can be skipped, so "just you is enough" holds.
    // Skipping it whenever the baseline could start hid it from every family
    // on the default path.
    return (
      <View testID="onboarding-root" style={{ flex: 1, backgroundColor: C.card }}>
        <Header onCancel={onCancel} />
        <StationBar phase={phase} stages={stationStages} pad />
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
      <View style={{ flex: 1, backgroundColor: C.card }}>
        <Header onCancel={onCancel} />
        <StationBar phase={phase} stages={stationStages} pad />
        <Baseline learnerId={learnerId}
          name={who}
          // Only this learner's finalization receipt opens profile review. Save
          // later, decline, unsupported and unavailable keep the cursor on
          // Discovery and return to the safe parent home.
          onOutcome={(outcome) => (opensProfileReview(outcome, learnerId) ? advance("review", learnerId) : onCancel())}
          initialPhase={startAtConsent ? "guardianConsent" : undefined}
        />
      </View>
    );
  }
  if (phase === "review") {
    return (
      <ReviewStep
        learnerId={learnerId}
        stationStages={stationStages}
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
        stationStages={stationStages}
        who={who}
        onSaved={() => {
          // Onboarding is complete — the durable cursor has served its purpose.
          void clearStoredProgress(secureKeyValueStore, userId, learnerId);
          if (role === "parent") void rememberDeviceFamily(userId);
        }}
        onDone={onDone}
        onBack={() => setPhase("review")}
      />
    );
  }

  // Phase: add learner
  return (
    <KeyboardAwareScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" bottomOffset={24}>
      <View style={s.top}>
        <AivoWordmark />
        <Pressable onPress={abandonAddLearner} testID="onboarding-maybe-later"><Text style={s.later}>{t("maybeLater")}</Text></Pressable>
      </View>
      <StationBar phase={phase} stages={stationStages} />
      {choice.kind === "pick" || choice.kind === "confirm" ? (
        <View style={s.card} testID="onboarding-district">
          <Text style={s.title}>{choice.kind === "pick" ? tz("districtTitle", { name: name.trim() }) : tz("confirmTitle", { name: name.trim() })}</Text>
          <Text style={s.sub}>{choice.kind === "pick" ? tz("districtBody", { name: name.trim() }) : tz("confirmBody")}</Text>
          <View accessibilityRole="radiogroup">
            {(choice.kind === "pick" ? choice.candidates : [choice.candidate]).map((c) => (
              <Chip key={c.districtId} label={c.region ? `${c.districtName} · ${c.region}` : c.districtName} active={picked === c.districtId} onPress={() => setPicked(c.districtId)} />
            ))}
          </View>
          {districtErr ? <Text style={s.error}>{tz("districtError")}</Text> : null}
          <Cta
            label={busy ? tz("districtSaving") : choice.kind === "pick" ? tz("districtSave") : tz("confirmYes")}
            disabled={!picked || busy || !learnerId}
            onPress={async () => {
              const chosen = (choice.kind === "pick" ? choice.candidates : [choice.candidate]).find((c) => c.districtId === picked);
              if (!chosen || !learnerId) return;
              setBusy(true);
              setDistrictErr(false);
              const current = await api.getAffiliation(learnerId);
              const saved = await api.confirmAffiliation(learnerId, {
                schoolingMode: current.data?.affiliation.schoolingMode ?? "in_school",
                districtId: chosen.districtId,
                districtName: chosen.districtName,
                ...(grade ? { gradeLevel: grade } : {}),
                confirmed: true,
                evidence: { source: "onboarding_zip", postalCode: zip5, candidates: choice.kind === "pick" ? choice.candidates.length : 1 },
              });
              setBusy(false);
              if (saved.status === "success" && saved.data) advance("plan", learnerId);
              else setDistrictErr(true);
            }}
          />
          <Pressable testID="district-not-sure" accessibilityRole="button" onPress={() => learnerId && advance("plan", learnerId)} style={{ minHeight: 44, justifyContent: "center" }}>
            <Text style={s.later}>{tz("districtNotSure")}</Text>
          </Pressable>
        </View>
      ) : (
      <View style={s.card}>
        <View style={s.iconChip}><Icon name="learners" size={18} color={C.primary} /></View>
        <Text style={s.eyebrow}>{t("addLearnerEyebrow")}</Text>
        <Text style={s.title}>{t("whoSupporting")}</Text>
        <Text style={s.sub}>{t("basicsSub")}</Text>

        <Text style={s.label}>{t("firstNameLabel")}</Text>
        <TextInput testID="onboarding-learner-name-input" defaultValue={initialName ?? ""} onChangeText={setName} maxLength={LEARNER_NAME_MAX_LENGTH} placeholder={t("firstNamePlaceholder")} placeholderTextColor={C.muted} clearButtonMode="while-editing" style={s.input} />

        <Text style={s.label}>{outsideUs ? tz("countryLabel") : tz("zipLabel")}</Text>
        {outsideUs ? (
          <>
            <TextInput testID="onboarding-country-input" defaultValue="" onChangeText={setCountry} maxLength={2} autoCapitalize="characters" autoComplete="country" placeholder={tz("countryPlaceholder")} placeholderTextColor={C.muted} style={s.input} />
            {country.trim() && countryCode === null ? <Text style={s.error}>{tz("countryInvalid")}</Text> : null}
            <Text style={s.label}>{tz("regionLabel")}</Text>
            <TextInput testID="onboarding-region-input" defaultValue="" onChangeText={setRegion} maxLength={REGION_MAX_LENGTH} placeholder={tz("regionPlaceholder")} placeholderTextColor={C.muted} style={s.input} />
            {!regionState.ok ? <Text style={s.error}>{tz("regionInvalid")}</Text> : null}
          </>
        ) : (
          <>
            <TextInput testID="onboarding-zip-input" defaultValue="" onChangeText={setZip} maxLength={10} keyboardType="number-pad" autoComplete="postal-code" placeholder={tz("zipPlaceholder")} placeholderTextColor={C.muted} style={s.input} />
            {zip.trim() && zip5 === null ? <Text style={s.error}>{tz("zipInvalid")}</Text> : null}
          </>
        )}
        <Text style={s.sub}>{tz("zipWhy")}</Text>
        <Pressable testID="onboarding-outside-us" accessibilityRole="button" onPress={() => { setOutsideUs((v) => !v); setZip(""); setCountry(""); setRegion(""); }} style={{ minHeight: 44, justifyContent: "center" }}>
          <Text style={s.later}>{outsideUs ? tz("useUsZip") : tz("outsideUs")}</Text>
        </Pressable>

        <DobGradeNative
          who={who}
          dob={dob}
          onDob={(next) => { setDob(next); setServerDobProblem(null); }}
          grade={grade}
          onGrade={setGrade}
          place={place}
          serverDobProblem={serverDobProblem}
        />
        {name.trim() && dobState.kind === "ok" && !grade ? <Text style={s.sub}>{tz("gradeRequired")}</Text> : null}

        <Text style={s.label}>{t("iepLabel")}</Text>
        <View style={s.wrap}>{IEPS.map((o) => <Chip key={o.key} label={t(o.key)} active={iep === o.key} onPress={() => setIep(o.key)} />)}</View>

        <View style={s.privacy}>
          <Icon name="lock" size={14} color={C.teal} />
          <Text style={s.privacyText}>{t("privacy")}</Text>
        </View>
        {err ? <Text style={s.error}>{t("addError")}</Text> : null}
        <Cta label={busy ? t("adding") : `${t("continueToPlan")}  ${arrow("forward")}`} disabled={!canCreate || busy} onPress={createLearner} />
      </View>
      )}
    </KeyboardAwareScrollView>
  );
}

/** Brain review — loads the REAL derived profile, records verifiable COPPA
 *  consent, then flips the Brain-Clone teach gate (web brain-review parity). */
function ReviewStep({ learnerId, stationStages, who, onBack, onApproved }: { learnerId: string; stationStages: OnboardingStage[] | null; who: string; onBack: () => void; onApproved: () => void }) {
  const t = useTranslations("mobile.pages.onboarding");
  const brain = useResult(() => api.getBrainProfile(learnerId), [learnerId]);
  const [consent, setConsent] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState(false);

  const approve = async () => {
    if (!consent || busy) return;
    setBusy(true);
    setErr(false);
    // Record the guardian's on-screen check with its HONEST method: an
    // authenticated in-app attestation, never a signed form (M06). Without a
    // persisted consent row the orchestrator rejects every tutor turn with
    // coppa_consent_required (409), so both writes must succeed before advancing.
    // The ONE enrollment consent covers the AI use disclosed above the check,
    // third-party AI included (product owner decision 2026-12-03); the server
    // unions scopes, so a consent already on file is never narrowed.
    const consentRes = await api.grantConsent(learnerId, undefined, "in_app_attestation", {
      scope: ENROLLMENT_CONSENT_SCOPE,
      evidenceRef: aiDisclosureEvidenceRef("mobile/onboarding#consent"),
    });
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
      <StationBar phase="review" stages={stationStages} />
      <View style={s.card}>
        <View style={s.brain}>
          <CloudCoachArt pose="presenting" size={110} />
        </View>
        <Text style={[s.title, { textAlign: "center" }]}>{t("meetBrain", { who })}</Text>
        <Text style={[s.sub, { textAlign: "center" }]}>{t("brainSub")}</Text>

        {brain.status === "loading" ? (
          <View style={{ padding: 24 }}><ActivityIndicator color={C.primary} /></View>
        ) : brain.status === "error" ? (
          <Text style={s.error}>{t("profileError")}</Text>
        ) : (
          <View style={s.brainGrid}>
            <View style={[s.brainCol, { backgroundColor: C.successWash, borderColor: C.successBorder }]}>
              <Text style={[s.brainHead, { color: C.teal }]}>{t("superpowers")}</Text>
              {(superpowers.length ? superpowers : [t("discoverTogether")]).slice(0, 4).map((x, i) => <Text key={`${x}-${i}`} style={s.brainItem}>• {x}</Text>)}
            </View>
            <View style={[s.brainCol, { backgroundColor: C.warnWash, borderColor: C.warnBorderSand }]}>
              <Text style={[s.brainHead, { color: C.warnInk }]}>◇ {t("supportAreas")}</Text>
              {(supportAreas.length ? supportAreas : [t("setDuringLessons")]).slice(0, 4).map((x, i) => <Text key={`${x}-${i}`} style={s.brainItem}>• {x}</Text>)}
            </View>
          </View>
        )}

        <AiUseDisclosureNative
          testID="onboarding-ai-disclosure"
          style={{ marginTop: 14, backgroundColor: C.slateSurface, borderRadius: RADIUS.md, padding: 12 }}
        />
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
function PinStep({ learnerId, stationStages, who, onSaved, onDone, onBack }: { learnerId: string; stationStages: OnboardingStage[] | null; who: string; onSaved: () => void; onDone: () => void; onBack: () => void }) {
  const t = useTranslations("mobile.pages.onboarding");
  const te = useTranslations("mobile.accountEntry");
  const { currentUser, signInLearner, navigate } = useApp();
  // RT-02: after the PIN is saved, the parent can hand the device straight to the child.
  const [saved, setSaved] = React.useState(false);
  const [handoff, setHandoff] = React.useState(false);
  const [handoffError, setHandoffError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState(false);
  // RT-03: the PIN is entered twice; a mismatch never reaches setLearnerPin.
  const [first, setFirst] = React.useState<string | null>(null);
  const [mismatch, setMismatch] = React.useState(false);

  const savePin = async (pin: string): Promise<boolean | void> => {
    if (busy) return;
    if (first === null) {
      setFirst(pin);
      setMismatch(false);
      setErr(false);
      return;
    }
    if (pin !== first) {
      setFirst(null);
      setMismatch(true);
      return false;
    }
    setBusy(true);
    setErr(false);
    setMismatch(false);
    const res = await api.setLearnerPin(learnerId, pin);
    setBusy(false);
    if (res.status === "success") { setSaved(true); onSaved(); return; }
    setFirst(null);
    setErr(true);
    return false;
  };

  if (saved && handoff) {
    return (
      <PinGate
        name={who}
        learnerId={learnerId}
        bg={C.bg}
        error={handoffError ?? undefined}
        onExit={() => { setHandoff(false); setHandoffError(null); }}
        onUnlock={async (pin) => {
          if (!currentUser) return false;
          setHandoffError(null);
          const r = await signInLearner(currentUser.userId, learnerId, pin);
          if (r.ok) { navigate("home", { mode: "reset" }); return true; }
          const copy = learnerPinErrorCopy(r);
          setHandoffError(te(copy.key, copy.values));
          return false;
        }}
      />
    );
  }
  if (saved) {
    return (
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <View style={s.card} testID="onboarding-pin-saved">
          <Text style={[s.title, { textAlign: "center" }]}>{t("pinSaved", { who })}</Text>
          <View testID="onboarding-handoff"><Cta label={t("handOff", { who })} onPress={() => setHandoff(true)} /></View>
          <Pressable onPress={onDone} accessibilityRole="button" testID="onboarding-back-home" style={[s.backWrap, { minHeight: 48, justifyContent: "center" }]}>
            <Text style={s.backText}>{t("backHome")}</Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
      <StationBar phase="pin" stages={stationStages} />
      <View style={s.card}>
        <View style={s.brain}>
          <CloudCoachArt pose="adult" size={86} />
        </View>
        <Text style={[s.title, { textAlign: "center" }]}>{t("createPin", { who })}</Text>
        <Text style={[s.sub, { textAlign: "center", marginBottom: 18 }]} testID={first === null ? "onboarding-pin-first" : "onboarding-pin-confirm"}>{first === null ? t("pinSub", { who }) : t("pinConfirm", { who })}</Text>
        <PinPad onComplete={savePin} />
        {mismatch ? <Text style={s.error} testID="onboarding-pin-mismatch" accessibilityLiveRegion="polite">{t("pinMismatch")}</Text> : null}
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
      <Pressable onPress={onCancel} testID="onboarding-save-exit"><Text style={s.later}>{t("saveExit")}</Text></Pressable>
    </View>
  );
}

/** Localized label key (full dotted path) for each of the 8 stations. Reuses
 *  the web stepper's message keys where they exist. */
const STATION_LABEL_KEYS: Record<OnboardingStep, string> = {
  addLearner: "onboarding.steps.addLearner",
  plan: "onboarding.steps.plan",
  assessment: "onboarding.steps.assessment",
  contributors: "mobile.pages.onboarding.stepContributors",
  officialRecord: "mobile.pages.onboarding.stepOfficialRecord",
  baseline: "onboarding.brainReview.stepper.baseline",
  review: "onboarding.brainReview.stepper.review",
  pin: "mobile.pages.onboarding.stepPin",
};

/**
 * Station progress: dots plus the current station's localized label.
 *
 * Dot state comes from `stationDotStates` — the projection's stage list when
 * it answered, honest visited/todo when it did not. A ✓-coloured dot is a
 * completion claim, so it is painted ONLY where the server said complete
 * (journey handoff, Station 1 acceptance: no client-side progress math).
 */
function StationBar({
  phase,
  stages,
  pad,
}: {
  phase: OnboardingStep;
  stages: OnboardingStage[] | null;
  pad?: boolean;
}) {
  const t = useTranslations("mobile.pages.onboarding");
  const tAll = useTranslations();
  const current = stepIndex(phase);
  const label = tAll(STATION_LABEL_KEYS[phase]);
  const progressText = t("stepProgress", { current: current + 1, total: ONBOARDING_STEPS.length, label });
  const dots = stationDotStates(phase, stages);
  return (
    <View
      style={[s.stations, pad && { paddingHorizontal: 18 }]}
      accessibilityRole="progressbar"
      accessibilityLabel={progressText}
    >
      <View style={s.stationDots}>
        {ONBOARDING_STEPS.map((step) => (
          <View
            key={step}
            style={[
              s.stationDot,
              dots[step] === "complete" && s.stationDotDone,
              dots[step] === "visited" && s.stationDotVisited,
              dots[step] === "current" && s.stationDotActive,
            ]}
          />
        ))}
      </View>
      <Text style={s.stationLabel}>{progressText}</Text>
    </View>
  );
}
function Chip({ label, active, onPress, testID }: { label: string; active: boolean; onPress: () => void; testID?: string }) {
  return (
    <Pressable onPress={onPress} testID={testID} accessibilityRole="radio" accessibilityState={{ selected: active, checked: active }} aria-checked={active} accessibilityLabel={label} style={[s.chip, active && { borderColor: C.primary, backgroundColor: C.primaryWash }]}>
      <Text style={[s.chipText, active && { color: C.primary }]}>{label}</Text>
    </Pressable>
  );
}
function Cta({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={disabled ? undefined : onPress} disabled={!!disabled} accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} aria-disabled={!!disabled} style={[s.cta, disabled && { opacity: 0.45 }, !disabled && shadowPurple(10)]}>
      <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.ctaGrad}><Text style={s.ctaText}>{label}</Text></LinearGradient>
    </Pressable>
  );
}
function Back({ onPress }: { onPress: () => void }) {
  const t = useTranslations("mobile.pages.onboarding");
  return <Pressable onPress={onPress} style={s.backWrap}><Text style={s.backText}>{t("back")}</Text></Pressable>;
}

const s = StyleSheet.create({
  correctionBox: { borderWidth: 1, borderColor: C.border, backgroundColor: C.primaryWash, borderRadius: 12, padding: 12, marginBottom: 12 },
  correctionText: { fontSize: 14, color: C.ink, fontFamily: FONT.adultBold },
  correctionLink: { minHeight: 44, justifyContent: "center" },
  correctionLinkText: { fontSize: 14, color: C.ink, fontFamily: FONT.adultExtraBold, textDecorationLine: "underline" },
  scroll: { flexGrow: 1, padding: 18, paddingBottom: 36 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 16 },
  later: { fontWeight: "800", fontSize: 13.5, color: C.muted },
  card: { backgroundColor: C.card, borderRadius: RADIUS.card, padding: 20, ...shadow(10) },
  iconChip: { width: 44, height: 44, borderRadius: RADIUS.md, backgroundColor: C.primaryWash, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  eyebrow: { fontWeight: "800", fontSize: 12, color: C.muted, letterSpacing: 1, marginBottom: 5 },
  title: { fontFamily: FONT.heading, fontSize: 24, color: C.ink },
  sub: { fontSize: 14, color: C.muted, marginTop: 4, marginBottom: 8, lineHeight: 20, fontFamily: FONT.adultRegular },
  label: { fontWeight: "800", fontSize: 13.5, color: C.ink2, marginTop: 16, marginBottom: 9 },
  input: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 14, height: 50, fontSize: 15, color: C.ink, fontWeight: "600" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  chip: { borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, minHeight: 44, justifyContent: "center" },
  chipText: { fontWeight: "800", fontSize: 13.5, color: C.ink2 },
  privacy: { flexDirection: "row", alignItems: "center", gap: 9, backgroundColor: C.tealWash, borderRadius: RADIUS.md, padding: 12, marginTop: 18 },
  privacyText: { flex: 1, fontSize: 12.5, color: C.teal, fontWeight: "600" },
  error: { color: C.dangerInk, fontWeight: "700", fontSize: 13.5, marginTop: 12, textAlign: "center" },
  cta: { borderRadius: RADIUS.lg, overflow: "hidden", marginTop: 18 },
  ctaGrad: { height: 52, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  ctaText: { color: C.white, fontFamily: FONT.headingMd, fontSize: 16 },
  backWrap: { alignItems: "center", padding: 14 },
  backText: { fontWeight: "800", fontSize: 14, color: C.muted },
  brain: { alignSelf: "center", marginBottom: 6 },
  brainGrid: { flexDirection: "row", gap: 12, marginTop: 14 },
  brainCol: { flex: 1, borderWidth: 1, borderRadius: RADIUS.md, padding: 13 },
  brainHead: { fontWeight: "800", fontSize: 13, marginBottom: 7 },
  brainItem: { fontSize: 12.5, color: C.ink2, fontWeight: "600", marginBottom: 3 },
  consent: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 18 },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: C.border, alignItems: "center", justifyContent: "center" },
  consentText: { flex: 1, fontSize: 13, color: C.ink2, fontWeight: "600" },
  // resume gate + 8-station progress bar
  restoreWrap: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, backgroundColor: C.card, padding: 24 },
  restoreText: { fontSize: 13.5, color: C.muted, fontWeight: "700" },
  stations: { marginBottom: 14 },
  stationDots: { flexDirection: "row", alignItems: "center", gap: 6 },
  stationDot: { flex: 1, height: 5, borderRadius: 3, backgroundColor: C.border },
  // ✓ = the server confirmed this stage. `visited` is the honest middle
  // ground: this device moved past the station, nobody claimed it is done.
  stationDotDone: { backgroundColor: JOURNEY.statusCompleteFg },
  stationDotVisited: { backgroundColor: JOURNEY.roleParentBorder },
  stationDotActive: { backgroundColor: C.primary },
  stationLabel: { marginTop: 7, fontSize: 12, fontWeight: "800", color: C.muted },
});
