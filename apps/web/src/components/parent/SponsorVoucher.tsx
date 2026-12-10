"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import { useSponsorVoucher } from "@/lib/api/useSponsorVoucher";

export function SponsorVoucher({ learnerId, refresh, initialCode }: { learnerId: string; refresh: () => void; initialCode?: string }) {
  const t = useTranslations("familyVoucher");
  const work = useTranslations("team.accept");
  const resultId = useId();
  const v = useSponsorVoucher(learnerId, refresh, initialCode);
  const disabled = v.busy || !v.code.trim() || (v.required && !v.attested);
  const message = v.receipt?.status === "redeemed" ? t("coverage", { name: v.receipt.sponsorName, tier: v.receipt.planId })
    : v.receipt?.status === "waitlisted" ? t("waitlist", { name: v.receipt.sponsorName, position: v.receipt.position })
    : v.failed ? t("failed") : "";

  return (
    <form
      className="aivo-access aivo-access-card mx-auto space-y-4 [overflow-wrap:anywhere]"
      onSubmit={event => { event.preventDefault(); void v.redeem(); }}
    >
      <h3 className="aivo-access-heading text-center">{t("title")}</h3>
      <div className="space-y-1 rounded-input bg-primary/5 px-4 py-3 text-start">
        <h4 className="font-bold">{t("privacyTitle")}</h4>
        <p>{t("privacy")}</p>
      </div>
      <label className="block text-start font-bold">
        {t("code")}
        <input
          className="aivo-access-field mt-2 block w-full px-3.5 py-3 font-normal"
          dir="ltr"
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="none"
          value={v.code}
          aria-invalid={v.failed || undefined}
          aria-describedby={v.failed ? resultId : undefined}
          disabled={v.busy || !!v.receipt}
          onChange={event => v.edit(event.target.value)}
        />
      </label>
      {v.required && (
        <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-input border border-default p-3 text-start">
          <input
            type="checkbox"
            className="mt-0.5 size-5 shrink-0 accent-primary"
            checked={v.attested}
            disabled={v.busy}
            onChange={event => v.setAttested(event.target.checked)}
          />
          <span aria-live="polite">{v.prompt || t("attest")}</span>
        </label>
      )}
      {!v.receipt && (
        <button type="submit" className="aivo-access-primary w-full px-4 py-3 disabled:opacity-60" disabled={disabled} aria-busy={v.busy}>
          {v.busy ? work("working") : t("redeem")}
        </button>
      )}
      {message && (
        <p id={resultId} role="status" className={v.failed ? "aivo-access-alert" : "aivo-access-status"}>
          {message}
        </p>
      )}
    </form>
  );
}
