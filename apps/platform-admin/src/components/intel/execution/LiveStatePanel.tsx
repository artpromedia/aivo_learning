// Server-renderable, stateless.
import { IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import { heartbeatLabel, progressLabel, type CampaignDetailRow } from "@/lib/platform-api/operator-status";
import { ExecutionPanel, Fact, UnknownValue } from "./IdentityPanel";
import { HEARTBEAT_TONE, ageLabel, campaignStatusTone, fmtUtc, type HeartbeatFreshness } from "./tokens";

export function heartbeatFreshness(detail: Pick<CampaignDetailRow, "heartbeat" | "staleHeartbeat">): HeartbeatFreshness {
  if (detail.heartbeat.fresh === null) return "unknown";
  if (detail.staleHeartbeat || detail.heartbeat.fresh === false) return "stale";
  return "fresh";
}

/**
 * Live campaign state: state-machine status, attempt / claim / lease,
 * heartbeat freshness and MEASURED progress.
 *
 * Honesty rules (the producer's, rendered without exception):
 *   - a stale heartbeat is NOT zero progress: the last measured value stays
 *     beside "stale (Xs)" and the bar is not drawn from a stale reading;
 *   - progress is `measured` or "not measured" — never a guessed phase;
 *   - `fresh: null` (undatable) is "unknown", neither fresh nor dead;
 *   - a pre-migration schema says so instead of inventing columns.
 */
export function LiveStatePanel({ detail }: { detail: CampaignDetailRow }) {
  const fresh = heartbeatFreshness(detail);
  const p = detail.progress;
  const measured = p.measured && p.percent != null;
  const active = detail.status === "running" || detail.status === "checkpointed";
  return (
    <ExecutionPanel
      id="live-state"
      title="Live state"
      subtitle="State machine, attempt / claim, heartbeat freshness and measured-or-unknown progress."
      badges={
        <>
          <IntelBadge tone={campaignStatusTone(detail.status)}>{detail.status.replace(/_/g, " ")}</IntelBadge>
          <IntelBadge tone={HEARTBEAT_TONE[fresh]} title={`Heartbeat source: ${detail.heartbeat.source ?? "unknown"}`}>
            heartbeat · {heartbeatLabel(detail)}
          </IntelBadge>
          {detail.schema === "pre-progress-columns" ? (
            <IntelBadge tone="neutral" title="The registry predates the campaign progress columns; progress, heartbeat source and candidate fields are unknown, not zero.">
              schema · pre-progress-columns
            </IntelBadge>
          ) : null}
        </>
      }
    >
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Fact label="Attempt" value={`${detail.attempt} / ${detail.maxAttempts || "?"}`} />
        <Fact label="Phase" value={p.phase} unknownNote="the runner has not reported a phase" />
        <Fact
          label="Claim"
          value={
            detail.claim.claimedBy ? (
              <span>
                <MonoCode className="text-ink">{detail.claim.claimedBy}</MonoCode>
                <IntelBadge tone={detail.claim.leaseActive ? "ok" : "warn"} title={`lease expires ${fmtUtc(detail.claim.leaseExpiresAt)}`}>
                  {detail.claim.leaseActive ? "lease active" : "lease lapsed"}
                </IntelBadge>
              </span>
            ) : null
          }
          unknownNote={active ? "no runner has claimed this attempt" : "no claim held (campaign not running)"}
        />
        <Fact label="Lease expires" value={detail.claim.leaseExpiresAt ? fmtUtc(detail.claim.leaseExpiresAt) : null} unknownNote="no lease" />
        <Fact
          label="Last heartbeat"
          value={detail.heartbeat.lastAt ? `${fmtUtc(detail.heartbeat.lastAt)} · ${ageLabel(detail.heartbeat.ageSeconds)} before read` : null}
          unknownNote="no heartbeat instant recorded"
        />
        <Fact label="Observed at" value={fmtUtc(detail.observedAt)} title="When model-serving-svc built this document" />
      </dl>

      <h3 className="mt-4 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">Progress</h3>
      <div role="status" aria-label="Campaign progress" data-progress-measured={measured ? "true" : "false"} className="mt-1.5">
        {fresh === "stale" ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[12.5px] font-bold text-amber-800" data-execution-state="stale-heartbeat">
            Heartbeat stale ({ageLabel(detail.heartbeat.ageSeconds)} since {fmtUtc(detail.heartbeat.lastAt)}). Last measured progress:{" "}
            {p.percent == null ? "not measured" : `${p.percent}%`}
            {p.stepsDone != null && p.stepsPlanned != null
              ? ` (${p.stepsDone.toLocaleString("en-US")} / ${p.stepsPlanned.toLocaleString("en-US")} steps, as of ${fmtUtc(p.asOf)})`
              : ""}
            {" — a stale runner is not 0 % progress; it is an interrupted worker until readback says otherwise."}
          </div>
        ) : measured ? (
          <>
            <div className="h-2 overflow-hidden rounded-full bg-plane-100" aria-hidden>
              <div className="h-full rounded-full bg-gradient-to-r from-aivo-primary to-cyan-400" style={{ width: `${Math.min(100, Math.max(0, p.percent ?? 0))}%` }} />
            </div>
            <div className="mt-1 text-[11.5px] font-semibold tabular-nums text-slate-500">
              {progressLabel(detail)}
              {p.stepsDone != null && p.stepsPlanned != null
                ? ` · ${p.stepsDone.toLocaleString("en-US")} / ${p.stepsPlanned.toLocaleString("en-US")} steps`
                : ""}
              {p.asOf ? ` · measured ${fmtUtc(p.asOf)}` : ""}
              {p.attempt != null ? ` · attempt ${p.attempt}` : ""}
            </div>
          </>
        ) : (
          <div className="text-[12.5px] font-semibold text-slate-500" data-execution-state="progress-unknown">
            Progress <UnknownValue note={p.schema === "pre-progress-columns" ? "pre-progress-columns schema" : "the runner has not reported step counts"} />
            {" — "}
            {fresh === "unknown" ? "the heartbeat cannot be dated either (lease-derived); " : ""}
            nothing here is inferred from elapsed time.
          </div>
        )}
      </div>

      {detail.failure ? (
        <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-[12.5px] font-bold text-red-800" role="note" data-execution-state="failure">
          <MonoCode className="text-red-700">{detail.failure.code}</MonoCode>
          {detail.failure.detail ? <span className="ml-2 font-semibold">{detail.failure.detail}</span> : null}
          <span className="ml-2 text-red-600">source · {detail.failure.source}</span>
        </div>
      ) : null}
    </ExecutionPanel>
  );
}
