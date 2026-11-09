"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

export interface PopoverProps {
  /** content rendered inside the trigger button */
  button: React.ReactNode;
  buttonClassName?: string;
  buttonAriaLabel?: string;
  /** dropdown content; receives a `close` helper */
  children: React.ReactNode | ((args: { close: () => void }) => React.ReactNode);
  align?: "start" | "end";
  className?: string;
}

/** Lightweight menu popover: toggle button + click-outside / Escape close. */
export function Popover({
  button,
  buttonClassName,
  buttonAriaLabel,
  children,
  align = "end",
  className,
}: PopoverProps) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={buttonAriaLabel}
        onClick={() => setOpen((o) => !o)}
        className={buttonClassName}
      >
        {button}
      </button>
      {open && (
        <div
          role="menu"
          className={cn(
            "absolute top-[calc(100%+8px)] z-50 rounded-2xl border border-default bg-card p-2 shadow-xl animate-pop-in",
            align === "end" ? "right-0" : "left-0",
            className,
          )}
        >
          {typeof children === "function" ? children({ close: () => setOpen(false) }) : children}
        </div>
      )}
    </div>
  );
}
