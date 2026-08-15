import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter, MonoCode } from "@/components/intel/IntelChrome";
import { SourceLine } from "@/components/ui/FreshnessBadge";
import { DatasetsClient } from "@/components/model-ops/DatasetsClient";
import { CoverageMatrix } from "@/components/model-ops/CoverageMatrix";
import { modelOpsRoleFor } from "@/lib/rbac/model-ops";
import {
  getModelOpsCampaigns,
  getModelOpsCoverage,
  getModelOpsManifests,
} from "@/lib/platform-api/model-ops";
import { COPY } from "@/copy";

/**
 * Training Data Governance (screen 04, specs 05/09; absorbs the intel
 * Training Data console). Three INDEPENDENT reads:
 *   · manifests — the governance table (rights, PII/secrets, dedup,
 *     contamination, human review, digest per row);
 *   · coverage — the 14-tutor matrix (a large Nova or Sage slice can never
 *     hide weak coverage for another tutor; unmeasured cells are em-dashes,
 *     never zeros);
 *   · campaigns — feeds the revocation-impact claim (revoking a manifest
 *     NAMES the campaigns that pinned it; a failed campaigns read renders
 *     "impact could not be read", never an implicit all-clear).
 * One plane's failure never recolors a neighbour.
 */
export default async function ModelOpsDatasetsPage() {
  const view = await requireConsole("model-ops-datasets");
  const canManage = mayManage(view, "model-ops-datasets");
  const [manifests, coverage, campaigns] = await Promise.all([
    getModelOpsManifests(),
    getModelOpsCoverage(),
    getModelOpsCampaigns(),
  ]);
  const rows = manifests.data ?? [];

  return (
    <>
      <PageHeader
        title="Training data governance"
        subtitle="Every manifest shows its rights state and human-review state. The 14-tutor coverage matrix reads per tutor — a large Nova or Sage slice can never hide weak coverage for another tutor."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Manifests", value: manifests.data == null ? null : String(rows.length) },
          {
            label: "Approved",
            value:
              manifests.data == null
                ? null
                : String(rows.filter((m) => m.status === "dataset_approved" || m.status === "approved").length),
            tone: "ok",
          },
          {
            label: "In review",
            value:
              manifests.data == null
                ? null
                : String(rows.filter((m) => m.status === "dataset_review" || m.status === "review").length),
            tone: "warn",
          },
          {
            label: "Blocked or revoked",
            value:
              manifests.data == null
                ? null
                : String(
                    rows.filter((m) => m.blockedReason != null || ["blocked", "revoked", "rejected"].includes(m.status))
                      .length,
                  ),
            tone: "danger",
          },
        ]}
        provenance={{ state: manifests.state, source: manifests.source, readAt: manifests.readAt }}
      />

      {manifests.data == null ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
          {COPY.modelOps.unavailableTitle}
          {manifests.reasonCode ? (
            <MonoCode className="ml-1.5 text-red-600">{manifests.reasonCode.toUpperCase()}</MonoCode>
          ) : null}
          . {COPY.modelOps.unavailableBody}
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-slate-400 shadow-sm">
          No dataset manifests registered. Manifests are created by the governed build pipeline with
          per-source rights lineage — never assembled ad hoc.
        </div>
      ) : (
        <DatasetsClient
          rows={rows}
          campaigns={campaigns.data}
          canManage={canManage}
          role={modelOpsRoleFor(view.role)}
          operator={operatorOf(view)}
        />
      )}

      {/* 14-tutor coverage matrix — its own independent read + provenance. */}
      <div className="mt-4">
        {coverage.data == null ? (
          <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-8 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
            The 14-tutor coverage matrix could not be read
            {coverage.reasonCode ? (
              <MonoCode className="ml-1.5 text-red-600">{coverage.reasonCode.toUpperCase()}</MonoCode>
            ) : null}
            . {COPY.modelOps.unavailableBody} An unread matrix is never rendered as covered.
          </div>
        ) : (
          <CoverageMatrix rows={coverage.data} />
        )}
        <div className="mt-1.5 px-1">
          <SourceLine
            source={coverage.source}
            updated={`read ${coverage.readAt.slice(11, 16)} UTC`}
          />
        </div>
      </div>

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <ConsoleFooter>
          <span>
            Approve: Data Steward + subject reviewer · Revoke is guarded, typed-phrase armed, and
            shows campaign impact by name.
          </span>
          <span>{COPY.modelOps.coverageFloorsCaption}</span>
        </ConsoleFooter>
      </div>
    </>
  );
}
