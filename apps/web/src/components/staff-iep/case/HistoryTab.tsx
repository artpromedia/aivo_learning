"use client";

/**
 * W4 §5.9 History & Notices tab — the real version timeline (every version
 * row the plane returned, with its own state, reason, and dates) and the
 * notices ledger with `PwnBuilder` entry links for prior-written-notice
 * carriers.
 *
 * NOT shipped, deliberately: a per-channel delivery-receipts section (the
 * ledger has no delivery-channel tracking — only a single delivery state
 * per notice, which IS rendered), a "Compare versions" control (no version
 * comparison surface exists in this workstream), and an audit-event count
 * (no audit read model is exposed to the client). Absent, not faked.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations, useLocale } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { Pill } from "@/components/iep-canonical/Pill";
import { DELIVERY_STATE_META, NOTICE_TYPE_LABELS, VERSION_BANNER_META } from "@/components/iep-canonical/tokens";
import type { CaseRecord } from "./caseRecord";
import { fmtDate } from "./fmt";

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-card border border-default bg-card p-3.5">
      <h2 className="text-[12px] font-extrabold uppercase tracking-wide text-muted">{title}</h2>
      <div className="mt-2.5">{children}</div>
    </section>
  );
}

export function HistoryTab({ record }: { record: CaseRecord }) {
  const t = useTranslations("staffIep.case.history");
  const locale = useLocale();
  const tCommon = useTranslations("common");
  const errorText = useErrorText();
  const tCase = useTranslations("staffIep.case");

  return (
    <div className="flex flex-col gap-3.5">
      <Card title={t("versions")}>
        {!record.versions.ok ? (
          <p className="text-[12px] font-semibold text-muted" role="status">
            {tCase("sliceUnavailable", { section: t("versions"), reason: errorText(record.versions.error, tCommon("states.errorBody")) })}
          </p>
        ) : record.versions.data.length === 0 ? (
          <p className="text-[12.5px] font-semibold text-muted">{t("versionsEmpty")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {record.versions.data.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] font-semibold text-ink-2">
                <span className="flex items-center gap-2">
                  <Pill visual={VERSION_BANNER_META[v.state] ?? VERSION_BANNER_META.historical} />
                  <span className="font-bold text-ink">{t("versionLabel", { number: v.versionNumber })}</span>
                  <span className="text-[11.5px] text-muted">{v.reason.replace(/_/g, " ")}</span>
                </span>
                <span className="text-[11px] font-bold text-muted">
                  {v.activatedAt
                    ? t("activatedOn", { date: fmtDate(v.activatedAt, locale) ?? v.activatedAt })
                    : v.supersededAt
                      ? t("supersededOn", { date: fmtDate(v.supersededAt, locale) ?? v.supersededAt })
                      : v.effectiveStart
                        ? t("effectiveFrom", { date: fmtDate(v.effectiveStart, locale) ?? v.effectiveStart })
                        : t("notYetActivated")}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={t("notices")}>
        {!record.notices.ok ? (
          <p className="text-[12px] font-semibold text-muted" role="status">
            {tCase("sliceUnavailable", { section: t("notices"), reason: errorText(record.notices.error, tCommon("states.errorBody")) })}
          </p>
        ) : record.notices.data.length === 0 ? (
          <p className="text-[12.5px] font-semibold text-muted">{t("noticesEmpty")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {record.notices.data.map((n) => (
              <li key={n.id} className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] font-semibold text-ink-2">
                <span className="flex min-w-0 items-center gap-2">
                  <Pill visual={DELIVERY_STATE_META[n.deliveryState] ?? DELIVERY_STATE_META.draft} />
                  <span className="min-w-0 font-bold text-ink">{NOTICE_TYPE_LABELS[n.noticeType] ?? n.noticeType.replace(/_/g, " ")}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="text-[11px] font-bold text-muted">
                    {n.issuedAt ? t("issuedOn", { date: fmtDate(n.issuedAt, locale) ?? n.issuedAt }) : t("notIssued")}
                  </span>
                  {n.noticeType === "prior_written_notice" ? (
                    <Link
                      href={`/learners/${encodeURIComponent(record.learnerId)}/iep/notices/${encodeURIComponent(n.id)}`}
                      className="text-[11.5px] font-extrabold text-primary underline underline-offset-2"
                    >
                      {t("openPwn")}
                    </Link>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2.5 border-t border-default pt-2 text-[11.5px] font-semibold text-muted">{t("deliveryNote")}</p>
      </Card>
    </div>
  );
}
