"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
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
  const t = useTranslations("platformB.complianceWork.evidence");
  const common = useTranslations("platformB.common");
  const locale = useLocale();
  const number = new Intl.NumberFormat(locale);
  const fmtSize = (bytes: number) =>
    bytes >= 1024 * 1024
      ? `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(bytes / (1024 * 1024))} MB`
      : `${number.format(Math.max(1, Math.round(bytes / 1024)))} KB`;
  const { run, node } = useStepUp(operator);
  const [busy, setBusy] = useState<string | null>(null); // "generate" | bundleDate
  const [notice, setNotice] = useState<{ tone: "ok" | "danger"; text: string } | null>(null);
  const readable = isReadable(state);

  const generate = () =>
    run("compliance.export", t("generateOperation"), async (stepUpToken) => {
      setBusy("generate");
      setNotice(null);
      const res = await runEvidenceBundle(stepUpToken);
      setBusy(null);
      if (res.status === "success") {
        setNotice({
          tone: "ok",
          text: t("generatedNotice", { date: res.data?.bundleDate ?? t("today"), digest: (res.data?.sha256 ?? "").slice(0, 12) }),
        });
      } else if (res.status === "error" && res.error !== "step_up_required") {
        setNotice({ tone: "danger", text: t("generateFailed", { reason: res.error }) });
      }
      return res;
    });

  const download = (bundle: EvidenceBundleRow) =>
    run("compliance.export", t("downloadOperation", { date: bundle.bundleDate }), async (stepUpToken) => {
      setBusy(bundle.bundleDate);
      setNotice(null);
      const res = await downloadEvidenceBundle(bundle.bundleDate, stepUpToken);
      setBusy(null);
      if (res.status === "success") {
        const match = res.data.sha256 === bundle.sha256;
        setNotice(
          match
            ? { tone: "ok", text: t("downloadVerified", { filename: res.data.filename }) }
            : { tone: "danger", text: t("downloadMismatch", { filename: res.data.filename }) },
        );
      } else if (res.status === "error" && res.error !== "step_up_required") {
        setNotice({ tone: "danger", text: t("downloadFailed", { reason: res.error }) });
      }
      return res;
    });

  return (
    <section aria-label={t("title")} className="mt-6 rounded-xl border border-plane-200 bg-white">
      <div className="flex flex-wrap items-center gap-2.5 px-5 pb-3 pt-[15px]">
        <ShieldCheck aria-hidden className="h-4 w-4 text-slate-500" />
        <h2 className="font-heading text-base font-semibold text-ink">{t("title")}</h2>
        <span className="text-xs font-semibold text-slate-500">
          {t("description")}
        </span>
        <div className="ml-auto">
          <Button onClick={generate} disabled={busy !== null} variant="secondary" className="!px-3 !py-1.5 !text-xs">
            {busy === "generate" ? t("generating") : t("generate")}
          </Button>
        </div>
      </div>

      {notice ? (
        <div
          role="status"
          className={`mx-5 mb-3 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
            notice.tone === "ok" ? "border-audit-confirmed/30 bg-audit-confirmed/10 text-audit-confirmed" : "border-danger-border bg-danger-wash text-audit-failed"
          }`}
        >
          {notice.text}
        </div>
      ) : null}

      {!readable ? (
        <p className="px-5 pb-4 text-xs font-semibold text-slate-500">
          {state === "permission_limited"
            ? t("permissionLimited")
            : t("loadFailed")}
        </p>
      ) : bundles.length === 0 ? (
        <p className="px-5 pb-4 text-xs font-semibold text-slate-500">
          {t("empty")}
        </p>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-label={common("tableRegion")}
          className="overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
        >
          <table className="w-full text-sm">
            <thead>
              <tr className="border-y border-plane-100 bg-plane-50 text-left text-xs text-slate-500">
                <th scope="col" className="px-5 py-[9px] font-extrabold">{t("bundleDate")}</th>
                <th scope="col" className="px-4 py-[9px] font-extrabold">{t("contents")}</th>
                <th scope="col" className="px-4 py-[9px] text-right font-extrabold">{t("size")}</th>
                <th scope="col" className="px-4 py-[9px] font-extrabold">sha256</th>
                <th scope="col" className="px-5 py-[9px] text-right font-extrabold">
                  <span className="sr-only">{t("actions")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {bundles.map((b) => (
                <tr key={b.id} className="border-t border-plane-100">
                  <td className="whitespace-nowrap px-5 py-2.5 font-bold tabular-nums text-ink">{b.bundleDate}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-500">
                    {Object.entries(b.summary).map(([key, value]) =>
                      `${t.has(`summaryFields.${key}`) ? t(`summaryFields.${key}`) : t("summaryFields.other")}: ${number.format(value)}`,
                    ).join(" · ") || <Badge tone="neutral">{t("noSummary")}</Badge>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-slate-600">{fmtSize(b.sizeBytes)}</td>
                  <td className="px-4 py-2.5">
                    <code className="text-xs text-slate-500" title={b.sha256}>
                      {b.sha256.slice(0, 12)}…
                    </code>
                  </td>
                  <td className="whitespace-nowrap px-5 py-2.5 text-right">
                    <Button
                      onClick={() => download(b)}
                      disabled={busy !== null}
                      variant="ghost"
                      className="!px-2.5 !py-1 !text-xs"
                      aria-label={t("downloadAriaLabel", { date: b.bundleDate })}
                    >
                      <Download aria-hidden className="mr-1 h-3.5 w-3.5" />
                      {busy === b.bundleDate ? t("downloading") : t("download")}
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
