"use client";

import { useEffect, useState } from "react";
import { Badge, Card } from "@/components/primitives";
import { bffGet } from "@/lib/platform-api/client";
import { statusMeta, type DsarRow } from "../PrivacyRequestsClient";

/**
 * D06/R14 — PrivacyCompletionTimeline + ExportCleanupStatus for one
 * request. The truth rules encoded here:
 *
 *   - "Hard deleted" renders ONLY when the canonical service says the
 *     request is fulfilled AND the recorded evidence shows the export
 *     cleanup completed — a fulfilled status without export-cleanup
 *     evidence renders as "completion evidence incomplete", never as done;
 *   - every owner/step receipt in the timeline renders as recorded, with
 *     holds and failures visible;
 *   - export cleanup shows erased counts and any failed artifact ids from
 *     the evidence — absent evidence is "not recorded", not success.
 */

interface DsarEvent {
  id: string;
  eventType: string;
  actorRole?: string | null;
  detail?: Record<string, unknown>;
  createdAt: string;
}

interface DetailView {
  request: DsarRow & { evidence?: Array<Record<string, unknown>>; notes?: string | null };
  timeline: DsarEvent[];
  sla?: unknown;
}

const getDetail = (id: string) =>
  bffGet<DetailView | null>(`governance/dsar/${encodeURIComponent(id)}`, () => null, (w) => w as DetailView);

function exportCleanup(view: DetailView): { state: "complete" | "incomplete" | "not_recorded"; erased?: number; failed?: string[] } {
  const all = [
    ...(view.request.evidence ?? []),
    ...view.timeline.map((e) => e.detail ?? {}),
  ];
  for (const entry of all) {
    const erased = (entry as any).exportArtifactsErased ?? (entry as any).export_artifacts_erased;
    const failed = (entry as any).failedArtifactIds ?? (entry as any).failed_artifact_ids;
    if (typeof erased === "number") {
      return Array.isArray(failed) && failed.length > 0
        ? { state: "incomplete", erased, failed: failed.map(String) }
        : { state: "complete", erased };
    }
  }
  return { state: "not_recorded" };
}

export function RequestDetailClient({ requestId }: { requestId: string }) {
  const [view, setView] = useState<DetailView | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void (async () => {
      const result = await getDetail(requestId);
      if (result.status === "success" && result.data) setView(result.data);
      else setFailed(true);
    })();
  }, [requestId]);

  if (failed) {
    return (
      <Card>
        <p className="py-6 text-center text-sm font-bold text-ink">◌ This request couldn&apos;t be read</p>
      </Card>
    );
  }
  if (!view) {
    return <Card><p className="py-6 text-center text-sm text-slate-400">Loading…</p></Card>;
  }

  const meta = statusMeta(view.request.status);
  const cleanup = exportCleanup(view);
  const isErasure = view.request.type === "erasure" || view.request.type === "deletion";
  // "Hard deleted" only when the canonical status is fulfilled AND the
  // export cleanup evidence confirms completion.
  const hardDeleted = view.request.status === "fulfilled" && (!isErasure || cleanup.state === "complete");

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-mono text-[13px] text-slate-500">{view.request.id}</h2>
            <p className="text-[14px] font-bold capitalize text-ink">{view.request.type} request</p>
          </div>
          <Badge tone={meta.tone}>
            <span aria-hidden>{meta.glyph}</span> {meta.label}
          </Badge>
        </div>
        {isErasure && (
          <p className="mt-2 text-[12.5px] font-bold text-slate-600">
            {hardDeleted
              ? "✓ Hard deleted — every recorded owner completed, including export storage."
              : view.request.status === "fulfilled"
                ? "⚠ Marked fulfilled, but export-cleanup evidence is missing or incomplete — not presented as hard-deleted."
                : "◐ Not hard-deleted yet — deletion is claimed only when every owner (export storage included) confirms."}
          </p>
        )}
      </Card>

      {isErasure && (
        <Card>
          <h3 className="text-[14px] font-bold text-ink">Export cleanup</h3>
          {cleanup.state === "complete" && (
            <p className="mt-1 text-[12.5px] text-slate-600">✓ {cleanup.erased} retained export artifact(s) erased.</p>
          )}
          {cleanup.state === "incomplete" && (
            <>
              <p className="mt-1 text-[12.5px] font-bold text-amber-700">
                ⚠ {cleanup.erased} erased, but these artifacts could not be removed:
              </p>
              <ul className="mt-1 space-y-0.5 font-mono text-[11.5px] text-slate-500">
                {cleanup.failed!.map((id) => (
                  <li key={id}>{id}</li>
                ))}
              </ul>
            </>
          )}
          {cleanup.state === "not_recorded" && (
            <p className="mt-1 text-[12.5px] text-slate-500">
              ○ No export-cleanup receipt recorded — cleanup is unconfirmed, not assumed done.
            </p>
          )}
        </Card>
      )}

      <Card>
        <h3 className="text-[14px] font-bold text-ink">Timeline</h3>
        {view.timeline.length === 0 ? (
          <p className="mt-1 text-[12.5px] text-slate-500">No events recorded yet.</p>
        ) : (
          <ol className="mt-2 space-y-2">
            {view.timeline.map((event) => (
              <li key={event.id} className="rounded-lg border border-plane-100 p-3">
                <p className="text-[12.5px] font-bold text-ink">
                  {event.eventType}
                  <span className="ml-2 font-normal text-slate-400">{event.createdAt}</span>
                </p>
                {event.detail && Object.keys(event.detail).length > 0 && (
                  <pre className="mt-1 overflow-x-auto rounded bg-plane-50 p-2 font-mono text-[11px] text-slate-500">
                    {JSON.stringify(event.detail, null, 1)}
                  </pre>
                )}
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}
