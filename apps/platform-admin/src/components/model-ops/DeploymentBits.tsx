// Stateless chrome for the Deployment Ladder console (spec 08, screens
// 10/11) — server-renderable, client islands may import freely (the
// ModelOpsBits pattern). Honesty rules enforced here: every metric renders
// its real value or an explicit em-dash ("not a zero"), an empty stage is an
// EXPLICIT card (never a hidden column), unmet promotion gates render FIRST
// and are never hidden, and a failed gates read is "unknown gates", not
// passed gates.
import type { ReactNode } from "react";
import { CircleCheck, OctagonX, ShieldAlert } from "lucide-react";
import { IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import { NotInstrumented } from "@/components/tutor-ops/TutorOpsBits";
import { ApprovalStateChip, DigestCode } from "@/components/model-ops/ModelOpsBits";
import {
  unmetPromotionGates,
  type ModelOpsDeploymentRow,
  type ModelOpsPromotionGates,
  type ModelOpsStageReport,
} from "@/lib/platform-api/model-ops-shared";
import { COPY } from "@/copy";
import { cn } from "@/lib/cn";

/** Field row: label + value (value is an em-dash component when unserved). */
function FieldRow({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-2 text-[11.5px] font-semibold">
      <span className="shrink-0 text-slate-400">{k}</span>
      <span className="min-w-0 text-right text-slate-600">{children}</span>
    </div>
  );
}

/** Nullable numeric metric: real value with unit, or the honest em-dash. */
function Metric({ value, unit, hint }: { value: number | null; unit?: string; hint?: string }) {
  if (value == null) return <NotInstrumented label={hint ?? "not served — not a zero"} />;
  return (
    <span className="tabular-nums">
      {value.toLocaleString()}
      {unit ?? ""}
    </span>
  );
}

/**
 * The EXPLICIT empty-stage card (spec 08): "No active shadow" + the last
 * completed report ref when the wire served one — never a hidden column,
 * never an invented history.
 */
export function EmptyStageCard({
  stageLabel,
  report,
}: {
  stageLabel: string;
  report: ModelOpsStageReport | null;
}) {
  return (
    <article
      data-empty-stage={stageLabel.toLowerCase()}
      className="rounded-2xl border border-dashed border-plane-200 bg-plane-50/50 px-4 py-4"
    >
      <div className="text-[13px] font-extrabold text-slate-500">
        {COPY.modelOps.ladderEmptyStage(stageLabel.toLowerCase())}
      </div>
      {report ? (
        <div className="mt-1 text-[11.5px] font-semibold text-slate-400">
          {report.note ? <>{report.note} · </> : null}
          report <MonoCode>{report.ref}</MonoCode>
          {report.at ? <> · {report.at.slice(0, 10)}</> : null}
        </div>
      ) : (
        <div className="mt-1 text-[11.5px] font-semibold text-slate-400">
          {COPY.modelOps.ladderNoStageReport}
        </div>
      )}
      <div className="mt-1.5">
        <IntelBadge tone="neutral">empty</IntelBadge>
      </div>
    </article>
  );
}

/**
 * One deployment card with ALL spec-08 fields. Every metric is the last
 * server-reported value or an explicit em-dash; active sessions are a live
 * count or an honest unavailable, never zero. Action buttons arrive as
 * `actions` from the client island (kill/rollback are ALWAYS among them for
 * manage roles — never behind a promotion gate).
 */
export function DeploymentCard({
  d,
  actions,
}: {
  d: ModelOpsDeploymentRow;
  actions?: ReactNode;
}) {
  const chipState = d.killSwitchEngaged ? "killed" : d.paused ? "paused" : d.stage;
  return (
    <article
      data-deployment-id={d.deploymentId}
      className="rounded-2xl border border-plane-100 bg-white px-4 py-3.5 shadow-sm"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-extrabold text-ink">
          {d.modelId}
          {d.modelVersion ? ` ${d.modelVersion}` : ""}
        </span>
        <ApprovalStateChip state={chipState} />
        {d.active ? null : <IntelBadge tone="neutral">inactive</IntelBadge>}
      </div>
      <div className="mt-0.5">
        <MonoCode className="text-[11px]">{d.deploymentId}</MonoCode>
      </div>

      <div className="mt-2.5 space-y-1">
        <FieldRow k="Artifact digest">
          {d.artifactDigest ? <DigestCode digest={d.artifactDigest} /> : <NotInstrumented label="artifact digest not served" />}
        </FieldRow>
        <FieldRow k="Runtime image">
          {d.runtimeImage ?? <NotInstrumented label="runtime image not served" />}
        </FieldRow>
        <FieldRow k="GPU pool">{d.gpuPool ?? <NotInstrumented label="GPU pool not served" />}</FieldRow>
        <FieldRow k="Replicas">
          <Metric value={d.replicas} />
        </FieldRow>
        <FieldRow k="Rollout">
          {d.rolloutPercent == null ? (
            <NotInstrumented label="rollout percent unavailable — not a zero" />
          ) : (
            <span className="tabular-nums">{d.rolloutPercent}%</span>
          )}
        </FieldRow>
        <FieldRow k="Eligible tenants">
          {d.eligibleTenants == null ? (
            <NotInstrumented label="tenant scope not served" />
          ) : (
            d.eligibleTenants.join(", ") || "none"
          )}
        </FieldRow>
        <FieldRow k="Eligible tutors">
          {d.eligibleTutors == null ? (
            <NotInstrumented label="tutor eligibility not served" />
          ) : (
            <span>
              {d.eligibleTutors.eligible.length} of 14
              {d.eligibleTutors.excluded.length > 0
                ? ` · excluded: ${d.eligibleTutors.excluded.join(", ")}`
                : ""}
            </span>
          )}
        </FieldRow>
        <FieldRow k="Active sessions">
          <Metric value={d.metrics.activeSessions} hint={COPY.modelOps.activeSessionsUnavailable} />
        </FieldRow>
        <FieldRow k="p95 latency">
          <Metric value={d.metrics.p95LatencyMs} unit=" ms" />
        </FieldRow>
        <FieldRow k="Throughput">
          <Metric value={d.metrics.throughputTps} unit=" tok/s" />
        </FieldRow>
        <FieldRow k="GPU memory">
          <Metric value={d.metrics.gpuMemoryPct} unit="%" />
        </FieldRow>
        <FieldRow k="Fallback rate">
          <Metric value={d.metrics.fallbackRatePct} unit="%" />
        </FieldRow>
        <FieldRow k="Error rate">
          <Metric value={d.metrics.errorRatePct} unit="%" />
        </FieldRow>
        <FieldRow k="Safety incidents">
          <Metric value={d.metrics.safetyIncidents} hint="not served — an absence, not zero incidents" />
        </FieldRow>
        <FieldRow k="Rollback target">
          {d.rollbackTarget ? (
            <MonoCode>{d.rollbackTarget}</MonoCode>
          ) : (
            <NotInstrumented label="no rollback target named — a visible gap" />
          )}
        </FieldRow>
        <FieldRow k="Kill state">
          {d.killSwitchEngaged ? (
            <IntelBadge tone="danger">
              <OctagonX className="h-3 w-3" aria-hidden /> engaged
            </IntelBadge>
          ) : (
            <IntelBadge tone="ok">
              <CircleCheck className="h-3 w-3" aria-hidden /> NOT engaged
            </IntelBadge>
          )}
        </FieldRow>
        {d.receiptStatus ? (
          <FieldRow k="Receipt">
            <span className={cn(d.receiptStatus === "verified" ? "text-emerald-700" : "text-amber-700")}>
              {d.receiptStatus.replace(/_/g, " ")}
            </span>
          </FieldRow>
        ) : null}
      </div>

      {actions ? <div className="mt-3 flex flex-wrap gap-1.5 border-t border-plane-100 pt-2.5">{actions}</div> : null}
    </article>
  );
}

/**
 * The promotion-gates block (spec 08 / screen 11) — rendered ABOVE the form
 * in the promotion confirm and never hidden:
 *   · a failed read renders "gates could not be read — unknown gates are not
 *     passed gates" (red), never an all-clear;
 *   · unmet gates list FIRST, red, each with its measured value;
 *   · met gates follow, smaller; the server refuses independently regardless.
 */
export function PromotionGatesBlock({
  gates,
  reasonCode,
}: {
  /** null = the gates read failed (reasonCode names why). */
  gates: ModelOpsPromotionGates | null;
  reasonCode?: string;
}) {
  if (gates == null) {
    return (
      <div
        data-gates-state="unavailable"
        className="mt-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3"
      >
        <div className="flex items-start gap-2 text-[12px] font-extrabold text-red-800">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            {COPY.modelOps.gatesUnavailable}
            {reasonCode ? (
              <MonoCode className="ml-1.5 text-red-700">{reasonCode.toUpperCase()}</MonoCode>
            ) : null}
          </span>
        </div>
      </div>
    );
  }
  const unmet = unmetPromotionGates(gates);
  const met = gates.gates.filter((g) => !unmet.includes(g));
  const evidence = [
    gates.soak ? `Soak ${gates.soak}` : null,
    gates.openIncidents == null
      ? null
      : `${gates.openIncidents} open incident${gates.openIncidents === 1 ? "" : "s"} on this deployment`,
    gates.slo ? gates.slo : null,
    gates.scorecardRef ? `scorecard ${gates.scorecardRef}` : null,
  ].filter((v): v is string => v != null);
  return (
    <div
      data-gates-state={unmet.length > 0 ? "unmet" : "met"}
      className={cn(
        "mt-3 rounded-2xl border px-4 py-3",
        unmet.length > 0 ? "border-red-200 bg-red-50" : "border-emerald-200 bg-emerald-50",
      )}
    >
      {unmet.length > 0 ? (
        <>
          <div className="text-[11px] font-extrabold uppercase tracking-[0.05em] text-red-800">
            {COPY.modelOps.gatesUnmetHeading(unmet.length)}
          </div>
          <ul className="mt-1.5 space-y-1">
            {unmet.map((g) => (
              <li key={g.gate} className="text-[12px] font-bold text-red-800">
                {g.gate.replace(/_/g, " ")}
                {g.measured ? (
                  <>
                    {" — "}
                    <MonoCode className="text-red-700">{g.measured}</MonoCode>
                  </>
                ) : (
                  <span className="font-semibold"> — measured value not served</span>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-[11.5px] font-semibold text-red-700">
            {COPY.modelOps.gatesUnmetNote(unmet.length)}
          </p>
        </>
      ) : (
        <div className="text-[12px] font-extrabold text-emerald-800">
          {COPY.modelOps.gatesAllMet(gates.gates.length)}
        </div>
      )}
      {evidence.length > 0 ? (
        <p className={cn("mt-1.5 text-[11.5px] font-semibold", unmet.length > 0 ? "text-red-700" : "text-emerald-700")}>
          {evidence.join(" · ")}
        </p>
      ) : null}
      {met.length > 0 && unmet.length > 0 ? (
        <p className="mt-1 text-[10.5px] font-semibold text-slate-500">
          met: {met.map((g) => g.gate.replace(/_/g, " ")).join(" · ")}
        </p>
      ) : null}
    </div>
  );
}

/** Rollout-semantics footer copy (spec 08) — the three standing rules. */
export function RolloutSemanticsNote() {
  return (
    <p className="mt-3 rounded-2xl border border-plane-100 bg-plane-50/60 px-4 py-3 text-[11.5px] font-semibold leading-relaxed text-slate-500">
      {COPY.modelOps.ladderRolloutSemantics} {COPY.modelOps.ladderCanaryIsProduction}{" "}
      {COPY.modelOps.ladderIepIgnoresCanary}
    </p>
  );
}
