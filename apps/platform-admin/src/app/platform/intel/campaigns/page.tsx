import { controlPlaneEnabled } from "@/lib/control-plane";
import { intelAccess } from "@/lib/platform-api/intel-access";
import { PipelineHeader, RestrictedStage } from "@/components/intel/Pipeline";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter, IntelBadge, MonoCode, type IntelTone } from "@/components/intel/IntelChrome";
import {
  getIntelCampaigns,
  heartbeatLabel,
  nextActionLabel,
  progressLabel,
  type IntelCampaignRow,
  type OperatorNextAction,
} from "@/lib/platform-api/intel";

const STATUS_TONE = (s: string): IntelTone =>
  s === "running"
    ? "info"
    : s === "completed" || s === "qualified"
      ? "ok"
      : s === "failed" || s === "rejected"
        ? "danger"
        : s === "checkpointed" || s === "queued" || s === "evaluating"
          ? "warn"
          : ["registered", "shadow", "staging", "canary", "production"].includes(s)
            ? "violet"
            : "neutral";

const QUALIFICATION_TONE: Record<IntelCampaignRow["qualificationState"], IntelTone> = {
  qualified: "ok",
  rejected: "danger",
  evaluating: "warn",
  unevaluated: "neutral",
  not_applicable: "neutral",
};

/**
 * Training Campaigns — C13: rendered from the VERSIONED campaign-summary/1
 * documents. Progress is MEASURED or absent (never 0 % for a stale
 * heartbeat), qualification is the producer's typed field, and the blocked
 * reason + next actions come verbatim from the same DTO the CLI prints, so
 * the console can never disagree with the operator's terminal. Mutations
 * stay on the governed service-token surface; nothing here is a button
 * that would 401.
 */
