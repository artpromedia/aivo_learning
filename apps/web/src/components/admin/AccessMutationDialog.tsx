"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { Modal } from "@/components/primitives/Modal";
import { Button } from "@/components/primitives/Button";
import { useStepUpMutation } from "./useStepUpMutation";
import type { MutationReceipt } from "@/lib/api/mutation-receipt";

export function AccessMutationDialog({ id, kind, schoolId, onClose, onSuccess }: {
  id: string; kind: "district" | "school" | "invite"; schoolId?: string | null;
  onClose: () => void; onSuccess: (receipt: MutationReceipt | null) => void;
}) {
  const t = useTranslations("accessMutations");
  const stepUp = useStepUpMutation();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const invalidReason = reason.trim().length > 500;
  const title = t(kind === "invite" ? "revoke" : "deactivate");
  async function confirm() {
    if (busy) return;
    if (invalidReason) { setError(t("reasonInvalid")); return; }
    setBusy(true); setError(null);
    const result = await stepUp.run<{ receipt: MutationReceipt | null }>(title, (options) => {
      if (kind === "invite") return api.revokeSchoolTeacherInvite(id, schoolId, options);
      const body = { ...options, reason: reason.trim() || undefined };
      return kind === "district" ? api.deactivateDistrictStaff(id, body) : api.deactivateSchoolTeacher(id, schoolId, body);
    });
    setBusy(false);
    if (result.status === "success" && result.data) { onSuccess(result.data.receipt); onClose(); }
    else if (result.error?.code !== "STEP_UP_CANCELLED") {
      const code = result.error?.code ?? "";
      setError(t.has(`errors.${code}`) ? t(`errors.${code}`) : t("failed"));
    }
  }
  return <>
    <Modal open={!stepUp.node} title={title} description={t(kind === "invite" ? "revokeBody" : "deactivateBody")} onClose={() => { if (!busy) onClose(); }}
      footer={<>
        <Button variant="danger" shape="rounded" onClick={() => void confirm()} disabled={busy}>{busy ? t("working") : title}</Button>
        <Button variant="ghost" shape="rounded" onClick={onClose} disabled={busy}>{t("cancel")}</Button>
      </>}>
      {kind !== "invite" ? <div>
        <label htmlFor="access-mutation-reason" className="block text-sm font-bold">{t("reason")}</label>
        <textarea id="access-mutation-reason" value={reason} maxLength={500} disabled={busy}
          onChange={(e) => { setReason(e.target.value); setError(null); }} aria-invalid={invalidReason}
          aria-describedby="access-mutation-counter access-mutation-error"
          className="mt-2 min-h-24 w-full rounded-input border border-default bg-card p-3 text-sm focus-visible:ring-2 focus-visible:ring-primary" />
        <p id="access-mutation-counter" className="text-xs text-muted">{t("counter", { count: reason.length, max: 500 })}</p>
      </div> : null}
      <p id="access-mutation-error" role={error ? "alert" : undefined} className="mt-2 text-sm text-error">{error}</p>
    </Modal>
    {stepUp.node}
  </>;
}
