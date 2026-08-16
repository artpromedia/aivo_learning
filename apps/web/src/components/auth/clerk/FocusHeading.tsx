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
}: {
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  const ref = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    ref.current?.focus({ preventScroll: false });
  }, []);
  return (
    <h1 ref={ref} tabIndex={-1} id={id} className={cn("outline-none", className)}>
      {children}
    </h1>
  );
}
