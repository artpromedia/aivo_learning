import Link from "next/link";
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
  const canManage = mayManage(view, "intel-campaigns");
  const campaigns = await getIntelCampaigns();
  const rows = campaigns.data ?? [];
  const stale = rows.filter((c) => c.staleHeartbeat);
  const candidates = rows.filter((c) => c.candidateState !== "none");

  return (
    <>
      <PageHeader
        title="Training Campaigns"
        subtitle="Governed training runs over approved datasets. A completed campaign yields a candidate artifact — it enters Evaluations and never deploys directly."
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          { label: "Campaigns", value: campaigns.data == null ? null : String(rows.length) },
          { label: "Running", value: campaigns.data == null ? null : String(rows.filter((c) => c.status === "running").length), tone: "info" },
          {
            label: "Stale heartbeats",
            value: campaigns.data == null ? null : String(stale.length),
            tone: stale.length ? "warn" : "ok",
            foot: "running, no fresh heartbeat",
          },
          {
            label: "Failed",
            value: campaigns.data == null ? null : String(rows.filter((c) => c.status === "failed").length),
            tone: rows.some((c) => c.status === "failed") ? "warn" : "ok",
          },
          { label: "Candidates", value: campaigns.data == null ? null : String(candidates.length), tone: "ok", foot: "completed runs with a candidate state" },
        ]}
        provenance={{ state: campaigns.state, source: campaigns.source, readAt: campaigns.readAt }}
      />

      {campaigns.data == null ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
          The campaign status endpoint could not be read
          {campaigns.reasonCode ? <MonoCode className="ml-1.5 text-red-600">{campaigns.reasonCode.toUpperCase()}</MonoCode> : null}
          . Nothing here is real data.
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-slate-400 shadow-sm">
          No training campaigns registered. Campaigns launch through the governed registry
          (approved dataset + approved base model + launch approval) — none exist yet, which is the
          honest state of the self-hosted model plane.
        </div>
      ) : (
        <div className="space-y-4">
          {rows.map((c) => (
            <article key={c.id} className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
              <header className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-ink">{c.name ?? c.id}</span>
                <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-[12px]">{c.id}</MonoCode>
                <IntelBadge tone={STATUS_TONE(c.status)}>{c.status.replace(/_/g, " ")}</IntelBadge>
                {c.jobKind ? <IntelBadge tone="neutral">{c.jobKind}</IntelBadge> : null}
                {c.candidateState !== "none" ? <IntelBadge tone="violet">candidate · {c.candidateState}</IntelBadge> : null}
                <IntelBadge tone={QUALIFICATION_TONE[c.qualificationState]} title="Typed qualification state from the campaign state machine and the candidate's evaluation record — never a label match.">
                  qualification · {c.qualificationState.replace(/_/g, " ")}
                </IntelBadge>
                {c.staleHeartbeat ? <IntelBadge tone="warn">heartbeat stale</IntelBadge> : null}
                {c.schema === "pre-progress-columns" ? (
                  <IntelBadge tone="neutral" title="The registry predates the campaign progress columns; progress, heartbeat source and candidate fields are unknown, not zero.">
                    schema · pre-progress-columns
                  </IntelBadge>
                ) : null}
                <Link
                  href={`/platform/intel/campaigns/${encodeURIComponent(c.id)}`}
                  className="text-[12.5px] font-bold text-aivo-primary hover:underline"
                  aria-label={`Execution detail for ${c.name ?? c.id}`}
                >
                  Execution detail →
                </Link>
                {c.candidateState !== "none" ? (
                  <Link href="/platform/intel/evals" className="text-[12.5px] font-bold text-aivo-primary hover:underline">
                    View in Evaluations →
                  </Link>
                ) : null}
              </header>
              <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Fact label="Family · version" value={`${c.familyMember ?? "—"} · ${c.modelVersion ?? "—"}`} />
                <Fact label="Base model" value={c.baseModel ?? "—"} />
                <Fact label="Dataset" value={c.releaseId ?? c.manifestId ?? "—"} />
                <Fact label="Approved by" value={c.approvedBy ?? "—"} />
                <Fact label="Attempt" value={`${c.attempt} / ${c.maxAttempts}`} />
                <Fact label="Heartbeat" value={heartbeatLabel(c)} />
                <Fact label="Pool · highest stage" value={`${c.pool ?? "—"} · ${c.highestStage ?? "none"}`} />
                <Fact label="Updated" value={c.updatedAt ? c.updatedAt.slice(0, 16).replace("T", " ") : "—"} />
              </dl>

              {c.status === "running" || c.status === "checkpointed" ? (
                <div className="mt-3">
                  {c.staleHeartbeat ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[12.5px] font-bold text-amber-800">
                      Heartbeat stale ({c.heartbeat.ageSeconds ?? "?"}s since {c.heartbeat.lastAt ?? "unknown"}). Last measured progress:{" "}
                      {c.percent == null ? "not measured" : `${c.percent}%`}
                      {c.stepsDone != null && c.stepsTotal != null ? ` (${c.stepsDone.toLocaleString()} / ${c.stepsTotal.toLocaleString()} steps)` : ""} — a stale
                      runner is not 0 % progress.
                    </div>
                  ) : c.percent != null ? (
                    <>
                      <div className="h-2 overflow-hidden rounded-full bg-plane-100">
                        <div className="h-full rounded-full bg-gradient-to-r from-aivo-primary to-cyan-400" style={{ width: `${c.percent}%` }} />
                      </div>
                      <div className="mt-1 text-[11.5px] font-semibold tabular-nums text-slate-400">
                        {c.stepsDone?.toLocaleString()} / {c.stepsTotal?.toLocaleString()} steps · {progressLabel(c)}
                        {c.phase ? ` · ${c.phase}` : ""}
                      </div>
                    </>
                  ) : (
                    <div className="text-[11.5px] font-semibold text-slate-400">
                      Progress {progressLabel(c)}{c.phase ? ` · phase ${c.phase}` : ""} — the runner has not reported step counts.
                    </div>
                  )}
                </div>
              ) : null}

              {c.failureCode ? (
                <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-[12.5px] font-bold text-red-800">
                  <MonoCode className="text-red-700">{c.failureCode}</MonoCode>
                  {c.failureDetail ? <span className="ml-2 font-semibold">{c.failureDetail}</span> : null}
                  {c.checkpointStep != null ? <span className="ml-2 text-red-600">Last checkpoint step {c.checkpointStep.toLocaleString()}.</span> : null}
                </div>
              ) : null}

              {c.failedCategories.length ? (
                <div className="mt-3 text-[12.5px] font-semibold text-slate-600">
                  Failed evaluation categories:{" "}
                  {c.failedCategories.map((cat) => (
                    <MonoCode key={cat} className="ml-1 text-red-700">
                      {cat}
                    </MonoCode>
                  ))}
                </div>
              ) : null}

              <NextActions blockedReason={c.blockedReason} actions={c.nextActions} />
            </article>
          ))}
        </div>
      )}

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <ConsoleFooter>
          <span>
            Source: <MonoCode>GET /api/model-serving/model-program/status/campaigns</MonoCode> (campaign-summary/1) — the same document the
            operator CLI prints; blocked reasons and next actions are rendered verbatim.
          </span>
          <span>
            Campaign completion produces a <b>candidate artifact</b> — never deployable directly.
          </span>
        </ConsoleFooter>
      </div>
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[10px] font-extrabold uppercase tracking-[0.06em] text-slate-400">{label}</dt>
      <dd className="mt-0.5 truncate text-[13px] font-bold text-ink" title={value}>{value}</dd>
    </div>
  );
}

