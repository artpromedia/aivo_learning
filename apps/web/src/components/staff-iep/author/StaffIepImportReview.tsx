"use client";

/**
 * W4 §6.2 — Import review at `/staff/iep/import/:reviewId`, composing the
 * REAL ingestion review step:
 *
 *   - `GET  /api/bff/assessment/api/iep/ingestions/:id` loads the existing
 *     review (extraction items + verbatim source text) by id.
 *   - Per-item accept / edit-and-accept / reject / reopen goes through the
 *     REAL `decideIngestionItem` call — the same one `IepIngestionFlow`
 *     uses; the rendered counts come back from the server each time.
 *   - Finish goes through the REAL `finalizeIepIngestion` call (a draft is
 *     created only after this human review; the accepted payload persists
 *     via the existing finalize route, which answers a typed 410 once the
 *     tenant has cut over to the canonical plane — surfaced verbatim).
 *
 * The review UI itself is `IepIngestionFlow`'s own `ReviewPhase` — exported
 * for composition, not forked.
 *
 * Not shipped from §6.2 (recorded):
 *   - Bulk-accept ("Accept N items") — the real flow has no bulk decision
 *     call; every decision is per-item.
 *   - Any source pane at all. The upload RESPONSE carries `sourceText`, but
 *     the GET ingestion route deliberately returns it empty (iep-documents.ts:
 *     "the stored bytes never re-enter read paths here"), and this screen
 *     loads an ingestion by id — so the pane it composes has nothing to show
 *     and says so. A page-image viewer endpoint does not exist either.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { ArrowRight, Check, ChevronLeft } from "lucide-react";
import * as api from "@/lib/api";
import type { IepIngestion, IepIngestionItem } from "@/lib/contracts/types";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { ReviewPhase } from "@/components/iep/IepIngestionFlow";
import { useToast } from "@/components/primitives/Toast";

type LoadState =
  | { status: "loading" }
  | { status: "denied" }
  | { status: "error"; message?: string }
  | { status: "ready" };

export function StaffIepImportReview({ reviewId }: { reviewId: string }) {
  const t = useTranslations("staffIep.author.importReview");
  const errorText = useErrorText();
  const { toast } = useToast();
  const [loadState, setLoadState] = React.useState<LoadState>({ status: "loading" });
  const [ing, setIng] = React.useState<IepIngestion | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [done, setDone] = React.useState(false);
  const [tick, setTick] = React.useState(0);

  React.useEffect(() => {
    let alive = true;
    setLoadState({ status: "loading" });
    void (async () => {
      const result = await api.getIepIngestion(reviewId);
      if (!alive) return;
      if (result.status !== "success" || !result.data) {
        const code = result.status === "error" ? result.error?.code : undefined;
        if (code === "FORBIDDEN" || code === "UNAUTHENTICATED") return setLoadState({ status: "denied" });
        return setLoadState({ status: "error", message: result.status === "error" ? result.error?.message : undefined });
      }
      setIng(result.data);
      setLoadState({ status: "ready" });
    })();
    return () => {
      alive = false;
    };
  }, [reviewId, tick]);

  const decide = async (itemId: string, decision: IepIngestionItem["decision"], editedText?: string) => {
    if (!ing) return;
    const result = await api.decideIngestionItem(ing.id, itemId, decision, editedText);
    if (result.status === "success" && result.data) setIng(result.data);
    else toast(errorText(result.error, t("decideFailed")), { tone: "error" });
  };

  const finish = async () => {
    if (!ing) return;
    setBusy(true);
    const result = await api.finalizeIepIngestion(ing.id);
    setBusy(false);
    if (result.status === "success") setDone(true);
    else toast(errorText(result.error, t("finalizeFailed")), { tone: "error" });
  };

  if (loadState.status === "loading") return <div className="p-6"><Loading label={t("loading")} /></div>;
  if (loadState.status === "denied") return <div className="p-6"><PermissionDenied title={t("denied")} /></div>;
  if (loadState.status === "error" || !ing) {
    return (
      <div className="p-6">
        <ErrorState title={t("loadFailed")} body={loadState.status === "error" ? loadState.message : undefined} onRetry={() => setTick((n) => n + 1)} />
      </div>
    );
  }

  if (done) {
    return (
      <div className="mx-auto mt-12 max-w-[520px] rounded-[20px] border border-default bg-card px-8 py-10 text-center shadow-card" role="status">
        <div className="mx-auto mb-3.5 grid size-[64px] place-items-center rounded-full bg-emerald-50">
          <Check className="size-8 text-emerald-500" aria-hidden />
        </div>
        <h2 className="font-heading text-[21px] font-bold text-ink">{t("doneTitle")}</h2>
        <p className="mx-auto mt-2 max-w-[42ch] text-[13.5px] leading-relaxed text-muted">
          {t("doneBody", { count: ing.counts.accepted })}
        </p>
        <Link
          href={`/learners/${encodeURIComponent(ing.learnerId)}/iep`}
          className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-pill bg-primary px-6 text-[14px] font-extrabold text-white hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {t("doneOpen")} <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1300px] px-6 pb-16 pt-5">
      <header className="mb-4">
        <Link
          href="/staff/iep/new"
          className="mb-2 inline-flex items-center gap-1.5 rounded text-[13px] font-extrabold text-muted hover:text-ink-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <ChevronLeft className="size-4" aria-hidden /> {t("back")}
        </Link>
        <h1 className="font-heading text-xl font-extrabold text-ink">{t("title", { fileName: ing.fileName })}</h1>
        <p className="mt-1 text-[13px] text-muted">{t("subtitle", { learner: ing.learnerName })}</p>
        <p className="mt-1 text-[11.5px] font-semibold text-muted">{t("auditNote")}</p>
      </header>

      <ReviewPhase ing={ing} sourceText={ing.sourceText} busy={busy} onDecide={(id, d, edited) => void decide(id, d, edited)} onFinish={() => void finish()} />
    </div>
  );
}
