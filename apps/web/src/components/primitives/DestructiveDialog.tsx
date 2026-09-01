"use client";

import * as React from "react";
import { Trash2, AlertTriangle } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { Modal } from "@/components/primitives/Modal";
import { Input, Label } from "@/components/primitives/Input";
import { Button } from "@/components/primitives/Button";
import { Skeleton } from "@/components/states/Skeleton";

/**
 * Destructive confirmation dialog (design board 1b / 03-components).
 * Richer sibling of states/ConfirmDialog for deletions that carry impact:
 *
 *   • `impact` rows render ONLY server-provided counts (AC-04) — callers
 *     build them from the impact read, never from client math; `loading`
 *     shows skeleton rows while that read is in flight.
 *   • `blockedReason` swaps the confirm UI for an amber reason card — the
 *     action is visible and explained, never silently disabled (AC-02).
 *   • two-stage mode: first activation arms (label → `armedLabel`, filled
 *     danger); any other interaction or a 5s timeout disarms.
 *   • type-to-confirm mode: the input must match `confirmText` exactly
 *     (input trimmed, case-sensitive); Enter submits once enabled; paste is
 *     allowed; typed text survives errors.
 *   • `pending` locks the dialog (Esc/backdrop/cancel inert, spinner in the
 *     confirm button). `error` renders in an assertive live region.
 */
export interface ImpactRow {
  icon?: React.ReactNode;
  /** Bold lead (usually the server count), e.g. "3 submissions". */
  lead: string;
  /** Consequence line, e.g. "will be permanently deleted". */
  consequence: string;
}

export interface DestructiveDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: string;
  impact?: ImpactRow[];
  /** Impact read in flight — render skeleton rows, confirm disabled. */
  loading?: boolean;
  /** Present ⇒ the destructive action is blocked: amber reason card instead of confirm UI. */
  blockedReason?: React.ReactNode;
  confirmMode: "two-stage" | "type-to-confirm";
  /** Stable id + base machine state on the dialog root (design/e2e-state-contracts
   *  doc 05). The dialog merges its OWN facts on top of `dataState`: `deleting`
   *  while the write is pending, `armed` while a two-stage arm is live. */
  dataTestId?: string;
  dataState?: string;
  /** Stable ids for the confirm button / type-to-confirm input / blocked card. */
  confirmTestId?: string;
  typeTestId?: string;
  blockedTestId?: string;
  /** Exact string to type in type-to-confirm mode (matched trimmed, case-sensitive). */
  confirmText?: string;
  /** Label above the type-to-confirm input. */
  typeLabel?: string;
  confirmLabel: string;
  /** Two-stage armed label, e.g. "Yes, delete draft". */
  armedLabel?: string;
  pendingLabel?: string;
  cancelLabel?: string;
  pending?: boolean;
  error?: string | null;
  /** Extra content under the impact rows (e.g. a re-gated notice). */
  children?: React.ReactNode;
}

const ARM_TIMEOUT_MS = 5000;

