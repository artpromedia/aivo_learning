"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useFocusTrap } from "@aivo/overlay-kit";
import { cn } from "@/lib/cn";

const sizes = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
} as const;

export interface ModalProps {
  /** Stable id + machine-readable state on the dialog root (design/e2e-state-contracts). */
  dataTestId?: string;
  dataState?: string;
  /** ARIA role override (e.g. "alertdialog" for destructive confirms). */
  role?: "dialog" | "alertdialog";
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  icon?: React.ReactNode;
  size?: keyof typeof sizes;
  /** hide the top-right close button */
  hideClose?: boolean;
  className?: string;
  /**
   * Element that receives focus when the modal opens (the panel otherwise).
   * The focus pass is a single rAF callback — callers must never race it
   * with their own timers.
   */
  initialFocus?: React.RefObject<HTMLElement | null>;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  icon,
  size = "md",
  hideClose,
  className,
  initialFocus,
  dataTestId,
  dataState,
  role = "dialog",
}: ModalProps) {
  const [mounted, setMounted] = React.useState(false);
  const titleId = React.useId();
  const descId = React.useId();

  React.useEffect(() => setMounted(true), []);

  // THE shared overlay primitive (@aivo/overlay-kit): focus capture +
  // trap + restoration, Escape, reference-counted body scroll lock, and
  // background inertness — one contract for every modal-like surface. The
  // panel itself is this dialog's default focus target (callers override
  // with `initialFocus` for a safe default action).
  const panelRef = useFocusTrap<HTMLDivElement>({
    active: open && mounted,
    onClose,
    initialFocus,
    fallbackFocus: "container",
  });

  if (!mounted || !open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center p-4 animate-fade-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px]" aria-hidden />
      <div
        ref={panelRef}
        role={role}
        data-testid={dataTestId}
        data-state={dataState}
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cn(
          "relative w-full max-h-[calc(100dvh-2rem)] overflow-y-auto bg-card rounded-lg border border-default outline-none animate-pop-in motion-reduce:animate-none",
          "p-7",
          sizes[size],
          className,
        )}
      >
        {!hideClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute right-4 top-4 grid size-11 place-items-center rounded-sm text-ink-2 hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            <X className="size-5" aria-hidden />
          </button>
        )}
        {icon && <div className="mb-3.5">{icon}</div>}
        {title && (
          <h2 id={titleId} className="font-heading text-xl font-bold text-ink pr-8">
            {title}
          </h2>
        )}
        {description && (
          <p id={descId} className="mt-2 text-base leading-relaxed text-ink-2">
            {description}
          </p>
        )}
        {children && <div className="mt-4">{children}</div>}
        {footer && <div className="mt-6 flex gap-2.5">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
