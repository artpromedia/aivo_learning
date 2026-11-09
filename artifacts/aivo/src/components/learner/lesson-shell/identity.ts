"use client";

/**
 * Shared bits for the Adaptive Lesson Shell renderer (specs/01).
 * One shell, 14 skins: tutor identity arrives as data (`TutorShellIdentity`)
 * and every component paints with those tokens — structure never changes.
 */
import type * as React from "react";
import { CONTRAST_AA_NORMAL, TUTOR_THEMES, contrastRatio } from "@aivo/brand";
import type { ClientStep, RenderProfile, TutorShellIdentity } from "@aivo/lesson-shell/client";

/** Neutral brand skin used while the tutor identity is still loading. */
export function tutorOrFallback(tutor: TutorShellIdentity | null, tutorSlug: string): TutorShellIdentity {
  if (tutor) return tutor;
  const slug = tutorSlug || "tutor";
  return {
    slug: slug as TutorShellIdentity["slug"],
    name: slug.charAt(0).toUpperCase() + slug.slice(1),
    emoji: "✨",
    subject: "",
    color: "#7C3AED",
    tint: "#F4F1FB",
    border: "#E6DFF6",
    promise: "",
    shell: "",
  };
}

/**
 * High-contrast identity transform (design §5: tutor tint → white, borders
 * and ink → near-black, primary #4C1D95). Applied once where the shell
 * resolves its tutor tokens, so every component inherits it — structure and
 * copy never change, only the paint.
 */
export function highContrastIdentity(tutor: TutorShellIdentity, enabled: boolean): TutorShellIdentity {
  if (!enabled) return tutor;
  return { ...tutor, color: "#4C1D95", tint: "#FFFFFF", border: "#0F172A" };
}

/**
 * WCAG 2.2 focus ring (specs/04 §2): 3px, offset 2. Pair with `ringStyle()`
 * to paint the ring in the tutor accent, or add `focus-visible:ring-primary`
 * for the brand accent.
 */
export const FOCUS_RING = "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-offset-2";

/** Inline CSS-var override so the focus ring takes the tutor color. */
export function ringStyle(color: string): React.CSSProperties {
  return { "--tw-ring-color": color } as React.CSSProperties;
}

/**
 * Ink for tutor-accented TEXT on light surfaces (the tint pill, the warm
 * card, white). Most raw tutor hues fail WCAG AA as small text — Sage's
 * #10B981 on its own tint is 2.4:1 — so this keeps the raw hue only when it
 * already passes (which also preserves high-contrast mode's own compliant
 * #4C1D95-on-white pair) and otherwise uses `@aivo/brand`'s per-tutor
 * `accentInk`: the same hue darkened until it is legible AS TEXT, contrast-
 * guarded there against the light card, page and soft-tint surfaces.
 */
export function tutorInk(tutor: TutorShellIdentity): string {
  if ((contrastRatio(tutor.color, tutor.tint) ?? 0) >= CONTRAST_AA_NORMAL) return tutor.color;
  const theme = (TUTOR_THEMES as Record<string, { accentInk: string } | undefined>)[tutor.slug];
  return theme?.accentInk ?? "#1F1B16";
}

/**
 * simplifiedCopy accommodation: `simplePrompt` replaces `prompt` when present.
 * An applied reading re-presentation (agent switch_modality — design: AIVO
 * Learner Shell spec §2) sets `step.presentation.simplifiedText` and renders
 * the SAME authored simplePrompt through this same rule; the original prompt
 * stays reachable through the untouched "another way" / read-aloud
 * affordances.
 */
export function stepPromptText(step: ClientStep, renderProfile: RenderProfile | null): string {
  const simplified = renderProfile?.simplifiedCopy || step.presentation?.simplifiedText;
  return simplified && step.simplePrompt ? step.simplePrompt : step.prompt;
}

/** TTS script for a step (may differ from the visible prompt). */
export function stepReadAloudText(step: ClientStep, renderProfile: RenderProfile | null): string {
  return step.readAloud ?? stepPromptText(step, renderProfile);
}

/**
 * visualsFirst ordering: pictures lead before the prompt — from the
 * accommodation flag OR an applied visual re-presentation
 * (`step.presentation.visualsFirst`, agent switch_modality, spec §2).
 */
export function stepVisualsFirst(step: ClientStep, renderProfile: RenderProfile | null): boolean {
  return !!renderProfile?.visualsFirst || !!step.presentation?.visualsFirst;
}

/**
 * The system primary-action treatment (Aivo redesign W6 §1): every shell
 * primary CTA — Start, Next, Check-style actions — is VIOLET (gradient
 * #7C3AED→#6D28D9, purple-tinted shadow). Tutor identity colors are accents
 * only and must never color a primary action; workbench-internal transport
 * controls (play/run) keep their per-workbench treatments per the W2
 * prototype.
 */
export const PRIMARY_CTA_STYLE: React.CSSProperties = {
  background: "linear-gradient(135deg, var(--aivo-primary, #7C3AED), var(--brand-700, #6D28D9))",
  boxShadow: "0 8px 20px rgba(91, 33, 182, 0.35)",
};
