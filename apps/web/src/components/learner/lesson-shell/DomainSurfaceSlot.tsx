"use client";

/**
 * DomainSurfaceSlot — the agent-presented work surface (accepted
 * `present_surface`) inside the lesson shell.
 *
 * Design: AIVO Learner Shell spec §2 — agent actions structurally real,
 * frame-first and honest:
 *  - the tutor-themed frame (registry color/emoji + shellName as the
 *    region's aria-label/title) renders IMMEDIATELY;
 *  - inside it, the surface mounts through the SAME existing renderer path
 *    the stage uses (normalizeStageBeats → TutorSurfaceRenderer) — no fork,
 *    no second registry;
 *  - while mounting, a themed skeleton (shaped blocks, never a spinner);
 *  - one polite announcement when it is ready ("Your {name} is ready"),
 *    then focus moves to the surface's first control;
 *  - a ≥48px "Back to my step" control returns to the lesson step — the
 *    slot only ever replaces the step area, never the support bar;
 *  - if the mounted surface itself fails to render, the truthful
 *    UnavailableCard takes its place with the step as the alternate
 *    (alternate-first CTA "Back to my step") — no provider text, ever.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import { SubjectIcon } from "@/components/learner/stage/SubjectIcon";
import { AnnounceOnce, UnavailableCard } from "@aivo/learner-ui";
import { cn } from "@/lib/cn";
import {
  normalizeStageBeats,
  type StageSurfaceResponse,
} from "@/lib/tutor-stage/beatAdapter";
import { TutorSurfaceRenderer } from "@/components/learner/TutorSurfaceRenderer";
import { FOCUS_RING, ringStyle, tutorInk } from "./identity";

export interface DomainSurfaceSlotProps {
  /** The applied action's surface (guards already passed in the applier). */
  surface: { surfaceType: string; spec: Record<string, unknown> };
  tutor: TutorShellIdentity;
  /** Instant swap under reduced motion — no entrance animation. */
  reducedMotion?: boolean;
  /** "Back to my step": clears the surface; the lesson step returns. */
  onDismiss: () => void;
  /** Work captured on the surface (wired to the existing LearnerEvent stream). */
  onCapture?: (response: StageSurfaceResponse) => void;
  /** Lesson context for surfaces that persist durable work (scratch pad). */
  context?: { learnerId: string; lessonSessionId?: string; tutorKey?: string; actorId?: string; tenantId?: string };
}

/** Render-error boundary: a surface that throws becomes the truthful
 *  unavailable state — never a blank frame, never an error code on stage. */
class SurfaceBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function DomainSurfaceSlot({
  surface,
  tutor,
  reducedMotion,
  onDismiss,
  onCapture,
  context,
}: DomainSurfaceSlotProps) {
  const t = useTranslations("learner.lesson.agent");
  const shellName = tutor.shellName ?? tutor.shell ?? tutor.name;

  // The SAME adapter path the stage renderer consumes — deterministic, so
  // this re-normalization agrees with the applier's renderability guard.
  const beat = React.useMemo(() => {
    const [normalized] = normalizeStageBeats([
      { id: "agent-surface", surface: { ...surface.spec, type: surface.surfaceType } },
    ]);
    return normalized;
  }, [surface]);

  // Frame-first: the themed frame + skeleton paint immediately; the surface
  // mounts on the next tick, then the ready line announces once and focus
  // moves to the surface's first control.
  const [mounted, setMounted] = React.useState(false);
  const surfaceRegionRef = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => {
    const timer = window.setTimeout(() => setMounted(true), 0);
    return () => window.clearTimeout(timer);
  }, []);
  React.useEffect(() => {
    if (!mounted) return;
    const timer = window.setTimeout(() => {
      const first = surfaceRegionRef.current?.querySelector<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      first?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [mounted]);

  // Belt and braces: the applier only mounts renderable surfaces, but if the
  // adapter refuses here (isFallback), the truthful unavailable state renders
  // instead of a pretend-surface. The step is the alternate, CTA first.
  const unavailable = (
    <UnavailableCard
      toolName={t("surfaceUnavailable")}
      alternateLabel={t("surfaceBack")}
      onAlternate={onDismiss}
      icon="!"
      accentColor={tutor.color}
      announce={t("surfaceUnavailable")}
    />
  );

  return (
    <section
      aria-label={shellName}
      title={shellName}
      data-testid="domain-surface-slot"
      className={cn(
        "rounded-lg border bg-white px-4 py-5 shadow-md sm:px-7 sm:py-6",
        !reducedMotion && "motion-safe:animate-pop-in",
      )}
      style={{ borderColor: tutor.border }}
    >
      <div className="mb-4 flex items-center gap-3">
        <span
          className="grid size-[46px] shrink-0 place-items-center rounded-full text-xl"
          style={{ background: tutor.tint, border: `1px solid ${tutor.border}` }}
          aria-hidden
        >
          <SubjectIcon tutorId={tutor.slug} className="size-6" />
        </span>
        <h2 className="min-w-0 flex-1 truncate font-heading text-lg font-bold" style={{ color: tutorInk(tutor) }}>
          {shellName}
        </h2>
        <button
          type="button"
          onClick={onDismiss}
          className={cn(
            "inline-flex min-h-[48px] min-w-[48px] items-center gap-1.5 rounded-full px-4 text-sm font-extrabold",
            FOCUS_RING,
          )}
          style={{ background: tutor.tint, color: tutorInk(tutor), ...ringStyle(tutor.color) }}
        >
          <X className="size-4" aria-hidden /> {t("surfaceBack")}
        </button>
      </div>

      {/* One polite ready line, exactly once, only when the surface REALLY
          mounted — never for the skeleton, never for the unavailable state. */}
      {mounted && beat && !beat.isFallback && (
        <AnnounceOnce message={t("surfaceReady", { name: shellName })} announceKey="agent-surface-ready" />
      )}

      <div ref={surfaceRegionRef}>
        {!mounted ? (
          // Themed skeleton: shaped blocks in the surface's own silhouette
          // (prompt bar + work area) — never a spinner.
          <div aria-hidden data-testid="domain-surface-skeleton">
            <div className="skeleton h-5 w-3/4 !rounded-md" style={{ background: tutor.tint }} />
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="skeleton h-[58px] !rounded-lg" style={{ background: tutor.tint }} />
              <div className="skeleton h-[58px] !rounded-lg" style={{ background: tutor.tint }} />
            </div>
          </div>
        ) : !beat || beat.isFallback ? (
          unavailable
        ) : (
          <SurfaceBoundary fallback={unavailable}>
            <TutorSurfaceRenderer
              beat={beat}
              onCapture={(response) => onCapture?.(response)}
              context={context}
            />
          </SurfaceBoundary>
        )}
      </div>
    </section>
  );
}
