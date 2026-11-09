import { useTranslations } from "next-intl";
import type {
  CorrectionJob,
  CorrectionReceipt,
} from "@/lib/platform-api/corrections";

export function JobPanel({
  job,
  jobs,
  failedReceipts,
  canRecompute,
  canReconcile,
  canManage,
  busy,
  onStart,
  onRun,
}: {
  job: CorrectionJob | null;
  jobs: CorrectionJob[];
  failedReceipts: CorrectionReceipt[];
  canRecompute: boolean;
  canReconcile: boolean;
  canManage: boolean;
  busy: boolean;
  onStart: (kind: "recompute" | "reconcile") => void;
  onRun: () => void;
}) {
  const copy = useTranslations("paA.corrections");
  const jobFailed =
    job &&
    (job.status === "failed" ||
      job.status === "dead_letter" ||
      Number(job.totals.failed) > 0);

  return (
    <section className="rounded-xl border border-plane-200 bg-white p-5 ">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-heading text-lg font-semibold text-ink">
            {" "}{copy("recomputeAndReconcile")}{" "}</h3>
          <p className="mt-1 text-sm text-slate-500">
            {" "}{copy("jobsAreResumableAndReportProgressFrom")}{" "}</p>
        </div>
        <div className="flex gap-2">
          {canRecompute ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onStart("recompute")}
              className="rounded-lg border border-plane-300 px-3 py-2 text-sm font-bold disabled:opacity-50"
            >
              {" "}{copy("startRecompute")}{" "}</button>
          ) : null}
          {canReconcile ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onStart("reconcile")}
              className="rounded-lg border border-plane-300 px-3 py-2 text-sm font-bold disabled:opacity-50"
            >
              {" "}{copy("startReconcile")}{" "}</button>
          ) : null}
        </div>
      </div>
      {job ? (
        <div
          className="mt-4 rounded-xl border border-plane-200 bg-plane-50 p-4"
          aria-busy={job.status === "running"}
        >
          <div className="flex flex-wrap justify-between gap-2">
            <strong>
              {copy(`enums.${job.kind}`)} · {copy(`enums.${job.status}`)}
            </strong>
            <span className="font-mono text-xs text-slate-500">
              {" "}{copy("job")}{" "}{job.id}
            </span>
          </div>
          <p className="mt-2 text-sm text-slate-600">
            {" "}{copy("processed")}{" "}{job.totals.processed ?? copy("unavailable")} {" "}{copy("recomputed")}{" "}
            {job.totals.recomputed ?? copy("unavailable")} {" "}{copy("failed")}{" "}{job.totals.failed ?? copy("unavailable")} {" "}{copy("attempt")}{" "}{job.attempts}/{job.maxAttempts}
          </p>
          {job.status === "running" ? (
            <div className="mt-3 h-2 overflow-hidden rounded-md bg-plane-200">
              <div
                className="h-full w-2/3 animate-pulse rounded-md bg-aivo-primary"
                aria-label={copy("jobRunning")}
              />
            </div>
          ) : null}
          {jobFailed ? (
            <div
              className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900"
              role="alert"
            >
              <strong>{copy("partialFailureReviewDeadLetteredRecords")}</strong>
              <p className="mt-1">
                {job.lastError ??
                  copy("value0ItemSFailedDuringProcessing", { value0: String(job.totals.failed ?? copy("unavailable")) })}
              </p>
              <ul className="mt-2 list-disc pl-5">
                {Object.entries(job.totals)
                  .filter(([, count]) => Number(count) > 0)
                  .map(([key, count]) => (
                    <li key={key}>
                      {key}: {count}
                    </li>
                  ))}
              </ul>
              <h4 className="mt-3 font-bold">{copy("deadLetterRecords")}</h4>
              {failedReceipts.length ? (
                <ul
                  aria-label={copy("deadLetterRecords")}
                  className="mt-1 list-disc pl-5"
                >
                  {failedReceipts.map((receipt) => (
                    <li key={receipt.id}>
                      {receipt.recordKind}: <code>{receipt.recordId}</code>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs">
                  {" "}{copy("noFailedRecordReceiptsWereReturned")}{" "}</p>
              )}
            </div>
          ) : null}
          {canManage &&
          ["pending", "failed", "dead_letter"].includes(job.status) ? (
            <button
              type="button"
              disabled={busy}
              onClick={onRun}
              className="mt-3 rounded-lg border border-plane-300 bg-white px-3 py-2 text-sm font-bold disabled:opacity-50"
            >
              {job.status === "dead_letter" || job.status === "failed"
                ? copy("resumeFailedRecords")
                : copy("runOnePass")}
            </button>
          ) : null}
        </div>
      ) : null}
      <ul className="mt-4 space-y-2 text-sm">
        {jobs.map((item) => (
          <li
            key={item.id}
            className="flex flex-wrap justify-between gap-2 border-t border-plane-100 pt-2"
          >
            <span>
              {copy(`enums.${item.kind}`)} · {copy(`enums.${item.status}`)} {" "}{copy("run")}{" "}{item.runNo}
            </span>
            <span className="font-mono text-xs text-slate-500">{item.id}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
