"use client";

/**
 * W5 §6.11 — Signature confirmation (`/family/:learnerId/signature/done`).
 *
 * Re-reads the caller's persisted signature receipt from the server
 * (`GET /versions/:id/family-signature-status`) on mount and refresh so
 * confirmation survives page reloads and tab switches. If a same-tab handoff
 * exists from the immediate signing step, its typedName enriches the confirmed
 * receipt when the receipt IDs match — and a 403 immediately purges any cached
 * handoff.
 *
 * No forward promises the server doesn't make: nothing here claims emails,
 * PDFs, or activation dates. The one next-step line — that the team's
 * activation step checks for a valid signature on the exact version — is
 * iep-svc's real activation gate (WAVE1-SIGNATURES-VALID).
 */
import * as React from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { FamilyCanonicalErrorState, FamilyPageHeader } from "@/components/family-iep/home/FamilyChrome";
import { isNoPlanError, isSessionExpiredError } from "@/components/family-iep/home/familyHomeState";
import { useTranslations } from "next-intl";
import {
  getCanonicalFamilyOverview,
  getFamilySignatureStatus,
  isCanonicalNotEnabled,
  listConsents,
  type FamilySignatureReceiptWire,
} from "@/lib/api/iepCanonical";
import type { SignatureRowWire } from "@/components/staff-iep/decide/canonicalWire";
import { Loading } from "@/components/states/Loading";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import {
  consentVersionId,
  fmtDateTime,
  isPermissionDenied,
  newestFirst,
  shortHash,
  signatureHandoffKey,
} from "./shared";

interface Handoff {
  signature: SignatureRowWire;
  versionNumber: number | null;
  learnerName: string | null;
}

interface ResolvedReceipt {
  id: string;
  signedAt: string;
  versionHash: string;
  signerRole: string;
  versionNumber: number | null;
  typedName: string | null;
  source: "server" | "handoff_unverified";
}

function clearHandoff(learnerId: string) {
  try {
    sessionStorage.removeItem(signatureHandoffKey(learnerId));
  } catch {
    /* ignore */
  }
}

