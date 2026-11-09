// Server-renderable, stateless.
import { useTranslations } from "next-intl";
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
  const t = useTranslations("platformB.intelExecution.liveState");
  const fresh = heartbeatFreshness(detail);
  const p = detail.progress;
  const measured = p.measured && p.percent != null;
  const active = detail.status === "running" || detail.status === "checkpointed";
  return (
    <ExecutionPanel
      id="live-state"
      title={t("title")}
      subtitle={t("subtitle")}
      badges={
        <>
          <IntelBadge tone={campaignStatusTone(detail.status)}>{detail.status.replace(/_/g, " ")}</IntelBadge>
          <IntelBadge tone={HEARTBEAT_TONE[fresh]} title={t("heartbeatSource", { source: detail.heartbeat.source ?? t("unknown") })}>
            {t("heartbeatBadge", { label: heartbeatLabel(detail) })}
          </IntelBadge>
          {detail.schema === "pre-progress-columns" ? (
            <IntelBadge tone="neutral" title={t("preProgressTitle")}>
              {t("preProgressBadge")}
            </IntelBadge>
          ) : null}
        </>
      }
    >
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Fact label={t("attempt")} value={`${detail.attempt} / ${detail.maxAttempts || "?"}`} />
        <Fact label={t("phase")} value={p.phase} unknownNote={t("noPhase")} />
        <Fact
          label={t("claim")}
          value={
            detail.claim.claimedBy ? (
              <span>
                <MonoCode className="text-ink">{detail.claim.claimedBy}</MonoCode>
                <IntelBadge tone={detail.claim.leaseActive ? "ok" : "warn"} title={t("leaseExpiresTitle", { at: fmtUtc(detail.claim.leaseExpiresAt) })}>
                  {detail.claim.leaseActive ? t("leaseActive") : t("leaseLapsed")}
                </IntelBadge>
              </span>
            ) : null
          }
          unknownNote={active ? t("noRunnerClaim") : t("noClaimHeld")}
        />
        <Fact label={t("leaseExpires")} value={detail.claim.leaseExpiresAt ? fmtUtc(detail.claim.leaseExpiresAt) : null} unknownNote={t("noLease")} />
        <Fact
          label={t("lastHeartbeat")}
          value={detail.heartbeat.lastAt ? t("lastHeartbeatValue", { at: fmtUtc(detail.heartbeat.lastAt), age: ageLabel(detail.heartbeat.ageSeconds) }) : null}
          unknownNote={t("noHeartbeat")}
        />
        <Fact label={t("observedAt")} value={fmtUtc(detail.observedAt)} title={t("observedAtTitle")} />
      </dl>

      <h3 className="mt-4 text-xs font-extrabold text-slate-500">{t("progress")}</h3>
      <div role="status" aria-label={t("progressAria")} data-progress-measured={measured ? "true" : "false"} className="mt-1.5">
        {fresh === "stale" ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-bold text-amber-800" data-execution-state="stale-heartbeat">
            {t("staleHeartbeat", { age: ageLabel(detail.heartbeat.ageSeconds), since: fmtUtc(detail.heartbeat.lastAt) })}{" "}
            {p.percent == null ? t("notMeasured") : `${p.percent}%`}
            {p.stepsDone != null && p.stepsPlanned != null
              ? ` ${t("staleSteps", { done: p.stepsDone.toLocaleString("en-US"), planned: p.stepsPlanned.toLocaleString("en-US"), asOf: fmtUtc(p.asOf) })}`
              : ""}
            {t("staleNotZero")}
          </div>
        ) : measured ? (
          <>
            <div className="h-2 overflow-hidden rounded-full bg-plane-100" aria-hidden>
              <div className="h-full rounded-full bg-gradient-to-r from-aivo-primary to-cyan-400" style={{ width: `${Math.min(100, Math.max(0, p.percent ?? 0))}%` }} />
            </div>
            <div className="mt-1 text-xs font-semibold tabular-nums text-slate-500">
              {progressLabel(detail)}
              {p.stepsDone != null && p.stepsPlanned != null
                ? ` · ${t("steps", { done: p.stepsDone.toLocaleString("en-US"), planned: p.stepsPlanned.toLocaleString("en-US") })}`
                : ""}
              {p.asOf ? ` · ${t("measuredAt", { at: fmtUtc(p.asOf) })}` : ""}
              {p.attempt != null ? ` · ${t("attemptN", { attempt: p.attempt })}` : ""}
            </div>
          </>
        ) : (
          <div className="text-xs font-semibold text-slate-500" data-execution-state="progress-unknown">
            {t("progress")} <UnknownValue note={p.schema === "pre-progress-columns" ? t("preProgressSchema") : t("noStepCounts")} />
            {" — "}
            {fresh === "unknown" ? t("heartbeatUndatable") : ""}
            {t("notInferred")}
          </div>
        )}
      </div>

      {detail.failure ? (
        <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-bold text-red-800" role="note" data-execution-state="failure">
          <MonoCode className="text-red-700">{detail.failure.code}</MonoCode>
          {detail.failure.detail ? <span className="ml-2 font-semibold">{detail.failure.detail}</span> : null}
          <span className="ml-2 text-red-700">{t("failureSource", { source: detail.failure.source })}</span>
        </div>
      ) : null}
    </ExecutionPanel>
  );
}
