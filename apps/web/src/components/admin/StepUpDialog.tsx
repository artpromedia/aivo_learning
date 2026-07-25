"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { ShieldCheck } from "lucide-react";
import { initiateStepUp, verifyStepUp, type StepUpFactor } from "@/lib/api/stepup";
import { useFocusTrap } from "@/lib/a11y/useFocusTrap";
import { cn } from "@/lib/cn";

/**
 * Customer-side StepUpDialog (admin design docs 10 + 14) — the enterprise
 * console's port of the control plane's step-up dialog, over the REAL
 * identity-svc initiate → verify flow. Drives TOTP and emailed-code factors;
 * the resulting five-minute, scope-bound stepUpToken goes back to the caller,
 * which forwards it on the gated mutation. Failure keeps the dialog open with
 * the field preserved (doc 12); cancel restores focus to the opener.
 */
export function StepUpDialog({
  action,
  scope,
  onClose,
  onVerified,
}: {
  /** Human label of the operation being verified ("Enforce SSO"). */
  action: string;
  /** Step-up scope the token must be minted for (e.g. "data:export"). */
  scope: string;
  onClose: () => void;
  onVerified: (stepUpToken: string) => void;
}) {
  const t = useTranslations("admin.stepUp");
  const ref = useFocusTrap<HTMLDivElement>({ active: true, onClose });

  const [phase, setPhase] = React.useState<"init" | "code" | "verifying">("init");
  const [factor, setFactor] = React.useState<StepUpFactor | null>(null);
  const [challengeToken, setChallengeToken] = React.useState<string | null>(null);
  const [sentTo, setSentTo] = React.useState<string | undefined>(undefined);
  const [code, setCode] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    initiateStepUp(scope).then((res) => {
      if (cancelled) return;
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setFactor(res.factor);
      setChallengeToken(res.challengeToken);
      setSentTo(res.sentTo);
      setPhase("code");
    });
    return () => { cancelled = true; };
  }, [scope]);

  const submit = async () => {
    if (!challengeToken || code.trim().length === 0) return;
    setPhase("verifying");
    setError(null);
    const res = await verifyStepUp(
      factor === "email" ? { challengeToken, emailCode: code.trim() } : { challengeToken, totpCode: code.trim() },
    );
    if (!res.ok) {
      // Dialog stays open, entry preserved (doc 12): the user corrects, not restarts.
      setPhase("code");
      setError(res.error || t("failed"));
      return;
    }
    onVerified(res.stepUpToken);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={t("dialogTitle", { action })} className="fixed inset-0 z-[130] flex items-center justify-center">
      <div className="absolute inset-0 bg-ink/40" onClick={onClose} />
      <div ref={ref} className="relative m-4 w-full max-w-sm rounded-card border border-default bg-card p-5 shadow-modal">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-primary/10">
            <ShieldCheck className="size-5 text-primary" aria-hidden />
          </span>
          <h2 className="text-[15px] font-extrabold text-ink">{t("dialogTitle", { action })}</h2>
        </div>
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{t("dialogBody", { scope })}</p>

        {phase === "init" && !error ? (
          <p className="mt-4 text-[13px] font-bold text-muted" aria-live="polite">{t("verifying")}</p>
        ) : null}

        {phase !== "init" ? (
          <div className="mt-4">
            <label htmlFor="stepup-code" className="mb-1 block text-[12px] font-extrabold text-ink-2">
              {factor === "email" && sentTo ? `${t("totp")} · ${sentTo}` : t("totp")}
            </label>
            <input
              id="stepup-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") void submit(); }}
              className="w-full rounded-xl border border-default px-3.5 py-2.5 text-center font-mono text-[16px] tracking-[0.3em] text-ink outline-none focus:border-primary"
            />
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-[12.5px] font-bold text-error">{error}</p>
        ) : null}

        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-pill border border-default px-3.5 py-1.5 text-[12.5px] font-extrabold text-ink-2 hover:bg-surface"
          >
            {t("cancel")}
          </button>
          <button
            type="button"
            disabled={phase !== "code" || code.trim().length === 0}
            onClick={() => void submit()}
            className={cn(
              "rounded-pill bg-primary px-4 py-1.5 text-[12.5px] font-extrabold text-white hover:bg-primary-dark disabled:opacity-40",
            )}
          >
            {phase === "verifying" ? t("verifying") : t("verify")}
          </button>
        </div>
      </div>
    </div>
  );
}
