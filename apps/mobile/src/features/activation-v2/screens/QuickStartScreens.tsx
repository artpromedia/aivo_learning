/**
 * Phase C — minimal learner quick start + parent snapshot (A2: C1–C6, G2).
 * First learner write happens HERE (basics submit) and requires the consent
 * receipt id — enforced by the api type and the machine's consent gate.
 * Snapshot answers autosave per question through the assessment outbox so
 * offline answering queues instead of failing (C6).
 */
import * as React from "react";
import { View } from "react-native";
import { Text, TextInput } from "../../../components/ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import type { ActivationApiClient, ConsentAffirmation } from "../api/activationApi";
import { announce, MIN_TARGET } from "../accessibility/a11y";
import { emitActivationEvent } from "../analytics/events";
import { ActivationScaffold, StepHeading } from "../components/ActivationScaffold";
import { Chip, ChoiceCard, ToggleRow } from "../components/bits";

import { EXACT_GRADES, type ExactGrade } from "@/lib/onboarding/exact-grade";

/** The exact enrolled grade — the server's accepted spelling (FX05); range codes were rejected. */
export const ACTIVATION_GRADES: readonly ExactGrade[] = EXACT_GRADES;

/** C1 — nickname · band. The first learner write: learner + server consent
 * grant materialize as ONE retry-idempotent operation (see bindRealApi).
 * The handoff's `schooling` field was dropped in this port — no production
 * contract stores it, and persisting a field nowhere would be worse than
 * asking one question fewer. */
export function LearnerBasicsScreen(p: {
  api: Pick<ActivationApiClient, "createConsentedLearner">;
  affirmation: ConsentAffirmation;
  onCreated: (learnerId: string, nickname: string) => void;
  onDuplicate: (existingLearnerId: string, nickname: string) => void;
  onBack?: () => void;
}) {
  const t = useTranslations("activation.basics");
  const [nickname, setNickname] = React.useState("");
  const [grade, setGrade] = React.useState<ExactGrade | null>(null);
  const tal = useTranslations("onboarding.addLearner");
  const gradeLabel = (g: ExactGrade) => (g === "PreK" ? tal("gradePreK") : g === "K" ? tal("gradeK") : tal("gradeNumber", { grade: g }));
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const nameRef = React.useRef<TextInput>(null);
  React.useEffect(() => emitActivationEvent("activation_step_viewed", { step: "learnerBasics" }), []);
  const valid = nickname.trim().length > 0 && grade != null;

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await p.api.createConsentedLearner({
        nickname: nickname.trim(),
        grade: grade!,
        affirmation: p.affirmation,
      });
      if (res.duplicateOf) {
        emitActivationEvent("activation_duplicate_learner", {});
        p.onDuplicate(res.duplicateOf, nickname.trim());
      } else {
        p.onCreated(res.learnerId, nickname.trim());
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t("nameTitle"));
      announce(t("nameTitle"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ActivationScaffold
      testID="act-basics-screen"
      onBack={p.onBack}
      cta={{ label: t("continue"), onPress: submit, disabled: !valid, loading: busy, testID: "act-basics-continue" }}
    >
      <Text style={{ fontSize: 11, fontWeight: "800", letterSpacing: 1, color: C.infoAccent, textTransform: "uppercase", marginTop: 16 }}>{t("eyebrow")}</Text>
      <StepHeading title={t("nameTitle")} sub={t("nameSub")} />
      <TextInput
        ref={nameRef}
        defaultValue=""
        onChangeText={setNickname}
        placeholder={t("namePlaceholder")}
        placeholderTextColor={C.slateMutedLight}
        autoCapitalize="words"
        autoComplete="off"
        importantForAutofill="no"
        accessibilityLabel={t("nameTitle")}
        testID="act-basics-nickname"
        clearButtonMode="while-editing"
        style={{ minHeight: 54, borderWidth: 2, borderColor: C.infoAccent, borderRadius: RADIUS.lg, paddingHorizontal: 16, fontSize: 16, fontWeight: "800", color: C.ink, marginTop: 14, backgroundColor: C.card }}
      />
      <Text style={{ fontSize: 13, fontWeight: "800", color: C.ink2, marginTop: 18 }}>{tal("exactGrade")}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 }} accessibilityRole="radiogroup">
        {ACTIVATION_GRADES.map((g) => (
          <Chip key={g} role="radio" label={gradeLabel(g)} selected={grade === g} onPress={() => setGrade(g)} testID={`act-basics-grade-${g}`} />
        ))}
      </View>
      {error ? (
        <Text accessibilityLiveRegion="polite" style={{ marginTop: 12, fontSize: 12.5, fontWeight: "700", color: C.dangerInk }}>{error}</Text>
      ) : null}
    </ActivationScaffold>
  );
}

