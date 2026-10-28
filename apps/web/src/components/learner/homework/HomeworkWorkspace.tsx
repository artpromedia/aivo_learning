"use client";

/**
 * W3 §5.10 to §5.17, restyled for design handoff D10 board 4a: the homework
 * ONE-PROBLEM workspace over the real tutor-svc session.
 *
 * Truth rules implemented here:
 *  - Real assignments come from OCR'd worksheets and carry NO answer key,
 *    so "Check my thinking" NEVER client-grades: the learner's draft answer
 *    goes into the REAL contextual chat (sendHomeworkMessage) as a
 *    structured message and the tutor's REAL reply is the feedback. No
 *    ok/retry verdict banner ever renders from a client-side guess, only
 *    a neutral "sent, let's look together" confirmation.
 *  - The help ladder renders the SHARED contract (`ladderForProblem`):
 *    rung kinds only, no invented hint text, scaffold rung only when the
 *    problem really carries scaffolding.
 *  - Item chips mirror the shared reducer and persist through the real
 *    progress API; a failed read starts chips fresh, a failed write is
 *    remembered so Save & exit can word its claim honestly.
 *  - Completion sends REAL counts from `summarizeItems` and the summary
 *    screen renders only real numbers (+ XP only from the real response).
 *
 * D10 adds the board's response bar and support floor. Both render only
 * what this surface can really do: dictation appears where the browser
 * really has recognition and the backend capture policy allows it, read-aloud
 * where it really has speech, and "get help now" is the one control that is
 * never gated in any state. The
 * two floor ids this surface has no capability behind (show_differently and
 * the AAC board) are absent rather than present-and-dead; the lesson shell
 * tray, which does own them, still offers every id.
 */
import * as React from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, Volume2 } from "lucide-react";
import {
  ladderForProblem,
  type HomeworkItemState,
  type TutorShellDefinition,
} from "@aivo/lesson-shell";
import { StateBanner, useReducedMotion } from "@aivo/learner-ui";
import { homeworkProblemNumber, type HomeworkChatMessage, type HomeworkProblem, type HomeworkSessionStart } from "@/lib/contracts/types";
import type { LearnerSupportProfile } from "@/components/home/contract";
import * as api from "@/lib/api";
import { cn } from "@/lib/cn";
import { useSpeech, useSpeechRecognition } from "@/lib/useSpeech";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import { EmergencyAssist } from "@/components/learner/focus/EmergencyAssist";
import { FOCUS_RING, PRIMARY_CTA_STYLE } from "@/components/learner/lesson-shell/identity";
import { useHomeworkItemProgress } from "./useHomeworkItemProgress";
import { HintLadderCard } from "./HintLadderCard";
import { HomeworkChatPanel } from "./HomeworkChatPanel";
import { HomeworkBreakOverlay } from "./HomeworkBreakOverlay";
import { HomeworkScratchpadOverlay } from "./HomeworkScratchpadOverlay";

function problemText(p: HomeworkProblem): string {
  // tutor-svc falls back to RAW OCR problems (plain strings) when adaptation
  // fails: a string row is a real problem, not an empty one.
  if (typeof p === "string") return p;
  return p.adapted || p.problem_text || p.original || p.text || "";
}
function problemChoices(p: HomeworkProblem): string[] {
  if (typeof p === "string") return [];
  const choices = p.choices?.length ? p.choices : p.extracted_choices;
  return Array.isArray(choices) ? choices.filter((c) => typeof c === "string" && c.trim()) : [];
}

/** Chip ink pairs, design §5.10 tags, darkened where the spec pair missed AA. */
const STATE_CHIP: Record<HomeworkItemState, { fg: string; bg: string; border: string }> = {
  not_seen: { fg: "var(--learner-warm-ink-soft)", bg: "#FFFFFF", border: "var(--learner-warm-control-border)" },
  seen: { fg: "#0E7490", bg: "#ECFEFF", border: "#A5F3FC" },
  tried: { fg: "#0E7490", bg: "#ECFEFF", border: "#A5F3FC" },
  got_help: { fg: "#0E7490", bg: "#ECFEFF", border: "#A5F3FC" },
  done: { fg: "#047857", bg: "#ECFDF5", border: "#A7F3D0" },
  saved_for_later: { fg: "#8A5A00", bg: "#FFF7E6", border: "#F4D9A6" },
};

const SUMMARY_TAG: Record<HomeworkItemState, { fg: string; bg: string; border: string }> = {
  done: { fg: "#047857", bg: "#ECFDF5", border: "#A7F3D0" },
  got_help: { fg: "#5B21B6", bg: "#F5F3FF", border: "#DDD6FE" },
  tried: { fg: "#0E7490", bg: "#ECFEFF", border: "#A5F3FC" },
  seen: { fg: "var(--learner-warm-ink-soft)", bg: "#F5F2EE", border: "var(--learner-warm-control-border)" },
  not_seen: { fg: "var(--learner-warm-ink-soft)", bg: "#F5F2EE", border: "var(--learner-warm-control-border)" },
  saved_for_later: { fg: "#8A5A00", bg: "#FFF7E6", border: "#F4D9A6" },
};

