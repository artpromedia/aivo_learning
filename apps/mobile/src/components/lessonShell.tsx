/**
 * React Native renderers for the canonical Adaptive Lesson Shell.
 *
 * These are the mobile equivalents of apps/web/src/components/learner/
 * lesson-shell/* — pure renderers over the SAME `useLessonSession` client
 * machine and the same server runtime (prepare/answer/event/pause/complete).
 * No pedagogy lives here: scoring, hints, adaptation, reteach, mastery and
 * completion all come back from the server, exactly as on web. Copy comes
 * from the shared `learner.lesson.*` catalog (already localized in all ten
 * languages), so web and mobile speak with one voice.
 */
import * as React from "react";
import { AccessibilityInfo, findNodeHandle, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { ALL_TUTORS_STAGE_PLAN } from "@aivo/content-pack/lessons";
import { AGENT_ACTION_STATUS_KEYS, type AgentStatusActionKind } from "@aivo/lesson-shell";
import type { Lesson, PrepareLessonResponse, RenderProfile, SessionSummary, Step, TutorShellIdentity } from "@aivo/lesson-shell";
import type { StepPhase } from "@/lib/lesson-shell/useLessonSession";
import { C, FONT, RADIUS, shadow } from "@mobile/theme";
import { speak } from "@mobile/speak";
import { ScanControlBar, ScanTarget } from "@mobile/components/SwitchScan";
import { CodeGridNative } from "@mobile/components/stage/CodeGridNative";
import { InkCanvasNative } from "@mobile/components/stage/InkCanvasNative";
import { RhythmPadsNative } from "@mobile/components/stage/RhythmPadsNative";
import { StageSceneNative } from "@mobile/components/stage/StageSceneNative";
import { useTranslations } from "@mobile/i18n";

// ---------------------------------------------------------------------------
// Roadmap + mastery
// ---------------------------------------------------------------------------

const STAGE_KEYS = ["ready", "learn", "guided", "practice", "show", "reflect"] as const;

export function LessonRoadmap({ stageIndex }: { stageIndex: number }) {
  const t = useTranslations("learner.lesson");
  return (
    <View style={s.roadmap} accessibilityLabel={t("a11y.roadmap")}>
      {STAGE_KEYS.map((key, i) => {
        const state = i < stageIndex ? "done" : i === stageIndex ? "current" : "todo";
        return (
          <View key={key} style={s.roadmapItem}>
            <View
              style={[
                s.roadmapDot,
                state === "done" && { backgroundColor: C.tealDot },
                state === "current" && { backgroundColor: C.primary },
                state === "todo" && { backgroundColor: C.primaryBorderSoft },
              ]}
              accessibilityLabel={t(state === "done" ? "a11y.stageDone" : state === "current" ? "a11y.stageCurrent" : "a11y.stageUpcoming", { stage: t(`stages.${key}`) })}
            />
            {i < STAGE_KEYS.length - 1 ? <View style={[s.roadmapConn, { backgroundColor: i < stageIndex ? C.tealDot : C.primaryBorderSoft }]} /> : null}
          </View>
        );
      })}
    </View>
  );
}

/**
 * Phone stage counter (Design: AIVO Learner Shell spec §2 — condensed lesson
 * chrome): one line — "Stage X of Y · <label>" — replacing the six-dot
 * roadmap on phones, where the dot row spent a full band of vertical space
 * saying the same thing. The FULL described roadmap moves into the "⋯"
 * supports sheet (PhoneSupportBar); tablets keep the inline LessonRoadmap.
 */
export function StageCounter({ stageIndex }: { stageIndex: number }) {
  const t = useTranslations("learner.lesson");
  const clamped = Math.min(Math.max(stageIndex, 0), STAGE_KEYS.length - 1);
  return (
    <View style={s.stageCounter} accessibilityLabel={t("a11y.roadmap")}>
      <Text style={s.stageCounterText}>
        {t("stageOf", { current: clamped + 1, total: STAGE_KEYS.length })} · {t(`stages.${STAGE_KEYS[clamped]}`)}
      </Text>
    </View>
  );
}

export function MasteryBar({ masteryStart, masteryEst, stars }: { masteryStart: number; masteryEst: number; stars: number }) {
  const t = useTranslations("learner.lesson");
  const up = Math.max(0, masteryEst - masteryStart);
  return (
    <View style={s.masteryRow}>
      <View style={{ flex: 1 }}>
        <Text style={s.masteryLabel}>{t("mastery")}</Text>
        <View style={s.masteryTrack} accessibilityRole="progressbar" accessibilityLabel={t("a11y.progressMeter")} accessibilityValue={{ min: 0, max: 100, now: masteryEst }}>
          <View style={[s.masteryFill, { width: `${Math.max(2, Math.min(100, masteryEst))}%` }]} />
        </View>
      </View>
      {up > 0 ? <Text style={s.masteryUp}>{t("masteryUpToday", { points: up })}</Text> : null}
      <Text style={s.stars} accessibilityLabel={t("starsLabel", { count: stars })}>⭐ {stars}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Step activities (per kind) — mount with key={step.id} so local state resets
// ---------------------------------------------------------------------------

export interface StepActivityProps {
  step: Step;
  lesson: Lesson;
  renderProfile: RenderProfile | null;
  tutor: TutorShellIdentity;
  phase: StepPhase;
  awaitingNext: boolean;
  onAnswer: (
    response: Record<string, unknown>,
    inputMode: "tap" | "type" | "voice",
    opts?: { hintsUsed?: number },
  ) => Promise<void>;
  onNext: () => void;
  onExit: () => void;
  onVoiceUnsupported: () => void;
  /** LearnerEvent stream sink (stage_* events) — same contract as web's
   *  StepActivity.onLearnerEvent, persisted per session via stageEvent. */
  onLearnerEvent?: (type: string, payload: Record<string, string | number | boolean>) => void;
  /** Pre-lesson explainer surface for the welcome step (ADR 0017). */
  explainerSlot?: React.ReactNode;
}

export function StepActivity(props: StepActivityProps) {
  const { step } = props;
  switch (step.kind) {
    case "welcome":
      return <WelcomeCard {...props} />;
    case "teach":
      return <TeachCard {...props} />;
    case "checkin":
    case "reflect":
      return <ChoiceList {...props} unscored />;
    case "mcq":
    case "guided":
    case "exit":
      return <ChoiceList {...props} />;
    case "order":
      if (step.scene?.primitive === "code") {
        return (
          <CodeGridNative
            scene={step.scene}
            tutor={props.tutor}
            awaitingNext={props.awaitingNext}
            onAnswer={props.onAnswer}
            onLearnerEvent={props.onLearnerEvent}
          />
        );
      }
      return <OrderPicker {...props} />;
    case "speak":
      return <SpeakCard {...props} />;
    case "intake":
      return <IntakeCard {...props} />;
    case "move":
      return <MoveCard {...props} />;
    case "manipulate":
      // The real Expo Stage: same pure scene engine as web. Band-interface
      // scenes (fracline/angle/balance/…) keep the deterministic fallback
      // card until their native ports land.
      if (step.scene && !step.scene.bandActivity) {
        return (
          <StageSceneNative
            step={step}
            scene={step.scene}
            tutor={props.tutor}
            awaitingNext={props.awaitingNext}
            onAnswer={props.onAnswer}
            onLearnerEvent={props.onLearnerEvent}
          />
        );
      }
      return <SceneFallbackCard {...props} />;
    case "pads":
      if (step.scene && step.scene.answer.kind === "echo") {
        return (
          <RhythmPadsNative
            scene={step.scene}
            tutor={props.tutor}
            awaitingNext={props.awaitingNext}
            onAnswer={props.onAnswer}
            onLearnerEvent={props.onLearnerEvent}
          />
        );
      }
      return <SceneFallbackCard {...props} />;
    case "ink":
      // Real free-draw ink natively (react-native-svg + the core touch
      // responder, the ScratchPadCanvasNative pattern). Unscored by contract:
      // ink scenes carry `answer: { kind: "none" }`, so "I'm done ✨" submits
      // the same acknowledge payload the server lands as accepted. A scene-less
      // ink step (authoring gap) still falls back honestly.
      if (step.scene) {
        return (
          <InkCanvasNative
            step={step}
            scene={step.scene}
            tutor={props.tutor}
            awaitingNext={props.awaitingNext}
            prompt={promptFor(step, props.renderProfile) || step.scene.prompt}
            largeText={Boolean(props.renderProfile?.largeText)}
            onAnswer={props.onAnswer}
            onLearnerEvent={props.onLearnerEvent}
          />
        );
      }
      return <SceneFallbackCard {...props} />;
    default:
      return null;
  }
}

function promptFor(step: Step, renderProfile: RenderProfile | null): string {
  return (renderProfile?.simplifiedCopy && step.simplePrompt) || step.prompt;
}

function WelcomeCard({ lesson, renderProfile, awaitingNext, onAnswer, onNext, onExit, explainerSlot }: StepActivityProps) {
  const t = useTranslations("learner.lesson");
  const start = () => {
    if (awaitingNext) return;
    void onAnswer({ acknowledged: true }, "tap").then(onNext);
  };
  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>{t("todayWeLearn", { title: lesson.title })}</Text>
      {renderProfile?.brainLine ? <Text style={s.brainLine}>{renderProfile.brainLine}</Text> : null}
      <Text style={s.sectionHead}>{t("alreadyKnow")}</Text>
      {lesson.already.map((line) => (
        <Text key={line} style={s.bodyLine}>• {line}</Text>
      ))}
      <Text style={s.sectionHead}>{t("byEnd")}</Text>
      <Text style={s.bodyLine}>{lesson.byEnd}</Text>
      <Text style={s.sectionHead}>{t("whyItMatters")}</Text>
      <Text style={s.bodyLine}>{lesson.why}</Text>
      {/* Pre-lesson explainer (ADR 0017): between the welcome content and
          the actions (design §4). Absent = feature off = unchanged card. */}
      {explainerSlot}
      <ScanTarget onActivate={start} label={t("startLesson")} enabled={!awaitingNext} radius={RADIUS.md}>
        <Pressable
          onPress={start}
          disabled={awaitingNext}
          accessibilityRole="button"
          testID="lesson-start"
          style={[s.primaryBtn, awaitingNext && s.btnDisabled]}
        >
          <Text style={s.primaryBtnText}>{t("startLesson")}</Text>
        </Pressable>
      </ScanTarget>
      <ScanTarget onActivate={onExit} label={t("notToday")} radius={RADIUS.md}>
        <Pressable onPress={onExit} accessibilityRole="button" style={s.ghostBtn}>
          <Text style={s.ghostBtnText}>{t("notToday")}</Text>
        </Pressable>
      </ScanTarget>
    </View>
  );
}

function TeachCard({ step, renderProfile, awaitingNext, onAnswer }: StepActivityProps) {
  const t = useTranslations("learner.lesson");
  const chunks = step.chunks ?? [];
  const paged = Boolean(renderProfile?.chunking) && chunks.length > 1;
  const [page, setPage] = React.useState(0);
  const isLast = !paged || page >= chunks.length - 1;
  const large = Boolean(renderProfile?.largeText);
  const advance = () => {
    if (awaitingNext) return;
    if (!isLast) { setPage((p) => p + 1); return; }
    void onAnswer({ acknowledged: true }, "tap");
  };
  return (
    <View style={s.card}>
      {step.title ? <Text style={s.cardTitle}>{step.title}</Text> : null}
      <Text style={[s.bodyLine, large && s.largeText]}>{promptFor(step, renderProfile)}</Text>
      {paged ? (
        <>
          <Text style={s.smallStep}>{t("smallStep", { current: page + 1, total: chunks.length })}</Text>
          <Text style={[s.bodyLine, large && s.largeText]}>{chunks[page]}</Text>
        </>
      ) : (
        chunks.map((chunk) => <Text key={chunk} style={[s.bodyLine, large && s.largeText]}>{chunk}</Text>)
      )}
      {step.vocab?.length ? (
        <View style={s.vocabRow}>
          <Text style={s.sectionHead}>{t("wordsOfDay")}</Text>
          <View style={s.chipRow}>{step.vocab.map((w) => <View key={w} style={s.vocabChip}><Text style={s.vocabChipText}>{w}</Text></View>)}</View>
        </View>
      ) : null}
      <ScanTarget onActivate={advance} label={isLast ? t("gotItNext") : t("next")} enabled={!awaitingNext} radius={RADIUS.md}>
        <Pressable
          onPress={advance}
          disabled={awaitingNext}
          accessibilityRole="button"
          testID="lesson-advance"
          style={[s.primaryBtn, awaitingNext && s.btnDisabled]}
        >
          <Text style={s.primaryBtnText}>{isLast ? t("gotItNext") : t("next")}</Text>
        </Pressable>
      </ScanTarget>
    </View>
  );
}

function ChoiceList({ step, renderProfile, phase, awaitingNext, onAnswer, unscored }: StepActivityProps & { unscored?: boolean }) {
  const t = useTranslations("learner.lesson");
  const all = step.choices ?? [];
  const reducedOn = !unscored && Boolean(renderProfile?.reducedChoices);
  const indexes = reducedOn && step.reduced?.length ? step.reduced.filter((i) => i >= 0 && i < all.length) : all.map((_, i) => i);
  const [picked, setPicked] = React.useState<number | null>(null);
  const large = Boolean(renderProfile?.largeText);
  const showVerdict = awaitingNext || phase === "wrong";
  return (
    <View style={s.card}>
      <Text style={[s.cardPrompt, large && s.largeText]}>{promptFor(step, renderProfile)}</Text>
      <StepVisualView step={step} />
      <View style={s.choiceWrap}>
        {indexes.map((i) => {
          const choice = all[i];
          const isPicked = picked === i;
          const correct = showVerdict && isPicked && (unscored || choice.correct);
          const wrong = showVerdict && isPicked && !unscored && !choice.correct;
          // Solve-together (support) highlights the right answer after wrong #2.
          const revealed = phase === "support" && !unscored && choice.correct;
          const pick = () => {
            if (awaitingNext || phase === "support") return;
            setPicked(i);
            void onAnswer({ choiceIndex: i }, "tap");
          };
          return (
            // AAC input (WS5): each choice is a switch-scan target, so a
            // scanning learner selects it through the SAME handler a tap uses.
            // Inoperable choices (awaiting Next / solve-together) leave the
            // scan cycle. With scanning off, ScanTarget renders untouched.
            <ScanTarget key={`${step.id}-${i}`} onActivate={pick} label={choice.t} enabled={!awaitingNext && phase !== "support"}>
              <Pressable
                onPress={pick}
                disabled={awaitingNext}
                accessibilityRole="button"
                accessibilityState={{ selected: isPicked, disabled: awaitingNext }}
                // E2E hook: the correct flag already ships in the lesson
                // payload (it drives the verdict styling above), so exposing
                // it as a testID reveals nothing new — it lets the Maestro
                // journey answer scored steps without brittle copy matching.
                testID={!unscored && choice.correct ? "lesson-choice-correct" : `lesson-choice-${i}`}
                accessibilityLabel={`${choice.t}${correct ? `. ${t("a11y.choiceCorrect")}` : wrong ? `. ${t("a11y.choiceTryAgain")}` : ""}`}
                style={[
                  s.choice,
                  isPicked && s.choicePicked,
                  (correct || revealed) && s.choiceCorrect,
                  wrong && s.choiceWrong,
                ]}
              >
                <Text style={[s.choiceText, large && s.largeText]}>
                  {choice.e ? `${choice.e} ` : ""}{choice.t}
                </Text>
              </Pressable>
            </ScanTarget>
          );
        })}
      </View>
    </View>
  );
}

/**
 * `move` steps (design handoff): real movements, learner-paced, a tap
 * counter and NEVER a timer. Star slots fill per tap; reaching the target
 * submits `{ count }` — movement has no failure state.
 */
function MoveCard({ step, renderProfile, awaitingNext, onAnswer }: StepActivityProps) {
  const t = useTranslations("learner.lesson");
  const target = step.moves ?? 1;
  const [count, setCount] = React.useState(0);
  const submittedRef = React.useRef(false);
  const large = Boolean(renderProfile?.largeText);
  const tap = () => {
    if (awaitingNext || submittedRef.current) return;
    const next = Math.min(target, count + 1);
    setCount(next);
    if (next >= target) {
      submittedRef.current = true;
      void onAnswer({ count: next }, "tap");
    }
  };
  return (
    <View style={s.card}>
      <Text style={[s.cardPrompt, large && s.largeText]}>{promptFor(step, renderProfile)}</Text>
      <ScanTarget onActivate={tap} label={t("moveButton")} enabled={!awaitingNext}>
        <Pressable
          onPress={tap}
          disabled={awaitingNext}
          accessibilityRole="button"
          testID="lesson-move"
          accessibilityLabel={`${t("moveButton")}. ${t("a11y.moveProgress", { done: count, total: target })}`}
          style={[s.moveBtn, awaitingNext && s.btnDisabled]}
        >
          <Text style={s.moveBtnText}>{t("moveButton")}</Text>
        </Pressable>
      </ScanTarget>
      <View style={s.moveStars} accessibilityLabel={t("a11y.moveProgress", { done: count, total: target })}>
        {Array.from({ length: target }, (_, i) => (
          <View key={i} style={[s.moveStar, i < count && s.moveStarDone]}>
            <Text style={{ fontSize: 20 }}>{i < count ? "⭐" : ""}</Text>
          </View>
        ))}
      </View>
      <Text style={s.smallStep}>{t("movePace")}</Text>
    </View>
  );
}

/**
 * Scene-backed steps on mobile (manipulate / pads / ink): the fallback
 * plays the scene's DETERMINISTIC answer directly — choice answers as
 * chips, count answers as numeric entry, unscored scenes as an
 * acknowledgement. The server re-evaluates the same rule; nothing here
 * invents pedagogy or fabricates progress. Scenes whose answers need the
 * full Stage (placement/echo/goal) say so honestly instead of dead-ending
 * silently — authoring keeps those web-only for v1 (ADR-003).
 */
function SceneFallbackCard({ step, renderProfile, phase, awaitingNext, onAnswer }: StepActivityProps) {
  const t = useTranslations("learner.lesson");
  const scene = step.scene;
  const answer = scene?.answer;
  const [picked, setPicked] = React.useState<number | null>(null);
  const [entry, setEntry] = React.useState("");
  const large = Boolean(renderProfile?.largeText);
  const prompt = promptFor(step, renderProfile) || scene?.prompt || "";
  const showVerdict = awaitingNext || phase === "wrong";

  if (!scene || !answer) return null;

  if (answer.kind === "choice") {
    const question = answer.question;
    return (
      <View style={s.card}>
        <Text style={[s.cardPrompt, large && s.largeText]}>{prompt}</Text>
        {question ? <Text style={s.smallStep}>{question}</Text> : null}
        <View style={s.choiceWrap}>
          {answer.options.map((option, i) => {
            const isPicked = picked === i;
            const correct = showVerdict && isPicked && option === answer.correct;
            const wrong = showVerdict && isPicked && option !== answer.correct;
            const pick = () => {
              if (awaitingNext || phase === "support") return;
              setPicked(i);
              void onAnswer({ sceneResponse: { value: option } }, "tap");
            };
            return (
              <ScanTarget key={`${step.id}-${i}`} onActivate={pick} label={String(option)} enabled={!awaitingNext && phase !== "support"}>
                <Pressable
                  onPress={pick}
                  disabled={awaitingNext}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isPicked, disabled: awaitingNext }}
                  accessibilityLabel={`${option}${correct ? `. ${t("a11y.choiceCorrect")}` : wrong ? `. ${t("a11y.choiceTryAgain")}` : ""}`}
                  style={[s.choice, isPicked && s.choicePicked, correct && s.choiceCorrect, wrong && s.choiceWrong]}
                >
                  <Text style={[s.choiceText, large && s.largeText]}>{String(option)}</Text>
                </Pressable>
              </ScanTarget>
            );
          })}
        </View>
      </View>
    );
  }

  if (answer.kind === "count" || answer.kind === "range" || answer.kind === "values") {
    const numeric = answer.kind !== "values";
    const submitEntry = () => {
      if (entry === "" || awaitingNext) return;
      void onAnswer({ sceneResponse: { value: Number.parseInt(entry, 10) } }, "tap");
    };
    return (
      <View style={s.card}>
        <Text style={[s.cardPrompt, large && s.largeText]}>{prompt}</Text>
        {numeric ? (
          <>
            <TextInput
              value={entry}
              onChangeText={(text) => setEntry(text.replace(/[^0-9]/g, "").slice(0, 3))}
              keyboardType="number-pad"
              editable={!awaitingNext}
              accessibilityLabel={t("stage.myAnswer")}
              style={s.sceneEntry}
            />
            <ScanTarget
              onActivate={submitEntry}
              label={t("stage.check")}
              enabled={entry !== "" && !awaitingNext}
              radius={RADIUS.md}
            >
              <Pressable
                onPress={submitEntry}
                disabled={entry === "" || awaitingNext}
                accessibilityRole="button"
                style={[s.primaryBtn, (entry === "" || awaitingNext) && s.btnDisabled]}
              >
                <Text style={s.primaryBtnText}>{t("stage.check")}</Text>
              </Pressable>
            </ScanTarget>
          </>
        ) : (
          <Text style={s.smallStep}>{t("sceneNeedsStage")}</Text>
        )}
      </View>
    );
  }

  if (answer.kind === "none") {
    const acknowledge = () => {
      if (awaitingNext) return;
      void onAnswer({ sceneResponse: {} }, "tap");
    };
    return (
      <View style={s.card}>
        <Text style={[s.cardPrompt, large && s.largeText]}>{prompt}</Text>
        <ScanTarget onActivate={acknowledge} label={t("next")} enabled={!awaitingNext} radius={RADIUS.md}>
          <Pressable
            onPress={acknowledge}
            disabled={awaitingNext}
            accessibilityRole="button"
            style={[s.primaryBtn, awaitingNext && s.btnDisabled]}
          >
            <Text style={s.primaryBtnText}>{t("next")}</Text>
          </Pressable>
        </ScanTarget>
      </View>
    );
  }

  // placement / echo / goal need the full Stage — say so honestly.
  return (
    <View style={s.card}>
      <Text style={[s.cardPrompt, large && s.largeText]}>{prompt}</Text>
      <Text style={s.smallStep}>{t("sceneNeedsStage")}</Text>
    </View>
  );
}

