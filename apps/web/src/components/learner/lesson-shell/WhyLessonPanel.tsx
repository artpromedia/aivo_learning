"use client";

/**
 * "Why this lesson?" panel — Slice 1 of the syllabus-sync design handoff
 * (S1, whyLessonPanel flag). Renders the SERVER-ASSEMBLED WhyLessonDescriptor
 * verbatim: goal card, "the learning goal stayed the same" seam (a literal
 * contract — the server emits no descriptor when it could not preserve the
 * goal), adaptation path rows, optional assignment / holiday context, an
 * honest degraded card, and the SourceProvenance(learner) footer.
 *
 * Nothing here is inferred client-side. When the flag is off or the session
 * carries no descriptor, the caller renders the legacy WhyLessonChip
 * verbatim instead — the learner never sees less than before.
 *
 * Hidden entirely for Pre-Symbolic functioning (the sentences assume
 * symbolic reading); the stage stays calm — nothing replaces it.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import {
  Compass,
  MessageCircle,
  ListOrdered,
  Eye,
  Layers,
  CheckSquare,
  Timer,
  HeartHandshake,
  X,
} from "lucide-react";
import type { WhyLessonDescriptor } from "@aivo/aivo-intelligence-contracts";
import * as api from "@/lib/api";
import { getAdaptationExplanation, type AdaptationExplanation } from "@/lib/api/explanations";
import { sendLessonShellEventDurable } from "@/lib/api/lesson-shell";
import { cn } from "@/lib/cn";
import { SourceProvenance } from "@/components/curriculum-truth/SourceProvenance";
import { degradationReasonKey, freshnessBucket } from "@/components/curriculum-truth/states";
import { FOCUS_RING } from "./identity";
import { WhyLessonChip, type ObjectiveRole } from "./WhyLessonChip";
import { TeachingPlanChip } from "./TeachingPlanChip";
import type { RepresentationState } from "@/lib/lesson-shell/representations";

const ADAPTATION_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  language: MessageCircle,
  chunking: ListOrdered,
  modality: Eye,
  scaffold: Layers,
  response: CheckSquare,
  pacing: Timer,
  support: HeartHandshake,
};

function eventId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

const PROVIDER_NAMES: Record<string, string> = {
  google_classroom: "Google Classroom",
  canvas_lms: "Canvas",
  schoology: "Schoology",
};

interface SessionRead {
  functioningLevel?: string | null;
  curriculumSource?: string | null;
  curriculumProvenance?: Record<string, unknown> | null;
  whyLesson?: WhyLessonDescriptor | null;
}

/**
 * Panel body — pure render of a descriptor (exported for tests).
 */
