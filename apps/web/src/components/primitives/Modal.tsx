"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

const sizes = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
} as const;

export interface ModalProps {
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

const FOCUSABLE =
  'a[href],button:not([disabled]),textarea,input,select,[tabindex]:not([tabindex="-1"])';

// Body scroll lock is reference-counted: with stacked modals (an edit modal
// and its unsaved-changes guard) the inner modal's close must not unlock the
// page while the outer one is still open.
let scrollLocks = 0;
function lockBodyScroll() {
  scrollLocks += 1;
  document.body.style.overflow = "hidden";
}
function unlockBodyScroll() {
  scrollLocks = Math.max(0, scrollLocks - 1);
  if (scrollLocks === 0) document.body.style.overflow = "";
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
}: ModalProps) {
  const panelRef = React.useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = React.useState(false);
  const titleId = React.useId();
  const descId = React.useId();

  React.useEffect(() => setMounted(true), []);

  // The open effect reads `onClose` through a ref: an inline closure is a new
  // identity every parent render, and with it in the dep array each re-render
  // re-ran the effect — restoring focus to `previouslyFocused` and scheduling
  // another panel focus, stealing focus from whatever the open modal had
  // deliberately focused.
  const onCloseRef = React.useRef(onClose);
  React.useEffect(() => {
    onCloseRef.current = onClose;
  });

  React.useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    lockBodyScroll();
    // One deterministic focus pass: the caller's initial target when given
    // (a dialog's safe default action), the panel otherwise. Anything
    // timer-based here races this rAF and loses on a slow frame.
    requestAnimationFrame(() => {
      const target = initialFocus?.current ?? panelRef.current;
      target?.focus();
    });

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (e.key === "Tab" && panelRef.current) {
        const nodes = panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE);
        if (nodes.length === 0) {
          e.preventDefault();
          return;
        }
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      unlockBodyScroll();
      previouslyFocused?.focus?.();
    };
  }, [open, initialFocus]);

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
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cn(
          "relative w-full bg-card rounded-card shadow-modal outline-none animate-pop-in",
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
            className="absolute right-4 top-4 grid size-9 place-items-center rounded-full text-muted hover:bg-surface"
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
          <p id={descId} className="mt-2 text-[15px] leading-relaxed text-muted">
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
