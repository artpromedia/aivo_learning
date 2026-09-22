// Server-renderable, stateless.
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
  const cp = checkpointView(detail.checkpoint);
  const resumeActions = detail.nextActions.filter((a) => a.kind === "cli" && (a.action === "resume-runner" || a.action === "reclaim-after-lease"));
  return (
    <ExecutionPanel
      id="checkpoint"
      title="Checkpoint · resume"
      subtitle="The last verified remote checkpoint and the exact resume entry points."
      badges={
        cp ? (
          <IntelBadge tone="ok" title={cp.verifiedAt ? `verified ${fmtUtc(cp.verifiedAt)}` : "verification instant not recorded"}>
            checkpoint · step {cp.step ?? "?"}
          </IntelBadge>
        ) : (
          <IntelBadge tone="neutral">no checkpoint recorded</IntelBadge>
        )
      }
    >
      {cp ? (
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Fact label="Step" value={cp.step == null ? null : cp.step.toLocaleString("en-US")} unknownNote="step not recorded" />
          <Fact label="Verified at" value={cp.verifiedAt ? fmtUtc(cp.verifiedAt) : null} unknownNote="not read back" />
          <Fact label="Remote key" value={cp.remoteKey} mono unknownNote="no remote key" />
          <Fact label="Manifest key" value={cp.manifestKey} mono unknownNote="no manifest key" />
          <Fact label="sha256" value={<DigestChip digest={cp.sha256} label="checkpoint digest" />} />
        </dl>
      ) : (
        <p className="text-[12.5px] font-semibold text-slate-500">
          The service has not recorded a verified remote checkpoint for this campaign. A resume would start from the beginning of the
          attempt; the runner writes checkpoints to the remote store and the service records them by readback.
        </p>
      )}

      <h3 className="mt-4 text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-slate-400">Resume entry points (CLI only)</h3>
      {resumeActions.length ? (
        <ul className="mt-1.5 space-y-2">
          {resumeActions.map((a, i) => (
            <li key={`${a.action}-${i}`} className="text-[12.5px] font-semibold text-slate-600">
              <span className="font-bold text-ink">{a.action}</span>
              {a.reason ? <span className="ml-1 text-slate-400">— {a.reason}</span> : null}
              {a.command ? <CommandBlock command={a.command} runbook={a.runbook} label={`${a.action} command`} /> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1.5 text-[12px] font-semibold text-slate-400">The DTO names no runner resume action for the current state.</p>
      )}
      <div className="mt-2 text-[12.5px] font-semibold text-slate-600">
        <span className="font-bold text-ink">resume (operator CLI)</span>
        <span className="ml-1 text-slate-400">— {OPERATOR_CLI_NOTES.resume}</span>
        <CommandBlock command={operatorCliCommand("resume")} runbook={OPERATOR_RUNBOOK} label="operator CLI resume" />
        <p className="mt-1 text-[11px] font-semibold text-slate-400">
          Needs <MonoCode>state.ids.checkpointRef</MonoCode> in the workflow state dir; a lost provision response is adopted by readback, never
          re-created.
        </p>
      </div>
    </ExecutionPanel>
  );
}