/** Blocked reason + next actions, verbatim from the producer. CLI commands
 *  are copyable code with their runbook; api/human actions name the
 *  capability and whether the route would refuse them right now. */
function NextActions({ blockedReason, actions }: { blockedReason: string | null; actions: OperatorNextAction[] }) {
  if (!blockedReason && actions.length === 0) return null;
  return (
    <div className="mt-3 rounded-xl border border-plane-200 bg-plane-100/60 p-3">
      {blockedReason ? (
        <div className="text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
          Blocked reason <MonoCode className="ml-1 normal-case tracking-normal text-amber-700">{blockedReason}</MonoCode>
        </div>
      ) : null}
      <ul className={`${blockedReason ? "mt-2" : ""} space-y-2`}>
        {actions.map((a, i) => (
          <li key={`${a.action}-${i}`} className="text-[12.5px] font-semibold text-slate-600">
            <span className="font-bold text-ink">{nextActionLabel(a)}</span>
            {a.reason ? <span className="ml-1 text-slate-400">— {a.reason}</span> : null}
            {a.kind === "cli" && a.command ? (
              <pre className="mt-1 overflow-x-auto rounded-lg bg-slate-900 px-3 py-2 font-mono text-[11px] leading-snug text-slate-100">
                <code>{a.command}</code>
              </pre>
            ) : a.command ? (
              <div className="mt-0.5">
                <MonoCode>{a.command}</MonoCode>
              </div>
            ) : null}
            {a.runbook ? (
              <div className="mt-0.5 text-[11px] font-semibold text-slate-400">
                Runbook <MonoCode>{a.runbook}</MonoCode>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
