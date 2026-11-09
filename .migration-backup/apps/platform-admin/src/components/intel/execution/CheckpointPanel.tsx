// Server-renderable, stateless.
import { useTranslations } from "next-intl";
import { IntelBadge, MonoCode } from "@/components/intel/IntelChrome";
import type { CampaignDetailRow } from "@/lib/platform-api/operator-status";
import { CommandBlock, DigestChip, ExecutionPanel, Fact } from "./IdentityPanel";
import { OPERATOR_CLI_NOTES, OPERATOR_RUNBOOK, fmtUtc, operatorCliCommand } from "./tokens";

/** The checkpoint block is a loose record on the wire; read the known keys typed. */
export function checkpointView(cp: Record<string, unknown> | null): {
  step: number | null;
  remoteKey: string | null;
  manifestKey: string | null;
  sha256: string | null;
  verifiedAt: string | null;
} | null {
  if (!cp) return null;
  const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
  return {
    step: typeof cp.step === "number" && Number.isFinite(cp.step) ? cp.step : null,
    remoteKey: str(cp.remoteKey),
    manifestKey: str(cp.manifestKey),
    sha256: str(cp.sha256),
    verifiedAt: str(cp.verifiedAt),
  };
}

/**
 * Checkpoint / resume references. The checkpoint the service RECORDED
 * (remote key, manifest, sha256, verification instant, step) and the exact
 * resume entries: the runner's own resume command when the DTO names one
 * (`resume-runner` / `reclaim-after-lease`), and the operator CLI `resume`
 * step that recreates the Pod by the same idempotency key. No checkpoint
 * means exactly that — resume has nothing to resume from.
 */
export function CheckpointPanel({ detail }: { detail: CampaignDetailRow }) {
  const t = useTranslations("platformB.intelExecution.checkpoint");
  const cp = checkpointView(detail.checkpoint);
  const resumeActions = detail.nextActions.filter((a) => a.kind === "cli" && (a.action === "resume-runner" || a.action === "reclaim-after-lease"));
  return (
    <ExecutionPanel
      id="checkpoint"
      title={t("title")}
      subtitle={t("subtitle")}
      badges={
        cp ? (
          <IntelBadge tone="ok" title={cp.verifiedAt ? t("verifiedTitle", { at: fmtUtc(cp.verifiedAt) }) : t("verificationNotRecorded")}>
            {t("badge", { step: cp.step ?? "?" })}
          </IntelBadge>
        ) : (
          <IntelBadge tone="neutral">{t("noCheckpoint")}</IntelBadge>
        )
      }
    >
      {cp ? (
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Fact label={t("step")} value={cp.step == null ? null : cp.step.toLocaleString("en-US")} unknownNote={t("stepNotRecorded")} />
          <Fact label={t("verifiedAt")} value={cp.verifiedAt ? fmtUtc(cp.verifiedAt) : null} unknownNote={t("notReadBack")} />
          <Fact label={t("remoteKey")} value={cp.remoteKey} mono unknownNote={t("noRemoteKey")} />
          <Fact label={t("manifestKey")} value={cp.manifestKey} mono unknownNote={t("noManifestKey")} />
          <Fact label="sha256" value={<DigestChip digest={cp.sha256} label={t("digestLabel")} />} />
        </dl>
      ) : (
        <p className="text-xs font-semibold text-slate-500">
          {t("none")}
        </p>
      )}

      <h3 className="mt-4 text-xs font-extrabold text-slate-500">{t("resumeHeading")}</h3>
      {resumeActions.length ? (
        <ul className="mt-1.5 space-y-2">
          {resumeActions.map((a, i) => (
            <li key={`${a.action}-${i}`} className="text-xs font-semibold text-slate-600">
              <span className="font-bold text-ink">{a.action}</span>
              {a.reason === null ? null : <span className="ml-1 text-slate-500">— <MonoCode>{a.reason}</MonoCode></span>}
              {a.command ? <CommandBlock command={a.command} runbook={a.runbook} label={t("commandLabel", { action: a.action })} /> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1.5 text-xs font-semibold text-slate-500">{t("noResumeAction")}</p>
      )}
      <div className="mt-2 text-xs font-semibold text-slate-600">
        <span className="font-bold text-ink">{t("resumeCli")}</span>
        <span className="ml-1 text-slate-500">— {OPERATOR_CLI_NOTES.resume}</span>
        <CommandBlock command={operatorCliCommand("resume")} runbook={OPERATOR_RUNBOOK} label={t("resumeCliLabel")} />
        <p className="mt-1 text-xs font-semibold text-slate-500">
          {t.rich("needsCheckpointRef", { code: (chunks) => <MonoCode>{chunks}</MonoCode> })}
        </p>
      </div>
    </ExecutionPanel>
  );
}