export function WhyLessonPanelBody({
  descriptor,
  explanation,
  gradeBand,
  online,
}: {
  descriptor: WhyLessonDescriptor;
  explanation: AdaptationExplanation | null;
  gradeBand: string | null;
  online: boolean;
}) {
  const t = useTranslations("learner.whyLesson");
  const degraded = descriptor.degraded ?? null;
  const showGoal = !degraded && (descriptor.goal.unitTitle || descriptor.goal.objectiveText);
  const stale = freshnessBucket(descriptor.checkedAt)?.kind === "staleDays";
  const providerName = descriptor.assignmentContext
    ? (PROVIDER_NAMES[descriptor.assignmentContext.provider] ?? descriptor.assignmentContext.provider)
    : null;

  return (
    <div className="flex flex-col gap-2.5 p-3.5 text-left">
      {!online && (
        <div className="rounded-[14px] border border-cyan-200 bg-cyan-50 px-3 py-2.5 text-[12.5px] font-semibold text-cyan-800">
          <p className="font-extrabold">{t("offlineTitle")}</p>
          <p>{t("offlineBody")}</p>
        </div>
      )}
      {stale && (
        <div className="rounded-[14px] border border-amber-200 bg-amber-50 px-3 py-2.5 text-[12.5px] font-semibold text-amber-800">
          <p className="font-extrabold">{t("staleTitle")}</p>
          <p>{t("staleBody")}</p>
        </div>
      )}

      {showGoal ? (
        <section
          aria-label={t("goalHeading")}
          className="rounded-[16px] border border-violet-200 bg-violet-50 px-3.5 py-3"
        >
          <p className="text-[11px] font-extrabold uppercase tracking-wide text-violet-500">
            {/* §H: the first line adapts to the SERVER-chosen context kind —
                the learner never sees governance, only whose plan this is. */}
            {descriptor.contextKind
              ? t(`contextHeading.${descriptor.contextKind}`)
              : t("goalHeading")}
          </p>
          {descriptor.goal.unitTitle && (
            <p className="mt-1 text-[15px] font-extrabold text-violet-900">{descriptor.goal.unitTitle}</p>
          )}
          {descriptor.goal.objectiveText && (
            <p className="mt-0.5 text-[13.5px] font-semibold leading-snug text-violet-800">
              {descriptor.goal.objectiveText}
            </p>
          )}
          {descriptor.goal.classLabel && (
            <p className="mt-1 text-[12px] font-semibold text-violet-500">{descriptor.goal.classLabel}</p>
          )}
        </section>
      ) : degraded ? (
        <section
          aria-label={t(`degraded.${degradationReasonKey(degraded.reason)}.title`)}
          className="rounded-[16px] border border-amber-200 bg-amber-50 px-3.5 py-3"
        >
          <p className="text-[14px] font-extrabold text-amber-900">
            {t(`degraded.${degradationReasonKey(degraded.reason)}.title`)}
          </p>
          <p className="mt-1 text-[13px] font-semibold leading-snug text-amber-800">
            {t(`degraded.${degradationReasonKey(degraded.reason)}.body`)}
          </p>
          {degraded.askPath !== "none" && (
            <p className="mt-2 text-[12.5px] font-bold text-amber-900">
              {degraded.askPath === "teacher" ? t("askTeacher") : t("askParent")}
            </p>
          )}
        </section>
      ) : null}

      {showGoal && (
        // The seam — literal contract: rendered ONLY alongside a real goal
        // claim. goalUnchanged is typed `true`; a false claim can't render.
        <p className="flex items-center gap-2 px-1 text-[12px] font-extrabold text-emerald-700">
          <span aria-hidden className="h-px flex-1 bg-emerald-200" />
          {t("goalUnchanged")}
          <span aria-hidden className="h-px flex-1 bg-emerald-200" />
        </p>
      )}

      {explanation?.learnerSafeExplanation && (
        <p className="px-1 text-[13px] font-semibold leading-snug text-slate-600">
          {explanation.learnerSafeExplanation}
        </p>
      )}

      {descriptor.adaptations.length > 0 && (
        <section aria-label={t("pathHeading")} className="rounded-[16px] border border-slate-200 bg-white px-3.5 py-3">
          <p className="text-[11px] font-extrabold uppercase tracking-wide text-slate-400">
            {t("pathHeading")}
          </p>
          <ul className="mt-1.5 flex flex-col gap-2">
            {descriptor.adaptations.map((a, i) => {
              const Icon = ADAPTATION_ICONS[a.kind] ?? HeartHandshake;
              return (
                <li key={`${a.kind}-${i}`} className="flex items-center gap-2.5 text-[13.5px] font-bold text-slate-700">
                  <span className="grid size-7 shrink-0 place-items-center rounded-[9px] bg-slate-100 text-slate-500">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  {a.learnerSafeLabel}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {descriptor.assignmentContext && (
        <section
          aria-label={t("assignment.heading")}
          className="rounded-[16px] border border-sky-200 bg-sky-50 px-3.5 py-3"
        >
          <p className="text-[13.5px] font-extrabold text-sky-900">{descriptor.assignmentContext.title}</p>
          {descriptor.assignmentContext.dueAt && (
            <p className="mt-0.5 text-[12.5px] font-bold text-sky-700">
              {t("assignment.due", {
                date: new Date(descriptor.assignmentContext.dueAt).toLocaleDateString(undefined, {
                  weekday: "long",
                  month: "short",
                  day: "numeric",
                }),
              })}
            </p>
          )}
          <p className="mt-1 text-[12.5px] font-semibold leading-snug text-sky-800">
            {t("assignment.note", { provider: providerName ?? "" })}
          </p>
        </section>
      )}

      {descriptor.holidayContext && (
        <section
          aria-label={t("holiday.heading")}
          className="rounded-[16px] border border-amber-200 bg-amber-50 px-3.5 py-3"
        >
          <p className="text-[13.5px] font-extrabold text-amber-900">
            {t("holiday.title", {
              breakName: descriptor.holidayContext.breakName,
              day: descriptor.holidayContext.planDay,
              length: descriptor.holidayContext.planLength,
            })}
          </p>
          <p className="mt-0.5 text-[12.5px] font-semibold leading-snug text-amber-800">
            {t("holiday.approved")}
          </p>
        </section>
      )}

      <SourceProvenance
        audience="learner"
        source={descriptor.source}
        checkedAt={descriptor.checkedAt ?? null}
        degradationReason={degraded?.reason ?? null}
        gradeBand={gradeBand ?? descriptor.goal.gradeBand}
        className="px-1"
      />
    </div>
  );
}

/**
 * The lesson header's transparency controls: the curriculum "Why this
 * lesson?" panel/chip plus (red-team D01) the server teaching plan chip,
 * which renders nothing unless tutor-svc composed a plan for this run.
 */
export function WhyLessonPanel(props: {
  sessionId: string;
  learnerId?: string;
  enabled: boolean;
  representations?: RepresentationState;
  objectiveRole?: ObjectiveRole;
}) {
  return (
    <>
      <WhyLessonPanelInner {...props} />
      <TeachingPlanChip sessionId={props.sessionId} representations={props.representations} />
    </>
  );
}

/**
 * Trigger + panel. When `enabled` is false, or the session read carries no
 * descriptor, renders the legacy WhyLessonChip verbatim (same sessionId /
 * learnerId contract) — never less than before.
 */
function WhyLessonPanelInner({
  sessionId,
  learnerId,
  enabled,
  objectiveRole,
}: {
  sessionId: string;
  learnerId?: string;
  enabled: boolean;
  objectiveRole?: ObjectiveRole;
}) {
  const t = useTranslations("learner.whyLesson");
  const [open, setOpen] = React.useState(false);
  const [session, setSession] = React.useState<SessionRead | null>(null);
  const [explanation, setExplanation] = React.useState<AdaptationExplanation | null>(null);
  const [loaded, setLoaded] = React.useState(false);
  const [online, setOnline] = React.useState(true);
  const id = React.useId();
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const degradedLogged = React.useRef(false);

  React.useEffect(() => {
    if (!enabled) return;
    let alive = true;
    setLoaded(false);
    setSession(null);
    setExplanation(null);
    void api.getLessonStageSession(sessionId).then((r) => {
      if (!alive) return;
      if (r.status === "success" && r.data) setSession(r.data as SessionRead);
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
  }, [sessionId, learnerId, enabled]);

  React.useEffect(() => {
    if (typeof navigator !== "undefined") setOnline(navigator.onLine);
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);

  const descriptor = session?.whyLesson ?? null;

  // Honest degraded-render telemetry, once per session read.
  React.useEffect(() => {
    if (descriptor?.degraded && !degradedLogged.current) {
      degradedLogged.current = true;
      void sendLessonShellEventDurable(sessionId, {
        eventType: "curriculum_degraded_rendered",
        payload: { reason: descriptor.degraded.reason, surface: "why_lesson_panel" },
        clientEventId: eventId(),
      });
    }
  }, [descriptor, sessionId]);

  // Flag off or no server descriptor → the legacy chip, verbatim.
  if (!enabled || (loaded && !descriptor)) {
    return <WhyLessonChip sessionId={sessionId} learnerId={learnerId} objectiveRole={objectiveRole} />;
  }
  if (!loaded) return null;
  // Pre-Symbolic learners never see the panel (or the chip).
  if (/pre[_-]?symbolic/i.test(session?.functioningLevel ?? "")) return null;

  const toggle = () => {
    const next = !open;
    setOpen(next);
    void sendLessonShellEventDurable(sessionId, {
      eventType: next ? "why_lesson_opened" : "why_lesson_closed",
      payload: { surface: "why_lesson_panel" },
      clientEventId: eventId(),
    });
    if (!next) triggerRef.current?.focus();
  };

  const gradeBand =
    typeof session?.curriculumProvenance?.gradeLevel === "string"
      ? (session.curriculumProvenance.gradeLevel as string)
      : null;

  return (
    <div
      className="relative inline-block"
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          setOpen(false);
          triggerRef.current?.focus();
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
        className={cn(
          "inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border-[1.5px] border-dashed border-teal-300 bg-teal-50 px-3.5 py-1 text-[12px] font-extrabold text-teal-700 hover:bg-teal-100 focus-visible:ring-teal-400",
          FOCUS_RING,
        )}
      >
        <Compass className="size-3.5" aria-hidden /> {t("chip")}
      </button>
      {open && descriptor && (
        <div
          id={id}
          role="dialog"
          aria-label={t("chip")}
          className="absolute right-0 top-[calc(100%+8px)] z-30 max-h-[70vh] w-[380px] overflow-y-auto rounded-[20px] border border-teal-100 bg-white shadow-modal motion-safe:animate-pop-in"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
            <p className="text-[13px] font-extrabold text-slate-700">{t("chip")}</p>
            <button
              type="button"
              aria-label={t("close")}
              onClick={toggle}
              className={cn("grid size-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100", FOCUS_RING)}
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
          <WhyLessonPanelBody
            descriptor={descriptor}
            explanation={explanation}
            gradeBand={gradeBand}
            online={online}
          />
        </div>
      )}
    </div>
  );
}
