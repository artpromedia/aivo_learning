// Stage honesty (design principle 6): a sync run shows exactly which stage
// failed; later stages render "did not run" — never implied success.
import { SYNC_STAGES, stageVerdicts, type IntelSyncRun } from "@/lib/platform-api/intel-shared";
import { cn } from "@/lib/cn";

const VERDICT_CLS = {
  completed: "bg-emerald-500",
  failed: "bg-red-500",
  running: "bg-aivo-primary animate-pulse",
  did_not_run: "bg-plane-200",
} as const;

const VERDICT_LABEL = {
  completed: "completed",
  failed: "failed",
  running: "running",
  did_not_run: "did not run",
} as const;

/** Five 22×7 mini pill-bars (Check → Fetch → Parse → Normalize → Diff). */
export function StagePills({ run, withNote = true }: { run: IntelSyncRun; withNote?: boolean }) {
  const verdicts = stageVerdicts(run);
  const failed = verdicts.find((v) => v.verdict === "failed");
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1" role="img" aria-label={verdicts.map((v) => `${v.stage}: ${VERDICT_LABEL[v.verdict]}`).join(", ")}>
        {verdicts.map((v) => (
          <span
            key={v.stage}
            title={`${v.stage} · ${VERDICT_LABEL[v.verdict]}`}
            className={cn("h-[7px] w-[22px] rounded-full", VERDICT_CLS[v.verdict])}
          />
        ))}
      </div>
      {withNote && failed ? (
        <div className="mt-1 text-[11px] font-semibold text-red-600">
          failed at {failed.stage}
          {run.errorCode ? <code className="ml-1 font-mono font-bold">{run.errorCode}</code> : null}
        </div>
      ) : null}
    </div>
  );
}

export { SYNC_STAGES };
