"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Check, ShieldCheck } from "lucide-react";
import { ConsoleFooter, IntelBadge, MonoCode, type IntelTone } from "@/components/intel/IntelChrome";
import type { IntelAlert } from "@/lib/platform-api/intel";
import { cn } from "@/lib/cn";

const SEV_TONE: Record<IntelAlert["severity"], IntelTone> = {
  critical: "danger",
  warning: "warn",
  info: "info",
};

interface AuditRowLite {
  id: string;
  occurredAt: string;
  actor: string;
  action: string;
  target: string;
  outcome: string;
}

/**
 * Segmented Alerts / Audit view. Acknowledge marks who saw an alert in THIS
 * session only — there is no durable ack store yet (no alerts-svc), and the
 * chrome says so explicitly rather than pretending acknowledgements persist.
 * Acknowledging never silences the condition; alerts clear only when their
 * underlying condition clears.
 */
export function AlertsClient({
  alerts,
  inputsDown,
  audit,
  operatorName,
}: {
  alerts: IntelAlert[];
  inputsDown: string[];
  audit: AuditRowLite[];
  operatorName: string;
}) {
  const common = useTranslations("platformB.common");
  const t = useTranslations("platformB.intelPages.alerts");
  const [tab, setTab] = useState<"alerts" | "audit">("alerts");
  const [acks, setAcks] = useState<Record<string, string>>({});

  return (
    <>
      <div className="mb-4 inline-flex rounded-xl border border-plane-200 bg-white p-1">
        {(
          [
            { key: "alerts", label: t("tabs.alerts", { n: alerts.length }) },
            { key: "audit", label: t("tabs.audit") },
          ] as const
        ).map((tb) => (
          <button
            key={tb.key}
            type="button"
            onClick={() => setTab(tb.key)}
            aria-pressed={tab === tb.key}
            className={cn(
              "rounded-lg px-4 py-1.5 text-sm font-bold transition",
              tab === tb.key ? "bg-aivo-primary text-white " : "text-slate-500 hover:text-slate-700",
            )}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {tab === "alerts" ? (
        <section className="rounded-lg border border-plane-200 bg-white ">
          {inputsDown.length > 0 ? (
            <div className="border-b border-amber-200 bg-amber-50 px-5 py-3 text-xs font-bold text-amber-800">
              {t("partial", { inputs: inputsDown.join(", ") })}
            </div>
          ) : null}
          {alerts.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm font-semibold text-slate-500">
              {inputsDown.length > 0
                ? t("emptyPartial")
                : t("emptyClear")}
            </div>
          ) : (
            <ul className="divide-y divide-plane-50">
              {alerts.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                  <IntelBadge tone={SEV_TONE[a.severity]}>{a.severity}</IntelBadge>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-ink">{a.copy ? t(`derived.${a.copy.titleKey}`, a.copy.values) : common("unknown")}</div>
                    <div className="mt-0.5 text-xs font-semibold text-slate-500">{a.copy ? t(`derived.${a.copy.detailKey}`, a.copy.values) : common("unknown")}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <MonoCode className="rounded bg-plane-100 px-1.5 py-0.5">{a.conditionCode}</MonoCode>
                      {a.since ? (
                        <span className="text-xs font-semibold text-slate-500">{t("since", { at: a.since.slice(0, 16).replace("T", " ") })}</span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      href={a.href}
                      className="rounded-xl border border-plane-200 px-3.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-plane-50"
                    >
                      {t("openConsole")}
                    </Link>
                    {acks[a.id] ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700"><Check aria-hidden className="h-3 w-3" />{t("seenBy", { who: acks[a.id] })}</span>
                    ) : (
                      <button
                        type="button"
                        title={t("ackTitle")}
                        onClick={() => setAcks((m) => ({ ...m, [a.id]: operatorName }))}
                        className="rounded-xl bg-aivo-primary px-3.5 py-1.5 text-xs font-bold text-white hover:bg-aivo-primary-dark"
                      >
                        {t("acknowledge")}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <ConsoleFooter>
            <span>
              {t("footerDerived")}
            </span>
            <span>{t("footerSession")}</span>
          </ConsoleFooter>
        </section>
      ) : (
        <section className="rounded-lg border border-plane-200 bg-white ">
          <div className="flex items-center gap-2 border-b border-plane-100 px-5 py-3">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-extrabold text-emerald-700 ring-1 ring-inset ring-emerald-200">
              <ShieldCheck className="h-3 w-3" aria-hidden /> {t("audit.hashChained")}
            </span>
            <span className="text-xs font-semibold text-slate-500">
              {t("audit.intro")}
            </span>
          </div>
          {audit.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm font-semibold text-slate-500">
              {t("audit.empty")}
            </div>
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-label={common("tableRegion")}
              className="overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b border-plane-100 text-xs font-extrabold text-slate-500">
                    <th className="py-2.5 pl-5 pr-3">{t("audit.cols.when")}</th>
                    <th className="py-2.5 pr-3">{t("audit.cols.actor")}</th>
                    <th className="py-2.5 pr-3">{t("audit.cols.action")}</th>
                    <th className="py-2.5 pr-3">{t("audit.cols.target")}</th>
                    <th className="py-2.5 pr-5">{t("audit.cols.outcome")}</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.map((row) => (
                    <tr key={row.id} className="border-b border-plane-50">
                      <td className="py-2.5 pl-5 pr-3 tabular-nums text-slate-500">
                        {row.occurredAt.slice(0, 19).replace("T", " ")}
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-slate-600">{row.actor}</td>
                      <td className="py-2.5 pr-3 font-bold text-ink">{row.action}</td>
                      <td className="py-2.5 pr-3">
                        <MonoCode>{row.target}</MonoCode>
                      </td>
                      <td className="py-2.5 pr-5">
                        <IntelBadge tone={row.outcome === "success" ? "ok" : "danger"}>{row.outcome}</IntelBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <ConsoleFooter>
            <span>{t("audit.footerSource")}</span>
            <span>{t("audit.footerExport")}</span>
          </ConsoleFooter>
        </section>
      )}
    </>
  );
}
