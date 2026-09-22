// Server-renderable, stateless.
import { IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import type { CampaignDetailRow, OperatorEvidenceItem } from "@/lib/platform-api/operator-status";
import { EvidenceChips, ToneDot } from "./IdentityPanel";
import { LADDER_TONE, ageLabel, isTrafficStage, secondsBetween, stageRank, type LadderStatus } from "./tokens";
import { cn } from "@/lib/cn";

export const LADDER_RUNGS = ["trainingComplete", "candidateReady", "servingQualified", "trafficAuthorized"] as const;
export type LadderRungKey = (typeof LADDER_RUNGS)[number];

export interface LadderRung {
  key: LadderRungKey;
  label: string;
  status: LadderStatus;
  /** Why the rung is where it is — in the producer's or the CLI's vocabulary. */
  reason: string;
  evidence: OperatorEvidenceItem[];
  /** Age of the newest evidence item relative to the DTO's observedAt. */
  newestAgeSeconds: number | null;
  /** True when the rung rests on synthetic or stale evidence (never green-only). */
  caveat: string | null;
}

const LABELS: Record<LadderRungKey, string> = {
  trainingComplete: "Training complete",
  candidateReady: "Candidate ready",
  servingQualified: "Serving qualified",
  trafficAuthorized: "Traffic authorized",
};

const pick = (items: OperatorEvidenceItem[], ...names: string[]) => items.filter((e) => names.includes(e.name));
const newestAge = (items: OperatorEvidenceItem[], observedAt: string | null): number | null => {
  const ages = items.map((e) => secondsBetween(e.asOf, observedAt)).filter((a): a is number => a != null);
  return ages.length ? Math.min(...ages) : null;
};
const caveatOf = (items: OperatorEvidenceItem[]): string | null => {
  const synthetic = items.filter((e) => e.state === "synthetic").map((e) => e.name);
  const stale = items.filter((e) => e.state === "stale").map((e) => e.name);
  const parts: string[] = [];
  if (synthetic.length) parts.push(`synthetic: ${synthetic.join(", ")}`);
  if (stale.length) parts.push(`stale: ${stale.join(", ")}`);
  return parts.length ? parts.join(" · ") : null;
};

/**
 * The four campaign-level readiness rungs, each derived from TYPED DTO
 * fields and each carrying its own evidence — they never collapse into one
 * badge. Vocabulary: PASS / HOLD / FAIL / BLOCKED_REAL_ENV (the CLI's), plus
 * UNKNOWN when the DTO carries no evidence either way.
 *
 *   trainingComplete  — a signed training receipt read back (artifact.receiptPresent)
 *   candidateReady    — an eligible, remote-verified candidate bundle
 *   servingQualified  — the state machine's qualification decision (qualificationState)
 *   trafficAuthorized — an ACTIVE binding at a traffic stage within the signed ceiling
 *
 * Program-level readiness (sourceComplete / realTrainingProven /
 * servingQualified / productionAuthorized) is a different document
 * (readiness/1, CLI `readiness`) and is not restated here.
 */
export function deriveLadder(detail: CampaignDetailRow): LadderRung[] {
  const ev = detail.evidence;
  const observed = detail.observedAt;
  const realEnv = detail.schema === "pre-progress-columns" || (detail.blockedReason ?? "").startsWith("registry-database-unconfigured");

  // 1 — training complete
  const receiptEv = pick(ev, "training-receipt");
  let training: LadderStatus;
  let trainingReason: string;
  if (detail.status === "failed") {
    training = "FAIL";
    trainingReason = detail.failure ? `step-failed:train (${detail.failure.code})` : "step-failed:train";
  } else if (detail.artifact.receiptPresent && detail.artifact.receiptDigest) {
    training = "PASS";
    trainingReason = "signed training receipt read back";
  } else if (realEnv) {
    training = "BLOCKED_REAL_ENV";
    trainingReason = detail.blockedReason ?? "real-environment-unavailable";
  } else if (detail.status === "cancelled" || detail.status === "rejected") {
    training = "NOT_APPLICABLE";
    trainingReason = `terminal:${detail.status}`;
  } else {
    training = "HOLD";
    trainingReason = detail.blockedReason ?? (detail.status === "running" ? "training in progress" : `awaiting:${detail.status}`);
  }

  // 2 — candidate ready
  const bundleEv = pick(ev, "candidate-bundle", "checkpoint");
  const c = detail.candidate;
  let candidate: LadderStatus;
  let candidateReason: string;
  if (training === "FAIL" || training === "NOT_APPLICABLE") {
    candidate = "NOT_APPLICABLE";
    candidateReason = `no candidate: ${trainingReason}`;
  } else if (detail.candidateState === "evaluation-failed" || detail.candidateState === "rejected") {
    candidate = "FAIL";
    candidateReason = "candidate-not-exported:evaluation-failed";
  } else if (c && c.eligible && c.remoteVerifiedAt && ["candidate-ready", "evaluating", "qualified"].includes(detail.candidateState)) {
    candidate = "PASS";
    candidateReason = `eligible bundle remote-verified (${detail.candidateState})`;
  } else if (detail.candidateState === "upload-pending") {
    candidate = "HOLD";
    candidateReason = "candidate-not-exported:not-remote-verified (partial upload)";
  } else if (training === "BLOCKED_REAL_ENV") {
    candidate = "BLOCKED_REAL_ENV";
    candidateReason = trainingReason;
  } else if (training !== "PASS") {
    candidate = "HOLD";
    candidateReason = "training not complete";
  } else {
    candidate = "HOLD";
    candidateReason = c ? "candidate-not-exported:not-remote-verified" : "candidate-not-exported";
  }

  // 3 — serving qualified
  const evalEv = pick(ev, "candidate-evaluation", "scorecard");
  let serving: LadderStatus;
  let servingReason: string;
  if (detail.qualificationState === "qualified") {
    serving = "PASS";
    servingReason = `qualified (${detail.qualificationSource})`;
  } else if (detail.qualificationState === "rejected") {
    serving = "FAIL";
    servingReason = `rejected (${detail.qualificationSource})`;
  } else if (candidate === "NOT_APPLICABLE" || candidate === "FAIL") {
    serving = "NOT_APPLICABLE";
    servingReason = candidateReason;
  } else if (detail.qualificationState === "evaluating") {
    serving = "HOLD";
    servingReason = "human-decision-required:evaluation";
  } else if (candidate === "BLOCKED_REAL_ENV") {
    serving = "BLOCKED_REAL_ENV";
    servingReason = candidateReason;
  } else {
    serving = "HOLD";
    servingReason = "serving-not-qualified";
  }

  // 4 — traffic authorized
  const ceiling = detail.pool.ceiling;
  const activeTraffic = detail.pool.bindings.filter((b) => b.active && isTrafficStage(b.stage));
  const ceilingRank = stageRank(ceiling?.maxStage ?? null);
  let traffic: LadderStatus;
  let trafficReason: string;
  if (serving !== "PASS") {
    traffic = serving === "NOT_APPLICABLE" || serving === "FAIL" ? "NOT_APPLICABLE" : serving === "BLOCKED_REAL_ENV" ? "BLOCKED_REAL_ENV" : "HOLD";
    trafficReason = `serving not qualified (${servingReason})`;
  } else if (ceiling && ceilingRank != null && ceilingRank < 3) {
    traffic = "HOLD";
    trafficReason = `ceiling-holds:${ceiling.name}:max-stage:${ceiling.maxStage}`;
  } else if (activeTraffic.length === 0) {
    traffic = "HOLD";
    trafficReason = detail.pool.bindings.some((b) => b.active) ? `not-a-traffic-stage:${detail.pool.highestStage ?? "unknown"}` : "no-deployment-binding";
  } else if (!detail.rollback.rollbackAvailable) {
    traffic = "HOLD";
    trafficReason = "rollback-target-missing (fail-closed path applies)";
  } else if (!isTrafficStage(detail.status)) {
    traffic = "HOLD";
    trafficReason = `binding at ${activeTraffic[0]!.stage} but campaign status is ${detail.status}`;
  } else {
    traffic = "PASS";
    trafficReason = `active ${activeTraffic[0]!.stage} binding with a qualified rollback target`;
  }
  const bindingEv: OperatorEvidenceItem[] = activeTraffic.map((b) => ({
    name: "traffic-binding",
    state: b.receiptStatus === "verified" ? "measured" : "missing",
    provenance: b.deploymentId,
    asOf: null,
    note: b.receiptStatus ? `receipt ${b.receiptStatus}` : "receipt status unknown",
  }));

  return [
    { key: "trainingComplete", label: LABELS.trainingComplete, status: training, reason: trainingReason, evidence: receiptEv, newestAgeSeconds: newestAge(receiptEv, observed), caveat: caveatOf(receiptEv) },
    { key: "candidateReady", label: LABELS.candidateReady, status: candidate, reason: candidateReason, evidence: bundleEv, newestAgeSeconds: newestAge(bundleEv, observed), caveat: caveatOf(bundleEv) },
    { key: "servingQualified", label: LABELS.servingQualified, status: serving, reason: servingReason, evidence: evalEv, newestAgeSeconds: newestAge(evalEv, observed), caveat: caveatOf(evalEv) },
    { key: "trafficAuthorized", label: LABELS.trafficAuthorized, status: traffic, reason: trafficReason, evidence: bindingEv, newestAgeSeconds: newestAge(bindingEv, observed), caveat: caveatOf(bindingEv) },
  ];
}

/** Four tiles, one per rung, each with its own state + evidence + age. */
export function ReadinessLadder({ detail }: { detail: CampaignDetailRow }) {
  const rungs = deriveLadder(detail);
  return (
    <section aria-labelledby="readiness-ladder-heading" data-execution-panel="readiness-ladder" className="min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="readiness-ladder-heading" className="font-heading text-[15px] font-semibold text-ink">
          Readiness ladder
        </h2>
        <p className="text-[11.5px] font-semibold text-slate-400">
          Four distinct states with their own evidence — never one all-green light. Program-level readiness:{" "}
          <MonoCode>readiness/1</MonoCode> (CLI <MonoCode>readiness</MonoCode>).
        </p>
      </div>
      <ol className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4" aria-label="Readiness rungs">
        {rungs.map((r, i) => {
          const tone = LADDER_TONE[r.status];
          return (
            <li
              key={r.key}
              data-ladder-rung={r.key}
              data-ladder-status={r.status}
              className={cn("min-w-0 rounded-2xl border border-plane-100 bg-plane-50/60 px-4 py-3", r.status === "PASS" && "border-emerald-200")}
            >
              <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">
                {i + 1} · {r.label}
              </div>
              <div className="mt-1.5 flex items-center gap-1.5">
                <ToneDot tone={tone} />
                <IntelBadge tone={tone}>{r.status.replace(/_/g, " ")}</IntelBadge>
                {r.newestAgeSeconds != null ? (
                  <span className="text-[11px] font-semibold text-slate-400">evidence {ageLabel(r.newestAgeSeconds)} old</span>
                ) : (
                  <span className="text-[11px] font-semibold text-slate-400">evidence undated</span>
                )}
              </div>
              <div className="mt-1 text-[11.5px] font-semibold leading-snug text-slate-500">
                <MonoCode className="text-slate-600">{r.reason || "—"}</MonoCode>
              </div>
              {r.caveat ? (
                <div className="mt-1 text-[11px] font-bold text-amber-700" data-ladder-caveat>
                  rests on {r.caveat} — the ceiling stands
                </div>
              ) : null}
              <div className="mt-2">
                <EvidenceChips items={r.evidence} observedAt={detail.observedAt} emptyNote="no evidence item for this rung" />
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
