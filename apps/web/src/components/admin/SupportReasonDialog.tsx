"use client";

/**
 * B03 support access reason. learning-svc lets district and platform admins
 * through child-level routes only with an `x-support-reason`; this collects
 * that one-line reason before the view or action, caches it per learner for
 * the session, and hands callers the options to pass to the API layer.
 *
 *   const access = useSupportReason(learnerId, required);
 *   const opts = await access.ensureReason();   // null when the admin cancels
 *   if (opts) await pinTeacherObjective(learnerId, slug, input, opts);
 *   …render {access.dialog}
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Modal } from "@/components/primitives/Modal";
import { Button } from "@/components/primitives/Button";
import {
  SUPPORT_REASON_MAX,
  SUPPORT_REASON_MIN,
  cacheSupportReason,
  getCachedSupportReason,
  validateSupportReason,
  type SupportReasonProblem,
} from "@/lib/api/support-reason";
import type { SupportAccessOptions } from "@/lib/api/adaptive-learning";

export function SupportReasonDialog({
  open,
  onSubmit,
  onCancel,
}: {
  open: boolean;
  onSubmit: (reason: string) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("supportReason");
  const inputRef = React.useRef<HTMLTextAreaElement>(null);
  const [value, setValue] = React.useState("");
  const [problem, setProblem] = React.useState<SupportReasonProblem>(null);
  const errorId = React.useId();
  const inputId = React.useId();

  React.useEffect(() => {
    if (open) {
      setValue("");
      setProblem(null);
    }
  }, [open]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const p = validateSupportReason(value);
    setProblem(p);
    if (p === null) onSubmit(value.trim());
  }

  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={t("title")}
      description={t("body")}
      initialFocus={inputRef}
      dataTestId="support-reason-dialog"
      size="md"
    >
      <form onSubmit={submit} noValidate>
        <label htmlFor={inputId} className="mb-1 block text-[13px] font-semibold text-ink">
          {t("label")}
        </label>
        <textarea
          id={inputId}
          ref={inputRef}
          rows={2}
          required
          minLength={SUPPORT_REASON_MIN}
          maxLength={SUPPORT_REASON_MAX}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-invalid={problem !== null}
          aria-describedby={problem ? errorId : undefined}
          data-testid="support-reason-input"
          className="w-full rounded-lg border border-default bg-card px-3 py-2 text-[14px] text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        />
        {problem ? (
          <p id={errorId} role="alert" className="mt-1 text-[12px] font-semibold text-danger">
            {problem === "tooShort" ? t("tooShort", { min: SUPPORT_REASON_MIN }) : t("tooLong", { max: SUPPORT_REASON_MAX })}
          </p>
        ) : null}
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t("cancel")}
          </Button>
          <Button type="submit" data-testid="support-reason-continue">
            {t("continue")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function useSupportReason(learnerId: string, required: boolean) {
  const [reason, setReason] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState(false);
  const pending = React.useRef<((opts: SupportAccessOptions | null) => void) | null>(null);

  React.useEffect(() => {
    setReason(required ? getCachedSupportReason(learnerId) : null);
  }, [learnerId, required]);

  const ensureReason = React.useCallback((): Promise<SupportAccessOptions | null> => {
    if (!required) return Promise.resolve({});
    const cached = reason ?? getCachedSupportReason(learnerId);
    if (cached) return Promise.resolve({ supportReason: cached });
    return new Promise((resolve) => {
      pending.current = resolve;
      setOpen(true);
    });
  }, [required, reason, learnerId]);

  const settle = (opts: SupportAccessOptions | null) => {
    setOpen(false);
    pending.current?.(opts);
    pending.current = null;
  };

  const dialog = (
    <SupportReasonDialog
      open={open}
      onCancel={() => settle(null)}
      onSubmit={(r) => {
        cacheSupportReason(learnerId, r);
        setReason(r);
        settle({ supportReason: r });
      }}
    />
  );

  return {
    /** True when the viewer must give a reason before child-level reads. */
    blocked: required && reason === null,
    options: (required && reason ? { supportReason: reason } : {}) as SupportAccessOptions,
    ensureReason,
    dialog,
  };
}
