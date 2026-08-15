import { requireConsole, mayManage, operatorOf } from "@/lib/auth/console";
import { ButtonLink, PageHeader } from "@/components/primitives";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { FreshnessBadge, SourceLine } from "@/components/ui/FreshnessBadge";
import { freshnessOf, utcTime } from "@/lib/dashboard/provenance";
import { ConsoleFooter, MonoCode } from "@/components/intel/IntelChrome";
import { ApprovalStateChip } from "@/components/model-ops/ModelOpsBits";
import { BakeoffDetailBody, BakeoffPins } from "@/components/model-ops/BakeoffDetail";
import { modelOpsRoleFor } from "@/lib/rbac/model-ops";
import { getModelOpsBakeoff } from "@/lib/platform-api/model-ops";
import { truncateDigest } from "@/lib/platform-api/model-ops-shared";
import { COPY } from "@/copy";
import { BakeoffRerunClient } from "./BakeoffRerunClient";

/**
 * Bake-off detail route (screen 03): header pins → hard-gate matrix →
 * comparative dimensions (qualified candidates only) → per-tutor floor
 * check → human selection decision rail → "Request rerun" neutral confirm.
 * A failed read renders the honest unavailable panel naming its reason
 * code — never an empty-but-plausible matrix.
 */
export default async function ModelOpsBakeoffDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const view = await requireConsole("model-ops-bakeoffs");
  const canManage = mayManage(view, "model-ops-bakeoffs");
  const { id } = await params;
  const read = await getModelOpsBakeoff(id);
  const row = read.data;

  return (
    <>
      <PageHeader
        title={`Bake-off ${id}`}
        subtitle="Hard gates first: a candidate that fails any hard gate is DISQUALIFIED and receives no aggregate score. Comparative dimensions apply only to candidates that passed every gate. Selection is a human decision with recorded rationale."
        actions={
          <span className="flex items-center gap-2">
            {canManage ? null : <ReadOnlyPill />}
            <ButtonLink variant="secondary" href="/platform/model-ops/bake-offs">
              All bake-offs
            </ButtonLink>
          </span>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-[12px]">{id}</MonoCode>
          {row ? <ApprovalStateChip state={row.status} /> : null}
          <FreshnessBadge freshness={freshnessOf(read.state)} />
        </div>
        {row ? <BakeoffPins row={row} /> : null}
      </div>

      {row == null ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
          {COPY.modelOps.unavailableTitle}
          {read.reasonCode ? (
            <MonoCode className="ml-1.5 text-red-600">{read.reasonCode.toUpperCase()}</MonoCode>
          ) : null}
          . {COPY.modelOps.unavailableBody}
        </div>
      ) : (
        <>
          <BakeoffDetailBody row={row} />

          <div className="mt-4 rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
            {canManage ? (
              <BakeoffRerunClient
                bakeoffId={id}
                pins={[
                  { label: "suite", value: row.suiteVersion },
                  { label: "corpus", value: row.corpusDigest ? truncateDigest(row.corpusDigest) : "—" },
                  {
                    label: "runtime",
                    value: row.runtimeImageDigest ? truncateDigest(row.runtimeImageDigest) : "not pinned",
                  },
                  { label: "quant", value: row.quantMode ?? "not pinned" },
                  {
                    label: "recipe",
                    value: `${row.recipeId}${row.recipeVersion ? ` @ ${row.recipeVersion}` : ""}`,
                  },
                ]}
                role={modelOpsRoleFor(view.role)}
                operator={operatorOf(view)}
              />
            ) : (
              <p className="text-[12px] font-semibold text-slate-400">
                Request rerun requires a manage seat — reruns are role-gated (ML Platform,
                Responsible AI) and the actor is recorded.
              </p>
            )}
            <ConsoleFooter>
              <span>
                pass / fail only — no partial credit, no averaging; did-not-run disqualifies
                exactly like fail.
              </span>
              <span>{COPY.modelOps.noSelfApproval}</span>
            </ConsoleFooter>
          </div>
        </>
      )}

      <div className="mt-3">
        <SourceLine source={read.source} updated={`read ${utcTime(read.readAt)} UTC`} />
      </div>
    </>
  );
}
