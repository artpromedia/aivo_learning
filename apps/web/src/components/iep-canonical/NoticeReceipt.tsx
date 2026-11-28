"use client";

import { useTranslations } from "next-intl";
import type { FamilyOverviewNoticeWire } from "@/lib/api/iepCanonical";
import { useNoticeReceipt } from "@/lib/iep/useNoticeReceipt";

export function NoticeReceipt({ learnerId, notice, refresh }: { learnerId: string; notice: FamilyOverviewNoticeWire; refresh: () => void }) {
  const t = useTranslations("iep.familyNoticeReceipt");
  const receipt = useNoticeReceipt(learnerId, notice, refresh);
  if (!receipt.available) return null;
  return <div className="grid gap-2">
    {notice.issuedAt && <p>{t("issuedDate", { date: notice.issuedAt.slice(0, 10) })}</p>}
    <p>{t("purpose")}</p>
    {receipt.recorded ? <p role="status">{t("recorded")}</p> :
      <button type="button" disabled={receipt.disabled} className="min-h-11 rounded-md border border-default px-3 text-action"
        onClick={() => void receipt.acknowledge()}>{t(receipt.label)}</button>}
    {receipt.failed && <p role="alert">{t("error")}</p>}
  </div>;
}