export default async function IntelCampaignsPage() {
  const view = await requireConsole("intel-campaigns");
  const enabled = controlPlaneEnabled();
  if (enabled && !intelAccess(view).canSummarize("campaigns")) {
    return <RestrictedStage view={view} stage="campaigns" />;
  }
  const canManage = mayManage(view, "intel-campaigns");
  const campaigns = await getIntelCampaigns();
  const rows = campaigns.data ?? [];
  const stale = rows.filter((c) => c.staleHeartbeat);
  const candidates = rows.filter((c) => c.candidateState !== "none");
  const t = await getTranslations("platformB.intelPages.campaigns");

  return (
    <>
      {enabled && <PipelineHeader view={view} selected="campaigns" />}
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: t("stats.campaigns"), value: campaigns.data == null ? null : String(rows.length) },
          { label: t("stats.running"), value: campaigns.data == null ? null : String(rows.filter((c) => c.status === "running").length), tone: "info" },
          {
            label: t("stats.stale"),
            value: campaigns.data == null ? null : String(stale.length),
            tone: stale.length ? "warn" : "ok",
            foot: t("stats.staleFoot"),
          },
          {
            label: t("stats.failed"),
            value: campaigns.data == null ? null : String(rows.filter((c) => c.status === "failed").length),
            tone: rows.some((c) => c.status === "failed") ? "warn" : "ok",
          },
          { label: t("stats.candidates"), value: campaigns.data == null ? null : String(candidates.length), tone: "ok", foot: t("stats.candidatesFoot") },
        ]}
        provenance={{ state: campaigns.state, source: campaigns.source, readAt: campaigns.readAt }}
      />

      {campaigns.data == null ? (
        <div className="rounded-lg border border-plane-200 bg-white px-5 py-10 text-center text-sm font-semibold text-freshness-unavailable ">
          {t("unavailable")}
          {campaigns.reasonCode ? <MonoCode className="ml-1.5 text-red-700">{campaigns.reasonCode.toUpperCase()}</MonoCode> : null}
          {t("notRealData")}
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-lg border border-plane-200 bg-white px-5 py-10 text-center text-sm font-semibold text-slate-500 ">
          {t("empty")}
        </div>
      ) : (
        <div className="space-y-4">
          {rows.map((c) => (
            <article key={c.id} className="rounded-lg border border-plane-200 bg-white p-5 ">
              <header className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-ink">{c.name ?? c.id}</span>
                <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-xs">{c.id}</MonoCode>
                <IntelBadge tone={STATUS_TONE(c.status)}>{c.status.replace(/_/g, " ")}</IntelBadge>
                {c.jobKind ? <IntelBadge tone="neutral">{c.jobKind}</IntelBadge> : null}
                {c.candidateState !== "none" ? <IntelBadge tone="violet">{t("candidateBadge", { state: c.candidateState })}</IntelBadge> : null}
                <IntelBadge tone={QUALIFICATION_TONE[c.qualificationState]} title={t("qualificationTitle")}>
                  {t("qualificationBadge", { state: c.qualificationState.replace(/_/g, " ") })}
                </IntelBadge>
                {c.staleHeartbeat ? <IntelBadge tone="warn">{t("heartbeatStale")}</IntelBadge> : null}
                {c.schema === "pre-progress-columns" ? (
                  <IntelBadge tone="neutral" title={t("preProgressTitle")}>
                    {t("preProgressBadge")}
                  </IntelBadge>
                ) : null}
                <Link
                  href={`/platform/intel/campaigns/${encodeURIComponent(c.id)}`}
                  className="text-xs font-bold text-aivo-primary hover:underline"
                  aria-label={t("executionDetailFor", { name: c.name ?? c.id })}
                >
                  {t("executionDetail")}
                </Link>
                {c.candidateState !== "none" ? (
                  <Link href="/platform/intel/evals" className="text-xs font-bold text-aivo-primary hover:underline">
                    {t("viewInEvals")}
                  </Link>
                ) : null}
              </header>
              <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Fact label={t("facts.familyVersion")} value={`${c.familyMember ?? "—"} · ${c.modelVersion ?? "—"}`} />
                <Fact label={t("facts.baseModel")} value={c.baseModel ?? "—"} />
                <Fact label={t("facts.dataset")} value={c.releaseId ?? c.manifestId ?? "—"} />
                <Fact label={t("facts.approvedBy")} value={c.approvedBy ?? "—"} />
                <Fact label={t("facts.attempt")} value={`${c.attempt} / ${c.maxAttempts}`} />
                <Fact label={t("facts.heartbeat")} value={heartbeatLabel(c)} />
                <Fact label={t("facts.poolStage")} value={`${c.pool ?? "—"} · ${c.highestStage ?? t("none")}`} />
                <Fact label={t("facts.updated")} value={c.updatedAt ? c.updatedAt.slice(0, 16).replace("T", " ") : "—"} />
              </dl>

              {c.status === "running" || c.status === "checkpointed" ? (
                <div className="mt-3">
                  {c.staleHeartbeat ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-bold text-amber-800">
                      {t("staleBanner", {
                        age: c.heartbeat.ageSeconds ?? "?",
                        lastAt: c.heartbeat.lastAt ?? t("unknown"),
                        progress: c.percent == null ? t("notMeasured") : `${c.percent}%`,
                        steps:
                          c.stepsDone != null && c.stepsTotal != null
                            ? t("stepsParen", { done: c.stepsDone.toLocaleString(), total: c.stepsTotal.toLocaleString() })
                            : "",
                      })}
                    </div>
                  ) : c.percent != null ? (
                    <>
                      <div className="h-2 overflow-hidden rounded-full bg-plane-100">
                        <div className="h-full rounded-full bg-gradient-to-r from-aivo-primary to-cyan-400" style={{ width: `${c.percent}%` }} />
                      </div>
                      <div className="mt-1 text-xs font-semibold tabular-nums text-slate-500">
                        {t("stepsLine", { done: c.stepsDone?.toLocaleString() ?? "", total: c.stepsTotal?.toLocaleString() ?? "" })} · {progressLabel(c)}
                        {c.phase ? ` · ${c.phase}` : ""}
                      </div>
                    </>
                  ) : (
                    <div className="text-xs font-semibold text-slate-500">
                      {t("noSteps", { progress: progressLabel(c), phase: c.phase ? t("phaseSuffix", { phase: c.phase }) : "" })}
                    </div>
                  )}
                </div>
              ) : null}

              {c.failureCode ? (
                <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-bold text-red-800">
                  <MonoCode className="text-red-700">{c.failureCode}</MonoCode>
                  {c.failureDetail ? <span className="ml-2 font-semibold">{c.failureDetail}</span> : null}
                  {c.checkpointStep != null ? <span className="ml-2 text-red-700">{t("lastCheckpoint", { step: c.checkpointStep.toLocaleString() })}</span> : null}
                </div>
              ) : null}

              {c.failedCategories.length ? (
                <div className="mt-3 text-xs font-semibold text-slate-600">
                  {t("failedCategories")}{" "}
                  {c.failedCategories.map((cat) => (
                    <MonoCode key={cat} className="ml-1 text-red-700">
                      {cat}
                    </MonoCode>
                  ))}
                </div>
              ) : null}

              <NextActions blockedReason={c.blockedReason} actions={enabled ? [] : c.nextActions} t={t} />
            </article>
          ))}
        </div>
      )}

      <div className="mt-4 rounded-lg border border-plane-200 bg-white ">
        <ConsoleFooter>
          <span>
            {t("footer.sourceLabel")} <MonoCode>GET /api/model-serving/model-program/status/campaigns</MonoCode> {t("footer.sourceBody")}
          </span>
          <span>
            {t.rich("footer.completion", { b: (chunks) => <b>{chunks}</b> })}
          </span>
        </ConsoleFooter>
      </div>
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-extrabold text-slate-500">{label}</dt>
      <dd className="mt-0.5 truncate text-sm font-bold text-ink" title={value}>{value}</dd>
    </div>
  );
}

