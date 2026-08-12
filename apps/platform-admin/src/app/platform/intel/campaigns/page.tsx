import Link from "next/link";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter, IntelBadge, MonoCode, type IntelTone } from "@/components/intel/IntelChrome";
import { getIntelCampaigns } from "@/lib/platform-api/intel";

const STATUS_TONE = (s: string): IntelTone =>
  s === "running" ? "info" : s === "completed" ? "ok" : s === "failed" ? "danger" : s === "suspended" ? "warn" : "neutral";

/**
 * Training Campaigns — the campaign registry with the one fact that keeps the
 * plane honest: campaign completion produces a CANDIDATE ARTIFACT that enters
 * Evaluations and is never deployable directly. Launch/pause/cancel are
 * service-token registry mutations driven by the campaign runner; this
 * console reads the registry truthfully.
 */
export default async function IntelCampaignsPage() {
  const view = await requireConsole("intel-campaigns");
  const canManage = mayManage(view, "intel-campaigns");
  const campaigns = await getIntelCampaigns();
  const rows = campaigns.data ?? [];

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
            label: "Failed",
            value: campaigns.data == null ? null : String(rows.filter((c) => c.status === "failed").length),
            tone: rows.some((c) => c.status === "failed") ? "warn" : "ok",
          },
          { label: "Completed", value: campaigns.data == null ? null : String(rows.filter((c) => c.status === "completed").length), tone: "ok" },
        ]}
        provenance={{ state: campaigns.state, source: campaigns.source, readAt: campaigns.readAt }}
      />

      {campaigns.data == null ? (
        <div className="rounded-[20px] border border-plane-200 bg-white px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable shadow-sm">
          The campaign registry could not be read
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
          {rows.map((c) => {
            const pct =
              c.stepsDone != null && c.stepsTotal != null && c.stepsTotal > 0
                ? Math.min(100, Math.round((c.stepsDone / c.stepsTotal) * 100))
                : null;
            return (
              <article key={c.id} className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
                <header className="flex flex-wrap items-center gap-2">
                  <MonoCode className="rounded-md bg-plane-100 px-1.5 py-0.5 text-[12px]">{c.id}</MonoCode>
                  <IntelBadge tone={STATUS_TONE(c.status)}>{c.status.replace(/_/g, " ")}</IntelBadge>
                  {c.status === "completed" ? (
                    <Link href="/platform/intel/evals" className="text-[12.5px] font-bold text-aivo-primary hover:underline">
                      View in Evaluations →
                    </Link>
                  ) : null}
                </header>
                {c.goal ? <p className="mt-1.5 text-[13px] font-semibold text-slate-500">{c.goal}</p> : null}
                <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Fact label="Base model" value={c.baseModel ?? "—"} />
                  <Fact label="Dataset" value={c.manifestId ?? "—"} />
                  <Fact label="Approved by" value={c.approvedBy ?? "—"} />
                  <Fact label="Updated" value={c.updatedAt ? c.updatedAt.slice(0, 16).replace("T", " ") : "—"} />
                </dl>
                {c.status === "running" && pct != null ? (
                  <div className="mt-3">
                    <div className="h-2 overflow-hidden rounded-full bg-plane-100">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-aivo-primary to-cyan-400"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="mt-1 text-[11.5px] font-semibold tabular-nums text-slate-400">
                      {c.stepsDone?.toLocaleString()} / {c.stepsTotal?.toLocaleString()} steps · {pct}%
                    </div>
                  </div>
                ) : null}
                {c.status === "failed" ? (
                  <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-[12.5px] font-bold text-red-800">
                    {c.failureCode ? <MonoCode className="text-red-700">{c.failureCode}</MonoCode> : "Campaign failed."}{" "}
                    Auto-halt guardrails stop divergent runs; the last checkpoint is retained for a
                    retry-from-checkpoint through the registry.
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      <div className="mt-4 rounded-[20px] border border-plane-200 bg-white shadow-sm">
        <ConsoleFooter>
          <span>
            Launch / pause / cancel are governed registry transitions (service-token surface, runner-
            driven) — recorded with receipts, visible here.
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
