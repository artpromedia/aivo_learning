"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

/**
 * The one h1 per auth screen (design contract §6): focus moves to it on step
 * change so screen-reader/keyboard users land on the new context. tabIndex=-1
 * keeps it out of the tab order; the global focus-visible ring only shows for
 * keyboard-driven focus.
 */
export function FocusHeading({
  children,
  className,
  id,
  focus = true,
}: {
  children: React.ReactNode;
  className?: string;
  id?: string;
  /**
   * Set false to render WITHOUT stealing focus (retry-focus rule C12: a
   * manual retry keeps focus on the retry button through the loading
   * re-entry). Default true — every other screen keeps the h1 landing.
   */
  focus?: boolean;
}) {
  const ref = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    if (focus) ref.current?.focus({ preventScroll: false });
    // Mount-only on purpose: `focus` is a mount-time decision; toggling it
    // later must never yank focus mid-interaction.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <h1 ref={ref} tabIndex={-1} id={id} className={cn("outline-none", className)}>
      {children}
    </h1>
  );
}
