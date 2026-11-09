"use client";

import { useEffect, useState } from "react";
import { Check, CircleAlert, CircleHelp } from "lucide-react";
import { Badge, Card } from "@/components/primitives";
import { bffGet } from "@/lib/platform-api/client";
import { statusMeta, type DsarRow } from "../PrivacyRequestsClient";
import { privacyEvidenceEntries, privacyFulfillmentMessage, PRIVACY_COMPLETION_DEPENDENCY } from "@/lib/platform-api/privacy-execution";
import { ReadFailure } from "@/components/platform-admin-b/ReadFailure";
import { useTranslations } from "next-intl";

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
  const t = useTranslations("platformB.common");
  const copy = useTranslations("platformB.privacyRequestDetail");
  const [view, setView] = useState<DetailView | null>(null);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    void (async () => {
      const result = await getDetail(requestId);
      if (result.status === "success" && result.data) setView(result.data);
      else setFailed(true);
    })();
  }, [requestId, retryKey]);

  if (failed) {
    return (
      <ReadFailure
        reason={t("readUnavailable")}
        onRetry={() => {
          setFailed(false);
          setView(null);
          setRetryKey((key) => key + 1);
        }}
      />
    );
  }
  if (!view) {
    return <Card><p className="py-6 text-center text-sm text-slate-500">{copy("loading")}</p></Card>;
  }

  const meta = statusMeta(view.request.status);
  const cleanup = exportCleanup(view);
  const isErasure = view.request.type === "erasure" || view.request.type === "deletion";
  const receipts = privacyEvidenceEntries(view.request.evidence, view.timeline.map((event) => event.detail));

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-mono text-sm text-slate-500">{view.request.id}</h2>
            <p className="text-sm font-bold capitalize text-ink">{copy("requestType", { type: view.request.type })}</p>
          </div>
          <Badge tone={meta.tone}>
            <span aria-hidden>{meta.glyph}</span> {copy(`statuses.${meta.labelKey}`)}
          </Badge>
        </div>
        <p className="mt-2 text-xs font-bold text-slate-600">{copy(`fulfillment.${privacyFulfillmentMessage(view.request.status, receipts)}`)}</p>
        <p className="mt-2 text-sm">{copy("dependency", { dependency: PRIVACY_COMPLETION_DEPENDENCY })}</p>
      </Card>

      <Card>
        <h3 className="font-bold">{copy("scopedReceipts")}</h3>
        {receipts.length === 0 ? <p>{copy("noReceipt")}</p> : receipts.map((receipt, index) => (
          <dl key={index} className="my-3 space-y-1 text-sm">
            {["scope", "coverage", "externalOwnersPending", "fullDsarConfirmed"].map((key) => (
              <div key={key}><dt className="font-bold">{copy(`receiptFields.${key}`)}</dt><dd>{JSON.stringify(receipt[key] ?? (key === "fullDsarConfirmed" ? false : copy("notRecorded")))}</dd></div>
            ))}
          </dl>
        ))}
      </Card>

      {isErasure && (
        <Card>
          <h3 className="text-sm font-bold text-ink">{copy("exportCleanup")}</h3>
          {cleanup.state === "complete" && (
            <p className="mt-1 text-xs text-slate-600">
              <Check className="mr-1 inline h-3.5 w-3.5" aria-hidden />
              {copy("artifactsErased", { count: cleanup.erased ?? 0 })}
            </p>
          )}
          {cleanup.state === "incomplete" && (
            <>
              <p className="mt-1 text-xs font-bold text-amber-700">
                <CircleAlert className="mr-1 inline h-3.5 w-3.5" aria-hidden />
                {copy("artifactsFailed", { count: cleanup.erased ?? 0 })}
              </p>
              <ul className="mt-1 space-y-0.5 font-mono text-xs text-slate-500">
                {cleanup.failed!.map((id) => (
                  <li key={id}>{id}</li>
                ))}
              </ul>
            </>
          )}
          {cleanup.state === "not_recorded" && (
            <p className="mt-1 text-xs text-slate-500">
              <CircleHelp className="mr-1 inline h-3.5 w-3.5" aria-hidden />
              {copy("cleanupNotRecorded")}
            </p>
          )}
        </Card>
      )}

      <Card>
        <h3 className="text-sm font-bold text-ink">{copy("timeline")}</h3>
        {view.timeline.length === 0 ? (
          <p className="mt-1 text-xs text-slate-500">{copy("noEvents")}</p>
        ) : (
          <ol className="mt-2 space-y-2">
            {view.timeline.map((event) => (
              <li key={event.id} className="rounded-lg border border-plane-100 p-3">
                <p className="text-xs font-bold text-ink">
                  {event.eventType}
                  <span className="ml-2 font-normal text-slate-500">{event.createdAt}</span>
                </p>
                {event.detail && Object.keys(event.detail).length > 0 && (
                  <pre className="mt-1 overflow-x-auto rounded bg-plane-50 p-2 font-mono text-xs text-slate-500">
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