function OrderPicker({ step, renderProfile, awaitingNext, phase, onAnswer }: StepActivityProps) {
  const t = useTranslations("learner.lesson");
  const items = step.items ?? [];
  const [picks, setPicks] = React.useState<number[]>([]);
  const large = Boolean(renderProfile?.largeText);
  const done = picks.length === items.length && items.length > 0;
  const reset = () => { if (!awaitingNext) setPicks([]); };
  const submitOrder = () => { if (done && !awaitingNext) void onAnswer({ order: picks }, "tap"); };
  return (
    <View style={s.card}>
      <Text style={[s.cardPrompt, large && s.largeText]}>{promptFor(step, renderProfile)}</Text>
      <Text style={s.smallStep}>{t("tapToPlace")}</Text>
      <View style={s.choiceWrap}>
        {items.map((item, i) => {
          const pos = picks.indexOf(i);
          const label = `${item.e ? `${item.e} ` : ""}${item.t}`;
          const place = () => {
            if (awaitingNext || phase === "support") return;
            setPicks((prev) => (prev.includes(i) ? prev.filter((p) => p !== i) : [...prev, i]));
          };
          return (
            // AAC input parity with ChoiceList: every order item is reachable
            // by the scanner and by the platform switch pathway, and leaves the
            // cycle while it cannot be operated.
            <ScanTarget key={`${step.id}-${i}`} onActivate={place} label={label} enabled={!awaitingNext && phase !== "support"}>
              <Pressable
                onPress={place}
                disabled={awaitingNext}
                accessibilityRole="button"
                accessibilityState={{ selected: pos >= 0 }}
                style={[s.choice, pos >= 0 && s.choicePicked]}
              >
                <Text style={[s.choiceText, large && s.largeText]}>
                  {pos >= 0 ? `${pos + 1}. ` : ""}{item.e ? `${item.e} ` : ""}{item.t}
                </Text>
              </Pressable>
            </ScanTarget>
          );
        })}
      </View>
      {phase === "support" && step.answer ? (
        <Text style={s.smallStep}>{t("orderReveal")}: {step.answer.map((i) => items[i]?.t).join(" → ")}</Text>
      ) : null}
      <View style={{ flexDirection: "row", gap: 10 }}>
        <ScanTarget
          onActivate={reset}
          label={t("resetOrder")}
          enabled={!awaitingNext && picks.length > 0}
          radius={RADIUS.md}
          style={{ flex: 1 }}
        >
          <Pressable onPress={reset} disabled={awaitingNext || picks.length === 0} accessibilityRole="button" style={s.ghostBtn}>
            <Text style={s.ghostBtnText}>{t("resetOrder")}</Text>
          </Pressable>
        </ScanTarget>
        <ScanTarget
          onActivate={submitOrder}
          label={t("next")}
          enabled={done && !awaitingNext}
          radius={RADIUS.md}
          style={{ flex: 1 }}
        >
          <Pressable
            onPress={submitOrder}
            disabled={!done || awaitingNext}
            accessibilityRole="button"
            style={[s.primaryBtn, { marginTop: 0 }, (!done || awaitingNext) && s.btnDisabled]}
          >
            <Text style={s.primaryBtnText}>{t("next")}</Text>
          </Pressable>
        </ScanTarget>
      </View>
    </View>
  );
}

