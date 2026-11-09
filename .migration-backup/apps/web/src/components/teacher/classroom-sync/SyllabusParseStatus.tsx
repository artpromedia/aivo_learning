"use client";

/**
 * D03 — durable parse-job status. The stage comes from the SERVER-persisted
 * job row (GET /api/teacher/sync-jobs/:jobId) so a reload, another device,
 * or a closed tab never loses it — the status is saved, not just shown.
 * Stages: extracting → ready (draft to review) | failed (calm retryable
 * copy, no internals).
 */
import * as React from "react";
import { AlertTriangle, Check, LoaderCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { getSyllabusSyncJob, type SyllabusSyncJob } from "@/lib/api/class-sync";

const POLL_MS = 4000;

export function SyllabusParseStatus({
  jobId,
  onReady,
}: {
  jobId: string;
  /** Called once with the draft versionId when the parse lands. */
  onReady?: (versionId: string | null) => void;
}) {
  const t = useTranslations("teacher.classSync.parse");
  const [job, setJob] = React.useState<SyllabusSyncJob | null>(null);
  const [unavailable, setUnavailable] = React.useState(false);
  const doneRef = React.useRef(false);

  React.useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    async function poll() {
      const result = await getSyllabusSyncJob(jobId);
      if (!alive) return;
      const fetched = result.status === "success" ? result.data : undefined;
      if (!fetched) {
        setUnavailable(true);
      } else {
        setUnavailable(false);
        setJob(fetched);
        if (fetched.stage === "ready" && !doneRef.current) {
          doneRef.current = true;
          onReady?.(fetched.versionId ?? null);
        }
        if (fetched.stage !== "extracting") return; // terminal — stop polling
      }
      timer = setTimeout(() => void poll(), POLL_MS);
    }
    void poll();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [jobId, onReady]);

  const stage = job?.stage ?? "extracting";
  const pct = job?.pct ?? 10;
  const Icon = stage === "ready" ? Check : stage === "failed" ? AlertTriangle : LoaderCircle;

  return (
    <div role="status" aria-live="polite" className="rounded-card border border-default bg-card p-4">
      <p className="text-sm font-bold text-ink">
        <Icon className="me-1 inline size-4" aria-hidden /> {t(`stage.${stage}`)}
      </p>
      {stage === "extracting" && (
        <div className="mt-2 h-2 w-full overflow-hidden rounded-pill bg-slate-100">
          <div className="h-full rounded-pill bg-sky-500 transition-all" style={{ width: `${pct}%` }} />
        </div>
      )}
      {stage === "failed" && <p className="mt-1 text-xs text-muted-strong">{t("failedBody")}</p>}
      {unavailable && <p className="mt-1 text-xs text-muted-strong">{t("statusUnavailable")}</p>}
      <p className="mt-2 text-xs leading-5 text-muted-faint">{t("keepsRunning")}</p>
    </div>
  );
}
