// Server-renderable "Primary model vs candidates" panel for the Model
// Operations overview (screen 01). Stateless — everything renders from the
// REAL per-plane reads it is handed; a failed read renders Unavailable + its
// reason code, never zero, and one plane's failure never recolors the other
// half of the panel.
import Link from "next/link";
import { IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import { FreshnessBadge, SourceLine, UnavailableValue } from "@/components/ui/FreshnessBadge";
import { NotInstrumented } from "@/components/tutor-ops/TutorOpsBits";
import { freshnessOf, utcTime } from "@/lib/dashboard/provenance";
import type { OverviewSourceResult } from "@/lib/platform-api/types";
import {
  routeMixFromServingModes,
  type ModelOpsArtifactRow,
  type ModelOpsCandidateRow,
  type ModelOpsDeploymentRow,
  type ModelOpsTutorRow,
  type RouteMix,
} from "@/lib/platform-api/model-ops-shared";
import { ApprovalStateChip, DigestCode } from "@/components/model-ops/ModelOpsBits";
import { COPY } from "@/copy";

type TutorMatrix = { generatedAt: string; windowDays: number; tutors: ModelOpsTutorRow[] };

/** Aggregate the 7-day route mix across every tutor's REAL servingModes. */
function aggregateRouteMix(tutors: ModelOpsTutorRow[]): RouteMix | null {
  const sum: Record<string, number> = {};
  let anyTraffic = false;
  for (const t of tutors) {
    if (!t.metrics.noTraffic) anyTraffic = true;
    for (const [mode, count] of Object.entries(t.metrics.servingModes)) {
      sum[mode] = (sum[mode] ?? 0) + count;
    }
  }
  return routeMixFromServingModes(sum, !anyTraffic);
}

function MiniStat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
        {label}
      </div>
      <div className="mt-0.5 font-heading text-[15px] font-semibold tabular-nums text-ink">
        {children}
      </div>
    </div>
  );
}

/**
 * Left: the current primary model, derived exclusively from the serving
 * plane's own rows (active production/canary deployments + the matching
 * registry artifact's lineage). Right: candidate models — explicitly NOT
 * AIVO EduCore — from the governance registry.
 */
