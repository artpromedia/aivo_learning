import * as React from "react";
import { LearnerNextStepNative } from "@mobile/components/LearnerNextStepNative";
import { registerForGrade, resolveLearnerOutcome } from "@/lib/lesson-shell/learnerOutcome";
import { AppState, View, Pressable, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { LinearGradient } from "expo-linear-gradient";
import { getTutorShell } from "@aivo/lesson-shell/client";
import { C, FONT, GRADIENT_CTA, RADIUS, shadowPurple } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner, LessonRun, Tutor } from "@mobile/shared";
import { useApp, useLearnerApiId, useRouteIntent, useSessionUserId } from "@mobile/AppContext";
import { navIntent } from "@mobile/routeParity";
import { listAdaptiveDomains } from "@/lib/api/adaptive-learning";
import { offerEntryCheck } from "@/lib/api/entry-check";
import { effectiveReadiness, getTutorReadiness, PREPARATION_STATUS_KEYS } from "@/lib/api/tutor-readiness";
import { useData } from "@mobile/useData";
import { Icon } from "@mobile/icons";
import { useTranslations, useLocale } from "@mobile/i18n";
import { relativeDay } from "@mobile/presentation";
import { speak } from "@mobile/speak";
import { TutorTile } from "@mobile/components/TutorTile";
import { Loading, ErrorState, EmptyState } from "@mobile/components/StateKit";
import { learnerHomePresentation } from "@/components/home/contract";
import { useLearnerPresentationResolution } from "@mobile/presentationResolution";
import { useEffectiveAvailability } from "@/lib/api/useEffectiveAvailability";
import { availabilityKey, revalidateForStart, tutorAvailabilityState } from "@/lib/api/effective-availability";
import { NativeTutorAvailability } from "@mobile/components/NativeTutorAvailability";
import { DirArrow } from "@mobile/components/DirArrow";

/**
 * Tutor preview + locked-tutor screen · Aivo redesign W1 §7.4/§7.5, the
 * native twin of web /learner/stages/[tutorId] (TutorPreviewClient).
 *
 * · Preview (unlocked): identity from the canonical @aivo/lesson-shell
 *   registry (never invented), real recency/recommended meta from the
 *   learner's lesson runs, Start CTA → the tutor's lesson shell.
 * · Locked: the non-manipulative ask-my-grown-up flow through the REAL
 *   billing-svc upgrade-request API. "Sent" renders ONLY on the server's
 *   success envelope; failure is visible and retryable (W1 §11 lock
 *   machine · real, never simulated).
 */
