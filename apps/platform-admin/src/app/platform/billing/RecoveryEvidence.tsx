"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { platformRecoveryStateSchema, type PlatformRecoveryState } from "@aivo/admin-contracts";
import { bffGetWithSupportReason } from "@/lib/platform-api/support-reason-read";

export function RecoveryEvidence({tenantId,subscriptionId}:{tenantId:string;subscriptionId:string}) {
  const t = useTranslations("platformB.billing.notice");
  const [state,setState] = useState<PlatformRecoveryState | null>();
  const [busy,setBusy] = useState(false);
  return (
    <details className="min-w-40 max-w-72 whitespace-normal text-start" onClick={(e) => e.stopPropagation()}>
      <summary className="cursor-pointer py-3 font-semibold underline">{t("title")}</summary>
      <form onSubmit={async (event) => {
        event.preventDefault();
        const reason = String(new FormData(event.currentTarget).get("purpose") ?? "").trim();
        if (busy || reason.length < 3) return;
        setBusy(true);
        setState(undefined);
        const result = await bffGetWithSupportReason(
          `billing/api/billing/admin/tenants/${encodeURIComponent(tenantId)}/subscriptions/${encodeURIComponent(subscriptionId)}/recovery-notice`,
          reason, () => null, (body) => platformRecoveryStateSchema.parse(body),
        );
        setState(result.status === "success" ? result.data : null);
        setBusy(false);
      }}>
        <label>{t("reason")}
          <input className="block min-h-11 w-full rounded border border-slate-600 px-2" name="purpose" required minLength={3} maxLength={500} />
        </label>
        <button type="submit" disabled={busy} className="min-h-11 py-2 font-semibold underline">{t("inspect")}</button>
      </form>
      <div role="status">
        {state !== undefined && <p>{t(state?.state === "ok" && state.data ? state.data.state :
          state?.state === "not_configured" ? "blocked" : "unavailable")}</p>}
        {state?.data?.state === "delivered" && state.data.deliveryAt &&
          <time dateTime={state.data.deliveryAt}>{state.data.deliveryAt}</time>}
      </div>
    </details>
  );
}
