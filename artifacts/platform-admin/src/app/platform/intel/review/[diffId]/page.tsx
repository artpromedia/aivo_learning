import { getTranslations } from "next-intl/server";
import { requireConsole } from "@/lib/auth/console";
import { PageHeader } from "@/components/primitives";
import { MonoCode } from "@/components/intel/IntelChrome";
import { intelRoleFor } from "@/lib/rbac/intel";
import { getIntelDiff, getIntelDiffDocument, getIntelSources } from "@/lib/platform-api/intel";
import { DiffReviewClient } from "./DiffReviewClient";

/**
 * Semantic diff review + publication approval for one candidate. The durable
 * review decision is DIFF-LEVEL (identity-svc records accepted/rejected with
 * a note); the per-change toggles are the reviewer's worksheet feeding that
 * decision, and the screen says so. Approval and publication are separate
 * gates with their own typed confirms and receipts (design principle 5).
 */
export default async function IntelDiffReviewPage({ params }: { params: Promise<{ diffId: string }> }) {
  const { diffId } = await params;
  const view = await requireConsole("intel-review");
  const [diff, doc, sources] = await Promise.all([
    getIntelDiff(diffId),
    getIntelDiffDocument(diffId),
    getIntelSources(),
  ]);
  const sourceName = diff.data
    ? (sources.data ?? []).find((s) => s.connectorId === diff.data!.connectorId)
    : undefined;

  const tr = await getTranslations("platformB.intelPages");
  if (diff.data == null) {
    return (
      <>
        <PageHeader title={tr("review.title")} subtitle={tr("diffReview.title")} />
        <div className="rounded-2xl border border-plane-200 bg-white px-5 py-8 text-center text-sm font-semibold text-freshness-unavailable">
          {tr("diffReview.unreadable")}
          {diff.reasonCode ? <MonoCode className="ml-1.5 text-red-700">{diff.reasonCode.toUpperCase()}</MonoCode> : null}
          {tr("diffReview.unreadableDetail")}
        </div>
      </>
    );
  }

  return (
    <DiffReviewClient
      diff={diff.data}
      document={doc.data}
      documentUnavailableReason={doc.data == null ? (doc.reasonCode ?? "unavailable") : null}
      sourceLabel={sourceName ? `${sourceName.code} · ${sourceName.name}` : diff.data.connectorId}
      intelRole={intelRoleFor(view.role)}
      operatorName={view.name}
    />
  );
}
