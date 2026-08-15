import Link from "next/link";
import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { SourceLine } from "@/components/ui/FreshnessBadge";
import { ConsoleFooter, IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import { ApprovalStateChip, DigestCode } from "@/components/model-ops/ModelOpsBits";
import { ManifestDecisionActions } from "@/components/model-ops/ModelOpsActions";
import { modelOpsRoleFor } from "@/lib/rbac/model-ops";
import {
  campaignsUsingManifest,
  getModelOpsCampaigns,
  getModelOpsManifest,
} from "@/lib/platform-api/model-ops";
import { COPY } from "@/copy";

/**
 * Manifest detail route (spec 01: /platform/model-ops/datasets/[manifestId]).
 * Renders the registry's full record — reports, human reviews, campaign
 * usage and the revocation impact that NAMES affected campaigns. The impact
 * claim merges the registry's own statement with the live campaigns read;
 * when both are absent it says the impact is unknown, never zero.
 */
export default async function ModelOpsManifestDetailPage({
  params,
}: {
  params: Promise<{ manifestId: string }>;
}) {
  const { manifestId } = await params;
  const view = await requireConsole("model-ops-datasets");
  const canManage = mayManage(view, "model-ops-datasets");
  const [detail, campaigns] = await Promise.all([
    getModelOpsManifest(manifestId),
    getModelOpsCampaigns(),
  ]);
  const m = detail.data;

  // Impact = the registry's own statement ∪ the live campaigns read.
  const derivedImpact =
    campaigns.data == null ? null : campaignsUsingManifest(campaigns.data, manifestId);
  const impactCampaigns =
    derivedImpact == null && m == null
      ? null
      : [
          ...(derivedImpact ?? []).map((c) => ({ campaignId: c.campaignId, status: c.status })),
          ...(m?.revocationImpact ?? [])
            .filter((id) => !(derivedImpact ?? []).some((c) => c.campaignId === id))
            .map((id) => ({ campaignId: id, status: "named by the registry" })),
          ...(m?.campaignUsage ?? [])
            .filter(
              (u) =>
                !(derivedImpact ?? []).some((c) => c.campaignId === u.campaignId) &&
                !(m?.revocationImpact ?? []).includes(u.campaignId),
            )
            .map((u) => ({ campaignId: u.campaignId, status: u.status ?? "recorded usage" })),
        ];

  return (
    <>
      <PageHeader
        title={m?.name ?? manifestId}
        subtitle="Dataset manifest under governance — rights, reports, human reviews, approvals, campaign usage and revocation impact."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <div className="mb-3 text-[12px] font-semibold text-slate-400">
        <Link href="/platform/model-ops/datasets" className="font-bold text-aivo-primary hover:text-aivo-primary-dark">
          ← Training data
        </Link>{" "}
        · <MonoCode>{manifestId}</MonoCode>
      </div>

      {m == null ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
          {COPY.modelOps.manifestDetailUnavailable}{" "}
          {detail.reasonCode ? (
            <MonoCode className="ml-1 text-red-600">{detail.reasonCode.toUpperCase()}</MonoCode>
          ) : null}
        </div>
      ) : (
        <div className="space-y-4">
          <section className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-[12px]">
                {m.manifestId}
              </MonoCode>
              <span className="font-heading text-[17px] font-semibold text-ink">{m.name}</span>
              {m.version ? <span className="text-[12px] font-bold text-slate-400">{m.version}</span> : null}
              <ApprovalStateChip state={m.status} />
              {m.contentDigest ? <DigestCode digest={m.contentDigest} /> : null}
            </div>
            <p className="mt-1.5 text-[12.5px] font-semibold text-slate-500">
              {m.purpose ?? "—"} · {m.family ?? "—"} · {m.tutorScope ?? "—"}
              {m.role ? (
                <>
                  {" "}
                  · role <MonoCode>{m.role}</MonoCode>
                </>
              ) : null}
            </p>
            <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
              {(
                [
                  ["Sources", m.sourceCount],
                  ["Documents", m.docCount],
                  ["Examples", m.exampleCount],
                  ["Tokens", m.tokenCount],
                ] as const
              ).map(([k, v]) => (
                <div key={k}>
                  <dt className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-slate-400">{k}</dt>
                  <dd className="font-mono text-[13px] font-bold tabular-nums text-slate-700">
                    {v == null ? (
                      <span className="font-sans text-slate-300" title={COPY.data.unavailableHint}>
                        —
                      </span>
                    ) : (
                      v.toLocaleString()
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            {canManage ? (
              <div className="mt-4 border-t border-plane-100 pt-4">
                <ManifestDecisionActions
                  manifestId={m.manifestId}
                  name={m.name}
                  status={m.status}
                  role={modelOpsRoleFor(view.role)}
                  operator={operatorOf(view)}
                  impactCampaigns={impactCampaigns}
                />
              </div>
            ) : null}
          </section>

          <section className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
            <h2 className="font-heading text-base font-semibold text-ink">Reports</h2>
            <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
              {(
                [
                  ["Rights", m.rightsState],
                  ["PII", m.piiState],
                  ["Secrets", m.secretsState],
                  ["Deduplication", m.dedupSummary],
                  ["Contamination", m.contaminationState],
                  ["Educational quality", m.eduQuality],
                  ["Distributions", m.distributionsSummary],
                  ["Human review", m.reviewState],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between gap-3 border-b border-plane-50 py-1">
                  <dt className="text-[11px] font-extrabold uppercase tracking-[0.05em] text-slate-400">{k}</dt>
                  <dd className="text-[12.5px] font-bold text-slate-600">
                    {v ?? (
                      <span className="text-amber-700" title={COPY.modelOps.manifestReportNotRun}>
                        not run
                      </span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            {m.blockedReason ? (
              <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-[12.5px] font-bold text-red-800">
                {m.blockedReason}
              </div>
            ) : null}
          </section>

          <section className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
            <h2 className="font-heading text-base font-semibold text-ink">Human reviews & approval</h2>
            {m.reviews.length === 0 ? (
              <p className="mt-2 text-[12px] font-semibold text-slate-400">
                No human reviews served for this manifest — an absence, not an approval.
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {m.reviews.map((r, i) => (
                  <li key={`${r.reviewer}-${i}`} className="flex flex-wrap items-center gap-2 text-[12.5px] font-semibold text-slate-600">
                    <IntelBadge tone={r.state === "approved" || r.state === "pass" ? "ok" : "warn"}>
                      {r.state.replace(/_/g, " ")}
                    </IntelBadge>
                    <span>{r.reviewer}</span>
                    {r.scope ? <span className="text-slate-400">· {r.scope}</span> : null}
                    {r.at ? <span className="text-slate-400">· {r.at}</span> : null}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-[12px] font-semibold text-slate-500">
              Approval: {m.approvedBy ?? "—"}
              {m.approvedAt ? ` · ${m.approvedAt}` : ""}
            </p>
          </section>

          <section className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
            <h2 className="font-heading text-base font-semibold text-ink">
              Campaign usage · revocation impact
            </h2>
            {impactCampaigns == null ? (
              <p className="mt-2 text-[12px] font-semibold text-freshness-unavailable">
                {COPY.modelOps.revocationImpactUnavailable}
              </p>
            ) : impactCampaigns.length === 0 ? (
              <p className="mt-2 text-[12px] font-semibold text-slate-400">
                {COPY.modelOps.revocationImpactNone}
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {impactCampaigns.map((c) => (
                  <li key={c.campaignId} className="flex items-center gap-2 text-[12.5px] font-semibold text-slate-600">
                    <MonoCode>{c.campaignId}</MonoCode>
                    <ApprovalStateChip state={c.status} />
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-[11.5px] font-semibold text-slate-400">
              Revoking this manifest interrupts the campaigns above and names them on the revocation
              record.
            </p>
          </section>
        </div>
      )}

      <div className="mt-3 px-1">
        <SourceLine source={detail.source} updated={`read ${detail.readAt.slice(11, 16)} UTC`} />
      </div>

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <ConsoleFooter>
          <span>Approve: Data Steward + subject reviewer · Revoke: guarded, shows campaign impact.</span>
        </ConsoleFooter>
      </div>
    </>
  );
}
