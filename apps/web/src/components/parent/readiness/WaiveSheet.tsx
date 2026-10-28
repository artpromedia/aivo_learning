"use client";

/**
 * WaiveSheet (design doc 05): reason picker + optional note, the consequence
 * sentence, and the reversible note. Focus-trapped dialog; ESC/cancel keeps
 * everything; the confirm is server-confirmed by the caller (no optimistic
 * success).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

const REASONS = ["reasonUnavailable", "reasonEnough", "reasonOther"] as const;
export type WaiveReasonKey = (typeof REASONS)[number];

export function WaiveSheet({
  open,
  learnerName,
  memberName,
  busy,
  error,
  onConfirm,
  onClose,
}: {
  open: boolean;
  learnerName: string;
  memberName: string | null;
  busy: boolean;
  error: string | null;
  /** reason = the picked reason label (EN-canonical id) + optional free text. */
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const t = useTranslations("parent.readiness.waiveSheet");
  const [reason, setReason] = React.useState<WaiveReasonKey>("reasonUnavailable");
  const [note, setNote] = React.useState("");
  const panelRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    panelRef.current?.querySelector<HTMLElement>("input, button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && panelRef.current) {
        // Minimal focus trap: keep tabbing inside the sheet.
        const focusables = panelRef.current.querySelectorAll<HTMLElement>(
          'button, input, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-ink/40 px-4" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="waive-sheet-title"
        className="w-full max-w-[480px] rounded-[20px] bg-card p-6 shadow-card"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="waive-sheet-title" className="font-heading text-[19px] font-bold text-ink">
            {t("title")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("cancel")}
            className="rounded-[8px] p-1.5 text-muted hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
        {memberName && <p className="mt-1 text-[13.5px] font-bold text-muted-strong">{memberName}</p>}

        <fieldset className="mt-4">
          <legend className="text-[13px] font-extrabold text-ink-2">{t("reasonLabel")}</legend>
          <div className="mt-2 space-y-2">
            {REASONS.map((r) => (
              <label
                key={r}
                className={cn(
                  "flex cursor-pointer items-center gap-2.5 rounded-[12px] border-[1.5px] px-3.5 py-2.5 text-[13.5px] font-bold text-ink",
                  reason === r ? "border-primary bg-primary/5" : "border-default bg-card hover:bg-surface",
                )}
              >
                <input
                  type="radio"
                  name="waive-reason"
                  checked={reason === r}
                  onChange={() => setReason(r)}
                  className="size-4 accent-[var(--color-primary,var(--brand-600))]"
                />
                {t(r)}
              </label>
            ))}
          </div>
        </fieldset>

        <label className="mt-3.5 block">
          <span className="text-[13px] font-extrabold text-ink-2">{t("noteLabel")}</span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            maxLength={300}
            className="mt-1.5 w-full rounded-xl border border-subtle bg-card px-3.5 py-2.5 text-sm text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
        </label>

        <div className="mt-4 rounded-[12px] border border-amber-200 bg-amber-50 px-3.5 py-2.5">
          <p className="text-[13px] font-bold text-amber-800">{t("consequence", { learner: learnerName })}</p>
          <p className="mt-1 text-[12px] font-semibold text-amber-700">{t("reversible")}</p>
        </div>

        {error && (
          <p role="alert" className="mt-3 rounded-[10px] border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] font-bold text-red-700">
            {error}
          </p>
        )}

        <div className="mt-5 flex flex-wrap justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-[12px] border border-default px-4 py-2.5 text-[13.5px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t("cancel")}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onConfirm(note.trim() ? `${t(reason)} — ${note.trim()}` : t(reason))}
            className="rounded-[12px] bg-gradient-primary px-4 py-2.5 font-heading text-[13.5px] font-semibold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("confirm")}
          </button>
        </div>
      </div>
    </div>
  );
}