/**
 * Speak steps on mobile — the design's hear-it / my-turn / typed-fallback
 * ladder, honestly rendered (no capture consent on this build, so no mic
 * pretense — AIVO-P1-14, same as web's practice mode):
 *   • "🔊 Hear it first" models the target line via TTS (step.micSeed);
 *   • the say-it-aloud attestation counts the same as speaking on web
 *     ({ saidAloud: true }, no fallback event — the learner DID speak);
 *   • typing counts too, and ONLY a typed submit logs voice_fallback_used
 *     (once per step) so educators see a real modality substitution, not
 *     an automatic flag on every speak step.
 */
function SpeakCard({ step, renderProfile, awaitingNext, onAnswer, onVoiceUnsupported }: StepActivityProps) {
  const t = useTranslations("learner.lesson");
  const [text, setText] = React.useState("");
  const large = Boolean(renderProfile?.largeText);
  const typedFlagged = React.useRef(false);
  const hearLine = step.micSeed ?? step.readAloud ?? promptFor(step, renderProfile);
  const submitTyped = () => {
    const v = text.trim();
    if (!v || awaitingNext) return;
    if (!typedFlagged.current) { typedFlagged.current = true; onVoiceUnsupported(); }
    void onAnswer({ text: v }, "type");
  };
  const hearIt = () => { if (!awaitingNext) speak(hearLine); };
  const attest = () => { if (!awaitingNext) void onAnswer({ saidAloud: true }, "tap"); };
  return (
    <View style={s.card}>
      <Text style={[s.cardPrompt, large && s.largeText]}>{promptFor(step, renderProfile)}</Text>
      {/* Model first, always (design: hear-it before my-turn). */}
      <ScanTarget onActivate={hearIt} label={t("hearItFirst")} enabled={!awaitingNext} radius={RADIUS.pill}>
        <Pressable
          onPress={hearIt}
          disabled={awaitingNext}
          accessibilityRole="button"
          accessibilityLabel={t("hearItFirst")}
          style={[s.hearItBtn, awaitingNext && s.btnDisabled]}
        >
          <Text style={s.hearItBtnText}>🔊 {t("hearItFirst")}</Text>
        </Pressable>
      </ScanTarget>
      {step.micSeed ? <Text style={s.ccLine}>{t("ccLine", { text: step.micSeed })}</Text> : null}
      {/* Say-it-aloud attestation — the primary path, never second-class. */}
      <Text style={[s.bodyLine, large && s.largeText]}>{t("sayItPractice")}</Text>
      <ScanTarget onActivate={attest} label={t("speakFallback")} enabled={!awaitingNext} radius={RADIUS.md}>
        <Pressable
          onPress={attest}
          disabled={awaitingNext}
          accessibilityRole="button"
          testID="lesson-speak-attest"
          style={[s.primaryBtn, awaitingNext && s.btnDisabled]}
        >
          <Text style={s.primaryBtnText}>{t("speakFallback")}</Text>
        </Pressable>
      </ScanTarget>
      {/* Equal-status type path (voice_fallback_used logs on actual use). */}
      <Text style={[s.smallStep, { marginTop: 12 }]}>{t("speakOrType")}</Text>
      <TextInput
        value={text}
        onChangeText={setText}
        editable={!awaitingNext}
        placeholder={t("typeInstead")}
        placeholderTextColor={C.muted}
        style={s.input}
        multiline
      />
      <ScanTarget onActivate={submitTyped} label={t("send")} enabled={!awaitingNext && text.trim() !== ""} radius={RADIUS.md}>
        <Pressable
          onPress={submitTyped}
          disabled={awaitingNext || !text.trim()}
          accessibilityRole="button"
          style={[s.ghostSendBtn, (awaitingNext || !text.trim()) && s.btnDisabled]}
        >
          <Text style={s.ghostSendBtnText}>{t("send")}</Text>
        </Pressable>
      </ScanTarget>
    </View>
  );
}

