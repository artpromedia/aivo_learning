"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Drawer, DrawerHeader, DrawerSection, FieldList } from "@/components/ui/Drawer";
import { IntelBadge, MonoCode, type IntelTone } from "@/components/intel/IntelChrome";
import { ApprovalStateChip, DigestCode } from "@/components/model-ops/ModelOpsBits";
import { ManifestDecisionActions } from "@/components/model-ops/ModelOpsActions";
import type { Operator } from "@/components/auth/useStepUp";
import {
  campaignsUsingManifest,
  type ModelOpsCampaignRow,
  type ModelOpsManifestRow,
} from "@/lib/platform-api/model-ops-shared";
import type { ModelOpsRole } from "@/lib/rbac/model-ops";
import { COPY } from "@/copy";
import { cn } from "@/lib/cn";

/**
 * Training-data manifest table + detail drawer (screen 04). Server-read rows
 * arrive as props (the RSC page owns provenance); this island owns selection,
 * the drawer and the guarded approve/revoke actions. Honesty rules:
 *   · counts the registry did not serve render an em-dash ("not a zero");
 *   · a report state the wire did not serve renders "not run — never implied
 *     clean";
 *   · the revoke confirm's revocation impact derives from the REAL campaigns
 *     read — a failed campaigns read renders "impact could not be read",
 *     never an implicit all-clear.
 */

const TH_CLS =
  "border-b border-plane-100 px-3.5 py-2.5 text-left text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400";

function Dash({ title }: { title: string }) {
  return (
    <span className="font-semibold text-slate-300" title={title} aria-label={title}>
      —
    </span>
  );
}

/** Report-state chip: the wire's word verbatim, toned by the report
 *  vocabulary (TRAINING_REPORT_STATUSES mirror); null = "not run". */
function ReportChip({ label, state }: { label?: string; state: string | null }) {
  if (state == null) {
    return (
      <IntelBadge tone="warn" title={COPY.modelOps.manifestReportNotRun}>
        {label ? `${label} · ` : ""}not run
      </IntelBadge>
    );
  }
  const tone: IntelTone =
    state === "clean" || state === "cleared"
      ? "ok"
      : state === "findings" || state === "failed"
        ? "danger"
        : state === "resolved"
          ? "info"
          : /review|queued|pending|scan/i.test(state)
            ? "warn"
            : "neutral";
  return (
    <IntelBadge tone={tone}>
      {label ? `${label} · ` : ""}
      {state.replace(/_/g, " ")}
    </IntelBadge>
  );
}

const countCell = (v: number | null) =>
  v == null ? "—" : v.toLocaleString();

