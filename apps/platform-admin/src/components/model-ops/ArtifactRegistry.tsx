// Model artifact registry chrome (screen 09, spec 05 row 13) — stateless and
// server-renderable; client islands may import freely (ModelOpsBits pattern).
//
// Honesty rules carried by shape:
//   · the Stage column is a tri-state JOIN over the deployments read — a
//     FAILED deployments read renders "stage unavailable" (unknown, not
//     "not deployed"), a successful read with no binding renders the honest
//     registered/not-deployed treatment;
//   · every digest is a DigestCode (full value in the title); an absent
//     digest is an explicit absence, never implied present;
//   · lineage renders TWICE via the shared LineageChain (aria-hidden visual
//     chain + a real table) from real references only;
//   · retired/revoked artifacts stay fully visible (dimmed, never hidden).
import Link from "next/link";
import { CircleSlash } from "lucide-react";
import { IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import {
  ApprovalStateChip,
  DigestCode,
  LineageChain,
} from "@/components/model-ops/ModelOpsBits";
import {
  artifactLineageChain,
  type ArtifactServingStage,
  type ModelOpsArtifactRow,
} from "@/lib/platform-api/model-ops-shared";
import { COPY } from "@/copy";
import { cn } from "@/lib/cn";

const TH_CLS =
  "px-3.5 py-2.5 text-left text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400 border-b border-plane-100";
const TD_CLS = "px-3.5 py-2.5 border-b border-plane-50 align-top";

function gb(sizeBytes: number | null): string {
  return sizeBytes == null ? "size —" : `${(sizeBytes / 1e9).toFixed(1)} GB`;
}

function quantWord(a: ModelOpsArtifactRow): string {
  if (a.quantization == null) return "bf16 (source)";
  return `${a.quantization.method}${a.quantization.bits == null ? "" : ` int${a.quantization.bits}`}`;
}

/**
 * Stage cell: the serving-plane tri-state, icon/word never colour alone.
 * A non-active retirement state wins (retired/revoked artifacts do not
 * serve); otherwise the deployments join renders deployed stage @ percent,
 * the honest registered treatment, or an explicit "stage unavailable".
 */
export function ArtifactStageCell({
  serving,
  retirementState,
}: {
  serving: ArtifactServingStage;
  retirementState: string;
}) {
  if (retirementState !== "active") {
    return <ApprovalStateChip state={retirementState} />;
  }
  if (serving.kind === "unread") {
    return (
      <IntelBadge tone="neutral" title={COPY.modelOps.artifactStageUnread}>
        <CircleSlash className="h-3 w-3" aria-hidden /> stage unavailable
      </IntelBadge>
    );
  }
  if (serving.kind === "not_deployed") {
    return (
      <span className="inline-flex flex-col items-start gap-0.5">
        <ApprovalStateChip state="registered" />
        <span className="text-[10px] font-bold text-slate-400" title={COPY.modelOps.artifactNotDeployed}>
          not deployed
        </span>
      </span>
    );
  }
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <ApprovalStateChip state={serving.stage} />
      <span className="text-[10px] font-bold tabular-nums text-slate-400">
        <MonoCode>{serving.deploymentId}</MonoCode>
        {serving.rolloutPercent == null ? "" : ` @ ${serving.rolloutPercent}%`}
      </span>
    </span>
  );
}

/** The "model card ✓ · receipt ✓ · scorecard SC-…" evidence sub-line. */
function EvidenceLine({ a }: { a: ModelOpsArtifactRow }) {
  return (
    <span className="text-[10.5px] font-semibold text-slate-400">
      model card {a.modelCardDigest ? "✓" : <span title={COPY.modelOps.artifactDigestAbsent}>—</span>} · receipt{" "}
      {a.receiptDigest ? "✓" : <span title={COPY.modelOps.artifactDigestAbsent}>—</span>} · scorecard{" "}
      {a.scorecardRef ?? (a.scorecardDigest ? "✓" : <span title={COPY.modelOps.artifactDigestAbsent}>—</span>)}
    </span>
  );
}

