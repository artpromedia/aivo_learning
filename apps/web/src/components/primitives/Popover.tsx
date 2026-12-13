"use client";

import * as React from "react";
import { cn } from "@/lib/cn";
import styles from "./Primitives.module.css";
import type { RegisterProps } from "./sizeRegister";

export interface PopoverProps extends RegisterProps {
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
  sizeRegister,
  className,
}: PopoverProps) {
  const [open, setOpen] = React.useState(false);
  const trigger = React.useRef<HTMLButtonElement>(null);
  const menuId = React.useId();
  const close = React.useCallback(() => {
    setOpen(false);
    trigger.current?.focus();
  }, []);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  return (
    <div ref={ref} className="relative" data-primitive-register={sizeRegister}>
      <button
        type="button"
        ref={trigger}
        aria-controls={open ? menuId : undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={buttonAriaLabel}
        onClick={() => setOpen((o) => !o)}
        data-primitive="Popover"
        data-primitive-register={sizeRegister}
        className={cn(styles.primitive, styles.control, styles.trigger, buttonClassName)}
      >
        {button}
      </button>
      {open && (
        <div
          role="menu"
          id={menuId}
          data-align={align}
          className={cn(styles.primitive, styles.menu, className)}
        >
          {typeof children === "function" ? children({ close }) : children}
        </div>
      )}
    </div>
  );
}
