import Link from "next/link";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter, MonoCode } from "@/components/intel/IntelChrome";
import { ApprovalStateChip, DigestCode, ModelOpsReadPanel } from "@/components/model-ops/ModelOpsBits";
import { bakeoffCandidateLabel, bakeoffDisqualifiedIds } from "@/lib/platform-api/model-ops-shared";
import { getModelOpsBakeoffs } from "@/lib/platform-api/model-ops";
import { COPY } from "@/copy";

/**
 * Candidate Bake-Offs list (screen 03). Hard gates first: a candidate that
 * fails any hard gate is DISQUALIFIED and receives no aggregate score — the
 * wire shape itself makes that impossible to violate. Rows link to the
 * bake-off detail route (gate matrix, dimensions, floors, decision rail).
 */
export default async function ModelOpsBakeoffsPage() {
  const view = await requireConsole("model-ops-bakeoffs");
  const canManage = mayManage(view, "model-ops-bakeoffs");
  const read = await getModelOpsBakeoffs();
  const rows = read.data ?? [];

  return (
    <>
      <PageHeader
        title="Candidate bake-offs"
        subtitle="Hard gates first: a candidate that fails any hard gate is DISQUALIFIED and receives no aggregate score. Comparative dimensions apply only to candidates that passed every gate. Selection is a human decision with recorded rationale."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Bake-offs", value: read.data == null ? null : String(rows.length) },
          {
            label: "Running",
            value: read.data == null ? null : String(rows.filter((b) => b.status === "running").length),
            tone: "info",
          },
          {
            label: "Completed",
            value: read.data == null ? null : String(rows.filter((b) => b.status === "completed").length),
            tone: "ok",
          },
          {
            label: "Disqualifications",
            value: read.data == null ? null : String(rows.reduce((n, b) => n + b.disqualified.length, 0)),
            tone: "danger",
            foot: read.data == null ? undefined : "no aggregate score exists for any of them",
          },
        ]}
        provenance={{ state: read.state, source: read.source, readAt: read.readAt }}
      />

      <ModelOpsReadPanel
        read={read}
        emptyText="No bake-offs recorded. A bake-off pins its suite, corpus digest, runtime image, quant mode, recipe and GPU profile before any candidate runs."
      >
        {(bakeoffs) => (
          <div className="space-y-3">
            {bakeoffs.map((b) => {
              const dq = bakeoffDisqualifiedIds(b);
              return (
                <Link
                  key={b.bakeoffId}
                  href={`/platform/model-ops/bake-offs/${encodeURIComponent(b.bakeoffId)}`}
                  className="block rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm transition hover:border-plane-300 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-[12px]">{b.bakeoffId}</MonoCode>
                    <ApprovalStateChip state={b.status} />
                    <span className="text-[12px] font-semibold text-slate-500">
                      {b.stage} · suite <MonoCode>{b.suiteVersion}</MonoCode>
                      {b.corpusDigest ? (
                        <>
                          {" "}
                          · corpus <DigestCode digest={b.corpusDigest} />
                        </>
                      ) : null}{" "}
                      · recipe <MonoCode>{b.recipeId}</MonoCode> · {b.candidateIds.length} candidate
                      {b.candidateIds.length === 1 ? "" : "s"}
                    </span>
                    <span className="ml-auto text-[12px] font-extrabold text-aivo-primary">Open →</span>
                  </span>
                  {b.disqualified.length > 0 ? (
                    <span className="mt-3 block rounded-xl border border-red-200 bg-red-50 p-3 text-[12.5px] font-bold text-red-800">
                      {b.disqualified.map((d) => (
                        <span key={`${d.candidateId}:${d.gate}`} className="block">
                          <MonoCode className="text-red-700">
                            {bakeoffCandidateLabel(b, d.candidateId)}
                          </MonoCode>
                          : {COPY.modelOps.disqualified} ({d.gate.replace(/_/g, " ")}).{" "}
                          {COPY.modelOps.disqualifiedBody}
                        </span>
                      ))}
                    </span>
                  ) : null}
                  {b.decision?.selectedCandidateId ? (
                    <span className="mt-2 block text-[12px] font-semibold text-slate-500">
                      Selection: <b>{bakeoffCandidateLabel(b, b.decision.selectedCandidateId)}</b> ·{" "}
                      {b.decision.decisionId} · two human approvers on record
                    </span>
                  ) : null}
                  {dq.size > 0 && b.dimensions.length > 0 ? (
                    <span className="mt-1 block text-[11px] font-semibold text-slate-400">
                      Comparative dimensions cover {b.candidateIds.length - dq.size} qualified candidate
                      {b.candidateIds.length - dq.size === 1 ? "" : "s"} — disqualified candidates have no
                      column.
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        )}
      </ModelOpsReadPanel>

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <ConsoleFooter>
          <span>
            pass / fail only — no partial credit, no averaging; did-not-run disqualifies exactly
            like fail. Scores never merge across the hard-gate line.
          </span>
          <span>{COPY.modelOps.noSelfApproval}</span>
        </ConsoleFooter>
      </div>
    </>
  );
}
