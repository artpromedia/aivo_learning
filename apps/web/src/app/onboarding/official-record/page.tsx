"use client";

import { SetupFrame } from "@/components/onboarding/SetupFrame";

/**
 * Official-record onboarding station — between the contributor step and the
 * baseline (canonical stage id `official_record`, next action
 * `review_official_record`).
 *
 * The station explains that an official record (IEP/504) is OPTIONAL but
 * strengthens the learner profile, then reuses the EXISTING IEP document
 * pipeline UI (components/iep/IepIngestionFlow, embedded variant) against
 * assessment-svc's canonical endpoints: multipart upload → per-claim guardian
 * review → canonical finalize (reviewed claims become official-record
 * evidence — finalizeVia="officialRecord", no web-local draft IEP).
 *
 * HARD PRODUCT RULE, stated on screen and enforced server-side: the uploaded
 * document NEVER changes placement automatically — a guardian reviews every
 * extracted claim, and only reviewed claims become evidence.
 *
 * Skipping is first-class ("I don't have one / skip for now") and continues
 * to the baseline with no penalty; the topology-aware baseline hand-off is
 * the same one the contributor step used to own
 * (lib/onboarding/baseline-routing).
 */
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowRight, Check, FileText, Loader2, ShieldCheck } from "lucide-react";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import type { IepIngestion } from "@/lib/contracts/types";
import type { IepOfficialEvidenceResult } from "@/lib/api";
import { getAdaptiveOnboardingProjection } from "@/lib/api/onboarding-projection";
import {
  stationStateFromProjection,
  type OfficialRecordStationState,
} from "@/lib/onboarding/official-record-station";
import { baselineTargetUrl, resolveBaselineTarget } from "@/lib/onboarding/baseline-routing";
import { learnerNameParam } from "@/lib/onboarding/learner-name";
import { IepIngestionFlow } from "@/components/iep/IepIngestionFlow";

export default function OfficialRecordStationPage() {
  const params = useSearchParams();
  return (
    <SetupFrame main progress={{ current: "assessment" }}>
      <OfficialRecordStation key={params.get("learnerId") ?? ""} />
    </SetupFrame>
  );
}