export function DatasetsClient({
  rows,
  campaigns,
  canManage,
  role,
  operator,
}: {
  rows: ModelOpsManifestRow[];
  /** Adapted campaigns read, or null when it failed (impact then unknown). */
  campaigns: ModelOpsCampaignRow[] | null;
  canManage: boolean;
  role: ModelOpsRole;
  operator: Operator;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = rows.find((m) => m.manifestId === openId) ?? null;

  // Drawer.tsx deliberately leaves Esc to the parent — wire it here.
  const closeDrawer = useCallback(() => setOpenId(null), []);
  useEffect(() => {
    if (openId == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeDrawer();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openId, closeDrawer]);

  const impactFor = (manifestId: string) =>
    campaigns == null
      ? null
      : campaignsUsingManifest(campaigns, manifestId).map((c) => ({
          campaignId: c.campaignId,
          status: c.status,
        }));

  return (
    <>
      <section className="overflow-hidden rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1120px] border-collapse">
            <caption className="sr-only">Training-data manifests under governance</caption>
            <thead>
              <tr>
                <th scope="col" className={cn(TH_CLS, "pl-5")}>Manifest</th>
                <th scope="col" className={TH_CLS}>Purpose · scope</th>
                <th scope="col" className={cn(TH_CLS, "text-right")}>
                  Sources · docs · examples · tokens
                </th>
                <th scope="col" className={TH_CLS}>Rights</th>
                <th scope="col" className={TH_CLS}>PII · secrets</th>
                <th scope="col" className={TH_CLS}>Dedup · contamination</th>
                <th scope="col" className={TH_CLS}>Human review</th>
                <th scope="col" className={cn(TH_CLS, "pr-5")}>State · digest</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr
                  key={m.manifestId}
                  tabIndex={0}
                  role="button"
                  aria-label={`Open ${m.name}`}
                  onClick={() => setOpenId(m.manifestId)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setOpenId(m.manifestId);
                    }
                  }}
                  className="cursor-pointer align-top hover:bg-aivo-primary/[0.03] focus:outline-none focus-visible:ring-2 focus-visible:ring-aivo-primary/40"
                >
                  <td className="whitespace-nowrap border-b border-plane-50 px-3.5 py-2.5 pl-5">
                    <div className="text-[12.5px] font-extrabold text-ink">
                      {m.name}
                      {m.version ? <span className="ml-1 text-slate-400">{m.version}</span> : null}
                    </div>
                    <MonoCode className="text-[10.5px] text-slate-400">{m.manifestId}</MonoCode>
                  </td>
                  <td className="border-b border-plane-50 px-3.5 py-2.5 text-[11.5px] font-semibold text-slate-600">
                    {m.purpose ?? <Dash title="purpose not recorded" />}
                    <div className="mt-0.5 text-[10.5px] text-slate-400">
                      {m.family ?? "—"} · {m.tutorScope ?? "—"}
                    </div>
                  </td>
                  <td className="border-b border-plane-50 px-3.5 py-2.5 text-right">
                    <MonoCode className="text-[11px] text-slate-500">
                      {countCell(m.sourceCount)} · {countCell(m.docCount)} ·{" "}
                      {countCell(m.exampleCount)} · {countCell(m.tokenCount)}
                    </MonoCode>
                  </td>
                  <td className="border-b border-plane-50 px-3.5 py-2.5">
                    <ReportChip state={m.rightsState} />
                  </td>
                  <td className="border-b border-plane-50 px-3.5 py-2.5">
                    <span className="flex flex-wrap gap-1">
                      <ReportChip label="PII" state={m.piiState} />
                      <ReportChip label="secrets" state={m.secretsState} />
                    </span>
                  </td>
                  <td className="border-b border-plane-50 px-3.5 py-2.5 text-[11px] font-semibold text-slate-500">
                    {m.dedupSummary ?? <Dash title={COPY.modelOps.manifestReportNotRun} />}
                    <div className="mt-0.5">
                      {m.contaminationState ?? <Dash title={COPY.modelOps.manifestReportNotRun} />}
                    </div>
                  </td>
                  <td className="border-b border-plane-50 px-3.5 py-2.5">
                    <ReportChip state={m.reviewState} />
                    <div className="mt-0.5 text-[10.5px] font-semibold text-slate-400">
                      {m.approvedBy ?? "—"}
                      {m.approvedAt ? ` · ${m.approvedAt}` : ""}
                    </div>
                  </td>
                  <td className="border-b border-plane-50 px-3.5 py-2.5 pr-5">
                    <ApprovalStateChip state={m.status} />
                    <div className="mt-0.5">
                      {m.contentDigest ? (
                        <DigestCode digest={m.contentDigest} className="text-[10.5px] text-slate-400" />
                      ) : (
                        <Dash title="manifest digest not served" />
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-plane-100 px-5 py-2.5 text-[11.5px] font-semibold text-slate-400">
          <span>
            Detail tabs per manifest: Sources · Rights · Examples · Coverage · Quality · PII and
            Secrets · Deduplication · Contamination · Human Reviews · Approvals · Campaign Usage ·
            Revocation Impact · Audit
          </span>
          <span>Approve: Data Steward + subject reviewer · Revoke: guarded, shows campaign impact</span>
        </div>
      </section>

      <Drawer open={open != null} onClose={closeDrawer} width={600}>
        {open ? (
          <>
            <DrawerHeader onClose={closeDrawer}>
              <div className="flex flex-wrap items-center gap-2">
                <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-[12px]">
                  {open.manifestId}
                </MonoCode>
                <span className="font-heading text-[17px] font-semibold text-ink">{open.name}</span>
                <ApprovalStateChip state={open.status} />
              </div>
              <div className="mt-1 text-[12px] font-semibold text-slate-400">
                {open.purpose ?? "—"} · {open.family ?? "—"} · {open.tutorScope ?? "—"}
              </div>
            </DrawerHeader>

            {canManage ? (
              <div className="border-b border-plane-100 px-[22px] py-4">
                <ManifestDecisionActions
                  manifestId={open.manifestId}
                  name={open.name}
                  status={open.status}
                  role={role}
                  operator={operator}
                  impactCampaigns={impactFor(open.manifestId)}
                />
              </div>
            ) : null}

            <DrawerSection title="Counts">
              <FieldList
                rows={[
                  { k: "Sources", v: countCell(open.sourceCount) },
                  { k: "Documents", v: countCell(open.docCount) },
                  { k: "Examples", v: countCell(open.exampleCount) },
                  { k: "Tokens", v: countCell(open.tokenCount) },
                ]}
              />
            </DrawerSection>
            <DrawerSection title="Reports">
              <div className="flex flex-wrap gap-1.5">
                <ReportChip label="rights" state={open.rightsState} />
                <ReportChip label="PII" state={open.piiState} />
                <ReportChip label="secrets" state={open.secretsState} />
                <ReportChip label="review" state={open.reviewState} />
              </div>
              <FieldList
                rows={[
                  { k: "Dedup", v: open.dedupSummary ?? "not run" },
                  { k: "Contamination", v: open.contaminationState ?? "not run" },
                  { k: "Edu quality", v: open.eduQuality ?? "not scored" },
                  { k: "Distributions", v: open.distributionsSummary ?? "—" },
                  {
                    k: "Digest",
                    v: open.contentDigest ? <DigestCode digest={open.contentDigest} /> : "—",
                  },
                ]}
              />
            </DrawerSection>
            <DrawerSection title="Revocation impact">
              {(() => {
                const impact = impactFor(open.manifestId);
                if (impact == null) {
                  return (
                    <p className="text-[12px] font-semibold text-freshness-unavailable">
                      {COPY.modelOps.revocationImpactUnavailable}
                    </p>
                  );
                }
                if (impact.length === 0) {
                  return (
                    <p className="text-[12px] font-semibold text-slate-400">
                      {COPY.modelOps.revocationImpactNone}
                    </p>
                  );
                }
                return (
                  <ul className="space-y-1">
                    {impact.map((c) => (
                      <li key={c.campaignId} className="flex items-center gap-2 text-[12px] font-semibold text-slate-600">
                        <MonoCode>{c.campaignId}</MonoCode>
                        <ApprovalStateChip state={c.status} />
                      </li>
                    ))}
                  </ul>
                );
              })()}
            </DrawerSection>
            {open.blockedReason ? (
              <div className="mx-[22px] mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-[12.5px] font-bold text-red-800">
                {open.blockedReason}
              </div>
            ) : null}
            <div className="px-[22px] pb-6">
              <Link
                href={`/platform/model-ops/datasets/${encodeURIComponent(open.manifestId)}`}
                className="text-[12.5px] font-bold text-aivo-primary hover:text-aivo-primary-dark"
              >
                Open full record →
              </Link>
            </div>
          </>
        ) : null}
      </Drawer>
    </>
  );
}