/** G2 — duplicate learner resolution. Merge never overwrites the other parent's answers. */
export function DuplicateLearnerScreen(p: {
  nickname: string;
  bandLabel: string;
  inviterName: string;
  onResolve: (useExisting: boolean) => void;
}) {
  const t = useTranslations("activation.basics");
  const [useExisting, setUseExisting] = React.useState(true);
  return (
    <ActivationScaffold
      testID="act-duplicate-screen"
      cta={{
        label: t("continue"),
        onPress: () => {
          emitActivationEvent("activation_duplicate_learner", { resolution: useExisting ? "existing" : "new" });
          p.onResolve(useExisting);
        },
        testID: "act-duplicate-continue",
      }}
    >
      <StepHeading title={t("duplicateTitle", { name: p.nickname })} sub={t("duplicateBody", { name: p.nickname, band: p.bandLabel, inviter: p.inviterName })} />
      <View style={{ gap: 8, marginTop: 14 }} accessibilityRole="radiogroup">
        <ChoiceCard title={t("duplicateUseExisting")} sub={t("duplicateUseExistingSub")} selected={useExisting} onPress={() => setUseExisting(true)} testID="act-duplicate-existing" />
        <ChoiceCard title={t("duplicateCreateNew")} selected={!useExisting} onPress={() => setUseExisting(false)} testID="act-duplicate-new" />
      </View>
    </ActivationScaffold>
  );
}

/** C2 — priorities. CANONICAL `goals.goals` option ids from the shared
 * assessment instrument (@/lib/assessment/instrument), so activation answers
 * land in the same multi-rater record every role reads — never a parallel
 * taxonomy. Labels come from the i18n catalog (activation.priorities.goal_*). */
export const PRIORITY_GOAL_IDS = [
  "readingConfidence",
  "stayingFocused",
  "enjoyingMath",
  "writingSpelling",
  "makingFriends",
  "independence",
] as const;

export function PrioritiesScreen(p: {
  api: Pick<ActivationApiClient, "setLearnerPriorities">;
  learnerId: string;
  learnerName: string;
  onDone: () => void;
  onBack?: () => void;
}) {
  const t = useTranslations("activation.priorities");
  const tb = useTranslations("activation.basics");
  const [picked, setPicked] = React.useState<string[]>([]);
  const [busy, setBusy] = React.useState(false);
  const toggle = (id: string) =>
    setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= 3 ? cur : [...cur, id]));
  const submit = async () => {
    setBusy(true);
    try {
      await p.api.setLearnerPriorities(p.learnerId, picked);
      p.onDone();
    } finally {
      setBusy(false);
    }
  };
  return (
    <ActivationScaffold
      testID="act-priorities-screen"
      onBack={p.onBack}
      cta={{ label: tb("continue"), onPress: submit, disabled: picked.length === 0, loading: busy, testID: "act-priorities-continue" }}
    >
      <StepHeading title={t("title")} sub={t("sub", { name: p.learnerName })} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
        {PRIORITY_GOAL_IDS.map((id) => (
          <Chip key={id} label={t(`goal_${id}`)} selected={picked.includes(id)} onPress={() => toggle(id)} testID={`act-priority-${id}`} />
        ))}
      </View>
    </ActivationScaffold>
  );
}

