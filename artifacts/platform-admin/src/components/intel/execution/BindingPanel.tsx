// Server-renderable, stateless.
import Link from "next/link";
import { useTranslations } from "next-intl";
import { IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import type { CampaignDetailRow } from "@/lib/platform-api/operator-status";
import { CommandBlock, DigestChip, ExecutionPanel, Fact, UnknownValue } from "./IdentityPanel";
import { OPERATOR_CLI_NOTES, OPERATOR_RUNBOOK, isTrafficStage, operatorCliCommand, stageRank, stageTone } from "./tokens";

export interface LiveBindingView {
  deploymentId: string | null;
  stage: string | null;
  active: boolean;
  artifactDigest: string | null;
  receiptStatus: string | null;
  rollbackDeploymentId: string | null;
}

/** The ACTIVE binding at the highest stage, or null. Typed comparison only. */
export function liveBinding(detail: Pick<CampaignDetailRow, "pool">): LiveBindingView | null {
  const active = detail.pool.bindings.filter((b) => b.active);
  if (active.length === 0) return null;
  return active.reduce((best, b) => ((stageRank(b.stage) ?? -1) > (stageRank(best.stage) ?? -1) ? b : best));
}

/**
 * Live binding, eligible capacity and the rollback target — or the explicit
 * fail-closed path. `pool.bindings` are the registry rows for this
 * family/version; `rollback` is the producer's resolved block. Capacity is
 * NOT a field of campaign-detail/1: it renders as unknown with its
 * provenance (the balancer readback the CLI `promote` step records) instead
 * of a number this console cannot measure.
 */
export function BindingPanel({ detail, tableRegionLabel }: { detail: CampaignDetailRow; tableRegionLabel?: string }) {
  const t = useTranslations("platformB.intelExecution.binding");
  const code = (chunks: React.ReactNode) => <MonoCode>{chunks}</MonoCode>;
  const inkCode = (chunks: React.ReactNode) => <MonoCode className="text-ink">{chunks}</MonoCode>;
  const live = liveBinding(detail);
  const rb = detail.rollback;
  const target = rb.rollbackTarget;
  const traffic = live ? isTrafficStage(live.stage) : false;
  return (
    <ExecutionPanel
      id="binding"
      title={t("title")}
      subtitle={t("subtitle")}
      badges={
        live ? (
          <IntelBadge tone={stageTone(live.stage, live.active)} title={live.deploymentId ?? undefined}>
            {t("liveBadge", { stage: live.stage ?? t("stageUnknown") })}
            {traffic ? t("traffic") : t("evaluation")}
          </IntelBadge>
        ) : (
          <IntelBadge tone="neutral">{t("noActiveBinding")}</IntelBadge>
        )
      }
    >
      {detail.pool.bindings.length === 0 ? (
        <p className="text-xs font-semibold text-slate-500" data-execution-state="no-binding">
          {t.rich("noBinding", { family: detail.familyMember ?? t("family"), version: detail.modelVersion ?? t("version"), code })}
        </p>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-label={tableRegionLabel}
          className="overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
        >
          <table className="w-full min-w-[520px] text-left text-xs">
            <thead>
              <tr className="border-b border-plane-100 text-xs font-extrabold text-slate-500">
                <th className="py-1.5 pr-3">{t("colDeployment")}</th>
                <th className="py-1.5 pr-3">{t("colStage")}</th>
                <th className="py-1.5 pr-3">{t("colArtifact")}</th>
                <th className="py-1.5 pr-3">{t("colReceipt")}</th>
                <th className="py-1.5">{t("colRollback")}</th>
              </tr>
            </thead>
            <tbody>
              {detail.pool.bindings.map((b, i) => (
                <tr key={`${b.deploymentId ?? i}`} className="border-b border-plane-50">
                  <td className="py-1.5 pr-3">
                    <MonoCode className="text-ink">{b.deploymentId ?? t("idUnknown")}</MonoCode>
                  </td>
                  <td className="py-1.5 pr-3">
                    <IntelBadge tone={stageTone(b.stage, b.active)}>
                      {b.stage ?? t("unknown")}
                      {b.active ? "" : t("inactiveSuffix")}
                    </IntelBadge>
                  </td>
                  <td className="py-1.5 pr-3">
                    <DigestChip digest={b.artifactDigest} label={t("artifactDigest")} />
                  </td>
                  <td className="py-1.5 pr-3">{b.receiptStatus ?? <UnknownValue note={t("noReceiptStatus")} />}</td>
                  <td className="py-1.5">{b.rollbackDeploymentId ? <MonoCode>{b.rollbackDeploymentId}</MonoCode> : <span className="text-slate-500">{t("none")}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Fact
          label={t("eligibleCapacity")}
          value={null}
          unknownNote={t("capacityUnknown")}
        />
        <Fact label={t("highestStage")} value={detail.pool.highestStage ?? t("none")} />
        <Fact
          label={t("rollbackTarget")}
          value={
            rb.rollbackDeploymentId ? (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <MonoCode className="text-ink">{rb.rollbackDeploymentId}</MonoCode>
                <IntelBadge tone={rb.rollbackAvailable ? "ok" : "danger"} title={rb.reason ?? undefined}>
                  {rb.rollbackAvailable ? t("available") : t("unavailable", { reason: rb.reason ?? t("reasonUnknown") })}
                </IntelBadge>
              </span>
            ) : null
          }
          unknownNote={t("noneRecorded", { reason: rb.reason ?? t("noReason") })}
        />
        <Fact
          label={t("targetIdentity")}
          value={
            target ? (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <span>
                  {target.modelId ?? t("modelUnknown")} {target.modelVersion ?? ""} · {target.stage ?? t("stageUnknown")}
                </span>
                <IntelBadge tone={target.active ? "info" : "neutral"}>{target.active ? t("active") : t("inactive")}</IntelBadge>
                <DigestChip digest={target.artifactDigest} label={t("targetArtifact")} />
              </span>
            ) : null
          }
          unknownNote={t("noTarget")}
        />
      </dl>

      <h3 className="mt-4 text-xs font-extrabold text-slate-500">{t("recoveryPath")}</h3>
      {rb.rollbackAvailable && target ? (
        <p className="mt-1.5 text-xs font-semibold text-slate-600" data-execution-state="rollback-target">
          {t.rich("rollbackPath", { deployment: target.deploymentId ?? rb.rollbackDeploymentId ?? "", code, inkCode })}
        </p>
      ) : (
        <p className="mt-1.5 text-xs font-semibold text-slate-600" data-execution-state="fail-closed-path">
          {t.rich("failClosedPath", { model: detail.familyMember ?? t("thisModel"), code, inkCode })}
        </p>
      )}
      <CommandBlock command={operatorCliCommand("rollback")} runbook={OPERATOR_RUNBOOK} label={t("cliRollback")} />
      <p className="mt-1 text-xs font-semibold text-slate-500">{OPERATOR_CLI_NOTES.rollback}</p>
      <p className="mt-2 text-xs font-semibold text-slate-500">
        {t("registryRows")}{" "}
        <Link href="/platform/intel/deployments" className="font-bold text-aivo-primary hover:underline">
          {t("deploymentsLink")}
        </Link>
      </p>
    </ExecutionPanel>
  );
}
