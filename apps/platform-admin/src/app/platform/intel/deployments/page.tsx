import { controlPlaneEnabled } from "@/lib/control-plane";
import { intelAccess } from "@/lib/platform-api/intel-access";
import { PipelineHeader, RestrictedStage } from "@/components/intel/Pipeline";
import { getTranslations } from "next-intl/server";
import { requireConsole, mayManage } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, StatStrip } from "@/components/ui/StatStrip";
import { ConsoleFooter, IntelBadge, MonoCode, type IntelTone } from "@/components/intel/IntelChrome";
import { getIntelDeployments, nextActionLabel, type OperatorNextAction } from "@/lib/platform-api/intel";

const STAGE_TONE = (stage: string, active: boolean): IntelTone =>
  !active ? "neutral" : stage === "production" ? "ok" : stage === "canary" ? "warn" : "info";

/**
 * Deployments — C13: rendered from the VERSIONED deployment/1 documents.
 * The rollback pointer the old adapter dropped (`rollback_deployment_id`)
 * now arrives as the producer's `rollback` block — id, availability and the
 * resolved target — beside the scorecard authority's serve-time verdict
 * (`servable` / reason codes, the signed ceiling) and the verbatim blocked
 * reason + next actions. Promote / roll back / kill switch stay on the
 * service-token surface; this console names that instead of shipping
 * buttons that would 401.
 */