function IntakeCard({ step, renderProfile, awaitingNext, onAnswer }: StepActivityProps) {
  const t = useTranslations("learner.lesson");
  const [text, setText] = React.useState("");
  const subjects = step.subjects ?? [];
  const sendTyped = () => {
    const v = text.trim();
    if (v && !awaitingNext) void onAnswer({ text: v }, "type");
  };
  return (
    <View style={s.card}>
      <Text style={s.cardPrompt}>{promptFor(step, renderProfile)}</Text>
      <View style={s.chipRow}>
        {subjects.map((subject, i) => {
          const pick = () => { if (!awaitingNext) void onAnswer({ choiceIndex: i, subject: subject.t }, "tap"); };
          return (
            <ScanTarget key={subject.t} onActivate={pick} label={subject.t} enabled={!awaitingNext} radius={RADIUS.md}>
              <Pressable
                onPress={pick}
                disabled={awaitingNext}
                accessibilityRole="button"
                style={s.subjectChip}
              >
                <Text style={s.subjectChipText}>{subject.e ? `${subject.e} ` : ""}{subject.t}</Text>
              </Pressable>
            </ScanTarget>
          );
        })}
      </View>
      <TextInput
        value={text}
        onChangeText={setText}
        editable={!awaitingNext}
        placeholder={t("homework.describePlaceholder")}
        placeholderTextColor={C.muted}
        style={s.input}
        multiline
      />
      <ScanTarget onActivate={sendTyped} label={t("send")} enabled={!awaitingNext && text.trim() !== ""} radius={RADIUS.md}>
        <Pressable
          onPress={sendTyped}
          disabled={awaitingNext || !text.trim()}
          accessibilityRole="button"
          style={[s.primaryBtn, (awaitingNext || !text.trim()) && s.btnDisabled]}
        >
          <Text style={s.primaryBtnText}>{t("send")}</Text>
        </Pressable>
      </ScanTarget>
    </View>
  );
}

