"use client";

/**
 * W4 §7.6 — the shared honest permission screen for the staff IEP
 * subroutes. Rendered ONLY when the canonical plane actually answered 403
 * (`isPermissionDenied`), i.e. iep-svc denied the caller's relationship to
 * this learner — which server-side also writes the hash-chained
 * `IEP_ACCESS_DENIED` audit event (services/iep-svc/src/lib/authz.ts →
 * lib/audit.ts). The "this attempt was logged" line is therefore a true
 * statement about the server, not theater.
 *
 * NOT shipped from §7.6 (recorded): the "Request access" action — no
 * access-request endpoint exists on the canonical plane, so no button is
 * rendered for it. The only affordance is the real link back to the
 * caller's own caseload.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Lock } from "lucide-react";

export function StaffIepPermissionDenied() {
  const t = useTranslations("staffIep.author.denied");
  return (
    <div role="alert" className="mx-auto mt-10 max-w-[440px] rounded-[16px] border border-default bg-card px-7 py-8 text-center shadow-card">
      <div className="mx-auto mb-3.5 grid size-14 place-items-center rounded-full bg-primary/10">
        <Lock className="size-6 text-primary" aria-hidden />
      </div>
      <h1 className="font-heading text-[17px] font-extrabold text-ink">{t("title")}</h1>
      <p className="mx-auto mt-2 max-w-[36ch] text-[13px] leading-relaxed text-muted">{t("body")}</p>
      <div className="mt-5 flex justify-center">
        <Link
          href="/staff/me/caseload"
          className="inline-flex min-h-[44px] items-center rounded-pill border border-default bg-card px-5 text-[13px] font-extrabold text-ink-2 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {t("backToCaseload")}
        </Link>
      </div>
      <p className="mt-4 text-[11px] font-semibold text-muted">{t("logged")}</p>
    </div>
  );
}
