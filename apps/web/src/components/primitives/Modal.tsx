"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useFocusTrap } from "@aivo/overlay-kit";
import { cn } from "@/lib/cn";
import styles from "./Primitives.module.css";
import type { RegisterProps } from "./sizeRegister";

const sizes = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
} as const;

export interface ModalProps extends RegisterProps {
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
  closeLabel?: string;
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
  closeLabel = "Close",
  sizeRegister,
  className,
  initialFocus,
  dataTestId,
  dataState,
  role = "dialog",
}: ModalProps) {
  // A portal loses CSS inheritance. Read the nearest register and text
  // direction from the in-tree anchor, without moving the dialog itself.
  const anchor = React.useRef<HTMLSpanElement>(null);
  const [context, setContext] = React.useState<{
    register?: string;
    dir?: string;
    minimum?: string;
  } | null>(null);
  const titleId = React.useId();
  const descId = React.useId();

  React.useEffect(() => {
    const node = anchor.current;
    if (!open || !node) {
      setContext(null);
      return;
    }
    const register = node.closest("[data-primitive-register], [data-register]");
    const inherited = getComputedStyle(node);
    setContext({
      register:
        register?.getAttribute("data-primitive-register") ??
        register?.getAttribute("data-register") ??
        (node.closest(
          "[data-learner-shell], [data-learner-lesson-shell], [data-learner-stage], .aivo-access-learner",
        )
          ? "learner"
          : undefined),
      dir: inherited.direction || node.closest("[dir]")?.getAttribute("dir") || undefined,
      minimum: inherited.getPropertyValue("--learner-min-target") || undefined,
    });
  }, [open, sizeRegister]);

  // THE shared overlay primitive (@aivo/overlay-kit): focus capture +
  // trap + restoration, Escape, reference-counted body scroll lock, and
  // background inertness — one contract for every modal-like surface. The
  // panel itself is this dialog's default focus target (callers override
  // with `initialFocus` for a safe default action).
  const panelRef = useFocusTrap<HTMLDivElement>({
    active: open && context !== null,
    onClose,
    initialFocus,
    fallbackFocus: "container",
  });

  if (!open) return null;
  const marker = <span hidden ref={anchor} />;
  if (!context) return marker;

  return (
    <>
      {marker}
      {createPortal(
        <div
          dir={context.dir}
          data-primitive-register={sizeRegister ?? context.register}
          style={{ "--learner-min-target": context.minimum } as React.CSSProperties}
          className={cn(
            styles.backdrop,
            "fixed inset-0 z-[1000] flex items-center justify-center p-4",
          )}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <div
            ref={panelRef}
            role={role}
            data-testid={dataTestId}
            data-state={dataState}
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            aria-describedby={description ? descId : undefined}
            tabIndex={-1}
            data-primitive="Modal"
            data-hide-close={hideClose}
            className={cn(
              styles.primitive,
              styles.panel,
              "relative w-full max-h-[calc(100dvh-2rem)] overflow-y-auto",
              sizes[size],
              className,
            )}
          >
            {!hideClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label={closeLabel}
                className={cn(styles.primitive, styles.control, styles.close)}
              >
                <X className="size-5" aria-hidden />
              </button>
            )}
            {icon && <div className="mb-3.5">{icon}</div>}
            {title && (
              <h2 id={titleId} className="font-heading text-xl font-bold text-ink">
                {title}
              </h2>
            )}
            {description && (
              <p id={descId} className="mt-2 leading-relaxed text-ink-2">
                {description}
              </p>
            )}
            {children && <div className="mt-4">{children}</div>}
            {footer && <div className="mt-6 flex flex-wrap gap-2.5">{footer}</div>}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
