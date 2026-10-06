import * as React from "react";
import { View, Text, Pressable, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator, AppState, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT_CTA, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { api, useResult } from "@mobile/shared";
import type { Role } from "@mobile/shared";
import { useTranslations } from "@mobile/i18n";
import {
  ASSESSMENT_SECTIONS as SECTIONS,
  ASSESSMENT_TOTAL as TOTAL,
  answerKey,
  readAnswer,
  isQuestionAnswered,
  type AssessmentAnswers,
  type AssessmentQuestion as Q,
  type AssessmentSection,
} from "@/lib/assessment/instrument";
import { SECTION_COPY, HELPER_LABELS, OPTION_LABELS, OPTION_EMOJI } from "@mobile/assessmentCopy";
import {
  classifySubmitResult,
  missingIdsForSection,
  submittedDisplay,
} from "@mobile/lib/assessmentSubmission";
import { assessmentSubmitOutbox, flushAssessmentSubmits } from "@mobile/lib/offline";
import {
  EDU_IDS,
  EDU_SECTION_KEY,
  EducationContextStep,
  validateEduBag,
  type EduBag,
} from "@mobile/components/assessment/EducationContextStep";
import { EDUCATION_SCHOOL_BOUND_MODES } from "@/lib/assessment/constructs";

/**
 * Mobile runner for the SHARED learner assessment instrument. The parent (in
 * onboarding) and an invited teacher / caregiver / therapist fill out the EXACT
 * same instrument the web app serves; answers persist through the same role-aware
 * API (getOrCreateParentAssessment / patchAssessmentSection), so AIVO gets
 * consistent multi-rater input. Requires an authenticated session (token).
 *
 * Flow (ADR 0009 §3, web RoleAssessmentRunner parity): sections autosave one by
 * one → REVIEW (per-section answered counts + jump links) → ATTESTATION →
 * explicit SUBMIT (api.submitAssessment with the respondent relationship).
 * The green "shared with the AIVO team" panel renders ONLY when the server
 * reports syncStatus === "synced"; a durably-accepted-but-still-syncing
 * submission shows the honest amber "Submitted — syncing" state with a manual
 * "Check again" re-fetch. A submit whose fetch failed offline is queued in the
 * durable assessmentSubmitOutbox, marked pending, and flushed when the app
 * foregrounds — it never renders as success until the server confirms it.
 */

/** Answers are kept under the namespaced `${section}.${question}` key — the
 *  scheme the server persists drafts in — so a saved draft rehydrates straight
 *  from GET /api/assessments/:learnerId, and duplicate bare ids across
 *  sections (e.g. `mode` in both communicationMode and deviceInteraction)
 *  can never collide. */
const SECTION_KEYS = SECTIONS.map((s) => s.key);

/** Which EDU-* answers count toward the education step's review progress
 *  (mode-dependent: school binding only for school-bound modes, the subject
 *  map only for hybrid; EDU-FRAME is optional and never counted). */
function eduProgressOf(bag: EduBag): { answered: number; total: number } {
  const mode = (bag["EDU-MODE"] ?? "").trim();
  const applicable = [
    "EDU-MODE",
    "EDU-YEAR",
    "EDU-RHYTHM",
    ...(EDUCATION_SCHOOL_BOUND_MODES.has(mode) ? ["EDU-SCHOOL"] : []),
    ...(mode === "hybrid" ? ["EDU-SUBJECTS"] : []),
    "EDU-CONFIRM",
  ] as const;
  const answered = applicable.filter((id) => !!(bag[id as keyof EduBag] ?? "").trim()).length;
  return { answered, total: applicable.length };
}

const ATTESTATION_KEY: Partial<Record<Role, string>> = {
  parent: "attestationParent",
  caregiver: "attestationCaregiver",
  teacher: "attestationTeacher",
  therapist: "attestationTherapist",
};

function useWindowTop() {
  const ref = React.useRef<View>(null);
  const [top, setTop] = React.useState(0);
  const onLayout = React.useCallback(() => {
    const view = ref.current;
    if (typeof view?.measureInWindow !== "function") return;
    view.measureInWindow((_x, y) => setTop(y));
  }, []);
  return { ref, top, onLayout };
}

export function AssessmentForm({
  learnerId,
  learnerName,
  respondentRole,
  continueLabel,
  onComplete,
  onSubmitted,
}: {
  learnerId: string;
  /** Display name for the submitted-panel copy; falls back to a localized stand-in. */
  learnerName?: string;
  /** The respondent's relationship to the learner — sent as the submit body's
   *  `relationship` and used for the role-appropriate attestation wording. */
  respondentRole: Role;
  /** Label of the CTA on the submitted panel (e.g. "Go to my dashboard"). */
  continueLabel: string;
  /** Fired ONLY from the submitted panel's CTA — never by a section save. */
  onComplete: () => void;
  /** Canonical acknowledgement hook: fired with the server-visible syncStatus
   *  each time a durable submission acceptance is (re)confirmed. */
  onSubmitted?: (syncStatus: string) => void;
}) {
  const t = useTranslations("mobile.components.assessmentForm");
  const ti = useTranslations("assessmentEcosystem.instrument");
  const kav = useWindowTop();
  const insets = useSafeAreaInsets();
  const loaded = useResult(() => api.getOrCreateParentAssessment(learnerId), [learnerId]);
  const [answers, setAnswers] = React.useState<AssessmentAnswers>({});
  // CTX program: the PARENT assessment opens with the education-context step
  // (the one onboarding surface that asks the schooling mode); other roles
  // keep the unchanged section flow. All step math derives from stepKeys.
  const hasEdu = respondentRole === "parent";
  const stepKeys = React.useMemo(
    () => (hasEdu ? [EDU_SECTION_KEY, ...SECTION_KEYS] : SECTION_KEYS),
    [hasEdu],
  );
  const reviewStep = stepKeys.length;
  const [step, setStep] = React.useState(0);
  const [errors, setErrors] = React.useState<Set<string>>(new Set());
  const [saving, setSaving] = React.useState(false);
  const [saveErr, setSaveErr] = React.useState(false);
  const [attested, setAttested] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [submitFailed, setSubmitFailed] = React.useState(false);
  const [incompleteNotice, setIncompleteNotice] = React.useState(false);
  /** Durable server acceptance of the submission (the ONLY source of the
   *  submitted panels) — null until api.submitAssessment (or a re-fetch of the
   *  assessment) confirms `submitted`. */
  const [ack, setAck] = React.useState<{ syncStatus: string } | null>(null);
  /** True while the submit is queued in the offline outbox (device-durable,
   *  NOT yet accepted by the server — shown as pending, never success). */
  const [queued, setQueued] = React.useState(false);
  const [checking, setChecking] = React.useState(false);

  const name = learnerName?.trim() ? learnerName : t("yourLearner");

  const onSubmittedRef = React.useRef(onSubmitted);
  onSubmittedRef.current = onSubmitted;
  const acceptAck = React.useCallback((syncStatus: string) => {
    setQueued(false);
    setSubmitFailed(false);
    setAck({ syncStatus });
    onSubmittedRef.current?.(syncStatus);
  }, []);

  React.useEffect(() => {
    if (loaded.status !== "success" || !loaded.data) return;
    const dto = loaded.data as typeof loaded.data & { syncStatus?: string };
    setAnswers(dto.answers as AssessmentAnswers);
    if (dto.submitted) {
      // Already submitted (resume / reopen): render the canonical ack state,
      // not the questionnaire.
      acceptAck(dto.syncStatus ?? "submitted");
      return;
    }
    // A submit queued offline in a previous run stays honest-pending.
    let alive = true;
    void assessmentSubmitOutbox.pending(learnerId).then((p) => {
      if (alive && p) setQueued(true);
    });
    return () => {
      alive = false;
    };
  }, [loaded.status, loaded.data, learnerId, acceptAck]);

  /** Re-fetch the assessment and adopt the server's visible syncStatus.
   *  Manual "Check again" affordance — there is no infinite spinner. */
  const checkAgain = React.useCallback(async () => {
    setChecking(true);
    const res = await api.getOrCreateParentAssessment(learnerId);
    setChecking(false);
    if (res.status === "success" && res.data) {
      const dto = res.data as typeof res.data & { syncStatus?: string };
      if (dto.submitted) acceptAck(dto.syncStatus ?? "submitted");
    }
  }, [learnerId, acceptAck]);

  // One automatic follow-up re-fetch shortly after landing in the pending
  // state (the server drains its sync outbox inline on the happy path, so one
  // re-check usually flips to synced); after that, "Check again" is manual.
  React.useEffect(() => {
    if (!ack || submittedDisplay(ack.syncStatus) !== "sync_pending") return;
    const timer = setTimeout(() => {
      void checkAgain();
    }, 2500);
    return () => clearTimeout(timer);
  }, [ack, checkAgain]);

  /** Try to deliver a queued offline submit NOW, then confirm against the
   *  server. Only a server-confirmed submission leaves the pending state. */
  const attemptQueuedDelivery = React.useCallback(async () => {
    await flushAssessmentSubmits();
    const pending = await assessmentSubmitOutbox.pending(learnerId);
    if (pending) return; // still offline/unsent — stay honestly pending
    const res = await api.getOrCreateParentAssessment(learnerId);
    if (res.status === "success" && res.data) {
      const dto = res.data as typeof res.data & { syncStatus?: string };
      if (dto.submitted) {
        acceptAck(dto.syncStatus ?? "submitted");
        return;
      }
    }
    if (res.status === "success") {
      // Queue empty but the server holds no submission (e.g. the replay was
      // rejected permanently): drop back to review with the honest error.
      setQueued(false);
      setSubmitFailed(true);
    }
  }, [learnerId, acceptAck]);

  // While queued: retry on every return to the foreground (the same AppState
  // "connectivity is likely back" signal the lesson outbox uses).
  React.useEffect(() => {
    if (!queued) return;
    void attemptQueuedDelivery();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void attemptQueuedDelivery();
    });
    return () => sub.remove();
  }, [queued, attemptQueuedDelivery]);

  const doSubmit = React.useCallback(async () => {
    if (!attested || submitting) return;
    setSubmitting(true);
    setSubmitFailed(false);
    setIncompleteNotice(false);
    // Retrying re-invokes this same call — the server treats a repeat submit
    // as a re-submission of the SAME assessment (idempotent), never a duplicate.
    const res = await api.submitAssessment(learnerId, { relationship: respondentRole });
    setSubmitting(false);
    const outcome = classifySubmitResult(res, stepKeys);
    if (outcome.kind === "submitted") {
      acceptAck(outcome.syncStatus);
      return;
    }
    if (outcome.kind === "incomplete") {
      // 422 INCOMPLETE: jump to the first step with a missing answer and
      // flag its unanswered questions (education-context problems included —
      // the server's mode-dependent context gaps land on step 0).
      setIncompleteNotice(true);
      if (outcome.firstMissingStep >= 0) {
        setStep(outcome.firstMissingStep);
        setErrors(new Set(missingIdsForSection(outcome.missing, stepKeys[outcome.firstMissingStep])));
      }
      return;
    }
    if (outcome.kind === "offline") {
      // The fetch never reached the server: queue durably, show pending —
      // never success — and flush on reconnect.
      await assessmentSubmitOutbox.enqueue({ learnerId, relationship: respondentRole });
      setQueued(true);
      return;
    }
    setSubmitFailed(true);
  }, [attested, submitting, learnerId, respondentRole, acceptAck, stepKeys]);

  if (loaded.status === "loading") {
    return <View style={s.center}><ActivityIndicator color={C.primary} /></View>;
  }
  if (loaded.status === "error") {
    return (
      <View style={s.center}>
        <Text style={s.errTitle}>{t("loadError")}</Text>
        <Pressable onPress={loaded.reload} style={s.retry}><Text style={s.retryText}>{t("tryAgain")}</Text></Pressable>
      </View>
    );
  }

  // ── Submitted (canonical server acknowledgement) ──────────────────────────
  if (ack) {
    const display = submittedDisplay(ack.syncStatus);
    if (display === "completed") {
      // syncStatus === "synced": the canonical write is confirmed.
      return (
        <View style={s.center}>
          <View style={s.tickGreen}><Icon name="check" size={34} color={C.green} strokeWidth={2.4} /></View>
          <Text style={s.panelTitle}>{t("submittedTitle")}</Text>
          <Text style={s.panelBody}>{t("submittedSyncedBody", { name })}</Text>
          <Pressable onPress={onComplete} accessibilityRole="button" style={[s.panelCta, shadowPurple(10)]}>
            <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.panelCtaGrad}>
              <Text style={s.panelCtaText}>{continueLabel}</Text>
            </LinearGradient>
          </Pressable>
        </View>
      );
    }
    // Durably accepted but still syncing (sync_pending / sync_failed /
    // "submitted"): honest amber — it doesn't count until confirmed.
    return (
      <View style={s.center}>
        <View style={s.tickAmber}><Icon name="refresh" size={30} color={C.warnInk} strokeWidth={2.2} /></View>
        <Text style={s.panelTitle}>{t("syncPendingTitle")}</Text>
        <View style={s.amberBadge}><Text style={s.amberBadgeText}>{t("syncPendingBadge")}</Text></View>
        <Text style={s.panelBody}>{t("syncPendingBody", { name })}</Text>
        <Pressable
          onPress={() => { void checkAgain(); }}
          disabled={checking}
          accessibilityRole="button"
          accessibilityState={{ busy: checking }}
          style={[s.retry, checking && { opacity: 0.6 }]}
        >
          <Text style={s.retryText}>{checking ? t("checking") : t("checkAgain")}</Text>
        </Pressable>
        <Pressable onPress={onComplete} accessibilityRole="button" style={[s.panelCta, shadowPurple(10)]}>
          <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.panelCtaGrad}>
            <Text style={s.panelCtaText}>{continueLabel}</Text>
          </LinearGradient>
        </Pressable>
      </View>
    );
  }

  // ── Queued offline (device-durable, NOT yet accepted by the server) ───────
  if (queued) {
    return (
      <View style={s.center}>
        <View style={s.tickAmber}><Icon name="refresh" size={30} color={C.warnInk} strokeWidth={2.2} /></View>
        <Text style={s.panelTitle}>{t("queuedTitle")}</Text>
        <View style={s.amberBadge}><Text style={s.amberBadgeText}>{t("queuedBadge")}</Text></View>
        <Text style={s.panelBody}>{t("queuedBody", { name })}</Text>
        <Pressable
          onPress={() => { void attemptQueuedDelivery(); }}
          accessibilityRole="button"
          style={s.retry}
        >
          <Text style={s.retryText}>{t("sendNow")}</Text>
        </Pressable>
      </View>
    );
  }

  const isReview = step === reviewStep;
  const isEduStep = hasEdu && !isReview && step === 0;
  const section = isReview || isEduStep ? null : SECTIONS[hasEdu ? step - 1 : step];

  /** Education-context answers as bare EDU-* ids ("" = explicitly cleared). */
  const eduBag: EduBag = {};
  for (const id of EDU_IDS) {
    const v = answers[`${EDU_SECTION_KEY}.${id}`];
    if (typeof v === "string") eduBag[id] = v;
  }
  const setEdu = (id: (typeof EDU_IDS)[number], value: string) => {
    setErrors((e) => {
      const n = new Set(e);
      n.delete(id);
      return n;
    });
    setAnswers((prev) => ({ ...prev, [`${EDU_SECTION_KEY}.${id}`]: value }));
  };

  // Save the education-context step (bare ids under the educationContext
  // section — the server re-namespaces and the ONE submit-time projection
  // persists it canonically), after the same mode-dependent checks the
  // server's 422 would raise.
  const advanceEdu = async () => {
    const problems = validateEduBag(eduBag);
    if (problems.length) {
      setErrors(new Set(problems));
      return;
    }
    setSaving(true);
    setSaveErr(false);
    const res = await api.patchAssessmentSection(learnerId, EDU_SECTION_KEY, eduBag);
    setSaving(false);
    if (res.status !== "success") {
      setSaveErr(true);
      return;
    }
    setStep(1);
  };

  /** This section's answers keyed by BARE question id — the PATCH body
   *  contract (the server re-namespaces them as `${section}.${field}`). */
  const bareBag = (sec: AssessmentSection): AssessmentAnswers => {
    const bag: AssessmentAnswers = {};
    sec.questions.forEach((q) => {
      const v = readAnswer(answers, sec.key, q.id);
      if (v !== undefined) bag[q.id] = v;
    });
    return bag;
  };
  const answeredCount = (sec: AssessmentSection): number => {
    const bag = bareBag(sec);
    return sec.questions.filter((q) => isQuestionAnswered(q, bag)).length;
  };

  const valueOf = (q: Q) => (section ? readAnswer(answers, section.key, q.id) : undefined);

  const toggle = (q: Q, opt: string) => {
    if (!section) return;
    setErrors((e) => { const n = new Set(e); n.delete(q.id); return n; });
    setAnswers((prev) => {
      const k = answerKey(section.key, q.id);
      if (q.multi) {
        const cur = (readAnswer(prev, section.key, q.id) as string[]) ?? [];
        return { ...prev, [k]: cur.includes(opt) ? cur.filter((x) => x !== opt) : [...cur, opt] };
      }
      return { ...prev, [k]: opt };
    });
  };

  // Save the current section, then move ONE step forward — into the next
  // section, or (after the LAST section) into REVIEW. Submission is a separate,
  // explicit act on the review step; this never submits and never completes.
  const advance = async () => {
    if (!section) return;
    const sectionData = bareBag(section);
    const unanswered = section.questions.filter((q) => !isQuestionAnswered(q, sectionData)).map((q) => q.id);
    if (unanswered.length) { setErrors(new Set(unanswered)); return; }
    setSaving(true);
    setSaveErr(false);
    const res = await api.patchAssessmentSection(learnerId, section.key, sectionData);
    setSaving(false);
    if (res.status !== "success") { setSaveErr(true); return; }
    setStep(step + 1);
  };

  // ── Review + attestation + explicit submit ────────────────────────────────
  if (isReview) {
    const attestationKey = ATTESTATION_KEY[respondentRole] ?? "attestationGeneric";
    const eduProgress = hasEdu ? eduProgressOf(eduBag) : null;
    return (
      <View style={{ flex: 1 }}>
        <View style={s.progress}>
          {Array.from({ length: reviewStep + 1 }).map((_, i) => (
            <View key={i} style={[s.seg, i <= step && { backgroundColor: C.primary }]} />
          ))}
        </View>
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
          <Text style={s.eyebrow}>{t("reviewEyebrow").toUpperCase()}</Text>
          <Text style={s.title}>{t("reviewTitle")}</Text>
          <Text style={s.sub}>{t("reviewSub")}</Text>

          <View style={{ marginTop: 16, gap: 10 }}>
            {eduProgress ? (
              <Pressable
                onPress={() => setStep(0)}
                accessibilityRole="button"
                accessibilityLabel={t("editSectionA11y", {
                  section: ti("sections.parent.educationContext.eyebrow", { name }),
                })}
                style={s.reviewRow}
              >
                <View style={{ flex: 1 }}>
                  <Text style={s.reviewRowTitle}>
                    {ti("sections.parent.educationContext.eyebrow", { name })}
                  </Text>
                  <Text
                    style={[
                      s.reviewRowCount,
                      eduProgress.answered < eduProgress.total && { color: C.warnInk },
                    ]}
                  >
                    {t("reviewAnswered", { answered: eduProgress.answered, total: eduProgress.total })}
                  </Text>
                </View>
                <Text style={s.reviewRowEdit}>{t("edit")}</Text>
              </Pressable>
            ) : null}
            {SECTIONS.map((sec, i) => {
              const done = answeredCount(sec);
              const total = sec.questions.length;
              const complete = done === total;
              return (
                <Pressable
                  key={sec.key}
                  onPress={() => setStep(hasEdu ? i + 1 : i)}
                  accessibilityRole="button"
                  accessibilityLabel={t("editSectionA11y", { section: SECTION_COPY[sec.key]?.eyebrow ?? sec.key })}
                  style={s.reviewRow}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={s.reviewRowTitle}>{SECTION_COPY[sec.key]?.eyebrow ?? sec.key}</Text>
                    <Text style={[s.reviewRowCount, !complete && { color: C.warnInk }]}>
                      {t("reviewAnswered", { answered: done, total })}
                    </Text>
                  </View>
                  <Text style={s.reviewRowEdit}>{t("edit")}</Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            onPress={() => setAttested((a) => !a)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: attested }}
            style={s.attestRow}
          >
            <View style={[s.attestBox, attested && { backgroundColor: C.primary, borderColor: C.primary }]}>
              {attested ? <Icon name="check" size={13} color="#fff" strokeWidth={2.6} /> : null}
            </View>
            <Text style={s.attestText}>{t(attestationKey, { name })}</Text>
          </Pressable>

          {incompleteNotice ? <Text style={s.fieldErr}>{t("incomplete")}</Text> : null}
          {submitFailed ? <Text style={s.fieldErr}>{t("submitFailed")}</Text> : null}
        </ScrollView>
        <View style={s.footer}>
          <Pressable onPress={() => setStep(reviewStep - 1)} style={s.back}><Text style={s.backText}>{t("back")}</Text></Pressable>
          <Text style={s.stepLabel}>{t("stepOf", { step: reviewStep + 1, total: reviewStep + 1 })}</Text>
          <Pressable
            onPress={() => { void doSubmit(); }}
            disabled={!attested || submitting}
            accessibilityRole="button"
            accessibilityState={{ disabled: !attested || submitting, busy: submitting }}
            style={[s.cta, attested && !submitting ? shadowPurple(8) : { opacity: 0.5 }]}
          >
            <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.ctaGrad}>
              {submitting ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <ActivityIndicator color="#fff" size="small" />
                  <Text style={s.ctaText}>{t("submitting")}</Text>
                </View>
              ) : (
                <Text style={s.ctaText}>{t("submit")}</Text>
              )}
            </LinearGradient>
          </Pressable>
        </View>
      </View>
    );
  }

  // ── Education-context step (parent only, step 0 — CTX program) ────────────
  if (isEduStep) {
    return (
      <View style={{ flex: 1 }}>
        <View style={s.progress}>
          {Array.from({ length: reviewStep + 1 }).map((_, i) => (
            <View key={i} style={[s.seg, i <= step && { backgroundColor: C.primary }]} />
          ))}
        </View>
        <View ref={kav.ref} onLayout={kav.onLayout} style={{ flex: 1 }}>
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            keyboardVerticalOffset={kav.top}
            style={{ flex: 1 }}
          >
            <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <EducationContextStep
                learnerId={learnerId}
                who={name}
                bag={eduBag}
                set={setEdu}
                errors={errors}
              />
              {saveErr ? <Text style={s.fieldErr}>{t("saveError")}</Text> : null}
              {incompleteNotice ? <Text style={s.fieldErr}>{t("incomplete")}</Text> : null}
            </ScrollView>
            <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
              <View style={{ width: 60 }} />
              <Text style={s.stepLabel}>{t("stepOf", { step: 1, total: reviewStep + 1 })}</Text>
              <Pressable
                onPress={() => void advanceEdu()}
                disabled={saving}
                accessibilityRole="button"
                style={[s.cta, shadowPurple(8), saving && { opacity: 0.6 }]}
              >
                <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.ctaGrad}>
                  <Text style={s.ctaText}>{saving ? t("saving") : t("continue")}</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </KeyboardAvoidingView>
        </View>
      </View>
    );
  }

  // ── Section questionnaire ─────────────────────────────────────────────────
  if (!section) return null;
  const copy = SECTION_COPY[section.key];

  return (
    <View style={{ flex: 1 }}>
      <View style={s.progress}>
        {Array.from({ length: reviewStep + 1 }).map((_, i) => (
          <View key={i} style={[s.seg, i <= step && { backgroundColor: C.primary }]} />
        ))}
      </View>

      <View ref={kav.ref} onLayout={kav.onLayout} style={{ flex: 1 }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={kav.top}
          style={{ flex: 1 }}
        >
          <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
            <Text style={s.eyebrow}>{copy.eyebrow.toUpperCase()}</Text>
            <Text style={s.title}>{copy.title}</Text>
            <Text style={s.sub}>{copy.sub}</Text>

            {section.questions.map((q) => (
              <View key={q.id} style={{ marginTop: 18 }}>
                <Text style={s.qLabel}>{copy.q[q.labelKey] ?? ""}</Text>
                <Text style={s.helper}>{HELPER_LABELS[q.helper]}</Text>
                <View style={{ gap: 10 }}>
                  {q.opts.map((opt) => {
                    const selected = q.multi
                      ? ((valueOf(q) as string[]) ?? []).includes(opt)
                      : valueOf(q) === opt;
                    return (
                      <Pressable
                        key={opt}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => toggle(q, opt)}
                        style={[s.opt, selected && s.optSel]}
                      >
                        <Text style={s.optEmoji}>{OPTION_EMOJI[opt] ?? "•"}</Text>
                        <Text style={[s.optLabel, selected && { color: C.primaryDeeper }]}>
                          {OPTION_LABELS[opt] ?? opt}
                        </Text>
                        <View style={[s.checkDot, selected && { backgroundColor: C.primary, borderColor: C.primary }]}>
                          {selected ? <Icon name="check" size={13} color="#fff" strokeWidth={3} /> : null}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
                {errors.has(q.id) ? <Text style={s.fieldErr}>{HELPER_LABELS[q.helper]}</Text> : null}
              </View>
            ))}
            {saveErr ? <Text style={s.fieldErr}>{t("saveError")}</Text> : null}
            {incompleteNotice ? <Text style={s.fieldErr}>{t("incomplete")}</Text> : null}
          </ScrollView>

          <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
            {step > 0 ? (
              <Pressable onPress={() => setStep(step - 1)} style={s.back}><Text style={s.backText}>{t("back")}</Text></Pressable>
            ) : <View style={{ width: 60 }} />}
            <Text style={s.stepLabel}>{t("stepOf", { step: step + 1, total: reviewStep + 1 })}</Text>
            <Pressable onPress={advance} disabled={saving} accessibilityRole="button" style={[s.cta, shadowPurple(8), saving && { opacity: 0.6 }]}>
              <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.ctaGrad}>
                <Text style={s.ctaText}>{saving ? t("saving") : step < reviewStep - 1 ? t("continue") : t("review")}</Text>
              </LinearGradient>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 14 },
  errTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 18, color: C.slateInk, textAlign: "center" },
  retry: { borderWidth: 1, borderColor: C.primary, borderRadius: RADIUS.md, paddingHorizontal: 18, paddingVertical: 10 },
  retryText: { color: C.primary, fontWeight: "800", fontSize: 14 },
  progress: { flexDirection: "row", gap: 6, paddingHorizontal: 18, paddingTop: 12 },
  seg: { flex: 1, height: 6, borderRadius: 3, backgroundColor: C.primaryBorderTint },
  scroll: { padding: 18, paddingBottom: 24 },
  eyebrow: { fontWeight: "800", fontSize: 11, color: C.teal, letterSpacing: 1, marginBottom: 6 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 26, color: C.slateInk },
  sub: { fontSize: 14.5, color: C.slateMuted, marginTop: 6, lineHeight: 21, fontFamily: FONT.adultRegular },
  qLabel: { fontFamily: FONT.heading, fontWeight: "600", fontSize: 18, color: C.slateInk },
  helper: { fontSize: 13, color: C.slateMutedLight, marginTop: 2, marginBottom: 10 },
  opt: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#fff", borderWidth: 1.5, borderColor: C.slateBorder, borderRadius: RADIUS.lg, padding: 14, ...shadow(3) },
  optSel: { borderColor: C.primary },
  optEmoji: { fontSize: 20, width: 26, textAlign: "center" },
  optLabel: { flex: 1, fontWeight: "800", fontSize: 15, color: C.slateInk2 },
  checkDot: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: C.primaryBorderStrong, alignItems: "center", justifyContent: "center" },
  fieldErr: { color: C.dangerInk, fontWeight: "700", fontSize: 13, marginTop: 8 },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 14, borderTopWidth: 1, borderTopColor: C.slateBorder, backgroundColor: "#fff" },
  back: { width: 60 },
  backText: { fontWeight: "800", fontSize: 14, color: C.slateMuted },
  stepLabel: { fontWeight: "800", fontSize: 12.5, color: C.slateMutedLight },
  cta: { borderRadius: RADIUS.pill, overflow: "hidden" },
  ctaGrad: { height: 46, paddingHorizontal: 22, alignItems: "center", justifyContent: "center" },
  ctaText: { color: "#fff", fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 15 },
  // review
  reviewRow: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#fff", borderWidth: 1.5, borderColor: C.slateBorder, borderRadius: RADIUS.lg, padding: 14, ...shadow(3) },
  reviewRowTitle: { fontWeight: "800", fontSize: 14.5, color: C.slateInk },
  reviewRowCount: { fontSize: 12.5, color: C.slateMuted, marginTop: 2, fontWeight: "700" },
  reviewRowEdit: { color: C.primary, fontWeight: "800", fontSize: 13.5 },
  attestRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 20 },
  attestBox: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: C.slateBorder, alignItems: "center", justifyContent: "center" },
  attestText: { flex: 1, fontSize: 13, color: C.slateInk2, fontWeight: "600", lineHeight: 19 },
  // submitted / queued panels
  tickGreen: { width: 74, height: 74, borderRadius: 37, backgroundColor: C.successWash, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  tickAmber: { width: 74, height: 74, borderRadius: 37, backgroundColor: C.warnWash, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  panelTitle: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.slateInk, textAlign: "center" },
  panelBody: { fontSize: 14.5, color: C.slateMuted, textAlign: "center", lineHeight: 21, fontFamily: FONT.adultRegular, maxWidth: 360 },
  amberBadge: { backgroundColor: C.warnWash, borderWidth: 1, borderColor: C.warnBorderSand, borderRadius: RADIUS.pill, paddingHorizontal: 12, paddingVertical: 5 },
  amberBadgeText: { color: C.warnInk, fontWeight: "800", fontSize: 12.5 },
  panelCta: { borderRadius: RADIUS.lg, overflow: "hidden", marginTop: 10, alignSelf: "stretch", maxWidth: 360 },
  panelCtaGrad: { height: 52, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  panelCtaText: { color: "#fff", fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16 },
});