/**
 * Artifact registry table (screen 09): Artifact · Base lineage · Campaign ·
 * recipe · Artifact digest · Quant · size · Storage · Stage. Rows link to
 * the artifact detail route (lineage panel); retired rows dim, never hide.
 */
export function ArtifactTable({
  artifacts,
  serving,
}: {
  artifacts: ModelOpsArtifactRow[];
  serving: (a: ModelOpsArtifactRow) => ArtifactServingStage;
}) {
  return (
    <div className="overflow-hidden rounded-[20px] border border-plane-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1100px] border-collapse text-left">
          <caption className="sr-only">Registered AIVO EduCore artifacts, one row per artifact</caption>
          <thead>
            <tr>
              <th scope="col" className={TH_CLS}>Artifact</th>
              <th scope="col" className={TH_CLS}>Base lineage</th>
              <th scope="col" className={TH_CLS}>Campaign · recipe</th>
              <th scope="col" className={TH_CLS}>Artifact digest</th>
              <th scope="col" className={TH_CLS}>Quant · size</th>
              <th scope="col" className={TH_CLS}>Storage</th>
              <th scope="col" className={TH_CLS}>Stage</th>
            </tr>
          </thead>
          <tbody>
            {artifacts.map((a) => (
              <tr
                key={a.artifactId}
                className={cn(
                  "transition hover:bg-aivo-primary/5",
                  a.retirementState !== "active" && "opacity-55",
                )}
              >
                <td className={cn(TD_CLS, "whitespace-nowrap")}>
                  <Link
                    href={`/platform/model-ops/artifacts/${encodeURIComponent(a.artifactId)}`}
                    className="rounded text-[12.5px] font-extrabold text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
                  >
                    {a.familyMember} <span className="text-aivo-primary">{a.modelVersion}</span>
                  </Link>
                  <div className="mt-0.5">
                    <EvidenceLine a={a} />
                  </div>
                </td>
                <td className={TD_CLS}>
                  {a.baseModelRef ? (
                    <>
                      <MonoCode>
                        {a.baseModelRef}
                        {a.baseImmutableRevision ? ` @ ${a.baseImmutableRevision}` : ""}
                      </MonoCode>
                      {a.baseWeightsDigest ? (
                        <div className="mt-0.5">
                          <DigestCode digest={a.baseWeightsDigest} className="text-[10px] text-slate-400" />
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <span className="text-slate-300" title={COPY.modelOps.lineageFailClosed}>
                      —
                    </span>
                  )}
                </td>
                <td className={cn(TD_CLS, "whitespace-nowrap")}>
                  {a.campaignId ? (
                    <MonoCode className="text-aivo-primary-dark">{a.campaignId}</MonoCode>
                  ) : (
                    <span className="text-slate-300">—</span>
                  )}
                  <div className="mt-0.5 text-[10.5px] font-semibold text-slate-400">
                    {a.recipeId ?? a.recipeVersion ?? "—"}
                  </div>
                </td>
                <td className={TD_CLS}>
                  <DigestCode digest={a.artifactDigest} />
                </td>
                <td className={cn(TD_CLS, "whitespace-nowrap text-[11.5px] font-semibold text-slate-600")}>
                  {quantWord(a)}
                  <div className="text-[10.5px] font-semibold text-slate-400">{gb(a.sizeBytes)}</div>
                </td>
                <td className={TD_CLS}>
                  {a.storageUri ? (
                    <MonoCode className="text-[10px] text-slate-400">{a.storageUri}</MonoCode>
                  ) : (
                    <span className="text-slate-300">—</span>
                  )}
                </td>
                <td className={TD_CLS}>
                  <ArtifactStageCell serving={serving(a)} retirementState={a.retirementState} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-plane-100 px-5 py-2.5 text-[11.5px] font-semibold text-slate-400">
        <span>{COPY.modelOps.artifactActionsFooter}</span>
        <span>{COPY.modelOps.artifactOpenLineage}</span>
      </div>
    </div>
  );
}

/**
 * Artifact detail body (screen 09 lineage panel + registry record): the
 * digest set (each a DigestCode or explicit absence), the registry metadata,
 * and the 6-step lineage chain — base → data → campaign → artifact →
 * scorecard → deployment — rendered twice via the shared LineageChain
 * (aria-hidden visual chain + real table).
 */
export function ArtifactDetailBody({
  artifact,
  serving,
}: {
  artifact: ModelOpsArtifactRow;
  serving: ArtifactServingStage;
}) {
  const a = artifact;
  const digestRows: { label: string; digest: string | null }[] = [
    { label: "Artifact digest", digest: a.artifactDigest },
    { label: "Bundle digest", digest: a.bundleDigest },
    { label: "Tokenizer digest", digest: a.tokenizerDigest },
    { label: "Model-card digest", digest: a.modelCardDigest },
    { label: "Receipt digest", digest: a.receiptDigest },
    { label: "Scorecard digest", digest: a.scorecardDigest },
  ];
  return (
    <div className="space-y-4">
      <div className="grid items-start gap-4 xl:grid-cols-2">
        {/* Digests — the attributability record. */}
        <section className="rounded-[20px] border border-plane-200 bg-white px-5 py-4 shadow-sm">
          <h2 className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
            Digests
          </h2>
          <dl className="mt-2">
            {digestRows.map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-3 border-b border-plane-50 py-2 last:border-b-0">
                <dt className="text-[12px] font-bold text-slate-600">{row.label}</dt>
                <dd>
                  {row.digest ? (
                    <DigestCode digest={row.digest} />
                  ) : (
                    <span
                      className="text-[12px] font-semibold text-slate-300"
                      title={COPY.modelOps.artifactDigestAbsent}
                    >
                      — absent
                    </span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-2.5 text-[11px] font-semibold text-slate-400">
            Every serving response is attributable to one artifact digest. {COPY.modelOps.lineageFailClosed}
          </p>
        </section>

        {/* Registry metadata. */}
        <section className="rounded-[20px] border border-plane-200 bg-white px-5 py-4 shadow-sm">
          <h2 className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
            Registry record
          </h2>
          <dl className="mt-2">
            {(
              [
                ["Family · version", `${a.familyMember} ${a.modelVersion}`],
                ["Artifact kind", a.artifactKind],
                ["Quantization", quantWord(a)],
                ["Size", gb(a.sizeBytes)],
                ["Campaign", a.campaignId ?? "—"],
                ["Recipe", a.recipeId ?? a.recipeVersion ?? "—"],
                [
                  "Dataset manifests",
                  a.datasetManifestDigests.length > 0
                    ? `${a.datasetManifestDigests.length} pinned`
                    : "—",
                ],
                ["Scorecard", a.scorecardRef ?? "—"],
                ["Storage", a.storageUri ?? "—"],
                ["Registered", a.registeredAt ? a.registeredAt.slice(0, 10) : "—"],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="flex items-center justify-between gap-3 border-b border-plane-50 py-2 last:border-b-0">
                <dt className="text-[12px] font-bold text-slate-600">{label}</dt>
                <dd className="text-right">
                  <MonoCode className="text-slate-500">{value}</MonoCode>
                </dd>
              </div>
            ))}
          </dl>
          {a.retirementState !== "active" ? (
            <div className="mt-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[11.5px] font-bold text-red-700">
              <ApprovalStateChip state={a.retirementState} />{" "}
              {a.retirementAt ? `since ${a.retirementAt.slice(0, 10)}` : "date not recorded"} ·{" "}
              {a.retirementReason ?? "reason not recorded"}
            </div>
          ) : null}
        </section>
      </div>

      {/* Lineage — the 6-step chain, rendered twice. */}
      <section className="overflow-hidden rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-baseline gap-2.5 px-5 pb-1 pt-4">
          <h2 className="font-heading text-[16px] font-semibold text-ink">
            Lineage · <MonoCode className="text-[13px] text-aivo-primary-dark">{a.artifactId}</MonoCode>
          </h2>
          <span className="text-[11.5px] font-semibold text-slate-400">
            {COPY.modelOps.lineageTwinCaption}
          </span>
        </div>
        <div className="px-5 pb-4 pt-2">
          <LineageChain steps={artifactLineageChain(a, serving)} />
        </div>
      </section>
    </div>
  );
}
