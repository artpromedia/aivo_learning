"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { ShieldCheck, KeyRound, AlertCircle, Loader2 } from "lucide-react";
import { Modal } from "@/components/primitives/Modal";
import { Button } from "@/components/primitives/Button";
import { Input, Label } from "@/components/primitives/Input";
import {
  initiateStepUp,
  verifyStepUp,
  adoptImpersonation,
  type StepUpFactor,
} from "@/lib/api/stepup";

const SCOPE = "user:impersonate";

export interface ImpersonateTarget {
  id: string;
  name: string;
}

type Phase = "initiating" | "challenge" | "passkey" | "working" | "error";

/**
 * Step-up impersonation dialog ("View As"). Drives the REAL identity-svc flow — step-up
 * initiate → verify → impersonation start — through the BFF and our /api/auth/impersonate route.
 * No security shortcut: if the gate refuses (RBAC, consent, missing factor) the dialog surfaces
 * the backend's reason and the admin never "becomes" the user.
 */
export function StepUpImpersonateModal({
  open,
  target,
  onClose,
  onSuccess,
}: {
  open: boolean;
  target: ImpersonateTarget | null;
  onClose: () => void;
  onSuccess: (name: string) => void;
}) {
  const t = useTranslations("admin.impersonation");

  const [phase, setPhase] = React.useState<Phase>("initiating");
  const [factor, setFactor] = React.useState<StepUpFactor | null>(null);
  const [challengeToken, setChallengeToken] = React.useState<string | null>(null);
  const [sentTo, setSentTo] = React.useState<string | undefined>(undefined);
  const [reason, setReason] = React.useState("Assisting user");
  const [code, setCode] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  const runInitiate = React.useCallback(async (forceFactor?: StepUpFactor) => {
    setPhase("initiating");
    setError(null);
    setCode("");
    const r = await initiateStepUp(SCOPE, forceFactor);
    if (!r.ok) {
      setError(r.error);
      setPhase("error");
      return;
    }
    setFactor(r.factor);
    setChallengeToken(r.challengeToken);
    setSentTo(r.sentTo);
    setPhase(r.factor === "webauthn" ? "passkey" : "challenge");
  }, []);

  // Kick off the challenge whenever the dialog opens for a target.
  React.useEffect(() => {
    if (open && target) {
      setReason("Assisting user");
      void runInitiate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, target?.id]);

  async function submit() {
    if (!challengeToken || !factor || !target) return;
    setPhase("working");
    setError(null);
    const codes = factor === "email" ? { emailCode: code.trim() } : { totpCode: code.trim() };
    const v = await verifyStepUp({ challengeToken, ...codes });
    if (!v.ok) {
      setError(v.error);
      setPhase("challenge");
      return;
    }
    const a = await adoptImpersonation({
      stepUpToken: v.stepUpToken,
      subjectUserId: target.id,
      reason: reason.trim() || "Assisting user",
    });
    if (!a.ok) {
      setError(a.error);
      setPhase("challenge");
      return;
    }
    onSuccess(a.subjectName || target.name);
  }

  const busy = phase === "initiating" || phase === "working";

  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onClose}
      size="sm"
      icon={
        <span className="grid size-11 place-items-center rounded-full bg-primary/10 text-primary">
          <ShieldCheck className="size-6" aria-hidden />
        </span>
      }
      title={t("modalTitle")}
      description={target ? t("modalDesc", { name: target.name }) : undefined}
      hideClose={busy}
    >
      {/* error banner (non-terminal failures keep the form so the admin can retry the code) */}
      {error && phase !== "error" && (
        <div className="mb-3 flex items-start gap-2 rounded-[11px] border border-error/30 bg-error/5 px-3 py-2.5 text-[12.5px] font-semibold text-error" role="alert">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{error}</span>
        </div>
      )}

      {phase === "initiating" && (
        <div className="flex items-center gap-2.5 py-4 text-[13.5px] text-muted-strong">
          <Loader2 className="size-4 animate-spin" aria-hidden /> {t("preparing")}
        </div>
      )}

      {phase === "error" && (
        <div className="py-2">
          <div className="mb-4 flex items-start gap-2 rounded-[11px] border border-error/30 bg-error/5 px-3 py-3 text-[13px] font-semibold text-error" role="alert">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{error ?? t("genericError")}</span>
          </div>
          <div className="flex gap-2.5">
            <Button variant="secondary" size="sm" onClick={onClose}>{t("cancel")}</Button>
            <Button variant="primary" size="sm" onClick={() => void runInitiate()}>{t("retry")}</Button>
          </div>
        </div>
      )}

      {phase === "passkey" && (
        <div className="py-1">
          <div className="mb-3 flex items-start gap-2.5 rounded-[11px] border border-default bg-surface px-3 py-3">
            <KeyRound className="mt-0.5 size-4 shrink-0 text-muted-strong" aria-hidden />
            <div>
              <div className="text-[13.5px] font-bold text-ink">{t("passkeyTitle")}</div>
              <p className="mt-1 text-[12.5px] leading-relaxed text-muted-strong">{t("passkeyBody")}</p>
            </div>
          </div>
          <div className="flex gap-2.5">
            <Button variant="secondary" size="sm" onClick={onClose}>{t("cancel")}</Button>
            <Button variant="primary" size="sm" onClick={() => void runInitiate("email")}>{t("useEmail")}</Button>
          </div>
        </div>
      )}

      {(phase === "challenge" || phase === "working") && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy && code.trim()) void submit();
          }}
        >
          <div className="mb-3.5">
            <Label htmlFor="imp-reason" className="mb-1.5 block">{t("reasonLabel")}</Label>
            <Input
              id="imp-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t("reasonPlaceholder")}
              disabled={busy}
            />
          </div>

          <p className="mb-2 text-[13px] text-muted-strong">
            {factor === "email" ? t("emailSent", { dest: sentTo ?? "your email" }) : t("totpPrompt")}
          </p>
          <Label htmlFor="imp-code" className="mb-1.5 block">{t("codeLabel")}</Label>
          <Input
            id="imp-code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 8))}
            placeholder={t("codePlaceholder")}
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            disabled={busy}
            state={error && phase === "challenge" ? "error" : "default"}
            leftIcon={<KeyRound className="size-[18px]" aria-hidden />}
          />

          <div className="mt-5 flex gap-2.5">
            <Button type="button" variant="secondary" size="sm" onClick={onClose} disabled={busy}>
              {t("cancel")}
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={busy || code.trim().length < 6}>
              {phase === "working" ? (
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="size-3.5 animate-spin" aria-hidden /> {t("verifying")}
                </span>
              ) : (
                t("verify")
              )}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
