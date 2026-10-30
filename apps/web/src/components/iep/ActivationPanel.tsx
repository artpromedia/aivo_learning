"use client";

import * as React from "react";
import { ShieldCheck, CheckCircle2 } from "lucide-react";
import * as api from "@/lib/api";
import type { IepActivationGateReport } from "@/lib/api";
import { useToast } from "@/components/primitives/Toast";
import { CheckRow } from "./lifecycle";

/**
 * The activation gate surface (ADR 0010): renders EVERY gate check — the
 * checklist is the anti-bypass surface and is never hidden. "Activate IEP"
 * appears only when the server says canActivate; a failed activation renders
 * the returned failed checks instead of pretending success.
 */
export function ActivationPanel({
  learnerId,
  gate,
  loading,
  onActivated,
}: {
  learnerId: string;
  gate: IepActivationGateReport | null | undefined;
  loading: boolean;
  onActivated: () => void;
}) {
  const { toast } = useToast();
  const [busy, setBusy] = React.useState(false);
  // A failed activate returns a fresh report — render it over the stale GET.
  const [override, setOverride] = React.useState<IepActivationGateReport | null>(null);
  const report = override ?? gate;

  const onActivate = async () => {
    setBusy(true);
    const res = await api.activateIep(learnerId);
    setBusy(false);
    if (res.status === "success" && res.data?.activated) {
      toast("IEP activated — prior version superseded.", { tone: "success" });
      setOverride(null);
      onActivated();
      return;
    }
    if (res.status === "success" && res.data?.report) {
      setOverride(res.data.report);
      toast("Activation blocked — see the failed checks.", { tone: "error" });
      return;
    }
    toast(res.error?.message ?? "Activation failed.", { tone: "error" });
  };

  return (
    <div className="rounded-[16px] border border-[#EEF0F4] bg-white p-5 shadow-[0_4px_14px_rgba(15,23,42,0.03)]">
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 font-heading text-[15px] font-bold text-slate-900">
          <ShieldCheck className="size-[18px] text-primary" aria-hidden /> Activation
        </div>
        {report?.canActivate && (
          <button type="button" disabled={busy} onClick={() => void onActivate()}
            className="inline-flex items-center gap-1.5 rounded-[11px] border-[1.5px] border-emerald-300 bg-emerald-50 px-4 py-2.5 text-[13px] font-extrabold text-emerald-700 hover:bg-emerald-100 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
            <CheckCircle2 className="size-[15px]" aria-hidden /> Activate IEP
          </button>
        )}
      </div>
      <p className="mb-2.5 text-[12.5px] leading-relaxed text-slate-400">
        The only path from approved to active. Every condition below must hold — there is no bypass.
      </p>
      <div aria-live="polite">
        {loading && !report && <div className="text-[12.5px] text-slate-400">Checking the activation gate…</div>}
        {!loading && !report && <div className="text-[12.5px] text-slate-400">The activation gate could not be evaluated right now.</div>}
        {report && (
          <div className="flex flex-col">
            {report.checks.map((c) => <CheckRow key={c.key} passed={c.passed} label={c.label} detail={c.detail} />)}
          </div>
        )}
      </div>
    </div>
  );
}