/** Learner-safe step visuals (bars / highlighted sentence / emoji scene). */
export function StepVisualView({ step }: { step: Step }) {
  const t = useTranslations("learner.lesson");
  const visual = step.visual;
  if (!visual) return null;
  if (visual.type === "scene") {
    return (
      <View style={s.scene}>
        <Text style={s.sceneEmoji} accessibilityElementsHidden>{visual.emoji}</Text>
        <Text style={s.sceneCaption}>{visual.caption}</Text>
      </View>
    );
  }
  if (visual.type === "sentence") {
    return (
      <Text style={s.sentence}>
        {visual.words.map((word, i) => (
          <Text key={`${word}-${i}`} style={visual.hot?.includes(i) ? s.hotWord : undefined}>
            {word}{i < visual.words.length - 1 ? " " : ""}
          </Text>
        ))}
      </Text>
    );
  }
  // bars
  return (
    <View style={{ gap: 8, marginBottom: 10 }}>
      {visual.bars.map((bar) => (
        <View key={bar.label} accessibilityLabel={t("a11y.visualBars", { label: bar.label, fill: bar.fill, den: bar.den })}>
          <Text style={s.smallStep}>{bar.label}</Text>
          <View style={s.barRow}>
            {Array.from({ length: bar.den }, (_, i) => (
              <View key={i} style={[s.barCell, i < bar.fill && s.barCellFill]} />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Feedback + supports
// ---------------------------------------------------------------------------

export function FeedbackBanner({ phase, feedback, revealedHints, anotherWayText, encouragement }: {
  phase: StepPhase;
  feedback: string | null;
  revealedHints: string[];
  anotherWayText: string | null;
  encouragement: string | null;
}) {
  const t = useTranslations("learner.lesson");
  if (!feedback && revealedHints.length === 0 && !anotherWayText && !encouragement) return null;
  const tone = phase === "right" ? s.bannerRight : phase === "wrong" ? s.bannerWrong : phase === "support" ? s.bannerSupport : s.bannerNeutral;
  return (
    <View style={[s.banner, tone]} accessibilityLiveRegion="polite">
      {feedback ? <Text style={s.bannerText}>{feedback}</Text> : null}
      {revealedHints.map((hint) => (
        <Text key={hint} style={s.bannerHint}>💡 {t("hint")}: {hint}</Text>
      ))}
      {anotherWayText ? <Text style={s.bannerHint}>🔀 {t("anotherWay")}: {anotherWayText}</Text> : null}
      {encouragement ? <Text style={s.bannerHint}>{encouragement}</Text> : null}
    </View>
  );
}

/**
 * Tablet/Pad support toolbar. The Pad design's support pill carries FIVE
 * actions — I'm stuck · Another way · Read aloud · Break · 💬 Ask {tutor} —
 * so the chat affordance lives here on the rail (the phone reaches it from
 * the "⋯" sheet instead). `onAskTutor` is optional: surfaces without a live
 * chat (none today) simply render the original four chips.
 * Every chip is a switch-scan target (design §10).
 */
export function SupportToolbar({ onStuck, onAnotherWay, onReadAloud, onBreak, onAskTutor, tutorName, disabled }: {
  onStuck: () => void;
  onAnotherWay: () => void;
  onReadAloud: () => void;
  onBreak: () => void;
  onAskTutor?: () => void;
  tutorName?: string;
  disabled?: boolean;
}) {
  const t = useTranslations("learner.lesson");
  const chip = (key: string, label: string, onPress: () => void, bg: string, color: string) => (
    <ScanTarget key={key} onActivate={onPress} label={label} enabled={!disabled} radius={RADIUS.md}>
      <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={[s.supportChip, { backgroundColor: bg }, disabled && s.btnDisabled]}>
        <Text style={[s.supportChipText, { color }]}>{label}</Text>
      </Pressable>
    </ScanTarget>
  );
  return (
    <View style={s.chipRow}>
      {chip("stuck", t("imStuck"), onStuck, C.warnWash, C.warnInkBrown)}
      {chip("another", t("supportAnotherWay"), onAnotherWay, C.blueWash, C.blue)}
      {chip("read", t("supportReadAloud"), onReadAloud, C.successWashCool, C.teal)}
      {chip("break", t("takeBreak"), onBreak, C.primaryWash2, C.primary)}
      {onAskTutor
        ? chip("ask", `💬 ${t("askTutor", { tutor: tutorName ?? "" })}`, onAskTutor, C.primaryWash2, C.primary)
        : null}
    </View>
  );
}

export type AacKind = "help" | "again" | "did_it" | "break";

/**
 * AAC quick-words strip: a 2×2 grid of the four phrases a low/non-verbal
 * learner reaches for most. Tapping speaks the phrase and routes to the
 * matching support (stuck ladder / re-speak prompt / break), with every tap
 * logged as a stage_help_request `{ aac: … }` event — the caller (TutorStage)
 * owns speech + actions so this stays a pure surface. On the Pad it sits in
 * the live rail (right-rail card); phones render the SAME card in the lesson
 * column (spec §5 — AAC is not a tablet privilege, so the old tablet-only
 * gate is gone). Every cell is a switch-scan target (design §5: all
 * actionable controls reachable).
 */
export function AacQuickWords({ tutorName, disabled, onTap }: {
  tutorName: string;
  disabled?: boolean;
  onTap: (kind: AacKind, phrase: string) => void;
}) {
  const t = useTranslations("learner.lesson");
  const chips: Array<{ k: AacKind; e: string; label: string }> = [
    { k: "help", e: "🙋", label: t("aacHelp") },
    { k: "again", e: "🔁", label: t("aacAgain") },
    { k: "did_it", e: "✅", label: t("aacDidIt") },
    { k: "break", e: "🌤️", label: t("aacBreak") },
  ];
  return (
    <View style={s.aacCard}>
      <Text style={s.aacTitle}>{t("aacTitle")}</Text>
      <View style={s.aacGrid}>
        {chips.map((chip) => (
          <ScanTarget
            key={chip.k}
            onActivate={() => onTap(chip.k, chip.label)}
            label={chip.label}
            enabled={!disabled}
            style={s.aacCell}
          >
            <Pressable
              onPress={() => onTap(chip.k, chip.label)}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={chip.label}
              style={[s.aacBtn, disabled && s.btnDisabled]}
            >
              <Text style={{ fontSize: 20 }} accessibilityElementsHidden>{chip.e}</Text>
              <Text style={s.aacBtnText}>{chip.label}</Text>
            </Pressable>
          </ScanTarget>
        ))}
      </View>
      <Text style={s.aacNote}>{t("aacNote", { tutor: tutorName })}</Text>
    </View>
  );
}

/**
 * Phone bottom support bar (phone design): one pill bar — I'm stuck · 🔊 read
 * aloud · 🌤️ break · ⋯ more — where "⋯" opens a bottom sheet with the
 * remaining supports (another way / 💬 ask {tutor} / save & exit, "lesson waits
 * 7 days") plus the described Today's-plan roadmap (the phone's stage counter
 * links here for the full picture — spec §2). It REPLACES the inline
 * SupportToolbar on phone; the tablet layout keeps the toolbar in its rail.
 *
 * PINNED via the chrome-level footer slot this file's earlier revision asked
 * for: App.tsx's lesson-mode branch hands TutorStage the full flex column, and
 * TutorStage renders this bar in a non-scrolling footer below its own
 * ScrollView (with safe-area bottom padding) — so the supports stay reachable
 * however far the activity scrolls. All 46px pill targets were raised to the
 * 48px floor at the same time (spec §2 target sizes).
 *
 * The "⋯" sheet is a native Modal, whose window occludes the app-root scan
 * bar — so the sheet hosts its own `ScanControlBar` (see SwitchScan.tsx),
 * keeping the AIVO scanner's Move/Select operable while the sheet is open.
 */
export function PhoneSupportBar({ tutor, disabled, stageIndex, onStuck, onReadAloud, onBreak, onAnotherWay, onAskTutor, onExit }: {
  tutor: TutorShellIdentity;
  disabled?: boolean;
  /** Current six-stage roadmap position — drives the sheet's Today's-plan list. */
  stageIndex?: number;
  onStuck: () => void;
  onReadAloud: () => void;
  onBreak: () => void;
  onAnotherWay: () => void;
  /** Opens the in-lesson chat sheet — the phone design's "💬 Ask {tutor}" row. */
  onAskTutor?: () => void;
  onExit: () => void;
}) {
  const t = useTranslations("learner.lesson");
  const [moreOpen, setMoreOpen] = React.useState(false);
  const close = () => setMoreOpen(false);
  const iconBtn = (emoji: string, label: string, onPress: () => void, extra?: object) => (
    <ScanTarget onActivate={onPress} label={label} enabled={!disabled} radius={24}>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={[s.supportBarIconBtn, extra, disabled && s.btnDisabled]}
      >
        <Text style={{ fontSize: 16 }} accessibilityElementsHidden>{emoji}</Text>
      </Pressable>
    </ScanTarget>
  );
  return (
    <>
      <View style={s.supportBar}>
        <ScanTarget onActivate={onStuck} label={t("imStuck")} enabled={!disabled} radius={999} style={{ flex: 1 }}>
          <Pressable
            onPress={onStuck}
            disabled={disabled}
            accessibilityRole="button"
            style={[s.supportBarStuck, { backgroundColor: tutor.tint }, disabled && s.btnDisabled]}
          >
            <Text style={[s.supportBarStuckText, { color: tutor.color }]}>💡 {t("imStuck")}</Text>
          </Pressable>
        </ScanTarget>
        {iconBtn("🔊", t("supportReadAloud"), onReadAloud)}
        {iconBtn("🌤️", t("takeBreak"), onBreak)}
        {iconBtn("⋯", t("moreSupports"), () => setMoreOpen(true), s.supportBarMoreBtn)}
      </View>
      <Modal visible={moreOpen} transparent animationType="slide" onRequestClose={close}>
        <View style={s.sheetWrap}>
          {/* The scrim is this sheet's ONLY "leave without choosing" path, so
              it has to be in the scan cycle too — otherwise a switch user who
              opens "⋯" can only get out by taking one of the three actions. */}
          <ScanTarget onActivate={close} label={t("breakNudgeDismiss")} radius={0} style={{ flex: 1 }}>
            <Pressable style={{ flex: 1 }} onPress={close} accessibilityRole="button" accessibilityLabel={t("breakNudgeDismiss")} />
          </ScanTarget>
          <View style={s.sheet} accessibilityViewIsModal accessibilityLabel={t("moreSupports")}>
            <View style={s.sheetHandle} />
            {/* Phone design row order: another way · ask {tutor} · save & exit. */}
            <ScanTarget onActivate={() => { close(); onAnotherWay(); }} label={t("anotherWay")} radius={RADIUS.md}>
              <Pressable
                onPress={() => { close(); onAnotherWay(); }}
                accessibilityRole="button"
                style={s.sheetRow}
              >
                <Text style={s.sheetRowText}>🔄 {t("anotherWay")}</Text>
              </Pressable>
            </ScanTarget>
            {onAskTutor ? (
              <ScanTarget
                onActivate={() => { close(); onAskTutor(); }}
                label={t("a11y.openChat", { tutor: tutor.name })}
                radius={RADIUS.md}
              >
                <Pressable
                  onPress={() => { close(); onAskTutor(); }}
                  accessibilityRole="button"
                  accessibilityLabel={t("a11y.openChat", { tutor: tutor.name })}
                  style={s.sheetRow}
                >
                  <Text style={s.sheetRowText}>💬 {t("askTutor", { tutor: tutor.name })}</Text>
                </Pressable>
              </ScanTarget>
            ) : null}
            <ScanTarget onActivate={() => { close(); onExit(); }} label={t("saveExitWaits")} radius={RADIUS.md}>
              <Pressable
                onPress={() => { close(); onExit(); }}
                accessibilityRole="button"
                style={s.sheetRow}
              >
                <Text style={s.sheetRowText}>🚪 {t("saveExitWaits")}</Text>
              </Pressable>
            </ScanTarget>
            {/* Today's plan — the FULL described roadmap the phone's one-line
                stage counter summarizes (spec §2). Same canonical stage
                order + localized label/plan copy as the Pad live rail. */}
            {typeof stageIndex === "number" ? (
              <View style={s.sheetPlan}>
                <Text style={s.sheetPlanEyebrow}>{t("todaysPlan")}</Text>
                {ALL_TUTORS_STAGE_PLAN.map((entry, i) => {
                  const here = i === stageIndex;
                  return (
                    <View key={entry.key} style={[s.sheetPlanRow, here && { backgroundColor: tutor.tint }]}>
                      <Text style={[s.sheetPlanLabel, here && { color: tutor.color }]}>{t(`stages.${entry.key}`)}</Text>
                      <Text style={s.sheetPlanCopy} numberOfLines={2}>
                        {t(`stagePlan.${entry.key}`)}
                        {here ? ` ${t("planHere")}` : ""}
                      </Text>
                    </View>
                  );
                })}
              </View>
            ) : null}
            {/* The Modal window occludes the app-root scan bar — host the
                Move/Select controls in here so switch users can operate the
                sheet (spec §10). Renders nothing while scanning is off. */}
            <ScanControlBar inline />
          </View>
        </View>
      </Modal>
    </>
  );
}

// ---------------------------------------------------------------------------
// Agent experience (Design: AIVO Learner Shell spec §2 — typed action states,
// confirm-first offers). Mobile renderers over the SAME hook fields the web
// shell consumes: view.agentStatus / view.agentSay / view.agentBreakOffer /
// view.agentEndEarlyOffer. Honesty rules are inherited from the hook — the
// status record is set ONLY for actions that really applied, so nothing here
// can announce an action that did not happen.
// ---------------------------------------------------------------------------

/** OS reduce-motion signal — wins even when the render profile is unset
 *  (same pattern as explainerShell's player). */
function useOsReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled?.()
      .then((v) => { if (mounted) setReduced(Boolean(v)); })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", (v) => setReduced(Boolean(v)));
    return () => { mounted = false; sub?.remove?.(); };
  }, []);
  return reduced;
}

/** How long the approved status sentence stays on stage (web parity). */
export const AGENT_STATUS_VISIBLE_MS = 4000;

/**
 * AgentStatusLine — the shell's visible acknowledgment of an accepted agent
 * action, near the stage counter. One approved sentence per action kind
 * (registry: AGENT_ACTION_STATUS_KEYS in @aivo/lesson-shell), shown ~4s and
 * then cleared — never a spinner, never provider/model text. One polite
 * announcement channel per platform: the mounted accessibilityLiveRegion
 * serves Android; iOS (no live regions) goes through the app's existing
 * announce util (AccessibilityInfo.announceForAccessibility — the
 * RecoveryCard/StateKit pattern). Nothing here steals focus.
 */
export function AgentStatusLine({ status }: {
  /** The hook's honest last-applied-action record (null = nothing to say). */
  status: { kind: AgentStatusActionKind; appliedAt: number } | null;
}) {
  const t = useTranslations("learner.lesson.agent");
  const [expired, setExpired] = React.useState(false);

  // Unknown kinds render nothing (the map is the closed vocabulary), and
  // `say` maps to null by design — its full text renders in AgentSayBubble.
  const keyName = status ? (AGENT_ACTION_STATUS_KEYS[status.kind] ?? null) : null;
  const text = status && !expired && keyName ? t(keyName) : null;

  React.useEffect(() => {
    if (!status) return;
    setExpired(false);
    const key = AGENT_ACTION_STATUS_KEYS[status.kind] ?? null;
    // iOS: live regions are Android-only, so announce through the existing
    // util — once per applied action, keyed on appliedAt.
    if (key && Platform.OS === "ios") AccessibilityInfo.announceForAccessibility?.(t(key));
    const timer = setTimeout(() => setExpired(true), AGENT_STATUS_VISIBLE_MS);
    return () => clearTimeout(timer);
    // t is a stable shim; re-running on status identity only (web parity).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status?.appliedAt, status?.kind]);

  // The polite live region stays mounted so an injected sentence announces
  // exactly once; visually it occupies no space while empty.
  return (
    <View accessibilityLiveRegion="polite" accessibilityRole="text" testID="agent-status-line">
      {text ? <Text style={s.agentStatusText}>{text}</Text> : null}
    </View>
  );
}

/**
 * AgentSayBubble — the coach `say` surface: the tutor's accepted utterance
 * rendered COMPLETE (never streamed, never truncated) under the tutor emoji +
 * "{tutor} says:" prefix, above the support bar. Long text scrolls inside the
 * bubble (~3 lines visible). It never steals focus — the polite live region
 * announces — and it is reachable by the scan bar: activating it reads the
 * line aloud (the same accommodation-aware path the read-aloud support uses).
 */
export function AgentSayBubble({ text, tutor, onSpeak }: {
  /** The COMPLETE accepted `say` utterance (view.agentSay), or null. */
  text: string | null;
  tutor: TutorShellIdentity;
  /** Read the utterance aloud (session.readAloud). Falls back to plain TTS. */
  onSpeak?: (text: string) => void;
}) {
  const t = useTranslations("learner.lesson.agent");
  const sayAloud = () => {
    if (!text) return;
    if (onSpeak) {
      onSpeak(text);
    } else {
      speak(text);
    }
  };
  return (
    <View accessibilityLiveRegion="polite" testID="agent-say-bubble">
      {text ? (
        <ScanTarget onActivate={sayAloud} label={t("sayPrefix", { tutor: tutor.name })} radius={RADIUS.lg}>
          <Pressable
            onPress={sayAloud}
            accessibilityRole="button"
            accessibilityLabel={`${t("sayPrefix", { tutor: tutor.name })} ${text}`}
            style={[s.sayBubble, { borderColor: tutor.border }]}
          >
            <Text style={[s.sayPrefix, { color: tutor.color }]}>
              {tutor.emoji ? `${tutor.emoji} ` : ""}{t("sayPrefix", { tutor: tutor.name })}
            </Text>
            <ScrollView style={s.sayScroll} nestedScrollEnabled>
              <Text style={s.sayText}>{text}</Text>
            </ScrollView>
          </Pressable>
        </ScanTarget>
      ) : null}
    </View>
  );
}

/**
 * AgentOfferSheet — ONE bottom-sheet dialog for both confirm-first agent
 * offers (break / early wrap-up), driven by props. The agent only ASKS; the
 * learner's explicit answer runs the existing flows (accept → startBreak via
 * acceptAgentBreak; finish → confirmAgentEndEarly + the caller's exit path).
 *
 * Interaction contract (spec §2, phone shape of web's BreakOfferDialog /
 * EndEarlyDialog):
 *  - same Modal/sheet pattern as the "⋯" supports sheet, safe-area padded;
 *  - both buttons ≥ 56px tall;
 *  - "Keep going" is the non-interrupting default: hardware back
 *    (onRequestClose) and the scrim both decline, and platform a11y focus
 *    lands on "Keep going" on open (never opt-in by accident);
 *  - decline is honored without re-offer this step (the hook tracks it);
 *  - reduced motion (render profile OR the OS signal): slide-up becomes fade;
 *  - the Modal window occludes the app-root scan bar, so the sheet hosts its
 *    own inline ScanControlBar (the SwitchScan hoist pattern, spec §10).
 */
export function AgentOfferSheet({ offer, reducedMotion, onAccept, onKeepGoing }: {
  offer: "break" | "endEarly";
  /** renderProfile.reducedMotion — the OS setting still wins on its own. */
  reducedMotion?: boolean;
  onAccept: () => void;
  onKeepGoing: () => void;
}) {
  const t = useTranslations("learner.lesson.agent");
  const insets = React.useContext(SafeAreaInsetsContext);
  const osReduced = useOsReducedMotion();
  const fade = Boolean(reducedMotion) || osReduced;
  const keepRef = React.useRef<View | null>(null);

  const isBreak = offer === "break";
  const title = t(isBreak ? "breakOfferTitle" : "endEarlyTitle");
  const acceptLabel = t(isBreak ? "breakOfferYes" : "endEarlyFinish");
  const keepLabel = t(isBreak ? "breakOfferKeep" : "endEarlyKeep");

  // Default on "Keep going": platform a11y focus moves there on open
  // (RecoveryCard pattern), so the non-interrupting choice is one tap away.
  React.useEffect(() => {
    const node = findNodeHandle(keepRef.current);
    if (node) AccessibilityInfo.setAccessibilityFocus?.(node);
  }, []);

  return (
    <Modal visible transparent animationType={fade ? "fade" : "slide"} onRequestClose={onKeepGoing}>
      <View style={s.sheetWrap}>
        {/* The scrim is the "leave without choosing" path = keep going, so it
            stays in the scan cycle too (same rule as the "⋯" sheet). */}
        <ScanTarget onActivate={onKeepGoing} label={keepLabel} radius={0} style={{ flex: 1 }}>
          <Pressable style={{ flex: 1 }} onPress={onKeepGoing} accessibilityRole="button" accessibilityLabel={keepLabel} testID="agent-offer-scrim" />
        </ScanTarget>
        <View
          style={[s.sheet, { paddingBottom: Math.max(insets?.bottom ?? 0, 26) }]}
          accessibilityViewIsModal
          accessibilityLabel={title}
          testID="agent-offer-sheet"
        >
          <View style={s.sheetHandle} />
          <Text style={s.offerEmoji} accessibilityElementsHidden>{isBreak ? "☁️" : "🌟"}</Text>
          <Text style={s.offerTitle}>{title}</Text>
          {!isBreak ? <Text style={s.offerBody}>{t("endEarlyBody")}</Text> : null}
          <ScanTarget onActivate={onAccept} label={acceptLabel} radius={RADIUS.md}>
            <Pressable onPress={onAccept} accessibilityRole="button" testID="agent-offer-accept" style={s.offerAcceptBtn}>
              <Text style={s.offerAcceptText}>{acceptLabel}</Text>
            </Pressable>
          </ScanTarget>
          <ScanTarget onActivate={onKeepGoing} label={keepLabel} radius={RADIUS.md}>
            <Pressable
              ref={keepRef}
              onPress={onKeepGoing}
              accessibilityRole="button"
              testID="agent-offer-keep"
              style={s.offerKeepBtn}
            >
              <Text style={s.offerKeepText}>{keepLabel}</Text>
            </Pressable>
          </ScanTarget>
          {/* In-modal Move/Select controls (spec §10) — nothing while off. */}
          <ScanControlBar inline />
        </View>
      </View>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// System states, resume, break, completion
// ---------------------------------------------------------------------------

type SystemState = Exclude<PrepareLessonResponse["status"], "ready" | "resume">;

const STATE_COPY: Record<SystemState, { title: string; sub: string; retry?: boolean }> = {
  missing_brain: { title: "states.missingBrainTitle", sub: "states.missingBrainSub" },
  baseline_required: { title: "states.baselineTitle", sub: "states.baselineSub" },
  subscription_needed: { title: "states.entitlementTitle", sub: "states.entitlementSub" },
  weekly_limit_reached: { title: "states.weeklyLimitTitle", sub: "states.weeklyLimitSub" },
  empty_curriculum: { title: "states.emptyCurriculumTitle", sub: "states.emptyCurriculumSub" },
  tutor_unavailable: { title: "states.unavailableTitle", sub: "states.unavailableSub", retry: true },
  content_variant_unavailable: { title: "states.variantPreparingTitle", sub: "states.variantPreparingSub", retry: true },
  learner_inactive: { title: "states.inactiveTitle", sub: "states.inactiveSub" },
};

/** specs/04 system states — never blame the learner, always a way forward.
 *  The gate REASON is always surfaced (entitlement, quota, baseline, …),
 *  never a generic retry loop. */
export function SystemStateCard({ state, tutorName, context, onRetry, onBack, onStartBaseline }: {
  state: SystemState;
  tutorName: string;
  context: Record<string, string | number | null> | null;
  onRetry: () => void;
  onBack: () => void;
  /** baseline_required only: opens the learner-context warm-up (web parity). */
  onStartBaseline?: () => void;
}) {
  const t = useTranslations("learner.lesson");
  const copy = STATE_COPY[state];
  const resetsAt = typeof context?.resetsAt === "string" ? new Date(context.resetsAt) : null;
  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>{t(copy.title, { tutor: tutorName })}</Text>
      <Text style={s.bodyLine}>{t(copy.sub, { tutor: tutorName })}</Text>
      {state === "weekly_limit_reached" && resetsAt && !Number.isNaN(resetsAt.getTime()) ? (
        <Text style={s.masteryUp}>{t("states.weeklyLimitResets", { day: resetsAt.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }) })}</Text>
      ) : null}
      {copy.retry ? (
        <ScanTarget onActivate={onRetry} label={t("states.unavailableCta")} radius={RADIUS.md}>
          <Pressable onPress={onRetry} accessibilityRole="button" style={s.primaryBtn}>
            <Text style={s.primaryBtnText}>{t("states.unavailableCta")}</Text>
          </Pressable>
        </ScanTarget>
      ) : null}
      {/* The warm-up gate gets a real way forward, not just an explanation —
          the same "Start my warm-up" CTA the web gate offers. */}
      {state === "baseline_required" && onStartBaseline ? (
        <ScanTarget onActivate={onStartBaseline} label={t("states.baselineCta")} radius={RADIUS.md}>
          <Pressable onPress={onStartBaseline} accessibilityRole="button" style={s.primaryBtn}>
            <Text style={s.primaryBtnText}>{t("states.baselineCta")}</Text>
          </Pressable>
        </ScanTarget>
      ) : null}
      <ScanTarget onActivate={onBack} label={t("states.inactiveCta")} radius={RADIUS.md}>
        <Pressable onPress={onBack} accessibilityRole="button" style={s.ghostBtn}>
          <Text style={s.ghostBtnText}>{t("states.inactiveCta")}</Text>
        </Pressable>
      </ScanTarget>
    </View>
  );
}

export function ResumeCard({ resume, onKeepGoing, onStartFresh }: {
  resume: { stepIndex: number; lessonTitle: string };
  onKeepGoing: () => void;
  onStartFresh: () => void;
}) {
  const t = useTranslations("learner.lesson");
  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>{t("resumeTitle")}</Text>
      <Text style={s.bodyLine}>{t("resumeBody", { step: resume.stepIndex + 1, lesson: resume.lessonTitle })}</Text>
      <ScanTarget onActivate={onKeepGoing} label={t("resumeKeepGoing")} radius={RADIUS.md}>
        <Pressable onPress={onKeepGoing} accessibilityRole="button" style={s.primaryBtn}>
          <Text style={s.primaryBtnText}>{t("resumeKeepGoing")}</Text>
        </Pressable>
      </ScanTarget>
      <ScanTarget onActivate={onStartFresh} label={t("resumeStartFresh")} radius={RADIUS.md}>
        <Pressable onPress={onStartFresh} accessibilityRole="button" style={s.ghostBtn}>
          <Text style={s.ghostBtnText}>{t("resumeStartFresh")}</Text>
        </Pressable>
      </ScanTarget>
    </View>
  );
}

export function BreakOverlayCard({ onResume, onExit }: { onResume: () => void; onExit: () => void }) {
  const t = useTranslations("learner.lesson");
  return (
    <View style={[s.card, { alignItems: "center" }]}>
      <Text style={s.cardTitle}>{t("breakTitle")}</Text>
      <Text style={[s.bodyLine, { textAlign: "center" }]}>{t("breakBody")}</Text>
      <ScanTarget onActivate={onResume} label={t("breakResume")} radius={RADIUS.md}>
        <Pressable onPress={onResume} accessibilityRole="button" style={s.primaryBtn}>
          <Text style={s.primaryBtnText}>{t("breakResume")}</Text>
        </Pressable>
      </ScanTarget>
      <ScanTarget onActivate={onExit} label={t("breakEndSave")} radius={RADIUS.md}>
        <Pressable onPress={onExit} accessibilityRole="button" style={s.ghostBtn}>
          <Text style={s.ghostBtnText}>{t("breakEndSave")}</Text>
        </Pressable>
      </ScanTarget>
    </View>
  );
}

/** Completion — rendered ONLY after the server confirmed the completion write
 *  (useLessonSession status "complete" carries the durable SessionSummary). */
export function CompleteCard({ summary, onDone }: { summary: SessionSummary; onDone: () => void }) {
  const t = useTranslations("learner.lesson");
  const conf = summary.confidence;
  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>{t("completeTitle")}</Text>
      <View style={s.statRow}>
        <Stat label={t("completeStars")} value={`⭐ ${summary.stars}`} />
        <Stat label={t("completeMinutes")} value={String(summary.mins)} />
        <Stat label={t("completeHints")} value={String(summary.hintsUsed)} />
        <Stat label={t("completeMastery")} value={`${summary.masteryFrom}→${summary.masteryTo}`} />
      </View>
      {/* Confidence journey (design: "How it felt" on the completion sheet).
          Rendered only from REAL captured check-in/reflect chips — a missing
          side shows a dash, never an invented feeling. */}
      {conf?.start || conf?.end ? (
        <View style={s.confRow}>
          <Text style={s.confText}>{t("completeConfidence", { start: conf?.start ?? "—", end: conf?.end ?? "—" })}</Text>
        </View>
      ) : null}
      {summary.flagsUsed.map((flag) => (
        <Text key={flag} style={s.bodyLine}>• {flag}</Text>
      ))}
      <Text style={s.sectionHead}>{t("completeNextUp")}</Text>
      <Text style={s.bodyLine}>{summary.nextUp}</Text>
      {summary.homeworkTie ? (
        <>
          <Text style={s.sectionHead}>{t("completeHomeworkTie")}</Text>
          <Text style={s.bodyLine}>{summary.homeworkTie}</Text>
        </>
      ) : null}
      <ScanTarget onActivate={onDone} label={t("completeBack")} radius={RADIUS.md}>
        <Pressable onPress={onDone} accessibilityRole="button" testID="lesson-complete-done" style={s.primaryBtn}>
          <Text style={s.primaryBtnText}>{t("completeBack")}</Text>
        </Pressable>
      </ScanTarget>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statValue}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------

const s = StyleSheet.create({
  roadmap: { flexDirection: "row", alignItems: "center", marginBottom: 12 },
  roadmapItem: { flexDirection: "row", alignItems: "center", flex: 1 },
  roadmapDot: { width: 14, height: 14, borderRadius: 7 },
  roadmapConn: { flex: 1, height: 3, marginHorizontal: 2 },
  masteryRow: { flexDirection: "row", alignItems: "flex-end", gap: 10, marginBottom: 14 },
  masteryLabel: { fontSize: 11.5, fontWeight: "800", color: C.muted, marginBottom: 4 },
  masteryTrack: { height: 8, borderRadius: 4, backgroundColor: C.primarySurfaceAlt, overflow: "hidden" },
  masteryFill: { height: 8, borderRadius: 4, backgroundColor: C.primary },
  masteryUp: { fontSize: 12, fontWeight: "800", color: C.teal },
  stars: { fontSize: 13, fontWeight: "800", color: C.ink },
  card: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 16, marginBottom: 14, ...shadow(2) },
  cardTitle: { fontFamily: FONT.headingMd, fontWeight: "800", fontSize: 20, color: C.ink, marginBottom: 8, lineHeight: 26 },
  cardPrompt: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 18, color: C.ink, lineHeight: 24, marginBottom: 10 },
  brainLine: { fontSize: 13.5, color: C.primary, fontWeight: "700", marginBottom: 8 },
  sectionHead: { fontSize: 11.5, fontWeight: "800", letterSpacing: 0.4, textTransform: "uppercase", color: C.muted, marginTop: 10, marginBottom: 4 },
  bodyLine: { fontSize: 15, color: C.ink2, fontFamily: FONT.body, lineHeight: 21, marginBottom: 3 },
  largeText: { fontSize: 19, lineHeight: 27 },
  smallStep: { fontSize: 12, color: C.muted, fontWeight: "700", marginBottom: 8 },
  vocabRow: { marginTop: 6 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 10 },
  vocabChip: { backgroundColor: C.primaryWash2, borderRadius: RADIUS.pill, paddingHorizontal: 10, paddingVertical: 5 },
  vocabChipText: { fontSize: 12.5, fontWeight: "700", color: C.primary },
  subjectChip: { backgroundColor: C.blueWash, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 10 },
  subjectChipText: { fontSize: 14, fontWeight: "800", color: C.blue },
  choiceWrap: { gap: 9, marginBottom: 12 },
  choice: { borderWidth: 1.5, borderColor: C.border, borderRadius: RADIUS.md, padding: 13, backgroundColor: "#fff" },
  choicePicked: { borderColor: C.primary, backgroundColor: C.primaryWash2 },
  choiceCorrect: { borderColor: C.green, backgroundColor: C.successWash },
  moveBtn: { alignSelf: "center", width: 130, height: 130, borderRadius: 65, backgroundColor: C.successAccentBright, alignItems: "center", justifyContent: "center", marginVertical: 8 },
  moveBtnText: { color: "#fff", fontFamily: FONT.headingMd, fontWeight: "800", fontSize: 17, textAlign: "center", paddingHorizontal: 8 },
  moveStars: { flexDirection: "row", justifyContent: "center", gap: 8, marginVertical: 10 },
  moveStar: { width: 44, height: 44, borderRadius: 12, borderWidth: 2, borderColor: C.border, alignItems: "center", justifyContent: "center" },
  moveStarDone: { backgroundColor: C.successWashSoft, borderColor: C.successBorderSoft },
  sceneEntry: { borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.md, paddingVertical: 10, paddingHorizontal: 14, fontSize: 22, fontWeight: "700", textAlign: "center", color: C.ink, backgroundColor: "#fff", marginBottom: 10 },
  choiceWrong: { borderColor: C.amber, backgroundColor: C.warnWash },
  choiceText: { fontSize: 15, fontWeight: "700", color: C.ink },
  input: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 12, minHeight: 64, fontSize: 15, color: C.ink, fontFamily: FONT.body, marginBottom: 10, textAlignVertical: "top" },
  primaryBtn: { marginTop: 12, borderRadius: RADIUS.md, backgroundColor: C.primary, paddingVertical: 13, alignItems: "center" },
  primaryBtnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  ghostBtn: { marginTop: 8, borderRadius: RADIUS.md, paddingVertical: 11, alignItems: "center" },
  ghostBtnText: { color: C.muted, fontWeight: "800", fontSize: 13.5 },
  btnDisabled: { opacity: 0.5 },
  banner: { borderRadius: RADIUS.md, borderWidth: 1, padding: 12, marginBottom: 12 },
  bannerRight: { backgroundColor: C.successWash, borderColor: C.successBorder },
  bannerWrong: { backgroundColor: C.warnWash, borderColor: C.warnBorderGold },
  bannerSupport: { backgroundColor: C.blueWash, borderColor: C.infoBorderSoft },
  bannerNeutral: { backgroundColor: C.primaryWash2, borderColor: C.primaryBorderMuted },
  bannerText: { fontWeight: "800", fontSize: 14, color: C.ink },
  bannerHint: { marginTop: 6, fontSize: 13.5, color: C.ink2, fontFamily: FONT.body, lineHeight: 19 },
  supportChip: { borderRadius: RADIUS.md, paddingHorizontal: 13, paddingVertical: 10 },
  supportChipText: { fontWeight: "700", fontSize: 13 },
  scene: { alignItems: "center", marginBottom: 10 },
  sceneEmoji: { fontSize: 44 },
  sceneCaption: { fontSize: 13.5, color: C.muted, fontWeight: "700", marginTop: 4 },
  sentence: { fontSize: 17, lineHeight: 26, color: C.ink, fontFamily: FONT.body, marginBottom: 10 },
  hotWord: { backgroundColor: C.warnWashAmber, fontWeight: "800" },
  barRow: { flexDirection: "row", gap: 3 },
  barCell: { flex: 1, height: 22, borderRadius: 4, backgroundColor: C.primarySurfaceAlt, borderWidth: 1, borderColor: C.primaryBorderSoft },
  barCellFill: { backgroundColor: C.primary, borderColor: C.primary },
  statRow: { flexDirection: "row", gap: 8, marginVertical: 10 },
  stat: { flex: 1, backgroundColor: C.primaryWash4, borderRadius: RADIUS.md, padding: 10, alignItems: "center" },
  statValue: { fontWeight: "800", fontSize: 15, color: C.ink },
  statLabel: { fontSize: 11, color: C.muted, fontWeight: "700", marginTop: 2 },

  // Completion confidence line ("How it felt: … → …").
  confRow: { backgroundColor: C.primaryWash2, borderWidth: 1, borderColor: C.primaryBorderMuted, borderRadius: RADIUS.md, paddingVertical: 10, paddingHorizontal: 14, alignItems: "center", marginBottom: 10 },
  confText: { fontSize: 12.5, fontWeight: "800", color: C.ink },

  // Speak card (hear-it / attestation / typed fallback).
  hearItBtn: { borderWidth: 1, borderColor: C.border, backgroundColor: "#fff", borderRadius: RADIUS.pill, minHeight: 48, alignItems: "center", justifyContent: "center", marginBottom: 6 },
  hearItBtnText: { fontWeight: "800", fontSize: 14.5, color: C.primary },
  ccLine: { fontSize: 12, fontWeight: "800", color: C.muted, textAlign: "center", marginBottom: 8 },
  ghostSendBtn: { borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, paddingVertical: 11, alignItems: "center" },
  ghostSendBtnText: { color: C.ink2, fontWeight: "800", fontSize: 13.5 },

  // AAC quick-words strip (tablet rail card, 2×2 grid, ≥64px cells).
  aacCard: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 14, marginTop: 12, ...shadow(2) },
  aacTitle: { fontSize: 11, fontWeight: "800", letterSpacing: 0.8, textTransform: "uppercase", color: C.primary, marginBottom: 8 },
  aacGrid: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  aacCell: { flexBasis: "47%", flexGrow: 1 },
  aacBtn: { alignItems: "center", justifyContent: "center", gap: 4, borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.md, paddingVertical: 10, paddingHorizontal: 6, minHeight: 64, backgroundColor: "#fff" },
  aacBtnText: { fontSize: 12, fontWeight: "800", color: C.ink },
  aacNote: { marginTop: 8, fontSize: 10.5, color: C.muted, fontWeight: "700" },

  // Phone stage counter — the one-line roadmap summary (spec §2).
  stageCounter: { marginBottom: 12 },
  stageCounterText: { fontSize: 12.5, fontWeight: "800", color: C.muted },

  // Phone bottom support bar + "⋯" bottom sheet. Pill targets sit on the
  // 48px floor (spec §2 target sizes).
  supportBar: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.pill, padding: 6, marginBottom: 12, ...shadow(6) },
  supportBarStuck: { borderRadius: RADIUS.pill, minHeight: 48, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  supportBarStuckText: { fontSize: 13, fontWeight: "800" },
  supportBarIconBtn: { width: 48, minHeight: 48, borderRadius: RADIUS.pill, alignItems: "center", justifyContent: "center" },
  supportBarMoreBtn: { backgroundColor: C.divider },
  sheetWrap: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(15,23,42,.35)" },
  sheet: { backgroundColor: "#fff", borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 26, gap: 6, ...shadow(14) },
  sheetHandle: { width: 40, height: 4, borderRadius: RADIUS.pill, backgroundColor: C.border, alignSelf: "center", marginBottom: 14 },
  sheetRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.slateSurface, borderRadius: RADIUS.md, padding: 14, minHeight: 50 },
  sheetRowText: { fontSize: 14.5, fontWeight: "800", color: C.ink },
  // Described Today's-plan roadmap inside the "⋯" sheet (LessonLiveRail's
  // Today's-plan block, phone-sized).
  sheetPlan: { marginTop: 8, borderTopWidth: 1, borderTopColor: C.divider, paddingTop: 12 },
  sheetPlanEyebrow: { fontSize: 11, fontWeight: "800", letterSpacing: 0.9, textTransform: "uppercase", color: C.primary, marginBottom: 9 },
  sheetPlanRow: { borderRadius: 9, paddingHorizontal: 8, paddingVertical: 5, marginBottom: 3 },
  sheetPlanLabel: { fontSize: 12, fontWeight: "800", color: C.ink },
  sheetPlanCopy: { fontSize: 11, fontWeight: "600", color: C.muted, lineHeight: 15, marginTop: 1 },

  // Agent status line (spec §2 typed action states): small, calm, near the
  // stage counter. Text only — never a spinner.
  agentStatusText: { borderWidth: 1, borderColor: C.border, backgroundColor: "#fff", borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8, textAlign: "center", fontSize: 12.5, fontWeight: "800", color: C.muted, marginBottom: 10, ...shadow(2) },

  // Agent say bubble: tutor-prefixed COMPLETE utterance; long text scrolls
  // inside (~3 lines of 19px line-height visible).
  sayBubble: { borderWidth: 1.5, backgroundColor: "#fff", borderRadius: RADIUS.lg, borderTopLeftRadius: 4, padding: 12, marginBottom: 12, ...shadow(2) },
  sayPrefix: { fontSize: 13, fontWeight: "800", marginBottom: 4 },
  sayScroll: { maxHeight: 62 },
  sayText: { fontSize: 13.5, fontWeight: "700", color: C.ink, fontFamily: FONT.body, lineHeight: 19 },

  // Agent offer sheet (confirm-first, spec §2): bottom-sheet dialog, both
  // targets on the 56px floor.
  offerEmoji: { fontSize: 30, textAlign: "center", marginBottom: 6 },
  offerTitle: { fontFamily: FONT.headingMd, fontWeight: "800", fontSize: 20, color: C.ink, textAlign: "center", marginBottom: 6, lineHeight: 26 },
  offerBody: { fontSize: 14, color: C.ink2, fontFamily: FONT.body, fontWeight: "600", lineHeight: 20, textAlign: "center", marginBottom: 8 },
  offerAcceptBtn: { minHeight: 56, borderRadius: RADIUS.md, backgroundColor: C.primary, alignItems: "center", justifyContent: "center", marginTop: 8 },
  offerAcceptText: { color: "#fff", fontWeight: "800", fontSize: 15.5 },
  offerKeepBtn: { minHeight: 56, borderRadius: RADIUS.md, borderWidth: 1.5, borderColor: C.border, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", marginTop: 8 },
  offerKeepText: { color: C.ink2, fontWeight: "800", fontSize: 15.5 },
});