/** Defensive parse — the handoff is our own JSON, but never trust storage. */
function readHandoff(learnerId: string): Handoff | null {
  try {
    const raw = sessionStorage.getItem(signatureHandoffKey(learnerId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { signature?: unknown; versionNumber?: unknown; learnerName?: unknown };
    const sig = parsed.signature as Partial<SignatureRowWire> | undefined;
    if (
      !sig ||
      typeof sig !== "object" ||
      typeof sig.versionId !== "string" ||
      typeof sig.signedAt !== "string" ||
      typeof sig.versionHash !== "string"
    ) {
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

function pickPersistedReceipt(
  receipts: FamilySignatureReceiptWire[],
  preferredId: string | null,
  contentHash: string,
): FamilySignatureReceiptWire | null {
  if (receipts.length === 0) return null;
  if (preferredId) {
    const exact = receipts.find((r) => r.id === preferredId);
    if (exact) return exact;
  }
  const ordered = newestFirst(receipts, (r) => r.signedAt);
  return (
    ordered.find((r) => r.validity === "valid" && r.versionHash === contentHash) ??
    ordered.find((r) => r.validity === "valid") ??
    ordered[0] ??
    null
  );
}

type LoadState =
  | { kind: "loading" }
  | { kind: "not_enabled" }
  | { kind: "error"; error: { code?: string; message?: string; ref?: string } | undefined }
  | { kind: "none" }
  | { kind: "confirmed"; receipt: ResolvedReceipt };

export function FamilySignatureDone({ learnerId }: { learnerId: string }) {
  const t = useTranslations("familyIep.decide.confirm");
  const tc = useTranslations("familyIep.decide.common");
  const [state, setState] = React.useState<LoadState>({ kind: "loading" });
  const [reloadTick, setReloadTick] = React.useState(0);

  React.useEffect(() => {
    let alive = true;
    setState({ kind: "loading" });

    void (async () => {
      const handoff = readHandoff(learnerId);
      let versionId: string | null = handoff?.signature.versionId ?? null;
      let fallbackVersionNumber: number | null = handoff?.versionNumber ?? null;

      if (!versionId) {
        const [overviewRes, consentsRes] = await Promise.all([
          getCanonicalFamilyOverview(learnerId),
          listConsents(learnerId),
        ]);
        if (!alive) return;

        const overviewErr = overviewRes.status === "error" ? overviewRes.error : undefined;
        const consentsErr = consentsRes.status === "error" ? consentsRes.error : undefined;
        if (isCanonicalNotEnabled(overviewErr) || isCanonicalNotEnabled(consentsErr)) {
          setState({ kind: "not_enabled" });
          return;
        }
        const authErr =
          (isSessionExpiredError(overviewErr) || isPermissionDenied(overviewErr) ? overviewErr : undefined) ??
          (isSessionExpiredError(consentsErr) || isPermissionDenied(consentsErr) ? consentsErr : undefined);
        if (authErr) {
          if (isPermissionDenied(authErr)) clearHandoff(learnerId);
          setState({ kind: "error", error: authErr });
          return;
        }

        const overview = overviewRes.status === "success" ? overviewRes.data : null;
        const consents = consentsRes.status === "success" ? (consentsRes.data ?? []) : [];
        const pendingVersionId = newestFirst(consents.filter((c) => c.state === "pending"), (c) => c.requestedAt)
          .map(consentVersionId)
          .find((v): v is string => !!v);
        const grantedVersionId = newestFirst(consents.filter((c) => c.state === "granted"), (c) => c.decidedAt)
          .map(consentVersionId)
          .find((v): v is string => !!v);

        versionId =
          pendingVersionId ??
          grantedVersionId ??
          overview?.version?.id ??
          overview?.scheduledVersion?.id ??
          null;
        fallbackVersionNumber =
          versionId && overview?.version?.id === versionId
            ? overview.version.versionNumber
            : versionId && overview?.scheduledVersion?.id === versionId
              ? overview.scheduledVersion.versionNumber
              : null;

        if (!versionId) {
          if (overviewErr && !isNoPlanError(overviewErr)) {
            setState({ kind: "error", error: overviewErr });
          } else {
            setState({ kind: "none" });
          }
          return;
        }
      }

      const statusRes = await getFamilySignatureStatus(versionId);
      if (!alive) return;

      if (statusRes.status === "success" && statusRes.data) {
        const persisted = pickPersistedReceipt(
          statusRes.data.mySignatures ?? [],
          handoff?.signature.id ?? null,
          statusRes.data.contentHash,
        );
        if (!persisted) {
          setState({ kind: "none" });
          return;
        }
        const matchedTypedName =
          handoff &&
          (!handoff.signature.id || handoff.signature.id === persisted.id) &&
          typeof handoff.signature.typedName === "string" &&
          handoff.signature.typedName
            ? handoff.signature.typedName
            : null;
        setState({
          kind: "confirmed",
          receipt: {
            id: persisted.id,
            signedAt: persisted.signedAt,
            versionHash: persisted.versionHash,
            signerRole: persisted.signerRole,
            versionNumber: statusRes.data.versionNumber ?? fallbackVersionNumber,
            typedName: matchedTypedName,
            source: "server",
          },
        });
        return;
      }

      const err = statusRes.status === "error" ? statusRes.error : undefined;
      if (isCanonicalNotEnabled(err)) {
        setState({ kind: "not_enabled" });
        return;
      }
      if (isPermissionDenied(err)) {
        clearHandoff(learnerId);
        setState({ kind: "error", error: err });
        return;
      }
      if (isSessionExpiredError(err)) {
        setState({ kind: "error", error: err });
        return;
      }

      // Transient network / 503 failure while re-reading: if we have a valid
      // same-tab handoff from the immediate signing POST, show those server
      // response facts honestly with a re-verify button instead of dropping them.
      if (handoff) {
        setState({
          kind: "confirmed",
          receipt: {
            id: handoff.signature.id ?? "",
            signedAt: handoff.signature.signedAt,
            versionHash: handoff.signature.versionHash,
            signerRole: handoff.signature.signerRole ?? "",
            versionNumber: handoff.versionNumber,
            typedName:
              typeof handoff.signature.typedName === "string" && handoff.signature.typedName
                ? handoff.signature.typedName
                : null,
            source: "handoff_unverified",
          },
        });
        return;
      }

      setState({ kind: "error", error: err });
    })();

    return () => {
      alive = false;
    };
  }, [learnerId, reloadTick]);

  if (state.kind === "loading") {
    return (
      <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
        <Loading label="Checking your signature receipt…" />
      </div>
    );
  }

  if (state.kind === "not_enabled") {
    return (
      <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
        <NotEnabledState />
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
        <FamilyPageHeader
          title={t("title")}
          backHref={`/family/${encodeURIComponent(learnerId)}/signature`}
          backLabel={t("goToSignature")}
        />
        <FamilyCanonicalErrorState
          error={state.error}
          fallbackTitle="Could not check your signature record"
          onRetry={() => setReloadTick((n) => n + 1)}
        />
      </div>
    );
  }

  if (state.kind === "none") {
    return (
      <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
        <FamilyPageHeader title={t("noneTitle")} backHref={`/family/${encodeURIComponent(learnerId)}/signature`} backLabel={t("goToSignature")} />
        <div role="status" className="rounded-lg border border-default bg-surface p-5">
          <p className="mt-1.5 text-sm font-semibold leading-relaxed text-ink-2">
            We checked the current IEP version and did not find a recorded signature from this account yet. You can review your signature line or sign on the signature page.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link
            href={`/family/${encodeURIComponent(learnerId)}/signature`}
            className="inline-flex min-h-[44px] items-center rounded-pill border border-default bg-card px-4 text-xs font-extrabold text-muted-strong hover:text-ink"
          >
            {t("goToSignature")}
          </Link>
          <Link
            href={`/family/${encodeURIComponent(learnerId)}/iep`}
            className="inline-flex min-h-[44px] items-center rounded-pill border border-default bg-card px-4 text-xs font-extrabold text-muted-strong hover:text-ink"
          >
            {tc("backToPlan")}
          </Link>
        </div>
      </div>
    );
  }

  const { receipt } = state;
  const signedAt = fmtDateTime(receipt.signedAt) ?? receipt.signedAt;

  return (
    <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
      <FamilyPageHeader title={t("title")} backHref={`/family/${encodeURIComponent(learnerId)}/iep`} backLabel={tc("backToPlan")} />
      <div className="grid gap-6 lg:grid-cols-12">
      <main className="lg:col-span-8">
      <div className="w-full rounded-md border border-success/30 bg-card p-5 sm:p-6" data-receipt-source={receipt.source}>
        <div aria-hidden className="mx-auto grid size-12 place-items-center rounded-sm bg-success/10 text-success">
          <Check className="size-6" aria-hidden />
        </div>

        {/* Facts from the persisted server receipt. */}
        <p className="mt-2.5 text-sm font-semibold leading-relaxed text-ink-2">
          {receipt.typedName
            ? t("bodyName", { name: receipt.typedName, date: signedAt })
            : t("bodyNoName", { date: signedAt })}
        </p>
        <dl className="mt-3 flex flex-col gap-1 text-left text-xs text-muted-strong">
          {receipt.versionNumber !== null && (
            <div className="flex justify-between gap-3">
              <dt className="font-bold">{t("versionLabel")}</dt>
              <dd>{t("versionValue", { version: receipt.versionNumber })}</dd>
            </div>
          )}
          <div className="flex justify-between gap-3">
            <dt className="font-bold">{t("fingerprintLabel")}</dt>
            <dd className="font-mono text-xs">{shortHash(receipt.versionHash)}</dd>
          </div>
          {receipt.id && (
            <div className="flex justify-between gap-3">
              <dt className="font-bold">Receipt ID</dt>
              <dd className="font-mono text-xs">{receipt.id.slice(0, 8)}</dd>
            </div>
          )}
          {receipt.signerRole === "parent_guardian" && (
            <div className="flex justify-between gap-3">
              <dt className="font-bold">{t("roleLabel")}</dt>
              <dd>{t("roleGuardian")}</dd>
            </div>
          )}
        </dl>

        {receipt.source === "server" ? (
          <p role="status" data-receipt-confirmed="server" className="mt-3 text-xs font-semibold text-emerald-800">
            Confirmed from the saved signature record.
          </p>
        ) : (
          <div role="status" className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-amber-900">
            <span>Showing the confirmation returned when you signed — could not re-check the server right now.</span>
            <button
              type="button"
              onClick={() => setReloadTick((n) => n + 1)}
              className="underline hover:text-ink"
            >
              Check again
            </button>
          </div>
        )}
      </div>
      </main>
      <aside className="space-y-4 lg:col-span-4">
        <p className="rounded-md border border-subtle bg-card p-5 text-xs font-semibold leading-relaxed text-muted">{t("nextBody")}</p>
      <Link
        href={`/family/${encodeURIComponent(learnerId)}/iep`}
        className="inline-flex min-h-[44px] items-center rounded-sm border border-default bg-card px-4 text-sm font-semibold text-ink hover:bg-canvas-cool focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
      >
        {tc("backToPlan")}
      </Link>
      </aside>
      </div>
    </div>
  );
}