export default async function IntelDeploymentsPage() {
  const view = await requireConsole("intel-deployments");
  const enabled = controlPlaneEnabled();
  if (enabled && !intelAccess(view).canSummarize("deployments")) {
    return <RestrictedStage view={view} stage="deployments" />;
  }
  const canManage = mayManage(view, "intel-deployments");
  const deployments = await getIntelDeployments();
  const rows = deployments.data ?? [];
  const t = await getTranslations("platformB.intelPages.deployments");

  return (
    <>
      {enabled && <PipelineHeader view={view} selected="deployments" />}
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={canManage ? undefined : <ReadOnlyPill />}
      />
      <StatStrip
        items={[
          {
            label: t("stats.production"),
            value: deployments.data == null ? null : String(rows.filter((d) => d.active && d.stage === "production").length),
            tone: "ok",
          },
          {
            label: t("stats.canary"),
            value: deployments.data == null ? null : String(rows.filter((d) => d.active && d.stage === "canary").length),
            tone: "warn",
          },
          {
            label: t("stats.servable"),
            value: deployments.data == null ? null : String(rows.filter((d) => d.servable === true).length),
            tone: rows.some((d) => d.servable === true) ? "ok" : "neutral",
            foot: t("stats.servableFoot"),
          },
          {
            label: t("stats.rollback"),
            value: deployments.data == null ? null : String(rows.filter((d) => d.active && d.rollbackAvailable).length),
            tone: "neutral",
          },
          {
            label: t("stats.total"),
            value: deployments.data == null ? null : String(rows.length),
            tone: "neutral",
          },
        ]}
        provenance={{ state: deployments.state, source: deployments.source, readAt: deployments.readAt }}
      />

      {deployments.data == null ? (
        <div className="rounded-lg border border-plane-200 bg-white px-5 py-10 text-center text-sm font-semibold text-freshness-unavailable ">
          {t("unavailable")}
          {deployments.reasonCode ? <MonoCode className="ml-1.5 text-red-700">{deployments.reasonCode.toUpperCase()}</MonoCode> : null}
          {t("notRealData")}
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-lg border border-plane-200 bg-white px-5 py-10 text-center text-sm font-semibold text-slate-500 ">
          {t("empty")}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {rows.map((d) => (
            <article key={d.id} className="rounded-lg border border-plane-200 bg-white p-5 ">
              <header className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-ink">{d.modelId}</span>
                <IntelBadge tone={STAGE_TONE(d.stage, d.active)}>
                  {d.active ? (d.stage === "canary" ? t("stats.canary") : d.stage) : t("stageInactive", { stage: d.stage })}
                </IntelBadge>
                <IntelBadge tone="neutral">{d.identityKind}</IntelBadge>
                {d.servable === true ? (
                  <IntelBadge tone="ok">{t("servable")}</IntelBadge>
                ) : d.servable === null ? (
                  <IntelBadge tone="warn" title={t("servableUnknownTitle")}>{t("servableUnknown")}</IntelBadge>
                ) : (
                  <IntelBadge tone="neutral">{t("notServable")}</IntelBadge>
                )}
                {d.ceilingName ? (
                  <IntelBadge tone="warn" title={t("ceilingTitle", { stage: d.ceilingMaxStage ?? "" })}>
                    {t("ceiling", { name: d.ceilingName, stage: d.ceilingMaxStage ?? "" })}
                  </IntelBadge>
                ) : null}
              </header>
              <div className="mt-2">
                <MonoCode>
                  {d.id}
                  {d.modelVersion ? ` · ${d.modelVersion}` : ""}
                  {d.surface ? ` → ${d.surface}` : ""}
                </MonoCode>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <dt className="text-xs font-extrabold text-slate-500">{t("facts.poolStage")}</dt>
                  <dd className="mt-0.5 text-xs font-bold text-ink" title={t("facts.poolStageTitle")}>
                    <MonoCode className="text-ink">{d.pool ?? t("noPool")}</MonoCode> · {d.stage}
                    {d.active ? "" : t("inactiveSuffix")}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-extrabold text-slate-500">{t("facts.rollbackTarget")}</dt>
                  <dd className="mt-0.5 text-xs font-bold text-ink">
                    {d.rollbackDeploymentId ? (
                      <>
                        <MonoCode>{d.rollbackDeploymentId}</MonoCode>
                        <span className={`ml-2 text-xs font-extrabold ${d.rollbackAvailable ? "text-emerald-700" : "text-red-700"}`}>
                          {d.rollbackAvailable ? t("rollbackAvailable", { stage: d.rollbackTargetStage ?? "?", version: d.rollbackTargetVersion ?? "" }) : (d.rollbackReason ?? t("unavailableShort"))}
                        </span>
                      </>
                    ) : (
                      t("noneRecorded")
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-extrabold text-slate-500">{t("facts.artifactDigest")}</dt>
                  <dd className="mt-0.5 text-xs font-bold text-ink">
                    {d.artifactDigest ? <MonoCode title={d.artifactDigest}>{d.artifactDigest.slice(0, 14)}…</MonoCode> : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-extrabold text-slate-500">{t("facts.receiptScorecard")}</dt>
                  <dd className="mt-0.5 text-xs font-bold text-ink">
                    {d.receiptStatus ?? "—"} · {d.scorecardId ?? t("noScorecard")}
                    {d.scorecardDataOrigin ? ` (${d.scorecardDataOrigin})` : ""}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-extrabold text-slate-500">{t("facts.activated")}</dt>
                  <dd className="mt-0.5 text-xs font-bold text-ink">{d.createdAt ? d.createdAt.slice(0, 16).replace("T", " ") : "—"}</dd>
                </div>
              </dl>
              {d.reasonCodes.length ? (
                <div className="mt-2 text-xs font-semibold text-slate-500">
                  {d.reasonCodes.map((code) => (
                    <MonoCode key={code} className="mr-1.5">
                      {code}
                    </MonoCode>
                  ))}
                </div>
              ) : null}
              <NextActions blockedReason={d.blockedReason} actions={enabled ? [] : d.nextActions} t={t} />
              <div className="mt-3 border-t border-plane-100 pt-2 text-xs font-semibold text-slate-500">
                {t("promoteNote")}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Kill switch strip — the control is honest about where the lever lives. */}
      <section className="mt-4 rounded-lg border-2 border-red-200 bg-white p-5 ">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-sm font-semibold text-red-700">{t("kill.heading")}</h2>
            <p className="mt-0.5 max-w-[70ch] text-xs font-semibold leading-snug text-slate-500">
              {t.rich("kill.body", {
                code: (chunks) => <code className="font-mono font-extrabold text-red-700">{chunks}</code>,
              })}
            </p>
          </div>
          <span
            title={t("kill.title")}
            aria-disabled="true"
            className="inline-flex cursor-not-allowed items-center justify-center rounded-xl border border-plane-200 bg-plane-100 px-4 py-2 text-sm font-semibold text-slate-600"
          >
            {t("kill.label")}
          </span>
        </div>
      </section>

      <div className="mt-4 rounded-xl border border-plane-200 bg-white">
        <ConsoleFooter>
          <span>
            {t("footer.sourceLabel")} <MonoCode>GET /api/model-serving/model-program/status/deployments</MonoCode> {t("footer.sourceBody")}
          </span>
          <span>
            {t("footer.autoHalt")}
          </span>
        </ConsoleFooter>
      </div>
    </>
  );
}

type DeploymentsTranslator = (key: string, values?: Record<string, string | number>) => string;

function NextActions({
  blockedReason,
  actions,
  t,
}: {
  blockedReason: string | null;
  actions: OperatorNextAction[];
  t: DeploymentsTranslator;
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
