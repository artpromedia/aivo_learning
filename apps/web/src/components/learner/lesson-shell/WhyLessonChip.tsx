"use client";

/**
 * "Why this lesson?" — learner-safe curriculum transparency chip
 * (GEN-ED Curriculum Alignment). Reads the REAL persisted run provenance
 * from the learning-svc session read (lesson_sessions.curriculum_source /
 * curriculum_provenance, written at generation time) and answers with ONE
 * sentence:
 *
 *   class plan — provenance names a unit AND the source is the teacher's /
 *                school's / district's plan
 *   standards  — jurisdictional standards resolved for the learner's grade
 *   fallback   — anything else (including no provenance): a warm, honest
 *                line that claims no school connection
 *
 * Learner-surface rules: no admin vocabulary, no emails, no file names —
 * a unit title that looks like a file or address falls back. Hidden
 * entirely for Pre-Symbolic functioning (the sentence forms assume
 * symbolic reading).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Compass } from "lucide-react";
import * as api from "@/lib/api";
import { getAdaptationExplanation, type AdaptationExplanation } from "@/lib/api/explanations";
import { cn } from "@/lib/cn";
import { FOCUS_RING } from "./identity";

const CLASS_PLAN_SOURCES: ReadonlySet<string> = new Set([
  "teacher_uploaded_plan",
  "school_curriculum",
  "district_curriculum",
]);

/** Served-lesson relation to the bound objective (server `lessonGoal.role`). */
export type ObjectiveRole = "target" | "bridge" | "unbound" | "open_topic" | null | undefined;

/**
 * FX07: a class claim needs BOTH a class-plan source and the server binding
 * the served lesson to that objective (target) or to a bridge toward it.
 * Provenance alone never claims class alignment.
 */
export function classAlignmentOf(source: string | null | undefined, role: ObjectiveRole): "target" | "bridge" | null {
  if (!source || !CLASS_PLAN_SOURCES.has(source)) return null;
  return role === "target" || role === "bridge" ? role : null;
}

/** The objective role a goal card actually claims: practice/probe serves claim none. */
export function goalObjectiveRole(goal: { kind?: string | null; role?: string | null } | null | undefined): ObjectiveRole {
  if (!goal || goal.kind === "practice" || goal.kind === "probe") return null;
  return goal.role === "target" || goal.role === "bridge" ? goal.role : null;
}

/** Unit titles must read as learning content — never a file name or address. */
function learnerSafeUnit(unit: unknown): string | null {
  if (typeof unit !== "string") return null;
  const s = unit.trim();
  if (!s || s.length > 80) return null;
  if (s.includes("@")) return null;
  if (/\.(pdf|docx?|xlsx?|pptx?|csv|txt|png|jpe?g)$/i.test(s)) return null;
  return s;
}

type Sentence =
  | { kind: "classTarget"; unit: string }
  | { kind: "classBridge"; unit: string }
  | { kind: "standards"; grade: string }
  | { kind: "fallback" };

export function pickWhyLessonSentence(session: {
  curriculumSource?: string | null;
  curriculumProvenance?: Record<string, unknown> | null;
}, objectiveRole?: ObjectiveRole): Sentence {
  const source = session.curriculumSource ?? null;
  const prov = session.curriculumProvenance ?? null;
  const unit = learnerSafeUnit(prov?.unit);
  const aligned = classAlignmentOf(source, objectiveRole);
  if (aligned && unit) {
    return { kind: aligned === "target" ? "classTarget" : "classBridge", unit };
  }
  const grade = typeof prov?.gradeLevel === "string" && prov.gradeLevel.trim() ? prov.gradeLevel.trim() : null;
  if (source === "jurisdictional_curriculum" && grade) {
    return { kind: "standards", grade };
  }
  return { kind: "fallback" };
}

