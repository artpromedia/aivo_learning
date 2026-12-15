"use client";

/**
 * Shared style internals for @aivo/learner-ui domain surfaces.
 *
 * Design: AIVO Design Program Spec 3 §1 — one visual system for all domain
 * surfaces: inline styles reading the design-token CSS variables (with literal
 * fallbacks, matching UnavailableCard / packages/stage-ui), every interactive
 * control at least var(--learner-hit-target, 48px), and a consistent
 * focus-visible ring. Pseudo-classes and keyframes cannot be inline styles, so
 * a single tiny <style> tag is injected once per document.
 */
import * as React from "react";

export const HIT_TARGET = "var(--learner-hit-target, 48px)";
export const ACCENT = "var(--brand-600)";
export const BG = "var(--aivo-bg, #FFFFFF)";
export const BG_SOFT = "var(--aivo-bg-soft, #F8FAFC)";
// A raised surface (a card, a key) and its quieter variant. Both tokens are
// defined by @aivo/design-tokens for every theme, so, like ACCENT, they carry
// no literal fallback: a literal here is a colour the themes cannot change.
export const SURFACE = "var(--aivo-surface)";
export const SURFACE_QUIET = "var(--aivo-surface-hover)";
export const BORDER = "var(--border-default, #E2E8F0)";
export const FG1 = "var(--fg-1, #0F172A)";
export const FG2 = "var(--fg-2, #1E293B)";
export const FG3 = "var(--fg-3, #64748B)";

export const FOCUS_RING_CLASS = "aivo-lui-focusable";
const STYLE_ID = "aivo-learner-ui-base-style";

const BASE_CSS = [
  // Focus ring consistent across every domain-surface control.
  `.${FOCUS_RING_CLASS}:focus-visible{outline:3px solid ${ACCENT};outline-offset:2px;}`,
  // Soft wiggle for "not quite" feedback — gentle, never red. Components only
  // apply it when reduced motion is off.
  `@keyframes aivo-lui-wiggle{0%,100%{transform:translateX(0)}25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}`,
  // Calm pulse for live indicators (recording dot, running dot).
  `@keyframes aivo-lui-pulse{0%,100%{opacity:1}50%{opacity:.35}}`,
].join("\n");

/**
 * Injects the shared stylesheet once (SSR-safe: no-op without a document) and
 * returns the focus-ring class name for interactive controls.
 */
export function useLearnerUiBaseStyle(): string {
  React.useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById(STYLE_ID)) return;
    const el = document.createElement("style");
    el.id = STYLE_ID;
    el.textContent = BASE_CSS;
    document.head.appendChild(el);
  }, []);
  return FOCUS_RING_CLASS;
}

export const buttonBase: React.CSSProperties = {
  minHeight: HIT_TARGET,
  minWidth: HIT_TARGET,
  borderRadius: 999,
  padding: "0 18px",
  fontWeight: 700,
  fontSize: 15,
  cursor: "pointer",
};

/** Primary accent-filled button (same visual weight as UnavailableCard's CTA). */
export function solidButton(accent: string = ACCENT): React.CSSProperties {
  return { ...buttonBase, border: 0, background: accent, color: "#FFFFFF" };
}

/** Quiet outlined secondary button (matches UnavailableCard's retry). */
export function quietButton(): React.CSSProperties {
  return {
    ...buttonBase,
    background: "transparent",
    border: `2px solid ${BORDER}`,
    color: FG2,
  };
}

/** The shared surface card frame. */
export const surfaceCard: React.CSSProperties = {
  background: BG,
  border: `1px solid ${BORDER}`,
  borderRadius: 20,
  padding: "16px 18px",
  display: "flex",
  flexDirection: "column",
  gap: 12,
};

/** Small caption/hint text. */
export const hintText: React.CSSProperties = {
  margin: 0,
  fontWeight: 600,
  fontSize: 13.5,
  lineHeight: 1.45,
  color: FG3,
};

/** Primary body text. */
export const bodyText: React.CSSProperties = {
  margin: 0,
  fontWeight: 700,
  fontSize: 15,
  lineHeight: 1.4,
  color: FG1,
};