/** Blocked reason + next actions, verbatim from the producer. CLI commands
 *  are copyable code with their runbook; api/human actions name the
 *  capability and whether the route would refuse them right now. */
type CampaignsTranslator = (key: string, values?: Record<string, string | number>) => string;

function NextActions({
  blockedReason,
  actions,
  t,
}: {
  blockedReason: string | null;
  actions: OperatorNextAction[];
  t: CampaignsTranslator;
}) {
  if (!blockedReason && actions.length === 0) return null;
  return (
    <div className="mt-3 rounded-xl border border-plane-200 bg-plane-100/60 p-3">
      {blockedReason ? (
        <div className="text-xs font-extrabold text-slate-500">
          {t("blockedReason")} <MonoCode className="ml-1 normal-case tracking-normal text-amber-700">{blockedReason}</MonoCode>
        </div>
      ) : null}
      <ul className={`${blockedReason ? "mt-2" : ""} space-y-2`}>
        {actions.map((a, i) => (
          <li key={`${a.action}-${i}`} className="text-xs font-semibold text-slate-600">
            <span className="font-bold text-ink">{nextActionLabel(a)}</span>
            {a.reason ? <span className="ml-1 text-slate-500">— {a.reason}</span> : null}
            {a.kind === "cli" && a.command ? (
              <pre className="mt-1 overflow-x-auto rounded-lg bg-slate-900 px-3 py-2 font-mono text-xs leading-snug text-slate-100">
                <code>{a.command}</code>
              </pre>
            ) : a.command ? (
              <div className="mt-0.5">
                <MonoCode>{a.command}</MonoCode>
              </div>
            ) : null}
            {a.runbook ? (
              <div className="mt-0.5 text-xs font-semibold text-slate-500">
                {t("runbook")} <MonoCode>{a.runbook}</MonoCode>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