/**
 * When the learner id is known, the chip also reads the session's persisted
 * adaptation decision (the AdaptationExplanation contract) and leads with its
 * learner-safe sentence — the decision-level "why", not just the curriculum
 * source. The provenance sentence stays as the second line / fallback, so the
 * chip never says less than it did before. Absence of a decision row renders
 * the provenance-only chip — an honest fallback, never a guess.
 */
export function WhyLessonChip({
  sessionId,
  learnerId,
  objectiveRole,
}: {
  sessionId: string;
  learnerId?: string;
  /** FX07: the served goal's objective role; absent = no class claim. */
  objectiveRole?: ObjectiveRole;
}) {
  const t = useTranslations("learner.whyLesson");
  const [open, setOpen] = React.useState(false);
  const [explanation, setExplanation] = React.useState<AdaptationExplanation | null>(null);
  const [session, setSession] = React.useState<{
    functioningLevel?: string | null;
    curriculumSource?: string | null;
    curriculumProvenance?: Record<string, unknown> | null;
  } | null>(null);
  const [loaded, setLoaded] = React.useState(false);
  const id = React.useId();

  React.useEffect(() => {
    let alive = true;
    setLoaded(false);
    setSession(null);
    setExplanation(null);
    void api.getLessonStageSession(sessionId).then((r) => {
      if (!alive) return;
      if (r.status === "success" && r.data) setSession(r.data);
      setLoaded(true);
    });
    if (learnerId) {
      void getAdaptationExplanation(learnerId, sessionId).then((r) => {
        if (!alive) return;
        if (r.status === "success" && r.data) setExplanation(r.data);
      });
    }
    return () => {
      alive = false;
    };
  }, [sessionId, learnerId]);

  // The popover is anchored at the chip; on a narrow phone a chip in the
  // right half would push it off-screen, so shift it back inside the viewport.
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const [shift, setShift] = React.useState(0);
  React.useLayoutEffect(() => {
    if (!open || !wrapRef.current) return;
    const r = wrapRef.current.getBoundingClientRect();
    const width = Math.min(288, window.innerWidth - 32);
    setShift(Math.min(0, window.innerWidth - 16 - (r.left + width)));
  }, [open]);

  // Wait for the real read; a chip that answered before knowing would guess.
  if (!loaded) return null;
  // Pre-Symbolic learners never see the chip.
  if (/pre[_-]?symbolic/i.test(session?.functioningLevel ?? "")) return null;

  const sentence = pickWhyLessonSentence(session ?? {}, objectiveRole);
  const text =
    sentence.kind === "classTarget"
      ? t("classTarget", { unit: sentence.unit })
      : sentence.kind === "classBridge"
        ? t("classBridge", { unit: sentence.unit })
        : sentence.kind === "standards"
        ? t("standards", { grade: sentence.grade })
        : t("fallback");

  return (
    <div ref={wrapRef} className="relative inline-block" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border-[1.5px] border-dashed border-teal-300 bg-teal-50 px-3.5 py-1 text-[12px] font-extrabold text-teal-700 hover:bg-teal-100 focus-visible:ring-teal-400",
          FOCUS_RING,
        )}
      >
        <Compass className="size-3.5" aria-hidden /> {t("chip")}
      </button>
      {open && (
        <div
          id={id}
          role="note"
          // Machine-readable decision id is exposed in development/test builds
          // only (public-claims rule); learner UI never shows raw identifiers.
          data-claim-decision-id={process.env.NODE_ENV !== "production" ? explanation?.decisionId : undefined}
          style={{ left: shift, width: "min(18rem, calc(100vw - 2rem))" }}
          className="absolute top-[calc(100%+6px)] z-20 rounded-[14px] bg-teal-950 px-3.5 py-3 text-[13px] font-semibold leading-relaxed text-teal-50 shadow-modal motion-safe:animate-pop-in"
        >
          {explanation ? (
            <>
              <p>{explanation.learnerSafeExplanation}</p>
              <p className="mt-2 text-[12px] font-medium text-teal-200/90">{text}</p>
            </>
          ) : (
            text
          )}
        </div>
      )}
    </div>
  );
}