export function TutorPreview({ tablet }: { tablet?: boolean }) {
  const { navigate, stageTutor } = useApp();
  const t = useTranslations("learner.stages");
  const tp = useTranslations("learner.preview");
  const trd = useTranslations("learner.readiness");
  const tt = useTranslations("tutors");
  const tc = useTranslations("common");
  const { locale } = useLocale();
  const sessionUserId = useSessionUserId();
  const learnerApiId = useLearnerApiId();
  const learnerId = learnerApiId ?? "";

  // The tutorId IS the record (destination contract): a deep link's
  // intent.params.tutorId wins; in-app taps travel the same intent shape
  // (navIntent), with the entry's stageTutor as the defensive fallback.
  const intent = useRouteIntent("tutor-preview");
  const tutorId = intent?.params.tutorId ?? stageTutor;
  const ta = useTranslations("tutorAvailability");
  const shell = getTutorShell(tutorId);

  // The domain summary is authoritative about entry-check availability and
  // the subject key the offer endpoint accepts.
  const domains = useData(
    () => (learnerApiId ? listAdaptiveDomains(learnerApiId) : Promise.resolve({ status: "success" as const, data: null })),
    [learnerApiId],
    null,
  );
  const entryCheckSummary = domains.status === "success"
    ? (domains.data?.domains ?? []).find(
        (d) => d.tutorSlug === tutorId && d.entryCheck?.available && d.subjectKey !== null,
      )
    : undefined;
  const entryCheck = entryCheckSummary?.entryCheck;
  // A completed or skipped check never re-offers — available + open only.
  const entryCheckAvailable = !!entryCheckSummary
    && !!entryCheck?.available
    && entryCheck?.status !== "completed"
    && entryCheck?.status !== "skipped";

  const learner = useData<Learner | undefined>(() => api.getLearner(learnerId), [learnerId], undefined as never);
  const gradeBand = learner.status === "success" && learner.data?.id === learnerId ? learner.data.gradeBand || null : null;
  const assignedGoal = !!(intent?.query.objectiveId || intent?.query.objectiveVersion || intent?.query.assignmentId);
  const scope = {
    sessionUserId,
    learnerId,
    gradeBand,
    tutorKey: tutorId,
  };
  const availability = useEffectiveAvailability(scope, !!learnerId && learner.status !== "loading" && !(learner.status === "success" && learner.data && learner.data.id !== learnerId));
  const key = availabilityKey(scope);
  const currentKey = React.useRef(key);
  currentKey.current = key;
  const [starting, setStarting] = React.useState(false);
  const startingRef = React.useRef(false);
  const [denial, setDenial] = React.useState<string | null>(null);
  React.useEffect(() => { setDenial(null); startingRef.current = false; setStarting(false); }, [key]);
  const state = tutorAvailabilityState(availability.result, tutorId);
  const availabilityStatus = availability.result.status;
  const tutors = useData<Tutor[]>(() => api.listTutorsForLearner(learnerId), [learnerId], []);
  const runs = useData<LessonRun[]>(() => api.listLessonRuns(learnerId), [learnerId], []);
  const [askState, setAskState] = React.useState<"idle" | "sending" | "sent" | "failed">("idle");
  const [readinessSnapshot, setReadinessSnapshot] = React.useState<{
    learnerId: string;
    tutorId: string;
    status: "ok" | "error";
    row: Awaited<ReturnType<typeof getTutorReadiness>>["rows"][number] | null;
  } | null>(null);
  React.useEffect(() => {
    let live = true;
    let request = 0;
    setReadinessSnapshot({ learnerId, tutorId, status: "error", row: null });
    const refresh = () => {
      const current = ++request;
      void getTutorReadiness(learnerId).then((result) => {
        if (live && current === request) {
          setReadinessSnapshot({
            learnerId,
            tutorId,
            status: result.status,
            row: result.rows.find((item) => item.tutorSlug === tutorId) ?? null,
          });
        }
      });
    };
    refresh();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => { live = false; sub.remove(); };
  }, [learnerId, tutorId]);

  // D0: safe profile resolution · a failed or slow read degrades to the
  // cached envelope (cached_safe) and then to safe_unknown, never to the
  // retired `: 1` standard fallback.
  const resolution = useLearnerPresentationResolution(learnerId, learner);
  const p = learnerHomePresentation(
    resolution.mode,
    resolution.ageBand ?? "g35",
    { narrow: !tablet, sideNavCapable: tablet },
  );

  const goTutors = () =>
    navigate("tutors", {
      intent: navIntent({ canonicalPath: "/learner/stages", role: "learner", screen: "tutors", parentDestination: "home" }),
    });
  const startLesson = async () => {
    if (startingRef.current || startBlocked || denial || !["available", "practice_only"].includes(state)) return;
    const requestedKey = currentKey.current;
    startingRef.current = true;
    setStarting(true);
    const result = await revalidateForStart(scope);
    if (currentKey.current !== requestedKey) return;
    if (!result.allowed) {
      startingRef.current = false;
      setStarting(false);
      setDenial(result.state);
      availability.retry();
      return;
    }
    navigate("stage", {
      intent: navIntent({
        canonicalPath: `/learner/stage/${tutorId}`,
        role: "learner",
        screen: "stage",
        params: { tutorId },
        parentDestination: "tutors",
      }),
      stageTutor: tutorId,
    });
  };

  const readinessRow = readinessSnapshot?.learnerId === learnerId
    && readinessSnapshot.tutorId === tutorId && readinessSnapshot.status === "ok"
    ? readinessSnapshot.row
    : null;
  const readinessState = readinessRow ? effectiveReadiness(readinessRow) : undefined;
  const preparation = readinessRow?.readinessV2?.preparation;
  const outcome = readinessRow?.readinessV2 ? resolveLearnerOutcome({ readiness: readinessRow.readinessV2, register: registerForGrade(gradeBand) }) : null;
  const readinessUnavailable = readinessState === "unavailable" || (outcome?.kind === "unavailable" && readinessState !== "preparing") || (readinessState === "preparing" && !preparation);
  const readinessPreparing = readinessState === "preparing" && !!preparation;
  const startBlocked = readinessUnavailable || readinessPreparing || outcome?.kind === "unavailable";
  const showInventoryCopy = !outcome || ["no_inventory", "objective_unaligned"].some((reason) => outcome.adult.reasonKey === `learnerOutcome.adult.${reason}`);

  // Unknown tutor slug: the web route 404s · the honest native equivalent is
  // the empty recovery with a real way back, never a substituted tutor.
  if (!shell) {
    return (
      <View style={s.centerWrap} testID="tutor-preview-notfound">
        <EmptyState />
        <Pressable onPress={goTutors} accessibilityRole="button" style={s.outlineBtn}>
          <Text style={s.outlineBtnText}>{t("backToTutors")}</Text>
        </Pressable>
      </View>
    );
  }

  if (tutors.status === "loading") return <Loading />;
  if (tutors.status === "error") return <ErrorState onRetry={tutors.reload} />;

  const entry = (tutors.data ?? []).find((tu) => tu.id === tutorId);
  const locked = entry ? !entry.unlocked : false;
  const subjectLabel = entry ? tt(`subjects.${entry.subject}`) : shell.subject;

  async function askGrownup() {
    if (askState === "sending") return;
    setAskState("sending");
    // The server resolves the reason + recommended plan and notifies the
    // parent idempotently. Server-confirmed only: "sent" never renders
    // optimistically · a failed request must not claim the grown-up was told.
    const res = await api.requestParentUpgrade(learnerId, { tutorKey: tutorId });
    setAskState(res.status === "success" ? "sent" : "failed");
  }

  if (locked) {
    return (
      <View style={{ gap: 14 }} testID="tutor-preview-locked" accessibilityValue={{ text: tutorId }}>
        <View style={s.headerRow}>
          <Pressable onPress={goTutors} accessibilityRole="button" accessibilityLabel={t("previewBackAria")} style={s.roundBtn}>
            <Text style={s.roundBtnGlyph}><DirArrow dir="back" /></Text>
          </Pressable>
          <Text style={s.kicker}>{shell.name} · {subjectLabel}</Text>
        </View>

        <View style={[s.card, { borderRadius: p.vars.radius, alignItems: "center", padding: 26 }]}>
          <TutorTile tutorId={tutorId} size={96} locked />

          {askState === "idle" ? (
            <>
              <Text style={s.lockTitle}>{t("lockedNotInPlan", { name: shell.name })}</Text>
              <Text style={s.lockBody}>{t("lockedExpansion", { name: shell.name, subject: subjectLabel })}</Text>
              <View style={s.btnRow}>
                <Pressable
                  onPress={() => void askGrownup()}
                  accessibilityRole="button"
                  testID="tutor-preview-ask"
                  style={[s.solidBtn, { minHeight: 52 }]}
                >
                  <Text style={s.solidBtnText}>{t("askGrownupCta")}</Text>
                </Pressable>
                <Pressable onPress={goTutors} accessibilityRole="button" style={s.outlineBtn}>
                  <Text style={s.outlineBtnText}>{t("backToTutors")}</Text>
                </Pressable>
              </View>
            </>
          ) : null}

          {askState === "sending" ? (
            <>
              <Text accessibilityRole="alert" style={s.lockTitle} testID="tutor-preview-sending">{t("lockSending")}</Text>
              <View style={s.sendingBar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
            </>
          ) : null}

          {askState === "sent" ? (
            <>
              <Text accessibilityRole="alert" style={[s.lockTitle, { color: C.sessionSavedFg }]} testID="tutor-preview-sent">
                {t("lockSentTitle")} <Text accessibilityElementsHidden>✓</Text>
              </Text>
              <Text style={s.lockBody}>{t("lockSentBody", { name: shell.name })}</Text>
              <View style={s.btnRow}>
                <Pressable onPress={goTutors} accessibilityRole="button" style={[s.solidBtn, { minHeight: 52 }]}>
                  <Text style={s.solidBtnText}>{t("keepExploring")}</Text>
                </Pressable>
                <Pressable onPress={() => navigate("home")} accessibilityRole="button" style={s.outlineBtn}>
                  <Text style={s.outlineBtnText}>{t("back")}</Text>
                </Pressable>
              </View>
            </>
          ) : null}

          {askState === "failed" ? (
            <>
              <Text accessibilityRole="alert" style={[s.lockTitle, { color: C.sessionSavingFg }]} testID="tutor-preview-failed">
                {t("lockFailedTitle")}
              </Text>
              <Text style={s.lockBody}>{t("lockFailedBody")}</Text>
              <View style={s.btnRow}>
                <Pressable
                  onPress={() => void askGrownup()}
                  accessibilityRole="button"
                  testID="tutor-preview-retry"
                  style={[s.solidBtn, { minHeight: 52 }]}
                >
                  <Text style={s.solidBtnText}>{tc("actions.tryAgain")}</Text>
                </Pressable>
                <Pressable onPress={goTutors} accessibilityRole="button" style={s.outlineBtn}>
                  <Text style={s.outlineBtnText}>{t("backToTutors")}</Text>
                </Pressable>
              </View>
            </>
          ) : null}
        </View>
      </View>
    );
  }

  // Real recency/recommended meta · only when a run with this tutor exists.
  const tutorRuns = (runs.data ?? []).filter((r) => r.tutorId === tutorId);
  const lastVisit = tutorRuns
    .filter((r) => r.startedAt || r.completedAt)
    .sort((a, b) => Date.parse(b.completedAt ?? b.startedAt ?? "") - Date.parse(a.completedAt ?? a.startedAt ?? ""))[0];
  const lastVisitWhen = lastVisit ? relativeDay(lastVisit.completedAt ?? lastVisit.startedAt, locale) : null;
  const recommended = tutorRuns.some((r) => r.status === "ready");
  const meta = [
    recommended ? t("metaRecommended") : null,
    lastVisitWhen ? t("metaRecent", { name: shell.name, when: lastVisitWhen }) : null,
  ].filter(Boolean);

  return (
    <View style={{ gap: 14 }} testID="tutor-preview-root" accessibilityValue={{ text: tutorId }}>
      <View style={s.headerRow}>
        <Pressable onPress={goTutors} accessibilityRole="button" accessibilityLabel={t("previewBackAria")} style={s.roundBtn}>
          <Text style={s.roundBtnGlyph}><DirArrow dir="back" /></Text>
        </Pressable>
        <Text style={s.kicker}>{t("previewKicker")}</Text>
      </View>

      <View style={[s.card, { borderRadius: p.vars.radius, overflow: "hidden" }]}>
        {/* Hero band · tutor tint wash + canonical identity. */}
        <View style={[s.hero, { backgroundColor: shell.tint }]}>
          <TutorTile tutorId={tutorId} size={tablet ? 110 : 88} tintOverride="#fff" />
          {/* WS2 flow contract: the preview PROVES it is for the manifest-
              selected tutor — an invisible per-tutor id on the existing hero
              name, asserted as tutor-preview-for-${MAESTRO_LESSON_TUTOR_SLUG}
              before tutor-preview-start is tapped. */}
          <Text style={s.heroName} testID={`tutor-preview-for-${tutorId}`}>{shell.name}</Text>
          <View style={s.subjectBadge}>
            <Text style={s.subjectBadgeText}>{subjectLabel}</Text>
          </View>
          <Text style={s.promise}>“{shell.promise}”</Text>
          {meta.length > 0 ? <Text style={s.metaLine}>{meta.join(" · ")}</Text> : null}
        </View>

        <View style={{ padding: 20, gap: 12 }}>
          <Text style={s.sectionTitle}>{t("whatTogether")}</Text>
          <View style={{ gap: 8, flexDirection: tablet ? "row" : "column" }}>
            {/* Capability tiles from the canonical shell definition · never invented. */}
            <CapabilityTile emoji={shell.emoji} title={shell.shellName ?? shell.shell} body={shell.purpose} grow={tablet} />
            <CapabilityTile emoji="✏️" title={t("capScratchTitle")} body={t("capScratchBody")} grow={tablet} />
            <CapabilityTile emoji="💡" title={t("capAnotherTitle")} body={t("capAnotherBody")} grow={tablet} />
          </View>

          {entryCheckAvailable && entryCheck && entryCheckSummary?.subjectKey ? (
            <EntryCheckOfferCard entryCheck={entryCheck} domain={entryCheckSummary.subjectKey} />
          ) : null}

          {outcome && outcome.kind !== "ready" && <LearnerNextStepNative outcome={outcome} availableActions={["baseline", "check_later", ...(!startBlocked && !starting && !denial && ["available", "practice_only"].includes(state) ? ["practice", "start_lesson"] as const : [])]} onAction={(action) => {
            if (action === "baseline") navigate("baseline");
            else if (action === "check_later") goTutors();
            else void startLesson();
          }} />}
          {startBlocked ? (
            <View
              testID={readinessUnavailable ? "preview-readiness-unavailable" : "preview-readiness-preparing"}
              accessibilityRole="summary"
              style={s.offerCard}
            >
              {(!readinessUnavailable || showInventoryCopy) && <><Text style={s.offerTitle}>
                {readinessUnavailable ? tp("readinessUnavailableTitle") : tp("readinessPreparingTitle")}
              </Text>
              <Text style={s.offerBody}>
                {readinessUnavailable
                  ? tp("readinessUnavailableBody")
                  : trd(PREPARATION_STATUS_KEYS[preparation!.status])}
              </Text></>}
              {readinessUnavailable ? (
                <Pressable onPress={goTutors} accessibilityRole="button" testID="preview-pick-another-tutor" style={s.outlineBtn}>
                  <Text style={s.outlineBtnText}>{tp("pickAnotherTutor")}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <View style={[s.btnRow, { justifyContent: "flex-start" }]}>
            <View style={{ width: "100%", gap: 8 }} accessibilityLiveRegion="polite">
              <NativeTutorAvailability result={availability.result} tutorKey={tutorId} />
              {availabilityStatus !== "ready" && <Text>{ta(availabilityStatus)}</Text>}
              {denial && <Text accessibilityLiveRegion="polite">{ta(denial)}</Text>}
              {(denial || ["unavailable", "stale", "invalid"].includes(availability.result.status)) && (
                <Pressable accessibilityRole="button" style={s.outlineBtn} onPress={() => { setDenial(null); availability.retry(); }}>
                  <Text>{ta("retry")}</Text>
                </Pressable>
              )}
              {assignedGoal && <Text>{ta("assignedGoal")}</Text>}
            </View>
            {!startBlocked ? (
              <Pressable
                onPress={() => void startLesson()}
                accessibilityRole="button"
                accessibilityState={{ disabled: starting || !!denial || !["available", "practice_only"].includes(state) }}
                disabled={starting || !!denial || !["available", "practice_only"].includes(state)}
                testID="tutor-preview-start"
                style={[s.ctaWrap, shadowPurple(8), starting && { opacity: 0.55 }]}
              >
                <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.ctaGrad, { minHeight: Math.max(56, p.vars.ctaHeight) }]}>
                  <Text style={[s.ctaText, { fontSize: p.vars.ctaFont }]}>{t("startWith", { name: shell.name })}</Text>
                </LinearGradient>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => speak(`${shell.name}. ${shell.promise} ${shell.purpose}`)}
              accessibilityRole="button"
              accessibilityLabel={t("hearAbout", { name: shell.name })}
              style={s.outlineBtn}
            >
              <Text style={s.outlineBtnText}>{t("hearAbout", { name: shell.name })}</Text>
            </Pressable>
          </View>
          <Text style={s.footnote}>{t("picksUp")}</Text>
        </View>
      </View>
    </View>
  );
}

/**
 * D01 entry-check offer (native twin of web EntryCheckOffer). Shown on the
 * unlocked tutor preview when the domain read says a check is available:
 * "start" offers the session server-side and opens the runner; an already
 * open session resumes instead of creating anything; a failed offer surfaces
 * a localized, retryable error. "Not now" dismisses — never a fabricated
 * session id, never a check offered outside a policy domain.
 */
function EntryCheckOfferCard({
  entryCheck,
  domain,
}: {
  entryCheck: { sessionId: string | null; status: string | null };
  domain: string;
}) {
  const t = useTranslations("entryCheck");
  const { navigate } = useApp();
  const learnerId = useLearnerApiId();
  const [busy, setBusy] = React.useState(false);
  const [dismissed, setDismissed] = React.useState(false);
  const [err, setErr] = React.useState(false);
  if (dismissed) return null;
  // An existing session that is not finished resumes; anything else starts
  // through the real offer call (server decides the session).
  const inProgress = !!entryCheck.sessionId
    && entryCheck.status !== "completed" && entryCheck.status !== "skipped";

  const open = (sid: string) =>
    navigate("entry-check", {
      intent: navIntent({
        canonicalPath: `/learner/entry-check/${sid}`,
        role: "learner",
        screen: "entry-check",
        params: { sessionId: sid },
        learnerContext: learnerId,
        parentDestination: "home",
      }),
    });
  const go = async () => {
    if (!learnerId) return;
    if (inProgress && entryCheck.sessionId) { open(entryCheck.sessionId); return; }
    setBusy(true);
    setErr(false);
    const r = await offerEntryCheck(learnerId, domain);
    setBusy(false);
    const sid = r.status === "success" ? r.data?.session?.id ?? null : null;
    if (sid) open(sid);
    else setErr(true);
  };

  return (
    <View style={s.offerCard} testID="entry-check-offer">
      <Text style={s.offerTitle}>{t("title", { domain })}</Text>
      <Text style={s.offerBody}>{t("body")}</Text>
      <Text style={s.offerSub}>{t("sub")}</Text>
      <View style={[s.btnRow, { justifyContent: "flex-start" }]}>
        <Pressable
          testID="entry-check-offer-start"
          accessibilityRole="button"
          disabled={busy}
          onPress={() => void go()}
          style={s.solidBtn}
        >
          <Text style={s.solidBtnText}>{inProgress ? t("resume") : t("start")}</Text>
        </Pressable>
        <Pressable onPress={() => setDismissed(true)} accessibilityRole="button" style={s.outlineBtn}>
          <Text style={s.outlineBtnText}>{t("notNow")}</Text>
        </Pressable>
      </View>
      {err ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Text accessibilityRole="alert" style={s.offerErr}>{t("unavailable")}</Text>
          <Pressable onPress={() => void go()} accessibilityRole="button" testID="entry-check-offer-retry">
            <Text style={s.offerRetry}>{t("retry")}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function CapabilityTile({ emoji, title, body, grow }: { emoji: string; title: string; body: string; grow?: boolean }) {
  return (
    <View style={[s.capTile, grow && { flex: 1 }]}>
      <Icon name={emoji === "✏️" ? "notes" : emoji === "💡" ? "brain" : "tutor"} size={20} color={C.ink} strokeWidth={1.75} />
      <Text style={s.capTitle}>{title}</Text>
      <Text style={s.capBody}>{body}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  centerWrap: { gap: 12, alignItems: "center" },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  roundBtn: {
    width: 48, height: 48, borderRadius: 24, backgroundColor: "#fff",
    borderWidth: 1.5, borderColor: C.warmControlBorder, alignItems: "center", justifyContent: "center",
  },
  roundBtnGlyph: { fontSize: 18, color: C.warmInk },
  kicker: { flex: 1, fontSize: 13, textTransform: "uppercase", letterSpacing: 0.6, color: C.warmInkFaint, fontFamily: FONT.body },
  card: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.warmCardBorder },
  hero: { padding: 24, gap: 10, alignItems: "flex-start" },
  heroName: { fontFamily: FONT.headingMd, fontSize: 30, color: C.warmInk },
  subjectBadge: { backgroundColor: "#fff", borderRadius: RADIUS.pill, paddingHorizontal: 12, paddingVertical: 4 },
  subjectBadgeText: { fontSize: 12, textTransform: "uppercase", color: C.primaryDeeper, fontFamily: FONT.body },
  promise: { fontSize: 16.5, color: C.primaryDeeper, fontFamily: FONT.body },
  metaLine: { fontSize: 13, color: C.warmInkSoft, fontFamily: FONT.body },
  sectionTitle: { fontFamily: FONT.headingMd, fontSize: 18, color: C.warmInk },
  capTile: { backgroundColor: C.warmSoftBg, borderWidth: 1, borderColor: C.warmSoftBorder, borderRadius: RADIUS.lg, padding: 13, gap: 3 },
  capTitle: { fontSize: 13.5, color: C.warmInk, fontFamily: FONT.body },
  capBody: { fontSize: 12, color: C.warmInkSoft, fontFamily: FONT.body },
  btnRow: { flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "center", marginTop: 4 },
  ctaWrap: { borderRadius: RADIUS.pill, overflow: "hidden" },
  ctaGrad: { paddingHorizontal: 26, alignItems: "center", justifyContent: "center" },
  ctaText: { color: "#fff", fontFamily: FONT.headingMd },
  solidBtn: {
    minHeight: 48, borderRadius: RADIUS.pill, backgroundColor: C.primary,
    paddingHorizontal: 24, alignItems: "center", justifyContent: "center",
  },
  solidBtnText: { color: "#fff", fontSize: 15, fontFamily: FONT.body },
  outlineBtn: {
    minHeight: 48, borderRadius: RADIUS.pill, backgroundColor: "#fff", borderWidth: 1.5, borderColor: C.warmControlBorder,
    paddingHorizontal: 20, alignItems: "center", justifyContent: "center",
  },
  outlineBtnText: { color: C.warmInkSoft, fontSize: 14, fontFamily: FONT.body },
  lockTitle: { fontFamily: FONT.headingMd, fontSize: 22, color: C.warmInk, textAlign: "center", marginTop: 12 },
  lockBody: { fontSize: 15, color: C.warmInkSoft, textAlign: "center", lineHeight: 22, maxWidth: 400, marginTop: 6, fontFamily: FONT.body },
  sendingBar: { height: 12, width: 180, borderRadius: RADIUS.pill, backgroundColor: C.warmStageIdle, marginTop: 10, opacity: 0.7 },
  footnote: { fontSize: 12.5, color: C.warmInkFaint, fontFamily: FONT.body },
  offerCard: { backgroundColor: C.warmSoftBg, borderWidth: 1, borderColor: C.warmSoftBorder, borderRadius: RADIUS.lg, padding: 16, gap: 6 },
  offerTitle: { fontFamily: FONT.headingMd, fontSize: 18, color: C.warmInk },
  offerBody: { fontSize: 14, color: C.warmInkSoft, fontFamily: FONT.body },
  offerSub: { fontSize: 12.5, color: C.warmInkFaint, fontFamily: FONT.body },
  offerErr: { fontSize: 13, color: C.sessionSavingFg, fontFamily: FONT.body },
  offerRetry: { fontSize: 13, color: C.primary, fontFamily: FONT.body },
});