export interface HomeworkWorkspaceProps {
  learnerId: string;
  assignmentId: string;
  session: HomeworkSessionStart;
  captureEnabled: boolean;
  /** The session's REAL adapted problems (non-empty text only). */
  problems: HomeworkProblem[];
  profile: LearnerSupportProfile;
  /** Subject tutor resolved from the session's tutorSku, null when unknown. */
  tutor: TutorShellDefinition | null;
}

export function HomeworkWorkspace({
  learnerId,
  assignmentId,
  session,
  captureEnabled,
  problems,
  profile,
  tutor,
}: HomeworkWorkspaceProps) {
  const t = useTranslations("homeworkHelper.workspace");
  const tl = useTranslations("homeworkHelper.chatPanel");
  const tx = useTranslations("homeworkHelper.exitScreen");
  const tsum = useTranslations("homeworkHelper.summaryScreen");
  const tp = useTranslations("homeworkHelper.presym");
  const ts = useTranslations("homeworkHelper.session");
  // Board 4a chrome (response bar, support floor, trust note) shares the D10
  // work vocabulary, so the same words are used on the feed and in here.
  const tw = useTranslations("learner.work");
  const locale = useLocale();
  const { speak, supported: speechSupported } = useSpeech();
  const reducedMotion = useReducedMotion();

  const presym = profile === "pre_symbolic";
  const nonverbal = profile === "non_verbal";
  const total = problems.length;
  const tutorName = tutor?.name ?? null;

  const store = useHomeworkItemProgress(learnerId, assignmentId, total);

  const [index, setIndex] = React.useState(0);
  const [ready, setReady] = React.useState(false);
  const [subview, setSubview] = React.useState<null | "break" | "exit">(null);
  const [scratchOpen, setScratchOpen] = React.useState(false);

  // Answer DRAFTS: a selection or typed text is never graded, only reviewed.
  const [picks, setPicks] = React.useState<Record<number, number>>({});
  const [typed, setTyped] = React.useState<Record<number, string>>({});
  const [needAnswerNudge, setNeedAnswerNudge] = React.useState(false);

  // Help ladder (shared machine; per-item max step persists via the store).
  const [hintOpen, setHintOpen] = React.useState(false);
  const [hintStep, setHintStep] = React.useState(1);

  // Real contextual chat.
  const [chatOpen, setChatOpen] = React.useState(false);
  const [messages, setMessages] = React.useState<HomeworkChatMessage[]>([]);
  const [composer, setComposer] = React.useState("");
  const [thinking, setThinking] = React.useState(false);
  const [chatError, setChatError] = React.useState(false);
  const [checkSentFor, setCheckSentFor] = React.useState<number | null>(null);

  // Completion.
  const [finishing, setFinishing] = React.useState(false);
  const [finishError, setFinishError] = React.useState(false);
  const [finished, setFinished] = React.useState<{
    xpEarned?: number;
    states: HomeworkItemState[];
    counts: { done: number; tried: number; gotHelp: number; savedForLater: number };
  } | null>(null);

  // §5.16 resume: land on the item the progress rows say was in flight, then
  // fire a real "opened" for every item the learner actually lands on.
  React.useEffect(() => {
    if (store.hydrated && !ready) {
      setIndex(store.resumeIndex());
      setReady(true);
    }
  }, [store, ready]);
  const lastOpenedRef = React.useRef<number | null>(null);
  React.useEffect(() => {
    if (!ready || total === 0) return;
    if (lastOpenedRef.current === index) return;
    lastOpenedRef.current = index;
    store.send(index, "opened");
  }, [ready, index, total, store]);

  const problem = problems[index];
  const text = problem ? problemText(problem) : "";
  const rawChoices = problem ? problemChoices(problem) : [];
  // §10: Non-Verbal renders only the first two choices.
  const choices = nonverbal ? rawChoices.slice(0, 2) : rawChoices;
  const presymPictureMode = presym && rawChoices.length > 0 && rawChoices.length <= 2;
  const ladder = React.useMemo(
    () => ladderForProblem(!!problem?.scaffolding?.trim()),
    [problem],
  );
  const questionNumber = index + 1;

  const goTo = (next: number) => {
    if (next < 0 || next >= total || next === index) return;
    setIndex(next);
    setHintOpen(false);
    setNeedAnswerNudge(false);
  };

  const draftAnswer = (): string | null => {
    const pick = picks[index];
    if (typeof pick === "number" && choices[pick] != null) return choices[pick];
    const typedText = (typed[index] ?? "").trim();
    return typedText || null;
  };

  const sendChatTurn = async (visibleText: string, opts: { isCheck: boolean }) => {
    if (thinking) return;
    const requestIndex = index;
    const requestQuestionNumber = questionNumber;
    setChatError(false);
    setThinking(true);
    setMessages((m) => [...m, { role: "user", content: visibleText }]);
    const res = await api.sendHomeworkMessage(session.sessionId, visibleText, locale, {
      currentProblemNumber: homeworkProblemNumber(problem, questionNumber),
    });
    setThinking(false);
    if (res.status === "success" && res.data?.response) {
      const gated = res.data.integrityGated === true;
      const policyOutcome = res.data.policyOutcome;
      setMessages((m) => [...m, {
        role: "assistant",
        content: res.data!.response,
        problemNumber: requestQuestionNumber,
        ...(gated ? { integrityGated: true } : {}),
        ...(policyOutcome ? { policyOutcome } : {}),
        ...(res.data!.answerWithheld ? { answerWithheld: true as const } : {}),
        ...(res.data!.rung ? { rung: res.data!.rung } : {}),
      }]);
      if (opts.isCheck) setCheckSentFor(requestIndex);
      else store.send(requestIndex, "help_opened", store.hintStepOf(requestIndex) || undefined);
    } else {
      // Honest failure: put the message back in the composer, nothing is lost
      // and nothing pretends to have been answered.
      setMessages((m) => m.slice(0, -1));
      setComposer(visibleText);
      setChatError(true);
      if (opts.isCheck) setCheckSentFor(null);
    }
  };

  /**
   * "Check my thinking" is NEVER a client-side verdict. The draft answer goes
   * into the real chat as a structured message; the tutor's real reply is
   * the feedback.
   */
  const checkMyThinking = () => {
    const answer = draftAnswer();
    if (!answer) {
      setNeedAnswerNudge(true);
      return;
    }
    setNeedAnswerNudge(false);
    store.send(index, "checked");
    setChatOpen(true);
    void sendChatTurn(tl("checkMessage", { n: questionNumber, answer }), { isCheck: true });
  };

  /**
   * A rung the learner really saw. The kind comes from the SHARED ladder
   * contract, so the event names the same closed four the card renders and
   * can never carry hint prose.
   */
  const reportRung = (step: number) => {
    const spec = ladder[Math.max(0, Math.min(step, ladder.length) - 1)];
    if (!spec) return;
    trackLearnerEvent("hint_rung_shown", { kind: spec.kind, rung: step, total: ladder.length });
  };

  const openLadder = () => {
    const step = Math.max(1, Math.min(store.hintStepOf(index) || 1, ladder.length));
    setHintStep(step);
    setHintOpen(true);
    store.send(index, "help_opened", step);
    reportRung(step);
  };
  const ladderNext = () => {
    const step = Math.min(hintStep + 1, ladder.length);
    setHintStep(step);
    store.send(index, "help_opened", step);
    reportRung(step);
  };

  const finish = async () => {
    if (finishing) return;
    setFinishError(false);
    setFinishing(true);
    const summary = store.summary();
    const res = await api.completeHomeworkSession(session.sessionId, {
      problemsAttempted: summary.tried,
      problemsCompleted: summary.done,
    });
    setFinishing(false);
    if (res.status === "success") {
      // Counts the learner can see on their own summary screen. Never a
      // score: this session was never graded.
      trackLearnerEvent("homework_practice_completed", {
        count: summary.done,
        total: summary.total,
      });
      setFinished({
        xpEarned: res.data?.xpEarned,
        states: problems.map((_, i) => store.stateOf(i)),
        counts: {
          done: summary.done,
          tried: summary.tried,
          gotHelp: summary.gotHelp,
          savedForLater: summary.savedForLater,
        },
      });
    } else {
      setFinishError(true);
    }
  };

  const readAloud = speechSupported ? () => speak(text) : null;

  // Board 4a response bar: dictation into the SAME typed draft. It renders
  // only where recognition exists and this problem's capture policy allows
  // it under the organization flag and speech-capture consent.
  const dictate = useSpeechRecognition((transcript) => {
    setTyped((v) => {
      const current = (v[index] ?? "").trim();
      return { ...v, [index]: current ? `${current} ${transcript}` : transcript };
    });
    setNeedAnswerNudge(false);
  }, {
    captureEnabled,
    captureContext: {
      kind: "homework",
      homeworkSessionId: session.sessionId,
      problemIndex: index,
    },
  });

  /* ----------------------------- §5.17 summary ---------------------------- */
  if (finished) {
    return (
      <div className="mx-auto max-w-[640px]" data-testid="homework-summary">
        <h2 className="font-heading text-[24px] font-semibold text-ink">{tsum("title")}</h2>
        <p className="mt-0.5 text-[13px] font-bold text-muted">{tsum("sub")}</p>

        <ul aria-label={tsum("rowsLabel")} className="mt-4 flex flex-col gap-2">
          {finished.states.map((state, i) => {
            const tag = SUMMARY_TAG[state];
            return (
              <li
                key={i}
                className="flex items-center gap-3 rounded-[14px] bg-white px-3.5 py-2.5"
                style={{ border: "1px solid var(--learner-warm-card-border)" }}
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-[8px] text-[12.5px] font-extrabold text-ink" style={{ background: "#F1EBE2" }}>
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px] font-bold text-ink">
                  {problemText(problems[i])}
                </span>
                <span
                  className="shrink-0 rounded-pill px-2.5 py-1 text-[11px] font-extrabold"
                  style={{ color: tag.fg, background: tag.bg, border: `1px solid ${tag.border}` }}
                >
                  {tsum(`tag.${state}`)}
                </span>
              </li>
            );
          })}
        </ul>

        <div className="mt-4 flex flex-wrap gap-2" data-testid="homework-summary-counts">
          {(
            [
              ["countDone", finished.counts.done],
              ["countTried", finished.counts.tried],
              ["countHelp", finished.counts.gotHelp],
              ["countLater", finished.counts.savedForLater],
            ] as const
          ).map(([key, count]) => (
            <span
              key={key}
              className="rounded-pill bg-white px-3 py-1.5 text-[12.5px] font-extrabold"
              style={{ border: "1px solid var(--learner-warm-control-border)", color: "#5E5750" }}
            >
              {tsum(key, { count })}
            </span>
          ))}
          {typeof finished.xpEarned === "number" && finished.xpEarned > 0 && (
            <span className="rounded-pill px-3 py-1.5 text-[12.5px] font-extrabold" style={{ background: "#ECFDF5", border: "1px solid #A7F3D0", color: "#047857" }}>
              {tsum("xp", { xp: finished.xpEarned })}
            </span>
          )}
        </div>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Link
            href="/learner/homework"
            className={cn("inline-flex min-h-12 items-center justify-center rounded-pill px-6 font-heading text-[15px] font-semibold text-white", FOCUS_RING)}
            style={PRIMARY_CTA_STYLE}
          >
            {tsum("more")}
          </Link>
          <Link
            href="/learner"
            className={cn("inline-flex min-h-12 items-center justify-center rounded-pill bg-white px-6 text-[13.5px] font-extrabold", FOCUS_RING)}
            style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "#5E5750" }}
          >
            {tsum("home")}
          </Link>
        </div>
      </div>
    );
  }

  /* ---------------------------- §5.15 save & exit -------------------------- */
  if (subview === "exit") {
    const summary = store.summary();
    const saved = store.persisted !== false;
    return (
      <div className="mx-auto max-w-[430px] rounded-[20px] bg-white px-6 py-7 text-center shadow-card" style={{ border: "1px solid var(--learner-warm-card-border)" }} data-testid="homework-exit">
        <div aria-hidden className="text-[40px]">💾</div>
        <h2 className="mt-1 font-heading text-[22px] font-semibold" style={{ color: saved ? "#047857" : "#8A5A00" }}>
          {saved ? tx("savedTitle") : tx("unsavedTitle")}
        </h2>
        <p className="mx-auto mt-2 inline-block rounded-[14px] px-3.5 py-2 text-[13px] font-bold" style={{ background: "var(--learner-warm-soft-bg)", border: "1px solid var(--learner-warm-soft-border)", color: "#5E5750" }}>
          {tx("statePill", { n: questionNumber, done: summary.done, later: summary.savedForLater })}
        </p>
        <p className="mt-2 text-[13.5px] font-semibold leading-relaxed text-muted">
          {saved ? tx("savedBody") : tx("unsavedBody")}
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Link
            href="/learner/homework"
            className={cn("inline-flex min-h-12 items-center justify-center rounded-pill px-6 font-heading text-[15px] font-semibold text-white", FOCUS_RING)}
            style={PRIMARY_CTA_STYLE}
          >
            {tx("backToHomework")}
          </Link>
          <button
            type="button"
            onClick={() => setSubview(null)}
            className={cn("inline-flex min-h-12 items-center justify-center rounded-pill bg-white px-6 text-[13.5px] font-extrabold", FOCUS_RING)}
            style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "#5E5750" }}
          >
            {tx("keepWorking")}
          </button>
        </div>
      </div>
    );
  }

  /* ------------------------------- workspace ------------------------------ */
  const currentState = store.stateOf(index);

  return (
    <div data-testid="homework-workspace">
      {subview === "break" && (
        <HomeworkBreakOverlay onResume={() => setSubview(null)} onStop={() => setSubview("exit")} />
      )}
      {scratchOpen && (
        <HomeworkScratchpadOverlay
          assignmentId={assignmentId}
          reducedMotion={reducedMotion}
          onClose={() => setScratchOpen(false)}
        />
      )}

      {store.hadPriorWork && (
        <StateBanner variant="resumed" icon="👋" className="mb-4">
          {t("resumeBanner")}
        </StateBanner>
      )}

      <div className="lg:flex lg:items-start lg:gap-6">
        {/* §5.10-A worksheet panel: real per-item states, text labels always. */}
        <nav
          aria-label={t("worksheetLabel")}
          className="mb-4 lg:mb-0 lg:w-[210px] lg:shrink-0"
        >
          <div className="mb-1.5 hidden text-[10.5px] font-extrabold uppercase tracking-[0.07em] lg:block" style={{ color: "var(--learner-warm-ink-soft)" }}>
            {t("worksheetTitle")}
          </div>
          <ul className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
            {problems.map((_, i) => {
              const state = store.stateOf(i);
              const chip = STATE_CHIP[state];
              const current = i === index;
              return (
                <li key={i} className="shrink-0 lg:shrink">
                  <button
                    type="button"
                    onClick={() => goTo(i)}
                    aria-label={t("goToItem", { n: i + 1 })}
                    aria-current={current ? "true" : undefined}
                    data-testid={`homework-item-chip-${i}`}
                    className={cn(
                      "flex min-h-11 w-full items-center gap-2 rounded-[11px] px-3 py-2 text-[12px] font-extrabold",
                      FOCUS_RING,
                    )}
                    style={
                      current
                        ? { border: "1.5px solid var(--brand-600)", background: "var(--brand-100)", color: "var(--brand-800)" }
                        : { border: "1px solid var(--learner-warm-card-border)", background: "var(--card)", color: "var(--learner-warm-ink)" }
                    }
                  >
                    <span>{t("itemLabel", { n: i + 1 })}</span>
                    <span className="ml-auto whitespace-nowrap rounded-pill px-2 py-0.5 text-[10.5px] font-extrabold" style={{ color: current ? "var(--brand-800)" : chip.fg, background: current ? "transparent" : chip.bg }}>
                      {current ? t("state.now") : t(`state.${state}`)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* §5.10-B main column */}
        <div className="min-w-0 max-w-[640px] flex-1">
          {presym && (
            <p
              role="note"
              className="mb-3 rounded-[16px] px-4 py-3 text-[12.5px] font-bold leading-relaxed"
              style={{ background: "var(--brand-50)", border: "1.5px solid #DDD6FE", color: "var(--brand-800)" }}
            >
              {presymPictureMode ? tp("caregiverNote") : tp("caregiverNoteOpen")}
            </p>
          )}

          {/* Question card */}
          <div className="relative overflow-hidden rounded-[20px] bg-white px-5 py-[18px] shadow-[0_8px_22px_rgba(60,40,110,0.06)]" style={{ border: "1px solid var(--learner-warm-card-border)" }}>
            <span aria-hidden className="absolute inset-x-0 top-0 h-[5px] opacity-85" style={{ background: "var(--brand-600)" }} />
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11.5px] font-extrabold uppercase tracking-[0.05em]" style={{ color: "var(--brand-700)" }}>
                    {t("questionCount", { n: questionNumber, m: total })}
                  </span>
                  <span className="rounded-pill px-2 py-0.5 text-[11px] font-extrabold" style={{ background: "#FFF7E6", color: "#8A5A00" }}>
                    {t("fromWorksheet")}
                  </span>
                  {currentState !== "not_seen" && (
                    <span className="rounded-pill px-2 py-0.5 text-[10.5px] font-extrabold" style={{ color: STATE_CHIP[currentState].fg, background: STATE_CHIP[currentState].bg, border: `1px solid ${STATE_CHIP[currentState].border}` }}>
                      {t(`state.${currentState}`)}
                    </span>
                  )}
                </div>
                {/* The learner's REAL problem text; reading prefs honored. */}
                <p
                  className="mt-2 font-heading font-semibold text-ink"
                  data-testid="homework-problem-text"
                  style={{
                    fontFamily: "var(--learner-font-family, inherit)",
                    fontSize: `calc(${presym ? 24 : 20}px * var(--learner-font-scale, 1))`,
                    lineHeight: "var(--learner-line-height, 1.35)",
                    letterSpacing: "var(--learner-letter-spacing, normal)",
                  }}
                >
                  {text}
                </p>
                {problem?.parent_guide && presym && (
                  <p className="mt-2 text-[12.5px] font-semibold leading-relaxed" style={{ color: "var(--learner-warm-ink-soft)" }}>
                    {problem.parent_guide}
                  </p>
                )}
                <p className="mt-2 text-[12.5px] font-semibold" style={{ color: "var(--learner-warm-ink-soft)" }}>
                  {t("adaptedNote")}
                </p>
              </div>
              {readAloud && !presym && (
                <button
                  type="button"
                  onClick={readAloud}
                  aria-label={t("readAloud")}
                  className={cn("grid size-11 shrink-0 place-items-center rounded-full bg-white", FOCUS_RING)}
                  style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "#5E5750" }}
                >
                  <Volume2 className="size-4" aria-hidden />
                </button>
              )}
            </div>
          </div>

          {/* Answers: a selection is a DRAFT, never graded here. */}
          {presymPictureMode ? (
            <div role="group" aria-label={tp("answerLabel")} className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {rawChoices.map((choice, ci) => {
                const selected = picks[index] === ci;
                return (
                  <button
                    key={ci}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setPicks((p) => ({ ...p, [index]: ci }));
                      speak(choice);
                      store.send(index, "checked");
                    }}
                    className={cn("min-h-[160px] rounded-[24px] bg-white px-4 font-heading text-[24px] font-semibold text-ink", FOCUS_RING)}
                    style={{ border: `4px solid ${selected ? "var(--brand-600)" : "var(--learner-warm-control-border)"}` }}
                  >
                    {choice}
                  </button>
                );
              })}
            </div>
          ) : (
            !presym &&
            choices.length > 0 && (
              <div role="group" aria-label={t("answerLabel")} className="mt-4 flex flex-col gap-2.5" data-testid="homework-choices">
                {choices.map((choice, ci) => {
                  const selected = picks[index] === ci;
                  return (
                    <button
                      key={ci}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        setPicks((p) => ({ ...p, [index]: ci }));
                        setNeedAnswerNudge(false);
                      }}
                      className={cn("min-h-[54px] rounded-[16px] px-4 py-3 text-left text-[14.5px] font-extrabold", FOCUS_RING)}
                      style={
                        selected
                          ? { border: "2px solid var(--brand-600)", background: "var(--brand-100)", color: "var(--brand-800)" }
                          : { border: "1.5px solid var(--learner-warm-control-border)", background: "var(--card)", color: "var(--learner-warm-ink)" }
                      }
                    >
                      {choice}
                    </button>
                  );
                })}
              </div>
            )
          )}

          {/* Typed answer draft when the problem has no choices. */}
          {!presym && choices.length === 0 && (
            <div className="mt-4">
              <label htmlFor="homework-typed-answer" className="text-[12.5px] font-extrabold" style={{ color: "#5E5750" }}>
                {t("typedAnswerLabel")}
              </label>
              <input
                id="homework-typed-answer"
                value={typed[index] ?? ""}
                onChange={(e) => {
                  setTyped((v) => ({ ...v, [index]: e.target.value }));
                  setNeedAnswerNudge(false);
                }}
                placeholder={t("typedAnswerPlaceholder")}
                className="mt-1 w-full rounded-[14px] border bg-white px-4 py-3 text-[14.5px] font-semibold text-ink outline-none placeholder:text-muted-faint focus-visible:border-primary"
                style={{ borderColor: "var(--learner-warm-control-border)" }}
              />
            </div>
          )}

          {/* §4a response bar: the ways this learner can answer and re-hear
              the question, each rendered only where it really works. */}
          {!presym && (
            <div
              role="group"
              aria-label={tw("response.label")}
              className="mt-3.5 flex flex-wrap items-center gap-2"
              data-testid="homework-response-bar"
            >
              {dictate.supported && dictate.eligible && (
                <button
                  type="button"
                  onClick={() => (dictate.listening ? dictate.stop() : dictate.start())}
                  aria-pressed={dictate.listening}
                  className={cn("inline-flex min-h-12 items-center gap-2 rounded-pill bg-white px-4 text-[13px] font-extrabold", FOCUS_RING)}
                  style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "#5B4B8A" }}
                  data-testid="homework-say-it"
                >
                  <span aria-hidden>🎤</span>
                  {dictate.listening ? tw("response.listening") : tw("response.sayIt")}
                </button>
              )}
              <button
                type="button"
                onClick={() => setScratchOpen(true)}
                className={cn("inline-flex min-h-12 items-center gap-2 rounded-pill bg-white px-4 text-[13px] font-extrabold", FOCUS_RING)}
                style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "#5B4B8A" }}
                data-testid="homework-scratchpad"
              >
                <span aria-hidden>✏️</span>
                {t("scratchpad")}
              </button>
              {readAloud && (
                <button
                  type="button"
                  onClick={readAloud}
                  className={cn("inline-flex min-h-12 items-center gap-2 rounded-pill bg-white px-4 text-[13px] font-extrabold", FOCUS_RING)}
                  style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "#5B4B8A" }}
                  data-testid="homework-read-to-me"
                >
                  <span aria-hidden>🔊</span>
                  {tw("response.readToMe")}
                </button>
              )}
              {readAloud && (
                <button
                  type="button"
                  onClick={readAloud}
                  className={cn("inline-flex min-h-12 items-center gap-2 rounded-pill bg-white px-4 text-[13px] font-extrabold", FOCUS_RING)}
                  style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "#5B4B8A" }}
                  data-testid="homework-repeat"
                >
                  <span aria-hidden>🔁</span>
                  {tw("response.repeat")}
                </button>
              )}
              {dictate.permissionDenied && (
                <p aria-live="polite" className="w-full text-[12.5px] font-bold" style={{ color: "#8A5A00" }} data-testid="homework-mic-denied">
                  {tw("response.micDenied")}
                </p>
              )}
            </div>
          )}

          {presym && speechSupported && (
            <button
              type="button"
              onClick={() => speak(text)}
              className={cn("mt-3.5 w-full rounded-[20px] bg-white px-4 py-4 font-heading text-[19px] font-semibold", FOCUS_RING)}
              style={{ border: "2px solid var(--learner-warm-control-border)", color: "#5E5750", minHeight: 64 }}
            >
              {tp("hearAgain")}
            </button>
          )}

          {/* Honest check status: a nudge or a neutral confirmation, NEVER a verdict. */}
          <div aria-live="polite" className="mt-3">
            {needAnswerNudge && (
              <p className="text-[13px] font-bold" style={{ color: "#8A5A00" }} data-testid="homework-check-nudge">
                {t("checkNeedAnswer")}
              </p>
            )}
            {checkSentFor === index && (
              <p className="rounded-[14px] px-3.5 py-2.5 text-[13px] font-bold" style={{ background: "#F5F3FF", border: "1px solid #DDD6FE", color: "#5B21B6" }} data-testid="homework-check-sent">
                {tutorName ? t("checkSent", { name: tutorName }) : t("checkSentGeneric")}
              </p>
            )}
          </div>

          {/* §5.11 help ladder: shared contract, kinds rendered truthfully. */}
          {hintOpen && !presym && problem && (
            <div className="mt-3.5">
              <HintLadderCard
                steps={ladder}
                step={hintStep}
                problemText={text}
                scaffolding={problem.scaffolding}
                onReadAloud={readAloud}
                onNext={ladderNext}
                onReview={() => {
                  setChatOpen(true);
                  setHintOpen(false);
                }}
                onTryNow={() => setHintOpen(false)}
              />
            </div>
          )}

          {/* Per-item navigation + learner decisions. */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => goTo(index - 1)}
              disabled={index === 0}
              className={cn("inline-flex min-h-11 items-center gap-1 rounded-pill bg-white px-4 text-[12.5px] font-extrabold disabled:opacity-40", FOCUS_RING)}
              style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "#5E5750" }}
            >
              <ChevronLeft className="size-4" aria-hidden /> {t("prev")}
            </button>
            <button
              type="button"
              onClick={() => goTo(index + 1)}
              disabled={index >= total - 1}
              className={cn("inline-flex min-h-11 items-center gap-1 rounded-pill bg-white px-4 text-[12.5px] font-extrabold disabled:opacity-40", FOCUS_RING)}
              style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "#5E5750" }}
            >
              {t("next")} <ChevronRight className="size-4" aria-hidden />
            </button>
            {!presym && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    store.send(index, "saved_for_later");
                    if (index < total - 1) goTo(index + 1);
                  }}
                  className={cn("inline-flex min-h-11 items-center rounded-pill px-4 text-[12.5px] font-extrabold", FOCUS_RING)}
                  style={{ border: "1.5px solid #F4D9A6", background: "#FFF7E6", color: "#8A5A00" }}
                  data-testid="homework-save-later"
                >
                  {t("saveForLater")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    store.send(index, "marked_done");
                    if (index < total - 1) goTo(index + 1);
                  }}
                  className={cn("inline-flex min-h-11 items-center rounded-pill px-4 text-[12.5px] font-extrabold", FOCUS_RING)}
                  style={{ border: "1.5px solid #A7F3D0", background: "#ECFDF5", color: "#047857" }}
                  data-testid="homework-mark-done"
                >
                  {t("markDone")}
                </button>
              </>
            )}
          </div>

          {finishError && (
            <p aria-live="polite" className="mt-3 text-[13px] font-bold text-error">
              {ts("finishError")}
            </p>
          )}

          {/* §5.10-C sticky action bar */}
          <div
            className="sticky bottom-0 z-30 mt-5 flex flex-wrap items-center gap-2 rounded-t-[14px] border-t px-2 py-2.5"
            style={{ background: "color-mix(in srgb, var(--learner-warm-page) 94%, transparent)", backdropFilter: "blur(6px)", borderColor: "var(--learner-warm-divider)" }}
          >
            {!presym && (
              <>
                <button
                  type="button"
                  onClick={checkMyThinking}
                  disabled={thinking}
                  className={cn("inline-flex min-h-12 items-center rounded-pill px-5 font-heading text-[15px] font-semibold text-white disabled:opacity-60", FOCUS_RING)}
                  style={PRIMARY_CTA_STYLE}
                  data-testid="homework-check"
                >
                  {t("check")}
                </button>
                <button
                  type="button"
                  onClick={openLadder}
                  className={cn("inline-flex min-h-12 items-center rounded-pill px-4 text-[13px] font-extrabold", FOCUS_RING)}
                  style={{ border: "1.5px solid #FDE68A", background: "#FFFBEB", color: "#8A5A00" }}
                  data-testid="homework-help"
                >
                  {t("help")}
                </button>
                <button
                  type="button"
                  onClick={() => setChatOpen(true)}
                  className={cn("inline-flex min-h-12 items-center rounded-pill px-4 text-[13px] font-extrabold", FOCUS_RING)}
                  style={{ border: "1.5px solid var(--brand-200)", background: "var(--brand-50)", color: "var(--brand-800)" }}
                  data-testid="homework-ask"
                >
                  {tutorName ? t("ask", { name: tutorName }) : t("askGeneric")}
                </button>
              </>
            )}
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {/* The support floor's emergency rung: never gated, in every
                  profile, including the ones with no action bar at all. */}
              <EmergencyAssist learnerId={learnerId} placement="inline" />
              <button
                type="button"
                onClick={() => setSubview("break")}
                className={cn("inline-flex min-h-12 items-center rounded-pill px-4 text-[13px] font-extrabold", FOCUS_RING)}
                style={{ border: "1.5px solid #BFE3E8", background: "#EBF7F8", color: "#0E7490" }}
              >
                {t("breakBtn")}
              </button>
              <button
                type="button"
                onClick={() => setSubview("exit")}
                className={cn("inline-flex min-h-12 items-center rounded-pill bg-white px-4 text-[13px] font-extrabold", FOCUS_RING)}
                style={{ border: "1.5px solid var(--learner-warm-control-border)", color: "#5E5750" }}
                data-testid="homework-exit-btn"
              >
                <span className="sm:hidden">{t("exitShort")}</span>
                <span className="hidden sm:inline">{t("exit")}</span>
              </button>
              <button
                type="button"
                onClick={() => void finish()}
                disabled={finishing}
                className={cn("inline-flex min-h-12 items-center rounded-pill px-5 font-heading text-[15px] font-semibold text-white disabled:opacity-60", FOCUS_RING)}
                style={PRIMARY_CTA_STYLE}
                data-testid="homework-all-done"
              >
                {finishing ? ts("finishing") : t("allDone")}
              </button>
            </div>
          </div>

          {/* Board 4a trust note. Real text, never aria-hidden: it is the one
              line that says AIVO is the practice, not the turn-in. */}
          <p
            className="mt-4 rounded-[14px] px-4 py-3 text-center text-[12.5px] font-bold"
            style={{
              background: "var(--learner-warm-journey-bg)",
              border: "1px solid var(--learner-warm-journey-border)",
              color: "var(--learner-warm-ink-soft)",
            }}
            data-testid="homework-trust-note"
          >
            {tw("trustNote")}
          </p>
        </div>

        {/* §5.12 contextual chat: side panel wide, slide-over narrow. */}
        {chatOpen && !presym && (
          <div className="fixed inset-y-0 right-0 z-40 w-[min(380px,94vw)] shadow-[-12px_0_40px_rgba(26,26,46,0.18)] lg:static lg:z-auto lg:h-auto lg:min-h-[420px] lg:w-[280px] lg:shrink-0 lg:self-stretch lg:rounded-[16px] lg:border lg:border-subtle lg:shadow-none">
            <HomeworkChatPanel
              tutorName={tutorName}
              tutorSlug={tutor?.slug ?? null}
              tutorTint={tutor?.tint ?? "#F0FDFA"}
              questionNumber={questionNumber}
              helpStep={store.hintStepOf(index)}
              messages={messages}
              thinking={thinking}
              chatError={chatError}
              composer={composer}
              onComposerChange={setComposer}
              onSend={() => {
                const value = composer.trim();
                if (!value) return;
                setComposer("");
                void sendChatTurn(value, { isCheck: false });
              }}
              onClose={() => setChatOpen(false)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
