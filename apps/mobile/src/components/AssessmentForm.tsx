import * as React from "react";
import { View, Pressable, ScrollView, ActivityIndicator, AppState, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { KeyboardAwareScrollView, KeyboardStickyView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { C, FONT, RADIUS, SPACE, TARGET } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { api, useResult } from "@mobile/shared";
import { ContributionNextSteps } from "@mobile/components/ContributionNextSteps";
import type { Role } from "@mobile/shared";
import { useTranslations } from "@mobile/i18n";
import {
  ASSESSMENT_SECTIONS as SECTIONS,
  answerKey,
  readAnswer,
  isQuestionAnswered,
  type AssessmentAnswers,
  type AssessmentQuestion as Q,
  type AssessmentSection,
} from "@/lib/assessment/instrument";
import { SECTION_COPY, HELPER_LABELS, OPTION_LABELS } from "@mobile/assessmentCopy";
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
  const insets = useSafeAreaInsets();
  const [footerHeight, setFooterHeight] = React.useState(0);
  const loaded = useResult(() => api.getOrCreateParentAssessment(learnerId), [learnerId]);
  const loadedData = loaded.data;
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
    if (loaded.status !== "success" || !loadedData) return;
    const dto = loadedData as typeof loadedData & { syncStatus?: string };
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
  }, [loaded.status, loadedData, learnerId, acceptAck]);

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

  // The ONE submit call: the first submit and a sync_failed re-send both
  // re-submit the SAME assessment (idempotent server-side).
  const sendSubmission = React.useCallback(
    () => api.submitAssessment(learnerId, { relationship: respondentRole }),
    [learnerId, respondentRole],
  );

  const doSubmit = React.useCallback(async () => {
    if (!attested || submitting) return;
    setSubmitting(true);
    setSubmitFailed(false);
    setIncompleteNotice(false);
    // Retrying re-invokes this same call — the server treats a repeat submit
    // as a re-submission of the SAME assessment (idempotent), never a duplicate.
    const res = await sendSubmission();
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
  }, [attested, submitting, learnerId, respondentRole, acceptAck, stepKeys, sendSubmission]);

  // A failed canonical sync is never silent: the submitter re-sends the SAME
  // submission (idempotent server-side; re-arms the durable outbox).
  const [resending, setResending] = React.useState(false);
  const [resendFailed, setResendFailed] = React.useState(false);
  const resend = React.useCallback(async () => {
    setResending(true);
    setResendFailed(false);
    const res = await sendSubmission();
    setResending(false);
    const outcome = classifySubmitResult(res, stepKeys);
    if (outcome.kind === "submitted") acceptAck(outcome.syncStatus);
    else setResendFailed(true);
  }, [sendSubmission, stepKeys, acceptAck]);

  if (loaded.status === "loading") {
    return <View style={s.center} accessibilityRole="progressbar" accessibilityLabel={t("saving")}><ActivityIndicator color={C.actionBg} /></View>;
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
          {respondentRole !== "parent" ? (
            <ContributionNextSteps learnerId={learnerId} learnerName={name} role={respondentRole} />
          ) : null}
          <Pressable onPress={onComplete} accessibilityRole="button" style={({ pressed }) => [s.panelCta, pressed && s.pressed]}>
            <View style={s.panelCtaGrad}>
              <Text style={s.panelCtaText}>{continueLabel}</Text>
            </View>
          </Pressable>
        </View>
      );
    }
    if (ack.syncStatus === "sync_failed") {
      return (
        <View style={s.center} testID="assessment-sync-failed">
          <View style={s.tickAmber}><Icon name="refresh" size={30} color={C.warnInk} strokeWidth={2.2} /></View>
          <Text accessibilityRole="header" style={s.panelTitle}>{t("syncFailedTitle")}</Text>
          <Text accessibilityLiveRegion="polite" style={s.panelBody}>{t("syncFailedBody", { name })}</Text>
          {resendFailed ? (
            <Text accessibilityLiveRegion="polite" style={[s.panelBody, { color: C.dangerInk }]}>{t("submitFailed")}</Text>
          ) : null}
          <Pressable
            onPress={() => { void resend(); }}
            disabled={resending}
            accessibilityRole="button"
            accessibilityState={{ busy: resending }}
            testID="assessment-sync-retry"
            style={[s.retry, resending && { opacity: 0.6 }]}
          >
            <Text style={s.retryText}>{resending ? t("sending") : t("sendAgain")}</Text>
          </Pressable>
          {respondentRole !== "parent" ? (
            <ContributionNextSteps learnerId={learnerId} learnerName={name} role={respondentRole} />
          ) : null}
          <Pressable onPress={onComplete} accessibilityRole="button" style={({ pressed }) => [s.panelCta, pressed && s.pressed]}>
            <View style={s.panelCtaGrad}>
              <Text style={s.panelCtaText}>{continueLabel}</Text>
            </View>
          </Pressable>
        </View>
      );
    }
    // Durably accepted but still syncing (sync_pending / "submitted"):
    // honest amber — it doesn't count until confirmed.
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
        {respondentRole !== "parent" ? (
          <ContributionNextSteps learnerId={learnerId} learnerName={name} role={respondentRole} />
        ) : null}
        <Pressable onPress={onComplete} accessibilityRole="button" style={({ pressed }) => [s.panelCta, pressed && s.pressed]}>
          <View style={s.panelCtaGrad}>
            <Text style={s.panelCtaText}>{continueLabel}</Text>
          </View>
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
            <View key={i} style={[s.seg, i < step && s.segDone, i === step && s.segCurrent]} />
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
            <View style={[s.attestBox, attested && { backgroundColor: C.actionBg, borderColor: C.actionBg }]}>
              {attested ? <Icon name="check" size={14} color={C.actionFg} strokeWidth={2.5} /> : null}
            </View>
            <Text style={s.attestText}>{t(attestationKey, { name })}</Text>
          </Pressable>

          {incompleteNotice ? <Text style={s.alert} accessibilityRole="alert" accessibilityLiveRegion="polite">{t("incomplete")}</Text> : null}
          {submitFailed ? <Text style={s.alert} accessibilityRole="alert" accessibilityLiveRegion="polite">{t("submitFailed")}</Text> : null}
        </ScrollView>
        <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
          <Pressable onPress={() => setStep(reviewStep - 1)} style={s.back}><Text style={s.backText}>{t("back")}</Text></Pressable>
          <Text style={s.stepLabel}>{t("stepOf", { step: reviewStep + 1, total: reviewStep + 1 })}</Text>
          <Pressable
            onPress={() => { void doSubmit(); }}
            disabled={!attested || submitting}
            accessibilityRole="button"
            accessibilityState={{ disabled: !attested || submitting, busy: submitting }}
            style={[s.cta, !(attested && !submitting) && s.ctaBlocked]}
          >
            <View style={s.ctaGrad}>
              {submitting ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <ActivityIndicator color={C.actionFg} size="small" />
                  <Text style={s.ctaText}>{t("submitting")}</Text>
                </View>
              ) : (
                <Text style={s.ctaText}>{t("submit")}</Text>
              )}
            </View>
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
            <View key={i} style={[s.seg, i < step && s.segDone, i === step && s.segCurrent]} />
          ))}
        </View>
        <View style={{ flex: 1 }}>
          <KeyboardAwareScrollView
            contentContainerStyle={s.scroll}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            bottomOffset={footerHeight + 16}
          >
            <EducationContextStep
              learnerId={learnerId}
              who={name}
              bag={eduBag}
              set={setEdu}
              errors={errors}
            />
            {saveErr ? <Text style={s.alert} accessibilityRole="alert" accessibilityLiveRegion="polite">{t("saveError")}</Text> : null}
            {incompleteNotice ? <Text style={s.alert} accessibilityRole="alert" accessibilityLiveRegion="polite">{t("incomplete")}</Text> : null}
          </KeyboardAwareScrollView>
          <KeyboardStickyView>
            <View
              onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)}
              style={[s.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}
            >
              <View style={{ width: 60 }} />
              <Text style={s.stepLabel}>{t("stepOf", { step: 1, total: reviewStep + 1 })}</Text>
              <Pressable
                onPress={() => void advanceEdu()}
                disabled={saving}
                accessibilityRole="button"
                style={[s.cta, saving && { opacity: 0.6 }]}
              >
                <View style={s.ctaGrad}>
                  <Text style={s.ctaText}>{saving ? t("saving") : t("continue")}</Text>
                </View>
              </Pressable>
            </View>
          </KeyboardStickyView>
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
          <View key={i} style={[s.seg, i < step && s.segDone, i === step && s.segCurrent]} />
        ))}
      </View>

      <View style={{ flex: 1 }}>
        <KeyboardAwareScrollView
          contentContainerStyle={s.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          bottomOffset={footerHeight + 16}
        >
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
                      <Text style={[s.optLabel, selected && { color: C.actionBg }]}>
                        {OPTION_LABELS[opt] ?? opt}
                      </Text>
                      <View style={[s.checkDot, q.multi && s.checkSquare, selected && { backgroundColor: C.actionBg, borderColor: C.actionBg }]}>
                        {selected ? <Icon name="check" size={14} color={C.actionFg} strokeWidth={2.5} /> : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              {errors.has(q.id) ? <Text style={s.fieldErr}>{HELPER_LABELS[q.helper]}</Text> : null}
            </View>
          ))}
          {saveErr ? <Text style={s.alert} accessibilityRole="alert" accessibilityLiveRegion="polite">{t("saveError")}</Text> : null}
          {incompleteNotice ? <Text style={s.alert} accessibilityRole="alert" accessibilityLiveRegion="polite">{t("incomplete")}</Text> : null}
        </KeyboardAwareScrollView>

        <KeyboardStickyView>
          <View
            onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)}
            style={[s.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}
          >
            {step > 0 ? (
              <Pressable onPress={() => setStep(step - 1)} style={s.back}><Text style={s.backText}>{t("back")}</Text></Pressable>
            ) : <View style={{ width: 60 }} />}
            <Text style={s.stepLabel}>{t("stepOf", { step: step + 1, total: reviewStep + 1 })}</Text>
            <Pressable onPress={advance} disabled={saving} accessibilityRole="button" style={[s.cta, saving && { opacity: 0.6 }]}>
              <View style={s.ctaGrad}>
                <Text style={s.ctaText}>{saving ? t("saving") : step < reviewStep - 1 ? t("continue") : t("review")}</Text>
              </View>
            </Pressable>
          </View>
        </KeyboardStickyView>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: SPACE.xl, gap: SPACE.md },
  errTitle: { fontFamily: FONT.heading, fontSize: 18, color: C.slateInk, textAlign: "center" },
  retry: { minHeight: TARGET.min, justifyContent: "center", borderWidth: 1, borderColor: C.actionBg, backgroundColor: C.card, borderRadius: RADIUS.action, paddingHorizontal: SPACE.lg },
  retryText: { color: C.actionBg, fontFamily: FONT.adultBold, fontSize: 14, textAlign: "center" },
  progress: { flexDirection: "row", gap: 4, paddingHorizontal: SPACE.lg, paddingTop: SPACE.md },
  seg: { flex: 1, height: 4, borderRadius: 2, backgroundColor: C.warmSoftBg },
  segDone: { backgroundColor: C.actionBg },
  segCurrent: { backgroundColor: C.actionHover },
  scroll: { padding: SPACE.lg, paddingBottom: SPACE.xl },
  eyebrow: { fontFamily: FONT.adultBold, fontSize: 12, color: C.slateInk2, letterSpacing: 0.8, marginBottom: SPACE.xs },
  title: { fontFamily: FONT.heading, fontSize: 28, lineHeight: 34, color: C.slateInk },
  sub: { fontSize: 16, color: C.slateInk2, marginTop: SPACE.xs, lineHeight: 24, fontFamily: FONT.adultRegular },
  qLabel: { fontFamily: FONT.heading, fontSize: 18, lineHeight: 24, color: C.slateInk },
  helper: { fontSize: 14, color: C.slateMutedLight, marginTop: 2, marginBottom: SPACE.sm, fontFamily: FONT.adultRegular },
  opt: { flexDirection: "row", alignItems: "center", gap: SPACE.sm, minHeight: 52, backgroundColor: C.card, borderWidth: 1, borderColor: C.slateBorder, borderRadius: RADIUS.row, paddingHorizontal: SPACE.md, paddingVertical: SPACE.sm },
  optSel: { borderColor: C.actionBg, borderWidth: 2, backgroundColor: C.warmSoftBg },
  optLabel: { flex: 1, fontFamily: FONT.adultBold, fontSize: 16, color: C.slateInk2 },
  checkDot: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: C.strokeStrong, alignItems: "center", justifyContent: "center" },
  checkSquare: { borderRadius: RADIUS.chip },
  fieldErr: { color: C.dangerInk, fontFamily: FONT.adultBold, fontSize: 14, marginTop: SPACE.xs },
  alert: { color: C.dangerInk, fontFamily: FONT.adultBold, fontSize: 14, lineHeight: 20, marginTop: SPACE.md, padding: SPACE.sm, borderWidth: 1, borderColor: C.dangerInk, borderRadius: RADIUS.row, backgroundColor: C.card },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACE.sm, paddingHorizontal: SPACE.lg, paddingTop: SPACE.sm, borderTopWidth: 1, borderTopColor: C.slateBorder, backgroundColor: C.card },
  back: { minWidth: 60, minHeight: TARGET.min, justifyContent: "center" },
  backText: { fontFamily: FONT.adultBold, fontSize: 14, color: C.slateInk2 },
  stepLabel: { fontFamily: FONT.adultBold, fontSize: 12, color: C.slateMutedLight },
  cta: { borderRadius: RADIUS.action, overflow: "hidden", backgroundColor: C.actionBg },
  ctaBlocked: { opacity: 0.5 },
  ctaGrad: { minHeight: TARGET.min, paddingHorizontal: SPACE.lg, alignItems: "center", justifyContent: "center" },
  ctaText: { color: C.actionFg, fontFamily: FONT.adultBold, fontSize: 16 },
  pressed: { backgroundColor: C.actionHover },
  // review
  reviewRow: { flexDirection: "row", alignItems: "center", gap: SPACE.sm, minHeight: TARGET.min + 8, backgroundColor: C.card, borderWidth: 1, borderColor: C.slateBorder, borderRadius: RADIUS.row, padding: SPACE.md },
  reviewRowTitle: { fontFamily: FONT.adultBold, fontSize: 16, color: C.slateInk },
  reviewRowCount: { fontSize: 14, color: C.slateInk2, marginTop: 2, fontFamily: FONT.adultRegular },
  reviewRowEdit: { color: C.actionBg, fontFamily: FONT.adultBold, fontSize: 14, textDecorationLine: "underline" },
  attestRow: { flexDirection: "row", alignItems: "flex-start", gap: SPACE.sm, marginTop: SPACE.lg, padding: SPACE.md, minHeight: TARGET.min, borderWidth: 1, borderColor: C.slateBorder, borderRadius: RADIUS.row, backgroundColor: C.card },
  attestBox: { width: 24, height: 24, borderRadius: RADIUS.chip, borderWidth: 2, borderColor: C.strokeStrong, alignItems: "center", justifyContent: "center" },
  attestText: { flex: 1, fontSize: 14, color: C.slateInk, fontFamily: FONT.adultRegular, lineHeight: 21 },
  // submitted / queued panels
  tickGreen: { width: 64, height: 64, borderRadius: 32, backgroundColor: C.successWash, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  tickAmber: { width: 64, height: 64, borderRadius: 32, backgroundColor: C.warnWash, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  panelTitle: { fontFamily: FONT.heading, fontSize: 22, lineHeight: 28, color: C.slateInk, textAlign: "center" },
  panelBody: { fontSize: 16, color: C.slateInk2, textAlign: "center", lineHeight: 24, fontFamily: FONT.adultRegular, maxWidth: 380 },
  amberBadge: { backgroundColor: C.warnWash, borderWidth: 1, borderColor: C.warnBorderSand, borderRadius: RADIUS.chip, paddingHorizontal: SPACE.sm, paddingVertical: 4 },
  amberBadgeText: { color: C.warnInk, fontFamily: FONT.adultBold, fontSize: 12 },
  panelCta: { borderRadius: RADIUS.action, marginTop: SPACE.sm, alignSelf: "stretch", maxWidth: 380, backgroundColor: C.actionBg },
  panelCtaGrad: { minHeight: TARGET.min, alignItems: "center", justifyContent: "center", paddingHorizontal: SPACE.md },
  panelCtaText: { color: C.actionFg, fontFamily: FONT.adultBold, fontSize: 16 },
});
