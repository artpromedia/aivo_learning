// Server-renderable, stateless.
import { useTranslations } from "next-intl";
import { IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import type { CampaignDetailRow } from "@/lib/platform-api/operator-status";
import { ExecutionPanel, Fact, UnknownValue } from "./IdentityPanel";
import { stageRank } from "./tokens";

/** The runner topology named by the typed `jobKind` — the pack's rule that
 *  Kubernetes Jobs and Docker-managed RunPod Pods are never confused. */
export type TopologyTranslator = (key: string, values?: Record<string, string>) => string;

export function runnerTopology(jobKind: string | null, t: TopologyTranslator = (key) => key): { label: string; note: string } {
  if (jobKind === "qlora-adaptation") {
    return { label: t("topology.runpodLabel"), note: t("topology.runpodNote") };
  }
  if (jobKind) {
    return { label: t("topology.k8sLabel", { jobKind }), note: t("topology.k8sNote") };
  }
  return { label: t("topology.unknownLabel"), note: t("topology.unknownNote") };
}

/**
 * Environment and budget: pool + signed ceiling, the data classes the ceiling
 * admits versus the classes the dataset actually carries (a typed set
 * comparison), the runner topology, the GPU profile the candidate was
 * exported on, and the spend figures the DTO measured. Nothing here is a
 * price quote or a forecast: `estimatedUsd` / `requestedUsd` are the
 * campaign row's own numbers and a missing key renders as unknown.
 */
export function EnvironmentBudgetPanel({ detail }: { detail: CampaignDetailRow }) {
  const t = useTranslations("platformB.intelExecution.environment");
  const ceiling = detail.pool.ceiling;
  const admitted = ceiling?.allowedDataClasses ?? null;
  const origins = detail.dataset.dataOrigins;
  const disallowed = admitted ? origins.filter((o) => !admitted.includes(o)) : [];
  const topology = runnerTopology(detail.jobKind, t as unknown as TopologyTranslator);
  const spend = detail.spend;
  const requested = spend?.requestedUsd ?? null;
  const estimated = spend?.estimatedUsd ?? null;
  const atCap = requested != null && estimated != null && estimated >= requested;
  const ceilingRank = stageRank(ceiling?.maxStage ?? null);
  return (
    <ExecutionPanel
      id="environment"
      title={t("title")}
      subtitle={t("subtitle")}
      badges={
        ceiling ? (
          <IntelBadge tone="warn" title={t("ceilingTitle", { name: ceiling.name, stage: ceiling.maxStage })}>
            {t("ceilingBadge", { name: ceiling.name, stage: ceiling.maxStage })}
          </IntelBadge>
        ) : (
          <IntelBadge tone="neutral" title={t("noCeilingTitle")}>
            {t("ceilingUnknown")}
          </IntelBadge>
        )
      }
    >
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Fact label={t("pool")} value={detail.pool.pool} mono unknownNote={t("noPool")} />
        <Fact
          label={t("highestStage")}
          value={detail.pool.highestStage ?? t("none")}
          title={t("highestStageTitle")}
        />
        <Fact
          label={t("ceilingMaxStage")}
          value={ceiling ? `${ceiling.maxStage}${ceilingRank != null && ceilingRank < 3 ? t("belowTraffic") : ""}` : null}
          unknownNote={t("noCeilingBlock")}
        />
        <Fact
          label={t("admittedClasses")}
          value={
            admitted ? (
              <span className="inline-flex flex-wrap gap-1">
                {admitted.map((cls) => (
                  <IntelBadge key={cls} tone="info">
                    {cls}
                  </IntelBadge>
                ))}
                {disallowed.length ? (
                  <IntelBadge tone="danger" title={t("outsideCeilingTitle")}>
                    {t("outsideCeiling", { classes: disallowed.join(", ") })}
                  </IntelBadge>
                ) : origins.length ? (
                  <IntelBadge tone="ok" title={t("withinCeilingTitle")}>
                    {t("withinCeiling")}
                  </IntelBadge>
                ) : null}
              </span>
            ) : null
          }
          unknownNote={t("ceilingAbsent")}
        />
        <Fact label={t("runnerTopology")} value={topology.label} title={topology.note} />
        <Fact
          label={t("gpuProfile")}
          value={detail.candidate?.gpuProfile ?? null}
          mono
          unknownNote={t("gpuProfileUnknown")}
        />
      </dl>
      <p className="mt-2 text-xs font-semibold text-slate-500">{topology.note}</p>

      <h3 className="mt-4 text-xs font-extrabold text-slate-500">{t("spendHeading")}</h3>
      {spend == null ? (
        <p className="mt-1.5 text-xs font-semibold text-slate-500">
          <UnknownValue note={t("noSpend")} />
        </p>
      ) : (
        <dl className="mt-1.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {Object.entries(spend).map(([key, value]) => (
            <Fact
              key={key}
              label={key.replace(/Usd$/, " (USD)")}
              value={value == null ? null : <span className="tabular-nums">{value.toLocaleString("en-US", { minimumFractionDigits: 2 })}</span>}
              unknownNote={t("notMeasured")}
            />
          ))}
        </dl>
      )}
      {atCap ? (
        <div
          role="note"
          data-execution-state="cost-limit"
          className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-bold text-amber-800"
        >
          {t.rich("atCap", { code: (chunks) => <MonoCode className="text-amber-800">{chunks}</MonoCode> })}
        </div>
      ) : null}
    </ExecutionPanel>
  );
}
