"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";

/**
 * Parent-facing third-party-AI permission (activation-v2 B3 / WS6 "revocable
 * in Settings"). The web half of apps/mobile/src/screens/Privacy.tsx.
 *
 *   • Renders from the ledger (`getConsentStatus`), never from a default: the
 *     box is unchecked until the server says the adult opted in.
 *   • Checking is the affirmative act — nothing is pre-selected on the parent's
 *     behalf; unchecking calls `setAiProcessingConsent(false)`, which drops the
 *     `third_party_ai` token from EVERY active row while the base COPPA grant
 *     survives (the learner keeps tutoring on AIVO's own models).
 *   • Disabled, with a reason, when no base consent is active: there is
 *     nothing to narrow or extend, so the control cannot pretend otherwise.
 *   • The disclosure text and policy link sit beside the control; the
 *     evidenceRef recorded on the replacement row names this surface.
 */
export const AI_PROCESSING_EVIDENCE_REF = "settings-web:parent-privacy-consent:ai-responsible-use";
export const AI_PROCESSING_POLICY_HREF = "/legal/privacy";

type Status = "loading" | "unavailable" | "ready";

export function AiProcessingConsentControl({
  learnerId,
  learnerName,
  onSaved,
  onError,
}: {
  learnerId: string;
  learnerName: string;
  onSaved?: (allowed: boolean) => void;
  onError?: (code: string) => void;
}) {
  const t = useTranslations("parent.privacy");
  const [status, setStatus] = React.useState<Status>("loading");
  const [baseActive, setBaseActive] = React.useState(false);
  const [allowed, setAllowed] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    const r = await api.getConsentStatus(learnerId);
    if (r.status === "success" && r.data) {
      setBaseActive(r.data.active);
      setAllowed(r.data.thirdPartyAi);
      setStatus("ready");
    } else {
      setStatus("unavailable");
    }
  }, [learnerId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const onToggle = async (next: boolean) => {
    if (busy || status !== "ready" || !baseActive) return;
    setBusy(true);
    setNotice(null);
    const r = await api.setAiProcessingConsent(learnerId, next, AI_PROCESSING_EVIDENCE_REF);
    if (r.status === "success" && r.data?.updated) {
      setAllowed(r.data.allowed ?? next);
      setNotice(next ? t("aiProcessingSavedOn") : t("aiProcessingSavedOff"));
      onSaved?.(next);
    } else if (r.status === "success") {
      // No active base consent to narrow/extend — re-read so the control shows why.
      setNotice(t("aiProcessingNeedsConsent"));
      await load();
    } else {
      onError?.(r.error?.code ?? "UNKNOWN");
    }
    setBusy(false);
  };

  const inputId = `ai-processing-${learnerId}`;
  const hintId = `${inputId}-hint`;
  const disabled = busy || status !== "ready" || !baseActive;

  return (
    <div className="mt-3 rounded-[12px] border border-subtle bg-surface p-3" data-testid={`ai-processing-control-${learnerId}`}>
      <div className="flex items-start gap-3">
        <input
          id={inputId}
          type="checkbox"
          role="switch"
          aria-checked={allowed}
          aria-describedby={hintId}
          checked={allowed}
          disabled={disabled}
          onChange={(e) => void onToggle(e.currentTarget.checked)}
          className="mt-0.5 size-4 accent-primary disabled:opacity-50"
        />
        <div className="flex-1">
          <label htmlFor={inputId} className="block text-[13.5px] font-bold text-ink">
            {t("aiProcessingLabel", { name: learnerName })}
          </label>
          <p id={hintId} className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
            {t("aiProcessingHint")}{" "}
            <Link href={AI_PROCESSING_POLICY_HREF} className="font-bold text-primary hover:underline">
              {t("aiProcessingLearnMore")}
            </Link>
          </p>
          <p className="mt-1 text-[12px] text-muted" data-testid={`ai-processing-state-${learnerId}`}>
            {status === "loading"
              ? t("aiProcessingLoading")
              : status === "unavailable"
                ? t("aiProcessingUnavailable")
                : !baseActive
                  ? t("aiProcessingNeedsConsent")
                  : allowed
                    ? t("aiProcessingStateOn")
                    : t("aiProcessingStateOff")}
          </p>
          {notice ? (
            <p className="mt-1 text-[12px] font-bold text-ink" role="status" aria-live="polite">{notice}</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
