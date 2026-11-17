"use client";

/**
 * K-L11 — do-it-together mode for PRE_SYMBOLIC variants. The adult records
 * what they saw on the four-level ladder (same as prek-observation/1); it is
 * adult-reported and never the learner's own score. Without `onSave`
 * (contract K6 not wired) the screen fails closed.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { K_LADDER, type KLadderLevel, type KResult } from "./kModel";

export interface KFacilitatorObservationProps {
  learnerName: string;
  setup: string;
  onSave?: (level: KLadderLevel) => Promise<KResult<unknown>>;
}

function isConsentRequiredError(error?: string): boolean {
  if (!error) return false;
  return error.toLowerCase() === "guardian_consent_required" || error.toUpperCase() === "COPPA_CONSENT_REQUIRED";
}

export function KFacilitatorObservation({ learnerName, setup, onSave }: KFacilitatorObservationProps) {
  const t = useTranslations("learner.kindergarten");
  const [level, setLevel] = React.useState<KLadderLevel | null>(null);
  const [state, setState] = React.useState<"idle" | "saving" | "saved" | "failed" | "consent_required">("idle");

  if (!onSave) {
    return (
      <section className="flex flex-col gap-3" data-testid="k-facilitator">
        <h2 className="text-xl font-bold">{t("facilitator.title")}</h2>
        <p role="note" className="rounded-xl bg-amber-100 p-3" data-testid="k-facilitator-unavailable">{t("facilitator.unavailable")}</p>
      </section>
    );
  }

  async function save() {
    if (!level || !onSave) return;
    setState("saving");
    const r = await onSave(level);
    if (r.ok) {
      setState("saved");
    } else if (isConsentRequiredError(r.error)) {
      setState("consent_required");
    } else {
      setState("failed");
    }
  }

  const locked = state === "saved" || state === "consent_required";

  return (
    <section className="flex flex-col gap-3" data-testid="k-facilitator">
      <h2 className="text-xl font-bold">{t("facilitator.title")}</h2>
      <p className="rounded-xl bg-violet-100 p-3">{setup}</p>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 font-bold">{t("facilitator.question", { name: learnerName })}</legend>
        {K_LADDER.map((l) => (
          <button
            key={l}
            type="button"
            role="radio"
            aria-checked={level === l}
            data-testid={`k-ladder-${l}`}
            disabled={locked}
            className={cn("min-h-[56px] rounded-xl border-2 px-3 text-left font-bold", level === l ? "border-violet-600 bg-violet-50" : "border-[#e4def0]")}
            onClick={() => setLevel(l)}
          >
            {t(`ladder.${l}`)}
          </button>
        ))}
      </fieldset>
      {state === "failed" ? <p role="alert" className="rounded-xl bg-amber-100 p-3">{t("submitFailed")}</p> : null}
      {state === "consent_required" ? (
        <p role="alert" className="rounded-xl bg-amber-100 p-3" data-testid="k-facilitator-consent-required">
          {t("facilitator.consentRequired")}
        </p>
      ) : null}
      {state === "saved" ? (
        <p role="status" className="rounded-xl bg-emerald-100 p-3" data-testid="k-facilitator-saved">{t("facilitator.saved")}</p>
      ) : state === "consent_required" ? null : (
        <button
          type="button"
          data-testid="k-facilitator-save"
          disabled={!level || state === "saving"}
          className="h-[64px] rounded-3xl bg-violet-600 text-xl font-extrabold text-white disabled:bg-[#D9D2E6]"
          onClick={() => void save()}
        >
          {state === "failed" ? t("retry") : t("facilitator.save")}
        </button>
      )}
    </section>
  );
}
