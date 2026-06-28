"use client";

import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/primitives";

export interface ConfirmConfig {
  title: string;
  body?: string;
  confirmLabel?: string;
  tone?: "danger" | "neutral";
  /** Require a reason recorded in the audit log (suspend / refund / impersonate / revoke). */
  needReason?: boolean;
  reasonPlaceholder?: string;
  onConfirm: (reason?: string) => void | Promise<void>;
}

/**
 * Confirmation dialog with optional audit-reason capture. Gate every destructive
 * or sensitive mutation through this; pass the captured reason to the mutation so
 * it lands in the audit event. The mutation itself must still enforce step-up +
 * authorization server-side.
 */
export function ConfirmDialog({ config, onClose }: { config: ConfirmConfig | null; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  if (!config) return null;

  const danger = config.tone !== "neutral";
  const reasonOk = !config.needReason || reason.trim().length > 2;

  async function confirm() {
    if (!reasonOk) return;
    setBusy(true);
    try {
      await config!.onConfirm(config!.needReason ? reason : undefined);
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm" onClick={onClose}>
      <div className="w-[min(520px,100%)] rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start gap-3">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${danger ? "border-red-200 bg-red-50 text-red-700" : "border-amber-200 bg-amber-50 text-amber-700"}`}>
            <AlertTriangle className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-heading text-lg font-semibold text-ink">{config.title}</h2>
            {config.body ? <p className="mt-1 text-[13px] leading-snug text-slate-500">{config.body}</p> : null}
          </div>
        </div>

        {config.needReason ? (
          <label className="block">
            <span className="mb-1.5 block text-xs font-bold text-slate-600">Reason (required — recorded in the audit log)</span>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder={config.reasonPlaceholder ?? "e.g. Ticket SUP-0000 — policy violation"}
              className="w-full resize-y rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
            />
          </label>
        ) : (
          <p className="text-[13px] text-slate-500">This action is recorded in the audit log.</p>
        )}

        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant={danger ? "danger" : "primary"} disabled={!reasonOk || busy} onClick={confirm}>
            {busy ? "Working…" : config.confirmLabel ?? "Confirm"}
          </Button>
        </div>
      </div>
    </div>
  );
}
