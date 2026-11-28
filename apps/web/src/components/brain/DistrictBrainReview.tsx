"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { approveDistrictBrainReview, getDistrictBrainReview, type DistrictBrainReview as Review } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";

export function DistrictBrainReview({ learnerId }: { learnerId: string }) {
  const t = useTranslations("brain.districtReview");
  const tc = useTranslations("common");
  const review = useResult(() => getDistrictBrainReview(learnerId), [learnerId], { identity: learnerId });
  const [authorized, setAuthorized] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [confirmed, setConfirmed] = useState<Review | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const inFlight = useRef(false);
  const data = confirmed?.learnerId === learnerId ? confirmed : review.data;
  const status = data?.learnerId === learnerId ? data.approvalStatus : undefined;

  async function approve() {
    if (!authorized || !acknowledged || inFlight.current || status !== "pending_parent_review" || !data) return;
    setFailed(false);
    inFlight.current = true;
    setSaving(true);
    try {
      const result = await approveDistrictBrainReview(learnerId, data.version);
      const receipt = result.data;
      if (result.status !== "success" || receipt?.learnerId !== learnerId ||
          receipt.approvalStatus !== "approved" || receipt.version <= data.version) {
        setFailed(true);
        return;
      }
      setConfirmed(receipt);
    } catch {
      setFailed(true);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return (
    <section data-testid="district-brain-review" data-learner-id={learnerId}
      className="space-y-3 rounded-lg border border-default bg-card p-5 shadow-card">
      <h2 className="text-lg font-extrabold text-ink">{t("title")}</h2>
      {status === "approved" ? (
        <p role="status" data-testid="district-brain-approved" data-brain-version={data?.version}>{t("approved")}</p>
      ) : status === "pending_parent_review" ? (
        <fieldset disabled={saving || review.isFetching} className="space-y-3">
          <legend className="font-semibold" data-testid="district-brain-pending" data-brain-version={data?.version}>{t("pending")}</legend>
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={authorized} onChange={(event) => setAuthorized(event.target.checked)} />
            {t("authorized")}
          </label>
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={acknowledged} onChange={(event) => setAcknowledged(event.target.checked)} />
            {t("acknowledged")}
          </label>
          {failed ? <p role="alert" className="text-rose-800">{t("approvalFailed")}</p> : null}
          <button type="button" onClick={() => void approve()} disabled={!authorized || !acknowledged}
            className="rounded-md bg-action px-4 py-2 font-semibold text-action-fg disabled:opacity-60">
            {saving ? t("approving") : t("approve")}
          </button>
          {failed ? (
            <button type="button" className="ml-3 underline" onClick={review.reload}>{tc("actions.tryAgain")}</button>
          ) : null}
        </fieldset>
      ) : review.status === "loading" ? (
        <p role="status">{tc("states.loading")}</p>
      ) : (
        <p role="status" data-testid="district-brain-unavailable">{t("unavailable")}</p>
      )}
    </section>
  );
}
