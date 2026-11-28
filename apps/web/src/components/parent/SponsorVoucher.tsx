"use client";
import { useTranslations } from "next-intl";
import { useSponsorVoucher } from "@/lib/api/useSponsorVoucher";

export function SponsorVoucher({ learnerId, refresh, initialCode }: { learnerId: string; refresh: () => void; initialCode?: string }) {
  const t = useTranslations("familyVoucher");
  const v = useSponsorVoucher(learnerId, refresh, initialCode);
  const disabled = v.busy || !v.code.trim() || (v.required && !v.attested);
  const message = v.receipt?.status === "redeemed" ? t("coverage", { name: v.receipt.sponsorName, tier: v.receipt.planId })
    : v.receipt?.status === "waitlisted" ? t("waitlist", { name: v.receipt.sponsorName, position: v.receipt.position })
    : v.failed ? t("failed") : "";
  return <form className="space-y-3 rounded-lg border border-default bg-card p-4" onSubmit={event => { event.preventDefault(); void v.redeem(); }}>
    <h3 className="font-bold">{t("title")}</h3>
    <h4 className="font-semibold">{t("privacyTitle")}</h4><p>{t("privacy")}</p>
    <label className="block">{t("code")}<input className="block rounded border border-default p-2" value={v.code}
      disabled={v.busy || !!v.receipt} onChange={event => v.edit(event.target.value)} /></label>
    {v.required && <label className="block"><input type="checkbox" checked={v.attested} disabled={v.busy}
      onChange={event => v.setAttested(event.target.checked)} /> {v.prompt || t("attest")}</label>}
    {!v.receipt && <button type="submit" className="min-h-11 rounded-lg bg-primary px-4 font-bold text-white" disabled={disabled}>{t("redeem")}</button>}
    {message && <p role="status">{message}</p>}
  </form>;
}
