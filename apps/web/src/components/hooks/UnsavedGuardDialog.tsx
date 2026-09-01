"use client";

import * as React from "react";
import { AlertTriangle } from "lucide-react";
import { useTranslations } from "next-intl";
import { Modal } from "@/components/primitives/Modal";
import { Button } from "@/components/primitives/Button";
import type { UnsavedGuard } from "./useUnsavedGuard";

/**
 * Keep editing / Discard dialog for `useUnsavedGuard` (AC-11). Keep editing
 * is the default-focused, primary-styled action; Esc keeps editing too — the
 * destructive path is always the explicit one.
 */
export function UnsavedGuardDialog({ guard, body }: { guard: UnsavedGuard; body?: string }) {
  const t = useTranslations("common");
  // Default focus lands here via the Modal's own single on-open focus pass —
  // never via a timer racing the Modal's rAF (that race is exactly how the
  // panel used to end up focused instead on a slow frame).
  const keepRef = React.useRef<HTMLButtonElement>(null);
  return (
    <Modal
      open={guard.confirming}
      onClose={guard.keepEditing}
      hideClose
      size="sm"
      role="alertdialog"
      dataTestId="teacher-form-discard-dialog"
      initialFocus={keepRef}
      icon={
        <div className="grid size-[52px] place-items-center rounded-[14px] bg-amber-50">
          <AlertTriangle className="size-[26px] text-amber-600" aria-hidden />
        </div>
      }
      title={t("unsaved.title")}
      description={body ?? t("unsaved.body")}
      footer={
        <>
          {/* Plain button: the Button primitive does not forward refs, and the
              Modal's initialFocus needs a real element ref to land on. */}
          <button
            ref={keepRef}
            type="button"
            data-testid="teacher-form-discard-keep"
            onClick={guard.keepEditing}
            className="inline-flex w-full min-h-[44px] items-center justify-center rounded-input bg-slate-900 px-[22px] py-3 font-heading text-base font-semibold text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("unsaved.keepEditing")}
          </button>
          <Button variant="ghost" shape="rounded" fullWidth onClick={guard.discard} data-testid="teacher-form-discard-discard">
            {t("unsaved.discard")}
          </Button>
        </>
      }
    />
  );
}