function OfficialRecordStation() {
  const t = useTranslations("onboarding.officialRecord");
  const status = useTranslations("mobile.pages.onboarding.officialRecord");
  const router = useRouter();
  const params = useSearchParams();
  const learnerId = params.get("learnerId") ?? "";
  const tOnboarding = useTranslations("onboarding");
  // The translated stand-in is copy for this page; links carry only a real name.
  const givenName = params.get("name") || "";
  const name = givenName || tOnboarding("yourChild");

  // The canonical projection tells a returning guardian what already stands.
  // A projection failure only loses the "already on file" shortcut — the
  // upload flow itself stays available.
  const projection = useResult(
    () =>
      learnerId
        ? getAdaptiveOnboardingProjection(learnerId)
        : Promise.resolve({ status: "success" as const, data: null }),
    [learnerId],
  );

  const [navigating, setNavigating] = React.useState(false);
  // Set by the embedded flow's finalize: the reviewed ingestion of THIS visit
  // AND — the part the receipt is actually built from — assessment-svc's own
  // materialization result. The local ingestion's counts are the last review
  // state; only the service knows what the append-only ledger recorded.
  const [finalized, setFinalized] = React.useState<IepIngestion | null>(null);
  const [finalizedEvidence, setFinalizedEvidence] = React.useState<IepOfficialEvidenceResult | null>(null);
  const [addAnother, setAddAnother] = React.useState(false);

  const goToBaseline = React.useCallback(async () => {
    if (navigating) return;
    setNavigating(true);
    const target = await resolveBaselineTarget();
    router.push(baselineTargetUrl(target, learnerId, givenName));
  }, [navigating, router, learnerId, givenName]);

  // No learner in the URL — nothing to review; hand off to the parent home.
  React.useEffect(() => {
    if (!learnerId) router.replace("/parent/home");
  }, [learnerId, router]);
  if (!learnerId) return null;

  const projected: OfficialRecordStationState =
    projection.status === "success" ? stationStateFromProjection(projection.data) : { kind: "none" };

  const showDone = finalized !== null || (projected.kind === "on_file" && !addAnother);
  const loadingProjection = projection.status === "loading";

  return (
    <div className="theme-cool font-rounded min-h-screen bg-[radial-gradient(ellipse_70%_50%_at_50%_0%,#ECE7FB_0%,transparent_60%)] px-4 py-10 text-ink sm:px-6">
      <div className="mx-auto w-full max-w-[1100px]">
        <div className="mx-auto w-full max-w-[680px]">
          <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
          <p className="mt-1.5 text-base leading-relaxed text-muted">{t("subtitle", { name })}</p>

          {/* Optional-but-valuable framing. */}
          <div className="mt-5 flex items-start gap-3 rounded-lg border border-default bg-card p-5">
            <FileText className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
            <div>
              <div className="font-heading text-base font-bold text-ink">{t("optionalTitle")}</div>
              <p className="mt-0.5 text-sm leading-relaxed text-muted">{t("optionalBody", { name })}</p>
            </div>
          </div>

          {/* HARD RULE: the document never changes placement automatically. */}
          <div className="mt-3 flex items-start gap-3 rounded-lg border border-primary/25 bg-primary/5 p-5">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
            <div>
              <div className="font-heading text-base font-bold text-primary-dark">{t("neverAutoTitle")}</div>
              <p className="mt-0.5 text-sm leading-relaxed text-muted">{t("neverAutoBody")}</p>
            </div>
          </div>
        </div>

        <div className="mt-7">
          {loadingProjection ? (
            <div className="grid place-items-center py-12" role="status" aria-live="polite">
              <Loader2 className="size-7 animate-spin text-primary" aria-label={t("loading")} />
            </div>
          ) : showDone ? (
            <OnFileCard
              name={name}
              finalized={finalized}
              evidence={finalizedEvidence}
              projected={projected}
              navigating={navigating}
              onAddAnother={() => {
                setFinalized(null);
                setFinalizedEvidence(null);
                setAddAnother(true);
              }}
              onContinue={() => void goToBaseline()}
            />
          ) : (
            <>
              {projected.kind === "in_review" && (
                <p className="mx-auto mb-4 w-full max-w-[680px] rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900">
                  {status("statusInReview")}
                </p>
              )}
              <IepIngestionFlow
                learnerId={learnerId}
                backHref={`/onboarding/contributors?learnerId=${encodeURIComponent(learnerId)}${learnerNameParam(givenName)}`}
                variant="embedded"
                finalizeVia="officialRecord"
                onFinalized={(ing, evidence) => {
                  setAddAnother(false);
                  setFinalized(ing);
                  setFinalizedEvidence(evidence);
                }}
              />
            </>
          )}
        </div>

        {/* Skip is always available and carries no penalty. */}
        {!showDone && !loadingProjection && (
          <div className="mx-auto mt-7 flex w-full max-w-[680px] flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-end">
            <button
              type="button"
              disabled={navigating}
              onClick={() => void goToBaseline()}
              className="rounded-lg px-5 py-3 text-sm font-bold text-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t("skip")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * "Official record on file" — after THIS visit's finalize (exact accepted /
 * rejected counts from the reviewed ingestion) or when the projection reports
 * reviewed evidence from an earlier visit.
 */
function OnFileCard({
  name,
  finalized,
  evidence,
  projected,
  navigating,
  onAddAnother,
  onContinue,
}: {
  name: string;
  finalized: IepIngestion | null;
  /** assessment-svc's materialization result for THIS finalize. */
  evidence: IepOfficialEvidenceResult | null;
  projected: OfficialRecordStationState;
  navigating: boolean;
  onAddAnother: () => void;
  onContinue: () => void;
}) {
  const t = useTranslations("onboarding.officialRecord");
  return (
    <div className="mx-auto w-full max-w-[680px] rounded-lg border border-emerald-200 bg-emerald-50 p-6" role="status">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-500 text-white">
          <Check className="size-5" strokeWidth={3} aria-hidden />
        </span>
        <div className="min-w-0">
          <div className="font-heading text-lg font-bold text-emerald-900">{t("onFileTitle")}</div>
          <p className="mt-1 text-sm leading-relaxed text-emerald-800">
            {/* Receipt line, in strict order of authority: the service's own
                materialization counts → this visit's review counts → the
                projection's evidence count → the generic statement. A number
                is only ever shown when something produced it. */}
            {evidence
              ? t("receiptEvidence", {
                  inserted: evidence.inserted,
                  superseded: evidence.superseded,
                  replayed: evidence.replayed,
                  rejected: evidence.rejected,
                })
              : finalized
                ? t("onFileCounts", { accepted: finalized.counts.accepted, rejected: finalized.counts.rejected })
                : projected.kind === "on_file"
                  ? t("onFileEvidence", { count: projected.reviewedEvidenceCount })
                  : t("onFileGeneric")}
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-emerald-800">{t("onFileNote", { name })}</p>
          {/* The badge and the legal statement the handoff requires at entry,
              at finalize AND on the badge (Station 3 acceptance criteria). */}
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-journey-status-complete-border bg-card px-2.5 py-0.5 text-xs font-extrabold text-journey-status-complete-fg">
            {t("importedBadge")}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-emerald-800">{t("notLegalIep")}</p>
        </div>
      </div>
      <div className="mt-5 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-end">
        <button
          type="button"
          disabled={navigating}
          onClick={onAddAnother}
          className="rounded-lg px-5 py-3 text-sm font-bold text-emerald-800 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t("addAnother")}
        </button>
        <button
          type="button"
          disabled={navigating}
          onClick={onContinue}
          className={cn(
            "inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-primary px-6 py-3.5 font-heading text-base font-semibold text-white shadow-purple disabled:opacity-60",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
          )}
        >
          {navigating ? (
            <Loader2 className="size-[18px] animate-spin" aria-hidden />
          ) : (
            <>
              {t("continue")} <ArrowRight className="size-[18px]" aria-hidden />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
