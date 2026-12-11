"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { platformPilotStateSchema, type PlatformPilotState } from "@aivo/admin-contracts";
import { bffGetWithSupportReason } from "@/lib/platform-api/support-reason-read";

export function PilotEvidence({ tenantId, reason }: {tenantId: string; reason: string | null}) {
  const t = useTranslations("platformB.pilots.lifecycle");
  const [state, setState] = useState<PlatformPilotState | null>();
  useEffect(() => {
    let current = true;
    setState(undefined);
    void bffGetWithSupportReason(
      `billing/api/billing/admin/tenants/${encodeURIComponent(tenantId)}/pilot-lifecycle`,
      reason, () => null, (body) => platformPilotStateSchema.parse(body),
    ).then((result) => {
      if (current) setState(result.status === "success" ? result.data : null);
    });
    return () => { current = false; };
  }, [tenantId,reason]);
  const confirmed = state?.state === "ok" ? state.data : null;
  return (
    <section className="mt-5 border-t border-plane-200 pt-4 text-sm" role="status">
      <h3 className="font-bold">{t("title")}</h3>
      {confirmed ? <>
        <p>{t(confirmed.state)}</p>
        <bdi dir="ltr" className="break-all font-mono text-xs">{confirmed.subscriptionId}</bdi>
        {confirmed.expiresAt && <time className="block" dateTime={confirmed.expiresAt}>{confirmed.expiresAt}</time>}
        {confirmed.state === "active" && <p className="mt-2">{t("blocked")}</p>}
      </> : <p>{t(state === undefined ? "checking" : state?.state === "empty" ? "unverified" : "unavailable")}</p>}
    </section>
  );
}
