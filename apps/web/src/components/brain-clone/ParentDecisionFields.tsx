"use client";

import { useTranslations } from "next-intl";

export function ParentDecisionFields({
  consentGiven,
  raiAcknowledged,
  setConsentGiven,
  setRaiAcknowledged,
  disabled = false,
}: {
  consentGiven: boolean;
  raiAcknowledged: boolean;
  setConsentGiven: (checked: boolean) => void;
  setRaiAcknowledged: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("brainNarration.parentDecision");

  return (
    <div className="space-y-2">
      <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-subtle bg-surface p-3 text-sm leading-relaxed text-ink">
        <input
          type="checkbox"
          checked={consentGiven}
          disabled={disabled}
          onChange={(event) => setConsentGiven(event.currentTarget.checked)}
          className="mt-0.5 size-5 shrink-0 accent-action focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:opacity-60"
        />
        {t("consent")}
      </label>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-subtle bg-surface p-3 text-sm leading-relaxed text-ink">
        <input
          type="checkbox"
          checked={raiAcknowledged}
          disabled={disabled}
          onChange={(event) => setRaiAcknowledged(event.currentTarget.checked)}
          className="mt-0.5 size-5 shrink-0 accent-action focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:opacity-60"
        />
        {t("responsibleAi")}
      </label>
    </div>
  );
}