/** C3 — essential sensory & access prefs; same contract the learner shell reads. */
export function SensoryScreen(p: {
  api: Pick<ActivationApiClient, "setLearnerAccessPrefs">;
  learnerId: string;
  learnerName: string;
  osReducedMotion: boolean;
  onDone: (prefs: { reducedMotion: boolean; readAloud: boolean; softAudio: boolean; extraTime: boolean }) => void;
  onBack?: () => void;
}) {
  const t = useTranslations("activation.sensory");
  const tb = useTranslations("activation.basics");
  const [prefs, setPrefs] = React.useState({
    reducedMotion: p.osReducedMotion, // inherit OS reduce-motion as the default
    readAloud: true,
    softAudio: false,
    extraTime: false,
  });
  const [busy, setBusy] = React.useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      await p.api.setLearnerAccessPrefs(p.learnerId, prefs);
      emitActivationEvent("activation_step_completed", { step: "learnerBasics" });
      p.onDone(prefs);
    } finally {
      setBusy(false);
    }
  };
  return (
    <ActivationScaffold
      testID="act-sensory-screen"
      onBack={p.onBack}
      cta={{ label: tb("continue"), onPress: submit, loading: busy, testID: "act-sensory-continue" }}
    >
      <StepHeading title={t("title", { name: p.learnerName })} sub={t("sub", { name: p.learnerName })} />
      <View style={{ gap: 8, marginTop: 14 }}>
        <ToggleRow title={t("calmMotion")} sub={t("calmMotionSub")} value={prefs.reducedMotion} onChange={(v) => setPrefs({ ...prefs, reducedMotion: v })} testID="act-sensory-motion" />
        <ToggleRow title={t("readAloud")} sub={t("readAloudSub")} value={prefs.readAloud} onChange={(v) => setPrefs({ ...prefs, readAloud: v })} testID="act-sensory-readaloud" />
        <ToggleRow title={t("softSounds")} sub={t("softSoundsSub")} value={prefs.softAudio} onChange={(v) => setPrefs({ ...prefs, softAudio: v })} testID="act-sensory-audio" />
        <ToggleRow title={t("extraTime")} sub={t("extraTimeSub")} value={prefs.extraTime} onChange={(v) => setPrefs({ ...prefs, extraTime: v })} testID="act-sensory-time" />
      </View>
    </ActivationScaffold>
  );
}

/** C4 — snapshot question spec. `section`/`field` are CANONICAL ids from the
 * shared assessment instrument (@/lib/assessment/instrument), so every answer
 * lands in the real multi-rater record under `${section}.${field}` — the full
 * parent assessment later shows these as already answered ("never discard
 * completed assessment work"). `multi` mirrors the instrument: a single tap
 * still answers a multi field (as a one-element array). */
export interface SnapshotQuestion {
  section: string;
  field: string;
  multi: boolean;
  category: string;
  prompt: string;
  whyKey: string;
  options: Array<{ id: string; label: string }>;
}

