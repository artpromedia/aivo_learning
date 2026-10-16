"use client";

import { useRef, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { setSupportCaseAvailability } from "@/lib/api";
import type { ReviewerAvailability } from "@/lib/contracts/support-cases";
import {
  supportCaseBodies,
  supportCaseErrorCode,
  validateAvailabilityDraft,
  type AvailabilityDraft,
} from "./support-case-workflows";

const KNOWN_ERRORS = [
  "NOT_FOUND",
  "STALE_VERSION",
  "ILLEGAL_TRANSITION",
  "CLOSURE_CRITERIA_UNMET",
  "ASSIGNEE_HAS_NO_ACCESS",
  "RECEIPT_REQUIRED",
  "VALIDATION_FAILED",
  "FORBIDDEN",
  "UNAUTHENTICATED",
  "SERVICE_UNREACHABLE",
] as const;

type ValidationError = "backupUserId" | "from" | "until" | "dateRange";

export function SupportCaseAvailabilityPanel({ actorId }: { actorId: string }) {
  const t = useTranslations("supportCases");
  const [busy, setBusy] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<ValidationError | null>(null);
  const [availability, setAvailability] = useState<ReviewerAvailability | null>(null);
  const inFlight = useRef(false);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const draft: AvailabilityDraft = {
      status: String(data.get("status")) as AvailabilityDraft["status"],
      from: String(data.get("from") ?? ""),
      until: String(data.get("until") ?? ""),
      backupUserId: String(data.get("backupUserId") ?? ""),
    };
    const invalid = validateAvailabilityDraft(draft, actorId);
    if (invalid) {
      setValidationError(invalid as ValidationError);
      setErrorCode(null);
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setErrorCode(null);
    setValidationError(null);
    try {
      const result = await setSupportCaseAvailability(actorId, supportCaseBodies.availability(draft));
      if (result.status === "success") {
        setAvailability(result.data ?? null);
      } else {
        setErrorCode(supportCaseErrorCode(result.error));
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const validationMessages = {
    backupUserId: t("validationErrors.backupUserId"),
    from: t("validationErrors.from"),
    until: t("validationErrors.until"),
    dateRange: t("validationErrors.dateRange"),
  };
  const errorMessage = validationError
    ? validationMessages[validationError]
    : errorCode
      ? t(`errors.${KNOWN_ERRORS.includes(errorCode as (typeof KNOWN_ERRORS)[number]) ? errorCode : "SERVICE_UNREACHABLE"}`)
      : null;

  return (
    <section className="mb-6 rounded-2xl border border-line bg-surface p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-extrabold">{t("availabilityTitle")}</h2>
      <p className="mt-2 text-sm text-muted">{t("availabilityNote")}</p>
      {errorMessage && <p role="alert" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm">{errorMessage}</p>}
      {availability && <p role="status" className="mt-3 text-sm font-bold">{t("availabilitySaved")}: {t(`values.availabilityStatuses.${availability.status}`)}{availability.until ? `, ${availability.until}` : ""}</p>}
      <form onSubmit={(event) => void onSubmit(event)} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <label className="grid gap-1 text-sm font-bold">
          {t("availabilityStatus")}
          <select name="status" className="min-h-10 rounded-lg border border-line bg-white px-3 text-sm font-normal">
            <option value="available">{t("values.availabilityStatuses.available")}</option>
            <option value="on_leave">{t("values.availabilityStatuses.on_leave")}</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-bold">{t("from")}<input name="from" type="datetime-local" className="min-h-10 rounded-lg border border-line bg-white px-3 text-sm font-normal" /></label>
        <label className="grid gap-1 text-sm font-bold">{t("until")}<input name="until" type="datetime-local" className="min-h-10 rounded-lg border border-line bg-white px-3 text-sm font-normal" /></label>
        <label className="grid gap-1 text-sm font-bold">{t("backupUserId")}<input name="backupUserId" className="min-h-10 rounded-lg border border-line bg-white px-3 text-sm font-normal" /></label>
        <button type="submit" disabled={busy} className="min-h-10 self-end rounded-lg bg-primary px-4 text-sm font-extrabold text-white disabled:opacity-60">{busy ? t("pending") : t("setAvailability")}</button>
      </form>
    </section>
  );
}
