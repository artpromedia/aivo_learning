"use client";

import { useState } from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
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
  const [tab, setTab] = useState<"alerts" | "audit">("alerts");
  const [acks, setAcks] = useState<Record<string, string>>({});

  return (
    <>
      <div className="mb-4 inline-flex rounded-xl border border-plane-200 bg-white p-1">
        {(
          [
            { key: "alerts", label: `Alerts ${alerts.length}` },
            { key: "audit", label: "Audit log" },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            aria-pressed={tab === t.key}
            className={cn(
              "rounded-lg px-4 py-1.5 text-[13px] font-bold transition",
              tab === t.key ? "bg-aivo-primary text-white shadow-sm" : "text-slate-500 hover:text-slate-700",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "alerts" ? (
        <section className="rounded-[20px] border border-plane-200 bg-white shadow-sm">
          {inputsDown.length > 0 ? (
            <div className="border-b border-amber-200 bg-amber-50 px-5 py-3 text-[12.5px] font-bold text-amber-800">
              ▲ Some alert inputs could not be read: {inputsDown.join(", ")}. Conditions from those
              feeds may exist unseen — this list is PARTIAL, not clear.
            </div>
          ) : null}
          {alerts.length === 0 ? (
            <div className="px-5 py-10 text-center text-[13.5px] font-semibold text-slate-400">
              {inputsDown.length > 0
                ? "No conditions visible from the feeds that responded."
                : "No open conditions — every derived check is clear."}
            </div>
          ) : (
            <ul className="divide-y divide-plane-50">
              {alerts.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                  <IntelBadge tone={SEV_TONE[a.severity]}>{a.severity}</IntelBadge>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-ink">{a.title}</div>
                    <div className="mt-0.5 text-[12.5px] font-semibold text-slate-500">{a.detail}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <MonoCode className="rounded bg-plane-100 px-1.5 py-0.5">{a.conditionCode}</MonoCode>
                      {a.since ? (
                        <span className="text-[11px] font-semibold text-slate-400">since {a.since.slice(0, 16).replace("T", " ")}</span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link
                      href={a.href}
                      className="rounded-xl border border-plane-200 px-3.5 py-1.5 text-[12.5px] font-bold text-slate-600 hover:bg-plane-50"
                    >
                      Open console
                    </Link>
                    {acks[a.id] ? (
                      <span className="text-[12px] font-bold text-emerald-700">✓ Seen by {acks[a.id]}</span>
                    ) : (
                      <button
                        type="button"
                        title="Records who saw this alert in THIS session only — no durable acknowledgement store exists yet, and acknowledging never silences the condition."
                        onClick={() => setAcks((m) => ({ ...m, [a.id]: operatorName }))}
                        className="rounded-xl bg-aivo-primary px-3.5 py-1.5 text-[12.5px] font-bold text-white hover:bg-aivo-primary-dark"
                      >
                        Acknowledge
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <ConsoleFooter>
            <span>
              Alerts are derived from live reads and clear only when their condition clears —
              acknowledgement never silences a condition.
            </span>
            <span>Session-local acknowledgements (no alerts-svc yet) · deep links go to the owning console</span>
          </ConsoleFooter>
        </section>
      ) : (
        <section className="rounded-[20px] border border-plane-200 bg-white shadow-sm">
          <div className="flex items-center gap-2 border-b border-plane-100 px-5 py-3">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-extrabold text-emerald-700 ring-1 ring-inset ring-emerald-200">
              <ShieldCheck className="h-3 w-3" aria-hidden /> Hash-chained
            </span>
            <span className="text-[12px] font-semibold text-slate-400">
              Append-only — the same feed the Global audit console reads. Exports are
              Legal/Compliance-approved signed archives; the request itself is logged.
            </span>
          </div>
          {audit.length === 0 ? (
            <div className="px-5 py-10 text-center text-[13.5px] font-semibold text-slate-400">
              No audit entries readable from this session.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-[13px]">
                <thead>
                  <tr className="border-b border-plane-100 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                    <th className="py-2.5 pl-5 pr-3">When (UTC)</th>
                    <th className="py-2.5 pr-3">Actor</th>
                    <th className="py-2.5 pr-3">Action</th>
                    <th className="py-2.5 pr-3">Target</th>
                    <th className="py-2.5 pr-5">Outcome</th>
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
            <span>Source: admin-svc audit log (hash-chained, append-only)</span>
            <span>Request export via the Exports console — Legal/Compliance approval required</span>
          </ConsoleFooter>
        </section>
      )}
    </>
  );
}
