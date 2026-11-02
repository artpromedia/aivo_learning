"use client";

import { useTranslations } from "next-intl";
import type { MutationReceipt } from "@/lib/api/mutation-receipt";

export function MutationReceiptPanel({ receipt }: { receipt: MutationReceipt | null }) {
  const t = useTranslations("accessMutations.receipt");
  return <section aria-label={t("title")} aria-live="polite" className="rounded-lg border border-default bg-card p-4 text-sm">
    <h2 className="mb-3 font-bold">{t("title")}</h2>
    {receipt ? <>
      <dl className="grid gap-2 sm:grid-cols-2">
        <div><dt className="font-bold">{t("operationId")}</dt><dd>{receipt.operationId}</dd></div>
        <div><dt className="font-bold">{t("actor")}</dt><dd>{receipt.actor.displayName ?? t("actorUnknown")}</dd></div>
        <div><dt className="font-bold">{t("audit")}</dt><dd>{t(`auditStates.${receipt.auditStatus ?? "unknown"}`)}</dd></div>
        <div><dt className="font-bold">{t("delivery")}</dt><dd>{t(`deliveryStates.${receipt.deliveryStatus ?? "unknown"}`)}</dd></div>
      </dl>
      {receipt.receiptPath ? <a href={receipt.receiptPath} className="mt-3 inline-flex min-h-6 items-center font-bold text-primary underline focus-visible:ring-2 focus-visible:ring-primary">{t("open")}</a> : null}
    </> : <p role="status">{t("unavailable")}</p>}
  </section>;
}