export function SnapshotScreen(p: {
  api: Pick<ActivationApiClient, "submitSnapshotAnswer">;
  learnerId: string;
  question: SnapshotQuestion;
  index: number; // 0..5
  total: number;
  offline: boolean;
  queuedCount: number;
  onAnswered: () => void;
  onSaveForLater: () => void;
  onBack?: () => void;
}) {
  const t = useTranslations("activation.snapshot");
  const [choice, setChoice] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => setChoice(null), [p.question.field, p.question.section]);

  const next = async () => {
    if (!choice || busy) return;
    setBusy(true);
    try {
      await p.api.submitSnapshotAnswer({
        learnerId: p.learnerId,
        section: p.question.section,
        field: p.question.field,
        value: p.question.multi ? [choice] : choice,
      });
    } catch {
      // The step advances anyway: answers autosave per question, and the
      // resume revalidation re-opens at the first unanswered question, so a
      // failed write is re-collected rather than lost silently.
    } finally {
      emitActivationEvent("activation_snapshot_answered", { questionIndex: p.index });
      setBusy(false);
      p.onAnswered();
    }
  };

  return (
    <ActivationScaffold testID="act-snapshot-screen" onBack={p.onBack}>
      {p.offline ? (
        <View accessibilityLiveRegion="polite" testID="act-snapshot-offline" style={{ backgroundColor: C.slateInkDeep, borderRadius: RADIUS.lg, padding: 12, marginTop: 12 }}>
          <Text style={{ color: C.white, fontSize: 11.5, fontWeight: "800" }}>{t("offlineBanner")}</Text>
          <Text style={{ color: C.onDarkTextSoft, fontSize: 11, fontWeight: "600", marginTop: 3 }}>
            {t("offlineBody")} {p.queuedCount > 0 ? t("offlineQueued", { count: p.queuedCount }) : ""}
          </Text>
        </View>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 14 }}>
        <View style={{ flexDirection: "row", gap: 5 }}>
          {Array.from({ length: p.total }).map((_, i) => (
            <View key={i} style={{ width: 22, height: 5, borderRadius: 3, backgroundColor: i <= p.index ? C.infoAccent : C.border }} />
          ))}
        </View>
        <Text style={{ fontSize: 11.5, fontWeight: "800", color: C.slateMutedLight }}>
          {t("progress", { current: p.index + 1, total: p.total, seconds: (p.total - p.index) * 15 })}
        </Text>
      </View>
      <View style={{ alignSelf: "flex-start", backgroundColor: C.warnWashAmber, borderRadius: RADIUS.pill, paddingHorizontal: 12, paddingVertical: 5, marginTop: 16 }}>
        <Text style={{ fontSize: 11, fontWeight: "800", color: C.warnInk }}>{p.question.category}</Text>
      </View>
      <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontWeight: "600", fontSize: 21, lineHeight: 27, color: C.ink, marginTop: 10 }}>
        {p.question.prompt}
      </Text>
      <View style={{ gap: 8, marginTop: 14 }} accessibilityRole="radiogroup">
        {p.question.options.map((o) => (
          <ChoiceCard key={o.id} title={o.label} selected={choice === o.id} onPress={() => setChoice(o.id)} testID={`act-snapshot-option-${o.id}`} />
        ))}
      </View>
      <Text style={{ fontSize: 12, fontWeight: "700", color: C.muted, marginTop: 13 }}>{t("whyWeAsk", { reason: p.question.whyKey })}</Text>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 14 }}>
        <Text
          onPress={() => {
            emitActivationEvent("activation_snapshot_saved_for_later", { questionIndex: p.index });
            p.onSaveForLater();
          }}
          accessibilityRole="button"
          testID="act-snapshot-save-later"
          style={{ fontSize: 13, fontWeight: "800", color: C.muted, minHeight: MIN_TARGET, textAlignVertical: "center" }}
        >
          {t("saveForLater")}
        </Text>
        <Text
          onPress={next}
          accessibilityRole="button"
          accessibilityState={{ disabled: !choice || busy }}
          testID="act-snapshot-next"
          style={{
            overflow: "hidden",
            minHeight: 48,
            paddingHorizontal: 26,
            paddingVertical: 14,
            borderRadius: RADIUS.pill,
            backgroundColor: choice ? C.primary : C.border,
            color: choice ? "#fff" : C.slateMutedLight,
            fontWeight: "800",
            fontSize: 14.5,
          }}
        >
          {t("next")}
        </Text>
      </View>
    </ActivationScaffold>
  );
}

/** C5 — resume card (also the app-kill re-entry surface). */
export function SnapshotResumeScreen(p: { learnerName: string; remaining: number; onContinue: () => void; onRestart: () => void }) {
  const t = useTranslations("activation.snapshot");
  return (
    <ActivationScaffold
      testID="act-resume-screen"
      cta={{ label: t("resumeContinue"), onPress: p.onContinue, testID: "act-resume-continue" }}
      secondary={{ label: t("resumeRestart"), onPress: p.onRestart, testID: "act-resume-restart" }}
    >
      <StepHeading title={t("resumeTitle")} sub={t("resumeBody", { name: p.learnerName, remaining: p.remaining })} />
    </ActivationScaffold>
  );
}
