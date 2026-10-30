import { requireConsole } from "@/lib/auth/console";
import { Badge, Card, PageHeader } from "@/components/primitives";
import { readModelReadinessSource, type ModelReadinessRow } from "@/lib/platform-api/server";
import { CapacityPosture } from "./CapacityPosture";

/**
 * /platform/model-readiness — the per-tutor-model readiness matrix
 * (C2C-003), composed by model-serving-svc from the SAME deployment
 * bindings its inference gateway enforces: what this page shows is what
 * the runtime obeys.
 *
 * Honesty rules the rendering keeps:
 *  - "Never deployed" is a stated fact, not an empty row or a zero;
 *  - an unreachable registry renders as UNAVAILABLE — there is no fixture
 *    and no invented metric anywhere on this page;
 *  - `servable` is the gateway's own condition (an active canary or
 *    production binding), shown with the rollback target and the
 *    scorecard's data origin so "earned on real data" is visible
 *    (invariant 19).
 */
export default async function ModelReadinessPage() {
  await requireConsole("model-readiness");
  const source = await readModelReadinessSource();

  return (
    <>
      <PageHeader
        title="Model readiness"
        subtitle="AIVO model family — deployment stages, serve posture, rollback targets. Read-only; composed from the registry the gateway enforces."
      />
      {source.state !== "ok" ? (
        <Card className="border-amber-200 bg-amber-50">
          <div className="flex items-center gap-2.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-500" />
            <span className="text-[13px] font-semibold text-amber-800">
              {source.state === "not_configured"
                ? "Model-serving registry is not configured for this control plane (MODEL_SERVING_SVC_URL unset)."
                : source.state === "permission_limited"
                  ? "This session is not permitted to read the model-serving registry."
                  : "Model-serving registry unavailable — readiness is unknown, not healthy."}
              {source.reasonCode ? ` (${source.reasonCode})` : null}
            </span>
          </div>
        </Card>
      ) : (
        <>
          <ModelMatrix rows={source.data ?? []} sourceAsOf={source.sourceAsOf} />
          <CapacityPosture rows={source.data ?? []} />
        </>
      )}
    </>
  );
}

function ModelMatrix({ rows, sourceAsOf }: { rows: ModelReadinessRow[]; sourceAsOf?: string }) {
  const servable = rows.filter((r) => r.servable).length;
  const neverDeployed = rows.filter((r) => r.observed === null).length;
  return (
    <>
      <p className="mb-4 text-[13px] text-slate-500">
        {servable} of {rows.length} family models servable · {neverDeployed} never deployed
        {sourceAsOf ? ` · observed ${sourceAsOf}` : null}
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {rows.map((row) => (
          <Card key={row.modelId}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono text-[14px] font-semibold text-slate-800">{row.modelId}</div>
                {row.observed === null ? (
                  <p className="mt-1 text-[13px] text-slate-500">
                    Never deployed — no bindings exist for this model. This is a stated absence, not a zero.
                  </p>
                ) : (
                  <div className="mt-1 space-y-1 text-[13px] text-slate-600">
                    <p>
                      Stages: <span className="font-mono">{row.observed.stagesPresent.join(" → ") || "—"}</span>
                      {" · "}
                      {row.observed.totalBindings} binding{row.observed.totalBindings === 1 ? "" : "s"}
                    </p>
                    {row.observed.activeTraffic ? (
                      <p>
                        Serving <span className="font-mono">{row.observed.activeTraffic.modelVersion}</span> at{" "}
                        <span className="font-mono">{row.observed.activeTraffic.stage}</span>
                        {" · rollback → "}
                        <span className="font-mono">
                          {row.observed.activeTraffic.rollbackDeploymentId ?? "none"}
                        </span>
                      </p>
                    ) : (
                      <p>No active traffic deployment.</p>
                    )}
                    {row.observed.latestScorecard?.dataOrigin ? (
                      <p>
                        Scorecard data origin:{" "}
                        <span className="font-mono">{row.observed.latestScorecard.dataOrigin}</span>
                      </p>
                    ) : null}
                  </div>
                )}
                {row.reasonCodes.length > 0 ? (
                  <p className="mt-1 font-mono text-[12px] text-slate-400">{row.reasonCodes.join(", ")}</p>
                ) : null}
              </div>
              <Badge tone={row.servable ? "ok" : "neutral"}>
                {row.servable ? "Servable" : "Not servable"}
              </Badge>
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
