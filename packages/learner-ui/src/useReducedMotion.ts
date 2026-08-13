"use client";

/**
 * useReducedMotion — the canonical reduced-motion signal for learner surfaces.
 *
 * Design: AIVO Design Program Spec 3 — one reduced-motion source of truth.
 * Replaces the per-component copies (ExplainerPlayer, PadHeroSection) and the
 * render-time matchMedia read in StageScene, which never re-evaluated when the
 * OS setting changed mid-session.
 *
 * The result is the UNION of the OS preference (`prefers-reduced-motion:
 * reduce`, live-subscribed) and an optional profile flag (a learner's render
 * profile can ask for reduced motion even when the OS does not). SSR-safe:
 * the server snapshot is `false`, so markup hydrates without a window.
 */
import * as React from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mq = window.matchMedia(QUERY);
  if (typeof mq.addEventListener === "function") {
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }
  // Older WebViews only ship the deprecated listener pair.
  mq.addListener(onChange);
  return () => mq.removeListener(onChange);
}

function getSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(QUERY).matches;
}

function getServerSnapshot(): boolean {
  return false;
}

/**
 * @param profileFlag Optional learner render-profile override — `true` forces
 *   reduced motion regardless of the OS setting; `false`/`undefined` defers
 *   to the OS preference.
 */
export function useReducedMotion(profileFlag?: boolean): boolean {
  const osReduced = React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return osReduced || profileFlag === true;
}