export function DestructiveDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  impact,
  loading,
  blockedReason,
  confirmMode,
  confirmText,
  typeLabel,
  confirmLabel,
  armedLabel,
  pendingLabel,
  cancelLabel,
  pending,
  error,
  dataTestId,
  dataState,
  confirmTestId,
  typeTestId,
  blockedTestId,
  children,
}: DestructiveDialogProps) {
  const tc = useTranslations("common");
  const [armed, setArmed] = React.useState(false);
  const [typed, setTyped] = React.useState("");
  const armTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const errorRef = React.useRef<HTMLParagraphElement>(null);
  const typeInputRef = React.useRef<HTMLInputElement>(null);
  const inputId = React.useId();

  // Autofocus the type-to-confirm input once the impact read settles (after
  // the Modal's own panel-focus pass).
  const showTypeInput =
    open && !loading && !blockedReason && confirmMode === "type-to-confirm";
  React.useEffect(() => {
    if (!showTypeInput) return;
    const timer = setTimeout(() => typeInputRef.current?.focus(), 30);
    return () => clearTimeout(timer);
  }, [showTypeInput]);

  const clearArmTimer = () => {
    if (armTimer.current) clearTimeout(armTimer.current);
    armTimer.current = null;
  };
  const disarm = React.useCallback(() => {
    clearArmTimer();
    setArmed(false);
  }, []);

  // Reset transient state whenever the dialog opens fresh.
  React.useEffect(() => {
    if (open) {
      setArmed(false);
      setTyped("");
    }
    return clearArmTimer;
  }, [open]);

  // Failure moves focus to the error line (typed text stays intact).
  React.useEffect(() => {
    if (error) {
      disarm();
      errorRef.current?.focus();
    }
  }, [error, disarm]);

  // A blocked verdict removes the confirm control entirely, so a live
  // two-stage arm is stale the moment it arrives — without this, a 409
  // re-gate kept advertising data-state="armed" over the blocked truth.
  React.useEffect(() => {
    if (blockedReason) disarm();
  }, [blockedReason, disarm]);

  const matched =
    confirmMode !== "type-to-confirm" ||
    (confirmText !== undefined && typed.trim() === confirmText);
  const ready =
    !loading &&
    !pending &&
    !blockedReason &&
    (confirmMode === "two-stage" ? true : matched);

  const activate = () => {
    if (!ready) return;
    if (confirmMode === "two-stage" && !armed) {
      setArmed(true);
      clearArmTimer();
      armTimer.current = setTimeout(() => setArmed(false), ARM_TIMEOUT_MS);
      return;
    }
    clearArmTimer();
    onConfirm();
  };

  // While pending the dialog is locked: Esc/backdrop/cancel are inert.
  const guardedClose = () => {
    if (pending) return;
    onClose();
  };

  const confirmButtonLabel = pending
    ? (pendingLabel ?? confirmLabel)
    : confirmMode === "two-stage" && armed
      ? (armedLabel ?? confirmLabel)
      : confirmLabel;

  const mergedState = pending ? "deleting" : armed ? "armed" : dataState;

  return (
    <Modal
      open={open}
      onClose={guardedClose}
      hideClose
      size="md"
      role="alertdialog"
      dataTestId={dataTestId}
      dataState={mergedState}
      icon={
        <div
          className={cn(
            "grid size-[52px] place-items-center rounded-[14px]",
            blockedReason ? "bg-amber-50" : "bg-red-50",
          )}
        >
          {blockedReason ? (
            <AlertTriangle className="size-[26px] text-amber-600" aria-hidden />
          ) : (
            <Trash2 className="size-[26px] text-error" aria-hidden />
          )}
        </div>
      }
      title={title}
      description={description}
      footer={
        blockedReason ? (
          <Button
            variant="ghost"
            shape="rounded"
            fullWidth
            onClick={guardedClose}
          >
            {cancelLabel ?? tc("actions.close")}
          </Button>
        ) : (
          <>
            <Button
              variant="danger"
              shape="rounded"
              fullWidth
              loading={pending}
              disabled={!ready}
              onClick={activate}
              className={cn(
                confirmMode === "two-stage" &&
                  armed &&
                  "ring-2 ring-error ring-offset-2",
              )}
              data-armed={armed || undefined}
              data-testid={confirmTestId}
            >
              {confirmButtonLabel}
            </Button>
            <Button
              variant="ghost"
              shape="rounded"
              fullWidth
              onClick={guardedClose}
              disabled={pending}
            >
              {cancelLabel ?? tc("actions.cancel")}
            </Button>
          </>
        )
      }
    >
      <div
        className="flex flex-col gap-3"
        // Any interaction other than the confirm button disarms a two-stage arm.
        onPointerDownCapture={() => {
          if (armed) disarm();
        }}
      >
        {loading && (
          <div className="flex flex-col gap-2" aria-hidden>
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-5 w-1/2" />
          </div>
        )}

        {!loading && blockedReason && (
          <div
            data-testid={blockedTestId}
            className="rounded-[14px] border border-amber-200 bg-amber-50 px-4 py-3.5 text-[13.5px] leading-relaxed text-amber-800"
          >
            {blockedReason}
          </div>
        )}

        {!loading && !blockedReason && (impact?.length ?? 0) > 0 && (
          <ul className="flex flex-col gap-2">
            {impact!.map((row, i) => (
              <li
                key={i}
                className="flex items-start gap-2.5 rounded-[11px] border border-subtle bg-surface/50 px-3.5 py-2.5 text-[13.5px]"
              >
                {row.icon && (
                  <span className="mt-0.5 shrink-0 text-muted" aria-hidden>
                    {row.icon}
                  </span>
                )}
                <span className="text-muted-strong">
                  <b className="font-extrabold text-ink">{row.lead}</b>{" "}
                  {row.consequence}
                </span>
              </li>
            ))}
          </ul>
        )}

        {!loading && !blockedReason && confirmMode === "type-to-confirm" && (
          <div>
            {typeLabel && <Label htmlFor={inputId}>{typeLabel}</Label>}
            <Input
              id={inputId}
              ref={typeInputRef}
              data-testid={typeTestId}
              value={typed}
              disabled={pending}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && ready) {
                  e.preventDefault();
                  activate();
                }
              }}
              aria-describedby={error ? `${inputId}-error` : undefined}
              placeholder={confirmText}
            />
          </div>
        )}

        {children}

        {/* Error live region — assertive; focus moves here on failure. */}
        <p
          ref={errorRef}
          id={`${inputId}-error`}
          role="alert"
          aria-live="assertive"
          tabIndex={-1}
          className={cn(
            "text-[13px] font-bold text-red-600 outline-none",
            !error && "sr-only",
          )}
        >
          {error ?? ""}
        </p>
      </div>
    </Modal>
  );
}