export function PrimaryModelPanel({
  deployments,
  artifacts,
  candidates,
  tutors,
}: {
  deployments: OverviewSourceResult<ModelOpsDeploymentRow[]>;
  artifacts: OverviewSourceResult<ModelOpsArtifactRow[]>;
  candidates: OverviewSourceResult<ModelOpsCandidateRow[]>;
  tutors: OverviewSourceResult<TutorMatrix>;
}) {
  const active = (deployments.data ?? []).filter(
    (d) => d.active && (d.stage === "production" || d.stage === "canary"),
  );
  const prod = active.find((d) => d.stage === "production") ?? null;
  const prodArtifact =
    prod?.artifactDigest != null
      ? (artifacts.data ?? []).find((a) => a.artifactDigest === prod.artifactDigest) ?? null
      : null;
  const boundTutors =
    tutors.data == null || prod == null
      ? null
      : tutors.data.tutors.filter((t) => t.modelFamilyBinding === prod.modelId).length;
  const mix = tutors.data == null ? null : aggregateRouteMix(tutors.data.tutors);

  return (
    <section className="mb-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]">
      {/* ------------------------------------------------ current primary */}
      <div className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-aivo-primary" aria-hidden />
            <span className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-aivo-primary">
              Current primary model
            </span>
          </div>
          <FreshnessBadge freshness={freshnessOf(deployments.state)} />
        </div>

        {deployments.data == null ? (
          <div className="mt-3">
            <UnavailableValue />
            {deployments.reasonCode ? (
              <MonoCode className="ml-2 text-red-600">{deployments.reasonCode.toUpperCase()}</MonoCode>
            ) : null}
            <p className="mt-1.5 text-[12px] font-semibold text-slate-500">
              {COPY.modelOps.primaryUnknown}
            </p>
          </div>
        ) : prod == null ? (
          <p className="mt-3 text-[13px] font-semibold text-slate-500">
            {COPY.modelOps.primaryNoProduction}
          </p>
        ) : (
          <>
            <div className="mt-2 flex flex-wrap items-center gap-2.5">
              <h2 className="font-heading text-[22px] font-semibold tracking-tight text-ink">
                {prod.modelId}
              </h2>
              {active.map((d) => (
                <IntelBadge key={d.deploymentId} tone={d.stage === "production" ? "ok" : "violet"}>
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${d.stage === "production" ? "bg-emerald-500" : "bg-aivo-primary"}`}
                    aria-hidden
                  />{" "}
                  {d.modelVersion ?? "—"} · {d.stage} ·{" "}
                  {d.rolloutPercent == null ? "—" : `${d.rolloutPercent}%`}
                </IntelBadge>
              ))}
            </div>

            <div className="mt-2.5 text-[12px] font-semibold leading-relaxed text-slate-500">
              {prodArtifact ? (
                <>
                  Base lineage <MonoCode>{prodArtifact.baseModelRef ?? "—"}</MonoCode>
                  {prodArtifact.baseImmutableRevision ? (
                    <>
                      {" "}
                      @ rev <MonoCode>{prodArtifact.baseImmutableRevision}</MonoCode>
                    </>
                  ) : null}{" "}
                  → AIVO campaign <MonoCode>{prodArtifact.campaignId ?? "—"}</MonoCode> → artifact{" "}
                  <DigestCode digest={prodArtifact.artifactDigest} /> ·{" "}
                  {prodArtifact.receiptDigest ? (
                    <span className="text-emerald-700">signed receipt ✓</span>
                  ) : (
                    <span title="No signed stage receipt in the registry read — an absence, not a pass.">
                      receipt —
                    </span>
                  )}{" "}
                  ·{" "}
                  {prodArtifact.modelCardDigest ? (
                    <span>model card {prodArtifact.modelVersion}</span>
                  ) : (
                    <span title="No model card digest in the registry read.">model card —</span>
                  )}
                </>
              ) : artifacts.data == null ? (
                <>
                  Lineage unavailable{" "}
                  {artifacts.reasonCode ? (
                    <MonoCode className="text-red-600">{artifacts.reasonCode.toUpperCase()}</MonoCode>
                  ) : null}{" "}
                  — the artifact registry could not be read. It is not a lineage gap in the model.
                </>
              ) : (
                <>
                  Lineage: serving digest{" "}
                  {prod.artifactDigest ? <DigestCode digest={prod.artifactDigest} /> : "—"} has no
                  matching row in the registry read — a visible gap, never papered over.
                </>
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-plane-100 pt-3 sm:grid-cols-5">
              <MiniStat label="Serves">
                {boundTutors == null ? (
                  <NotInstrumented label="Tutor binding read unavailable — not zero tutors" />
                ) : (
                  `${boundTutors} tutor${boundTutors === 1 ? "" : "s"}`
                )}
              </MiniStat>
              <MiniStat label="IEP agent">
                <NotInstrumented label="IEP-agent pinning is not served to this plane yet — not unpinned" />
              </MiniStat>
              <MiniStat label="Self-hosted">
                {mix == null ? (
                  <NotInstrumented label={COPY.modelOps.noTraffic} />
                ) : (
                  `${mix.selfPct.toFixed(1)}%`
                )}
              </MiniStat>
              <MiniStat label="Hosted fallback">
                {mix == null ? (
                  <NotInstrumented label={COPY.modelOps.noTraffic} />
                ) : (
                  `${mix.hostedPct.toFixed(1)}%`
                )}
              </MiniStat>
              <MiniStat label="Deterministic">
                {mix == null ? (
                  <NotInstrumented label={COPY.modelOps.noTraffic} />
                ) : (
                  `${mix.deterministicPct.toFixed(1)}%`
                )}
              </MiniStat>
            </div>
          </>
        )}

        <div className="mt-3 border-t border-plane-100 pt-2">
          <SourceLine
            source={deployments.source}
            updated={`read ${utcTime(deployments.readAt)} UTC`}
          />
        </div>
      </div>

      {/* -------------------------------------- candidates (not EduCore) */}
      <div className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <span className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
            {COPY.modelOps.candidatesNotEducore}
          </span>
          <Link
            href="/platform/model-ops/candidates"
            className="whitespace-nowrap text-[11.5px] font-bold text-aivo-primary hover:text-aivo-primary-dark"
          >
            Open registry →
          </Link>
        </div>

        {candidates.data == null ? (
          <div className="mt-3">
            <UnavailableValue />
            {candidates.reasonCode ? (
              <MonoCode className="ml-2 text-red-600">{candidates.reasonCode.toUpperCase()}</MonoCode>
            ) : null}
          </div>
        ) : candidates.data.length === 0 ? (
          <p className="mt-3 text-[12.5px] font-semibold text-slate-400">
            No candidates registered — a truthful zero from the governance registry.
          </p>
        ) : (
          <ul className="mt-3 space-y-2.5">
            {candidates.data.slice(0, 4).map((c) => (
              <li key={c.candidateId} className="flex items-start gap-2.5">
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-aivo-primary/20 bg-aivo-primary/10 font-mono text-[10px] font-extrabold uppercase text-aivo-primary"
                  aria-hidden
                >
                  {c.displayName.slice(0, 2)}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-extrabold text-ink">{c.displayName}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                    <span>{c.licenseIdentifier}</span>
                    <ApprovalStateChip state={c.approvalState} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-3 border-t border-plane-100 pt-2">
          <SourceLine source={candidates.source} updated={`read ${utcTime(candidates.readAt)} UTC`} />
        </div>
      </div>
    </section>
  );
}
