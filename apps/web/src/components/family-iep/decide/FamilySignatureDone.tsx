"use client";

/**
 * W5 §6.11 — Signature confirmation (`/family/:learnerId/signature/done`).
 *
 * Renders ONLY the facts the server's 201 signature response carried —
 * who signed (typedName / signer role), when (signedAt), and what it bound
 * to (versionId + versionHash) — handed off per-tab by the signature screen
 * (see `signatureHandoffKey`). Family accounts cannot re-read the signature
 * record from the server today (`GET /versions/:id/signatures` is
 * staff-only), so when no handed-off response exists this screen says
 * exactly that instead of inventing a record.
 *
 * No forward promises the server doesn't make: nothing here claims emails,
 * PDFs, or activation dates. The one next-step line — that the team's
 * activation step checks for a valid signature on the exact version — is
 * iep-svc's real activation gate (WAVE1-SIGNATURES-VALID).
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { SignatureRowWire } from "@/components/staff-iep/decide/canonicalWire";
import { fmtDateTime, shortHash, signatureHandoffKey } from "./shared";

interface Handoff {
  signature: SignatureRowWire;
  versionNumber: number | null;
  learnerName: string | null;
}

/** Defensive parse — the handoff is our own JSON, but never trust storage. */
function readHandoff(learnerId: string): Handoff | null {
  try {
    const raw = sessionStorage.getItem(signatureHandoffKey(learnerId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { signature?: unknown; versionNumber?: unknown; learnerName?: unknown };
    const sig = parsed.signature as Partial<SignatureRowWire> | undefined;
    if (!sig || typeof sig !== "object" || typeof sig.versionId !== "string" || typeof sig.signedAt !== "string" || typeof sig.versionHash !== "string") {
      return null;
    }
    return {
      signature: sig as SignatureRowWire,
      versionNumber: typeof parsed.versionNumber === "number" ? parsed.versionNumber : null,
      learnerName: typeof parsed.learnerName === "string" ? parsed.learnerName : null,
    };
  } catch {
    return null;
  }
}

export function FamilySignatureDone({ learnerId }: { learnerId: string }) {
  const t = useTranslations("familyIep.decide.confirm");
  const tc = useTranslations("familyIep.decide.common");
  // Read once on mount (client-only storage access).
  const [handoff, setHandoff] = React.useState<Handoff | null | "loading">("loading");
  React.useEffect(() => {
    setHandoff(readHandoff(learnerId));
  }, [learnerId]);

  if (handoff === "loading") return null;

  if (!handoff) {
    return (
      <div className="mx-auto flex max-w-[460px] flex-col gap-4 p-6">
        <div role="status" className="rounded-[16px] border border-default bg-surface p-5">
          <h1 className="font-heading text-lg font-extrabold text-ink">{t("noneTitle")}</h1>
          <p className="mt-1.5 text-[13px] font-semibold leading-relaxed text-ink-2">{t("noneBody")}</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            href={`/family/${encodeURIComponent(learnerId)}/signature`}
            className="inline-flex min-h-[44px] items-center rounded-pill border border-default bg-card px-4 text-[12.5px] font-extrabold text-muted-strong hover:text-ink"
          >
            {t("goToSignature")}
          </Link>
          <Link
            href={`/family/${encodeURIComponent(learnerId)}/iep`}
            className="inline-flex min-h-[44px] items-center rounded-pill border border-default bg-card px-4 text-[12.5px] font-extrabold text-muted-strong hover:text-ink"
          >
            {tc("backToPlan")}
          </Link>
        </div>
      </div>
    );
  }

  const sig = handoff.signature;
  const signedAt = fmtDateTime(sig.signedAt) ?? sig.signedAt;
  const signerName = typeof sig.typedName === "string" && sig.typedName ? sig.typedName : null;

  return (
    <div className="mx-auto flex max-w-[460px] flex-col items-center gap-4 p-6 text-center">
      <div className="w-full rounded-[18px] border-[1.5px] border-[#A7F3D0] bg-card p-7">
        <div aria-hidden className="mx-auto grid size-16 place-items-center rounded-full bg-[#ECFDF5] text-[30px] text-[#047857]">
          ✓
        </div>
        <h1 className="mt-3 font-heading text-2xl font-bold text-[#047857]">{t("title")}</h1>

        {/* Facts from the server response only. */}
        <p className="mt-2.5 text-[14px] font-semibold leading-relaxed text-ink-2">
          {signerName ? t("bodyName", { name: signerName, date: signedAt }) : t("bodyNoName", { date: signedAt })}
        </p>
        <dl className="mt-3 flex flex-col gap-1 text-left text-[12.5px] text-muted-strong">
          {handoff.versionNumber !== null && (
            <div className="flex justify-between gap-3">
              <dt className="font-bold">{t("versionLabel")}</dt>
              <dd>{t("versionValue", { version: handoff.versionNumber })}</dd>
            </div>
          )}
          <div className="flex justify-between gap-3">
            <dt className="font-bold">{t("fingerprintLabel")}</dt>
            <dd className="font-mono text-[11.5px]">{shortHash(sig.versionHash)}</dd>
          </div>
          {typeof sig.signerRole === "string" && sig.signerRole === "parent_guardian" && (
            <div className="flex justify-between gap-3">
              <dt className="font-bold">{t("roleLabel")}</dt>
              <dd>{t("roleGuardian")}</dd>
            </div>
          )}
        </dl>

        <p className="mt-3.5 text-[12.5px] font-semibold leading-relaxed text-muted">{t("nextBody")}</p>
      </div>

      <Link
        href={`/family/${encodeURIComponent(learnerId)}/iep`}
        className="inline-flex min-h-[48px] items-center rounded-pill border border-default bg-card px-5 text-[13px] font-extrabold text-muted-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2"
      >
        {tc("backToPlan")}
      </Link>
    </div>
  );
}
