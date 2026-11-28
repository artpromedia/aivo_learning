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
import { ArrowRight, Check } from "lucide-react";
import * as api from "@/lib/api";
import type { IepIngestion, IepIngestionItem } from "@/lib/contracts/types";
import {
  STAFF_LINK,
  STAFF_PRIMARY_BUTTON,
  StaffPage,
  StaffPageHeader,
  StaffStateBlock,
} from "@/components/staff-iep/ui/StaffPage";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import type { ReviewedImportSchedule } from "@/lib/iep/import-schedule";
import { ReviewPhase } from "@/components/iep/IepIngestionFlow";
import { useToast } from "@/components/primitives/Toast";

type LoadState =
  | { status: "loading" }
  | { status: "denied" }
  | { status: "error"; message?: string }
  | { status: "ready" };

export function StaffIepImportReview({ reviewId }: { reviewId: string }) {
  const t = useTranslations("staffIep.author.importReview");
  const tCommon = useTranslations("common");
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

  const finish = async (schedule: ReviewedImportSchedule) => {
    if (!ing) return;
    setBusy(true);
    const result = await api.finalizeIepIngestion(ing.id, schedule);
    setBusy(false);
    if (result.status === "success") setDone(true);
    else toast(errorText(result.error, t("finalizeFailed")), { tone: "error" });
  };

  if (loadState.status === "loading") return <StaffPage><StaffPageHeader title={t("loading")} /><StaffStateBlock kind="loading" title={t("loading")} /></StaffPage>;
  if (loadState.status === "denied") return <StaffPage><StaffPageHeader title={t("denied")} /><PermissionDenied title={t("denied")} /></StaffPage>;
  if (loadState.status === "error" || !ing) {
    return (
      <StaffPage width="default">
        <StaffPageHeader title={t("loadFailed")} />
        <StaffStateBlock kind="unavailable" title={t("loadFailed")} body={loadState.status === "error" ? loadState.message : undefined} retryLabel="Retry" onRetry={() => setTick((n) => n + 1)} />
      </StaffPage>
    );
  }

  if (done) {
    return (
      <div className="mx-auto mt-4 max-w-[520px] rounded-card border border-default bg-card px-8 py-10 text-center shadow-card" role="status">
        <div className="mx-auto mb-3.5 grid size-[64px] place-items-center rounded-full bg-emerald-50">
          <Check className="size-8 text-emerald-500" aria-hidden />
        </div>
        <h2 className="font-heading text-xl font-bold text-ink">{t("doneTitle")}</h2>
        <p className="mx-auto mt-2 max-w-[42ch] text-sm leading-relaxed text-muted">
          {t("doneBody", { count: ing.counts.accepted })}
        </p>
        <Link
          href={`/learners/${encodeURIComponent(ing.learnerId)}/iep`}
          className={`mt-5 ${STAFF_PRIMARY_BUTTON}`}
        >
          {t("doneOpen")} <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>
    );
  }

  return (
    <StaffPage width="wide">
      <StaffPageHeader
        title={t("title", { fileName: ing.fileName })}
        purpose={t("subtitle", { learner: ing.learnerName })}
        back={{ href: "/staff/iep/new", label: t("back") }}
        meta={<span className="text-xs font-semibold text-muted-strong">{t("auditNote")}</span>}
      />
      <ReviewPhase key={ing.id} requireSchedule ing={ing} sourceText={ing.sourceText} busy={busy} onDecide={(id, d, edited) => void decide(id, d, edited)} onFinish={(schedule) => void finish(schedule)} />
    </StaffPage>
  );
}
