"use client";

/**
 * CaseManagerAssignDialog — Surface B "Assign first case manager" (design
 * handoff 2026-09, ann. 8; red-team P0-01 / P1-12).
 *
 * A school admin / SPED lead with a DURABLE assignment on this campus names
 * a staff identity (teacher / therapist / SPED lead) as the learner's
 * plan-specific case manager through `POST /api/iep/learners/:id/case-manager`
 * (`team.bootstrap_case_manager`). The server creates the plan head when
 * none is open, supersedes the prior holder, effective-dates the change,
 * audits it and emits the assignment event; this dialog only collects the
 * inputs and renders the server's receipt. Nothing here can succeed for an
 * actor the server does not authorize.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { assignCaseManager, type CaseManagerAssignmentWire } from "@/lib/api/iepCanonical";
import {
  CANONICAL_PLAN_TYPES,
  PLAN_TYPE_DESCRIPTIONS,
  PLAN_TYPE_LABELS,
  type CanonicalPlanType,
} from "@/lib/iep/accommodationMapping";
import { ReceiptChip } from "./ReceiptChip";

export interface CaseManagerCandidate {
  id: string;
  name: string;
  role: string;
  /** Current caseload size when the caller knows it — never fabricated. */
  caseload?: number | null;
}

export function CaseManagerAssignDialog({
  learnerId,
  learnerName,
  candidates,
  currentPersonId,
  learnerHasSchool = true,
  onClose,
  onAssigned,
}: {
  learnerId: string;
  learnerName: string;
  /** Staff identities the caller could resolve for this campus; `null` while loading, `[]` when none. */
  candidates: CaseManagerCandidate[] | null;
  currentPersonId?: string | null;
  /** D9: a canonical plan requires a school assignment; learners with no school use parent support-profile accommodations. */
  learnerHasSchool?: boolean;
  onClose: () => void;
  onAssigned: (result: CaseManagerAssignmentWire) => void;
}) {
  const t = useTranslations("iep.canonical.assignCaseManager");
  const errorText = useErrorText();
  const [personId, setPersonId] = React.useState<string>("");
  const [planType, setPlanType] = React.useState<CanonicalPlanType>("iep");
  const [effectiveAt, setEffectiveAt] = React.useState<string>(new Date().toISOString().slice(0, 10));
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<CaseManagerAssignmentWire | null>(null);
  const firstField = React.useRef<HTMLSelectElement | null>(null);
  const titleId = React.useId();

  React.useEffect(() => {
    firstField.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async () => {
    if (!learnerHasSchool) {
      setError(t("noSchoolForPlan"));
      return;
    }
    if (!personId) {
      setError(t("personRequired"));
      return;
    }
    setBusy(true);
    setError(null);
    const res = await assignCaseManager(learnerId, {
      personId,
      effectiveAt: new Date(`${effectiveAt}T00:00:00`).toISOString(),
      ...(reason.trim() ? { reason: reason.trim() } : {}),
      ...(!currentPersonId && planType !== "iep" ? { planType } : {}),
    });
    setBusy(false);
    if (res.status === "success" && res.data) {
      setResult(res.data);
      onAssigned(res.data);
      return;
    }
    setError(errorText(res.error, t("failed")));
  };

  return (
    <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="fixed inset-0 z-50 flex items-end justify-center bg-[#0F172A]/60 p-4 sm:items-center">
      <div className="w-full max-w-[520px] rounded-lg border border-default bg-card p-5 shadow-lg">
        <h2 id={titleId} className="font-heading text-lg font-bold text-ink">
          {currentPersonId ? t("titleReassign", { name: learnerName }) : t("title", { name: learnerName })}
        </h2>
        <p className="mt-1 text-xs text-muted-strong">{t("intro")}</p>

        {result ? (
          <div className="mt-4 flex flex-col gap-2">
            <p role="status" className="text-sm font-extrabold text-emerald-800">{result.createdPlan ? t("successCreatedPlan") : t("success")}</p>
            <ReceiptChip id={result.receipt.id} at={result.receipt.at} authorityBasis={result.receipt.authorityBasis} label={t("receiptLabel")} />
            <button type="button" onClick={onClose} className="mt-2 inline-flex min-h-[44px] w-fit items-center rounded-pill bg-primary px-5 text-sm font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
              {t("done")}
            </button>
          </div>
        ) : (
          <form
            className="mt-4 flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            {!learnerHasSchool && (
              <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-2.5 text-xs font-semibold text-amber-950">
                {t("noSchoolForPlan")}
              </p>
            )}
            <label className="flex flex-col gap-1 text-xs font-bold text-muted">
              {t("person")}
              <select
                ref={firstField}
                value={personId}
                onChange={(e) => setPersonId(e.target.value)}
                disabled={candidates === null || !learnerHasSchool}
                className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink"
              >
                <option value="">{candidates === null ? t("loadingCandidates") : candidates.length === 0 ? t("noCandidates") : t("choose")}</option>
                {(candidates ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.role.replace(/_/g, " ").toLowerCase()}
                    {typeof c.caseload === "number" ? ` · ${t("caseloadCount", { count: c.caseload })}` : ""}
                  </option>
                ))}
              </select>
            </label>
            {!currentPersonId && (
              <label className="flex flex-col gap-1 text-xs font-bold text-muted">
                {t("planTypeLabel")}
                <select
                  value={planType}
                  onChange={(e) => setPlanType(e.target.value as CanonicalPlanType)}
                  disabled={!learnerHasSchool}
                  className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink"
                >
                  {CANONICAL_PLAN_TYPES.map((pt) => (
                    <option key={pt} value={pt}>
                      {PLAN_TYPE_LABELS[pt]}
                    </option>
                  ))}
                </select>
                <span className="font-normal text-muted">{PLAN_TYPE_DESCRIPTIONS[planType]}</span>
              </label>
            )}
            <label className="flex flex-col gap-1 text-xs font-bold text-muted">
              {t("effectiveDate")}
              <input type="date" value={effectiveAt} onChange={(e) => setEffectiveAt(e.target.value)} className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink" />
            </label>
            <label className="flex flex-col gap-1 text-xs font-bold text-muted">
              {t("reason")}
              <input type="text" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink" />
            </label>
            <p className="text-xs text-muted">{currentPersonId ? t("reassignNote") : t("note")}</p>
            {error && <p role="alert" className="text-xs font-bold text-red-700">{error}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={busy || candidates === null || !learnerHasSchool} className="inline-flex min-h-[44px] items-center rounded-pill bg-primary px-5 text-sm font-extrabold text-white hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70">
                {busy ? t("working") : t("confirm")}
              </button>
              <button type="button" onClick={onClose} className="inline-flex min-h-[44px] items-center rounded-pill border border-default bg-card px-4 text-sm font-extrabold text-ink-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                {t("cancel")}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
