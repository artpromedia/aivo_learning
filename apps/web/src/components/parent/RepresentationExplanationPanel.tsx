"use client";

import { useTranslations } from "next-intl";
import type { RepresentationExplanation } from "@/lib/api/explanations";

export function RepresentationExplanationPanel({ value }: { value: RepresentationExplanation | null }) {
  const t = useTranslations("redteamD01.representationExplanation");
  const kinds = useTranslations("redteamD01.representation");
  const kindLabels: Record<string, string> = { nature_example: kinds("nature"), plain_example: kinds("plain"), another_example: kinds("another"), simplify_words: kinds("simplifyWords"), show_me: kinds("show"), read_aloud: kinds("read"), break: kinds("break") };
  return (
    <section className="mt-4 rounded-xl border border-default p-4" aria-label={t("title")}>
      <h3 className="font-bold text-ink">{t("title")}</h3>
      {!value ? <p className="mt-2 text-sm text-muted">{t("unavailable")}</p> : <div className="mt-2 space-y-2 text-sm text-ink-2">
        <p>{t("reportAsOf")}: {value.asOf}</p>
        <p>{t("profileFreshness")}: {t(value.profileFreshness.status)} · {t("profileAsOf")}: {value.profileFreshness.asOf ?? t("unknown")}</p>
        {value.deliveries.length === 0 ? <p>{t("empty")}</p> : <ul className="space-y-3">{value.deliveries.map((delivery, index) => <li key={`${delivery.requestId}:${index}`} className="rounded-lg bg-surface p-3">
          <p className="font-semibold">{delivery.objectiveLabel} — {Object.prototype.hasOwnProperty.call(kindLabels, delivery.kind) ? kindLabels[delivery.kind] : delivery.kind}</p>
          <p>{t(delivery.status)} · {t("requestedBy")}: {t(delivery.requestedBy)}</p>
          {delivery.deliveredAt ? <p>{t("deliveredAt")}: {delivery.deliveredAt}</p> : null}
          {delivery.failureCode ? <p>{t("failureCode")}: {delivery.failureCode}</p> : null}
          {delivery.reasons.length ? <div><p>{t("reasons")}:</p><ul>{delivery.reasons.map((reason, i) => <li key={`${reason.code}:${i}`}>{reason.label}</li>)}</ul></div> : null}
        </li>)}</ul>}
        {value.missingEvidence.length ? <div><p>{t("missingEvidence")}:</p><ul>{value.missingEvidence.map((item, i) => <li key={`${item.code}:${i}`}>{item.label}</li>)}</ul></div> : null}
      </div>}
    </section>
  );
}
