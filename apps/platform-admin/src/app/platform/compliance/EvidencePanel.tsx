"use client";

import { useState } from "react";
import { Download, ShieldCheck } from "lucide-react";
import { Badge, Button } from "@/components/primitives";
import { DataProvenance } from "@/components/dashboard/DataProvenance";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { isReadable } from "@/lib/dashboard/provenance";
import { downloadEvidenceBundle, runEvidenceBundle } from "@/lib/platform-api";
import type { EvidenceBundleRow, OverviewReadState } from "@/lib/platform-api/types";

/**
 * SOC 2 evidence bundles — the REAL "Export evidence" flow (command-center
 * follow-up). Everything here is backed by admin-svc:
 *
 *   · list       GET  /compliance/evidence            (last 30 daily bundles)
 *   · generate   POST /compliance/evidence/run        (step-up `data:export`,
 *                                                      audited EVIDENCE_GENERATED)
 *   · download   GET  /compliance/evidence/:date      (step-up `data:export`,
 *                                                      audited EVIDENCE_DOWNLOADED)
 *
 * The step-up operation is `compliance.export` (ComplianceManage +
 * `data:export` scope); useStepUp opens the dialog on demand and the BFF
 * forwards the minted token. Every download is verified: the sha256 the
 * server recorded rides the response header and is compared against the
 * bundle row before we claim success. Rendered for compliance MANAGERS
 * (doc-03: Platform Super Admin + Security & Trust) — exactly the wire roles
 * admin-svc's evidence routes enforce, so no family ever sees controls that
 * would 403.
 */
const fmtSize = (bytes: number): string =>
  bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const summaryLine = (summary: Record<string, number>): string =>
  Object.entries(summary)
    .map(([k, v]) => `${k.replace(/([A-Z])/g, " $1").toLowerCase().trim()}: ${v}`)
    .join(" · ");

export function EvidencePanel({
  bundles,
  state,
  source,
  readAt,
  operator,
}: {
  bundles: EvidenceBundleRow[];
  state: OverviewReadState;
  source: string;
  readAt: string;
  operator: Operator;
}) {
  const { run, node } = useStepUp(operator);
  const [busy, setBusy] = useState<string | null>(null); // "generate" | bundleDate
  const [notice, setNotice] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);
  const readable = isReadable(state);

  const generate = () =>
    run("compliance.export", "Generate compliance evidence bundle", async (stepUpToken) => {
      setBusy("generate");
      setNotice(null);
      const res = await runEvidenceBundle(stepUpToken);
      setBusy(null);
      if (res.status === "success") {
        setNotice({
          tone: "ok",
          text: `Bundle generated for ${res.data?.bundleDate ?? "today"} · sha256 ${(res.data?.sha256 ?? "").slice(0, 12)}… — recorded to the audit log.`,
        });
      } else if (res.status === "error" && res.error !== "step_up_required") {
        setNotice({ tone: "danger", text: `Bundle generation failed: ${res.error}` });
      }
      return res;
    });

  const download = (bundle: EvidenceBundleRow) =>
    run("compliance.export", `Download evidence bundle ${bundle.bundleDate}`, async (stepUpToken) => {
      setBusy(bundle.bundleDate);
      setNotice(null);
      const res = await downloadEvidenceBundle(bundle.bundleDate, stepUpToken);
      setBusy(null);
      if (res.status === "success") {
        const match = res.data.sha256 === bundle.sha256;
        setNotice(
          match
            ? { tone: "ok", text: `Downloaded ${res.data.filename} · sha256 matches the recorded digest. The download was recorded to the audit log.` }
            : { tone: "danger", text: `Downloaded ${res.data.filename}, but its sha256 does NOT match the recorded digest — treat the file as suspect and re-download.` },
        );
      } else if (res.status === "error" && res.error !== "step_up_required") {
        setNotice({ tone: "danger", text: `Download failed: ${res.error}` });
      }
      return res;
    });

  return (
    <section aria-label="Evidence bundles" className="mt-6 rounded-2xl border border-plane-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-2.5 px-5 pb-3 pt-[15px]">
        <ShieldCheck aria-hidden className="h-4 w-4 text-slate-400" />
        <h2 className="font-heading text-[15.5px] font-semibold text-ink">Evidence bundles</h2>
        <span className="text-[12px] font-semibold text-slate-400">
          one tar.gz per UTC day · downloads take a fresh <code className="text-[11px]">data:export</code> step-up and are audited
        </span>
        <div className="ml-auto">
          <Button onClick={generate} disabled={busy !== null} variant="secondary" className="!px-3 !py-1.5 !text-[12.5px]">
            {busy === "generate" ? "Generating…" : "Generate bundle…"}
          </Button>
        </div>
      </div>

      {notice ? (
        <div
          role="status"
          className={`mx-5 mb-3 rounded-xl border px-3.5 py-2.5 text-[12.5px] font-semibold ${
            notice.tone === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {notice.text}
        </div>
      ) : null}

      {!readable ? (
        <p className="px-5 pb-4 text-[12.5px] font-semibold text-slate-500">
          {state === "permission_limited"
            ? "Your role does not include access to evidence."
            : "Couldn’t read the bundle list — it is unavailable, not empty."}
        </p>
      ) : bundles.length === 0 ? (
        <p className="px-5 pb-4 text-[12.5px] font-semibold text-slate-400">
          No bundles yet — the nightly job writes one per day, or generate one now.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-y border-plane-100 bg-plane-50 text-left text-[10.5px] uppercase tracking-[0.07em] text-slate-400">
                <th scope="col" className="px-5 py-[9px] font-extrabold">Bundle date</th>
                <th scope="col" className="px-4 py-[9px] font-extrabold">Contents</th>
                <th scope="col" className="px-4 py-[9px] text-right font-extrabold">Size</th>
                <th scope="col" className="px-4 py-[9px] font-extrabold">sha256</th>
                <th scope="col" className="px-5 py-[9px] text-right font-extrabold">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {bundles.map((b) => (
                <tr key={b.id} className="border-t border-plane-100">
                  <td className="whitespace-nowrap px-5 py-2.5 font-bold tabular-nums text-ink">{b.bundleDate}</td>
                  <td className="px-4 py-2.5 text-[12px] text-slate-500">
                    {summaryLine(b.summary) || <Badge tone="neutral">no summary</Badge>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-slate-600">{fmtSize(b.sizeBytes)}</td>
                  <td className="px-4 py-2.5">
                    <code className="text-[11px] text-slate-500" title={b.sha256}>
                      {b.sha256.slice(0, 12)}…
                    </code>
                  </td>
                  <td className="whitespace-nowrap px-5 py-2.5 text-right">
                    <Button
                      onClick={() => download(b)}
                      disabled={busy !== null}
                      variant="ghost"
                      className="!px-2.5 !py-1 !text-[12px]"
                      aria-label={`Download evidence bundle for ${b.bundleDate} (audited)`}
                    >
                      <Download aria-hidden className="mr-1 h-3.5 w-3.5" />
                      {busy === b.bundleDate ? "Downloading…" : "Download"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="border-t border-plane-100 px-5 py-2">
        <DataProvenance state={state} source={source} readAt={readAt} />
      </div>
      {node}
    </section>
  );
}
