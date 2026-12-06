"use client";

import * as React from "react";
import { Building2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import { Label } from "@/components/primitives/Input";
import { useParentLearners } from "@/components/parent/ParentLearnerContext";
import {
  submitParentSchoolRecordsRequest,
  type ParentRecordsRequestAction,
} from "@/lib/safety/retention";

/**
 * D14 / DV19 / AG19: Routes a parent's request to view or destroy school-held
 * records to the school's named records officer via POST /api/comms/safety-record-requests.
 *
 * Strictly neutral: never fetches safety excerpts, never shows an abuse
 * disclosure, and never confirms whether any safety record exists.
 */
export function SchoolRecordsRequestSection() {
  const t = useTranslations("parent.privacy.schoolRecordsRequest");
  const { learners, activeLearner } = useParentLearners();
  const list = learners.length > 0 ? learners : activeLearner ? [activeLearner] : [];

  const [learnerId, setLearnerId] = React.useState("");
  const [busyAction, setBusyAction] = React.useState<ParentRecordsRequestAction | null>(null);
  const [outcome, setOutcome] = React.useState<
    | { kind: "queued"; action: ParentRecordsRequestAction }
    | { kind: "unavailable" }
    | { kind: "rate_limited" }
    | { kind: "error" }
    | null
  >(null);

  const selected = list.find((l) => l.id === learnerId) ?? (list.length === 1 ? list[0] : undefined);
  const effectiveLearnerId = selected?.id ?? "";

  const submit = async (action: ParentRecordsRequestAction) => {
    if (!effectiveLearnerId || busyAction) return;
    setBusyAction(action);
    setOutcome(null);
    const result = await submitParentSchoolRecordsRequest(effectiveLearnerId, action);
    setBusyAction(null);
    if (result.status === "success") {
      setOutcome({ kind: "queued", action });
      return;
    }
    if (result.error?.code === "school_custodian_unavailable") {
      setOutcome({ kind: "unavailable" });
      return;
    }
    if (result.error?.code === "rate_limited") {
      setOutcome({ kind: "rate_limited" });
      return;
    }
    setOutcome({ kind: "error" });
  };

  return (
    <section
      aria-labelledby="school-records-request-title"
      data-testid="school-records-request-section"
      className="mt-6 space-y-3 rounded-lg border border-default bg-card p-5"
    >
      <div className="flex items-center gap-2.5">
        <span className="grid size-9 place-items-center rounded-md bg-sky-50 text-sky-700">
          <Building2 className="size-[18px]" aria-hidden />
        </span>
        <h2 id="school-records-request-title" className="font-heading text-lg font-bold text-ink">
          {t("title")}
        </h2>
      </div>
      <p className="text-sm leading-relaxed text-muted">{t("body")}</p>

      {list.length > 1 && (
        <div>
          <Label htmlFor="school-records-learner">{t("chooseLearner")}</Label>
          <select
            id="school-records-learner"
            className="mt-1 block rounded-md border border-default bg-card p-2 text-sm text-ink"
            disabled={busyAction !== null}
            value={effectiveLearnerId}
            onChange={(event) => {
              setLearnerId(event.target.value);
              setOutcome(null);
            }}
          >
            <option value="">{t("chooseLearner")}</option>
            {list.map((l) => (
              <option key={l.id} value={l.id}>
                {l.firstName}{l.lastName ? ` ${l.lastName}` : ""}
              </option>
            ))}
          </select>
        </div>
      )}

      {list.length > 0 && (
        <div className="flex flex-wrap gap-2.5 pt-1">
          <Button
            type="button"
            variant="secondary"
            disabled={!effectiveLearnerId || busyAction !== null}
            data-testid="school-records-request-view"
            onClick={() => void submit("view")}
          >
            {busyAction === "view" ? t("sending") : t("requestView")}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={!effectiveLearnerId || busyAction !== null}
            data-testid="school-records-request-destroy"
            onClick={() => void submit("destroy")}
          >
            {busyAction === "destroy" ? t("sending") : t("requestDestroy")}
          </Button>
        </div>
      )}

      {outcome?.kind === "queued" && (
        <div
          role="status"
          data-testid="school-records-request-status"
          className="rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-950"
        >
          <div className="font-bold">
            {outcome.action === "view" ? t("queuedViewTitle") : t("queuedDestroyTitle")}
          </div>
          <p className="mt-0.5 text-xs leading-relaxed text-emerald-900">{t("queuedNeutralNote")}</p>
        </div>
      )}

      {outcome?.kind === "unavailable" && (
        <div
          role="status"
          data-testid="school-records-request-unavailable"
          className="rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-950"
        >
          {t("custodianUnavailable")}
        </div>
      )}

      {outcome?.kind === "rate_limited" && (
        <div
          role="alert"
          data-testid="school-records-request-rate-limited"
          className="rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-950"
        >
          {t("rateLimited")}
        </div>
      )}

      {outcome?.kind === "error" && (
        <p role="alert" className="text-sm font-semibold text-red-700">
          {t("error")}
        </p>
      )}
    </section>
  );
}
