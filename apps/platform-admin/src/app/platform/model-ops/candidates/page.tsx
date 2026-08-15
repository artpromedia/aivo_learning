import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { ButtonLink, PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter } from "@/components/intel/IntelChrome";
import { modelOpsRoleFor } from "@/lib/rbac/model-ops";
import { getModelOpsCandidates } from "@/lib/platform-api/model-ops";
import { COPY } from "@/copy";
import { CandidatesClient } from "./CandidatesClient";

/**
 * Foundation Candidates (spec 01/02, screen 02). Open-weight models under
 * governance review. A downloadable model is not an approved model — and an
 * approved base is still not AIVO EduCore. There is no "use in production"
 * action on this screen.
 *
 * RSC shell: gate + server read for the stat strip's independent provenance;
 * the grid island re-reads the SAME registry through the BFF (server-cursor
 * contract) and owns the drawer + guarded actions.
 */
export default async function ModelOpsCandidatesPage() {
  const view = await requireConsole("model-ops-candidates");
  const canManage = mayManage(view, "model-ops-candidates");
  const read = await getModelOpsCandidates();
  const rows = read.data ?? [];

  return (
    <>
      <PageHeader
        title="Foundation candidates"
        subtitle="Open-weight models under governance review. A downloadable model is not an approved model — and an approved base is still not AIVO EduCore. There is no “use in production” action on this screen."
        actions={
          canManage ? (
            <ButtonLink variant="primary" href="/platform/model-ops/bake-offs">
              Compare in bake-off
            </ButtonLink>
          ) : (
            <ReadOnlyPill />
          )
        }
      />
      <StatStrip
        items={[
          { label: "Candidates", value: read.data == null ? null : String(rows.length) },
          {
            label: "Approved bases",
            value: read.data == null ? null : String(rows.filter((r) => r.approvalState === "approved_base").length),
            tone: "ok",
          },
          {
            label: "In review",
            value:
              read.data == null
                ? null
                : String(
                    rows.filter((r) =>
                      ["terms_review", "security_review", "evaluating", "metadata_unverified", "candidate"].includes(
                        r.approvalState,
                      ),
                    ).length,
                  ),
            tone: "info",
          },
          {
            label: "Blocked or revoked",
            value:
              read.data == null
                ? null
                : String(rows.filter((r) => ["rejected", "commercially_blocked", "revoked"].includes(r.approvalState)).length),
            tone: "danger",
            foot: read.data == null ? undefined : "rows stay visible with their recorded reason",
          },
        ]}
        provenance={{ state: read.state, source: read.source, readAt: read.readAt }}
      />

      <CandidatesClient canManage={canManage} role={modelOpsRoleFor(view.role)} operator={operatorOf(view)} />

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <div className="px-5 pt-4 text-[12px] font-semibold leading-relaxed text-slate-500">
          Provider original artifact → AIVO-evaluated candidate → AIVO-approved base → AIVO-trained
          derivative. Only the last is AIVO EduCore; only approved bases may enter a training
          campaign.
        </div>
        <ConsoleFooter>
          <span>
            Approve / reject / revoke: Legal &amp; Compliance + Release Approver · register &amp;
            evaluate: ML Platform · rows are click-through. Unverified terms fail closed exactly
            like prohibited.
          </span>
          <span>{COPY.modelOps.candidateNoDeploy}</span>
        </ConsoleFooter>
      </div>
    </>
  );
}
