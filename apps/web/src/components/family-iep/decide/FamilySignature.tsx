"use client";

/**
 * W5 §6.10 — Signature (`/family/:learnerId/signature`): the guardian's OWN
 * required line on the current version, bound to the server-served content
 * hash.
 *
 * How the version is resolved (guardian-readable sources ONLY — this screen
 * never guesses): the newest consent request that names a version
 * (`sped_consents.versionId`, readable via the guardian-authorized consents
 * list), else the family overview's active version. No other version read
 * admits a guardian today.
 *
 * Legal-state safeguards:
 *   - The sign control exists ONLY when the guardian own-line read
 *     `GET /versions/:id/family-signature-status` (B06) succeeds with
 *     `signable: true` — the displayed hash comes from that read, and the
 *     capture call sends EXACTLY that hash and the served `signerRole`. No
 *     server-served hash → no sign control, ever. A 403 means this account
 *     does not hold the family decision (e.g. after a rights transfer).
 *   - `notSignableReason` is rendered as its own state (superseded,
 *     historical, voided, no signing role, already signed).
 *   - A 409 `version_hash_mismatch` / `version_not_signable` renders the
 *     server's words and re-reads the status so the rendered hash and state
 *     are current; it never retries blindly and never shows the line signed.
 *   - Success is asserted ONLY from the server's 201 response, then the
 *     projection is re-read so the receipt shown is the persisted one
 *     (`mySignatures`). A receipt bound to an older content hash is shown
 *     as needing a re-sign. `consentEstablishing` is NEVER sent true (the field is
 *     not sent at all): per iep-svc, a signature never establishes consent
 *     unless the signed language itself does — and this signed text does
 *     not.
 *   - The three affirmation checks are client-side reading friction BEFORE
 *     signing, not a legal state: nothing about them is persisted or
 *     claimed as recorded.
 */
import * as React from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { FamilyCanonicalErrorState, FamilyPageHeader } from "@/components/family-iep/home/FamilyChrome";
import { isSessionExpiredError } from "@/components/family-iep/home/familyHomeState";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import {
  getCanonicalFamilyOverview,
  getFamilySignatureStatus,
  isCanonicalNotEnabled,
  listConsents,
  onCanonicalAccessDenied,
  type FamilySignatureReceiptWire,
  type FamilySignatureStatusWire,
} from "@/lib/api/iepCanonical";
// SEAM (recorded): the one existing client for POST /versions/:id/signatures
// lives in the W4 staff module; composed here, not duplicated.
import { createVersionSignature, type SignatureRowWire } from "@/components/staff-iep/decide/canonicalWire";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { consentVersionId, fmtDateTime, isPermissionDenied, newestFirst, shortHash, signatureHandoffKey } from "./shared";

function clearSignatureHandoff(learnerId: string) {
  try {
    sessionStorage.removeItem(signatureHandoffKey(learnerId));
  } catch {
    /* ignore storage errors */
  }
}

export interface FamilySignatureViewer {
  /** The signed-in guardian's person id (server session) — used only to find THEIR line. */
  id: string;
  name: string;
}

export function FamilySignature({ learnerId, viewer }: { learnerId: string; viewer: FamilySignatureViewer }) {
  const t = useTranslations("familyIep.decide.sign");
  const tc = useTranslations("familyIep.decide.common");
  const overviewResult = useResult(() => getCanonicalFamilyOverview(learnerId), [learnerId], {
    identity: learnerId,
  });
  const consentsResult = useResult(() => listConsents(learnerId), [learnerId], {
    identity: learnerId,
  });

  React.useEffect(() => {
    const overviewErr = overviewResult.status === "error" ? overviewResult.error : undefined;
    const consentsErr = consentsResult.status === "error" ? consentsResult.error : undefined;
    if (isPermissionDenied(overviewErr) || isPermissionDenied(consentsErr)) {
      clearSignatureHandoff(learnerId);
    }
  }, [learnerId, overviewResult.status, overviewResult.error, consentsResult.status, consentsResult.error]);

  React.useEffect(() => {
    if (typeof onCanonicalAccessDenied !== "function") return;
    return onCanonicalAccessDenied((ev) => {
      if (ev.status === 403) {
        clearSignatureHandoff(learnerId);
      }
    });
  }, [learnerId]);

  if (overviewResult.status === "loading" || consentsResult.status === "loading") {
    return (
      <div className="mx-auto w-full max-w-[720px] space-y-4 px-4 py-6 sm:px-6 [--focus-ring-color:var(--action-bg)]">
        <FamilyPageHeader title={t("title")} description={t("subtitle")} backHref={`/family/${encodeURIComponent(learnerId)}/iep`} backLabel={tc("backToPlan")} />
        <section className="rounded-md border border-subtle bg-card p-5 sm:p-6">
          <Loading label={t("loading")} />
        </section>
      </div>
    );
  }
  if (overviewResult.status === "error" && isCanonicalNotEnabled(overviewResult.error)) {
    return (
      <div className="mx-auto w-full max-w-[720px] space-y-4 px-4 py-6 sm:px-6 [--focus-ring-color:var(--action-bg)]">
        <FamilyPageHeader title={t("title")} description={t("subtitle")} backHref={`/family/${encodeURIComponent(learnerId)}/iep`} backLabel={tc("backToPlan")} />
        <section className="rounded-md border border-subtle bg-card p-5 sm:p-6">
          <NotEnabledState />
        </section>
      </div>
    );
  }

  const topError =
    (overviewResult.status === "error" ? overviewResult.error : undefined) ??
    (consentsResult.status === "error" ? consentsResult.error : undefined);
  if (isSessionExpiredError(topError) || isPermissionDenied(topError)) {
    return (
      <div className="mx-auto w-full max-w-[720px] space-y-4 px-4 py-6 sm:px-6 [--focus-ring-color:var(--action-bg)]">
        <FamilyPageHeader title={t("title")} description={t("subtitle")} backHref={`/family/${encodeURIComponent(learnerId)}/iep`} backLabel={tc("backToPlan")} />
        <FamilyCanonicalErrorState
          error={topError}
          fallbackTitle={t("loadFailed")}
          deniedTitle={t("deniedTitle")}
          deniedBody={t("deniedBody")}
          onRetry={() => {
            overviewResult.reload();
            consentsResult.reload();
          }}
        />
      </div>
    );
  }

  const overview = overviewResult.status === "success" ? overviewResult.data : null;
  const consents = consentsResult.status === "success" ? (consentsResult.data ?? []) : [];

  // Guardian-readable version identity, newest decision-relevant first, with
  // fallback to active version and scheduled upcoming version.
  const pendingVersionId = newestFirst(consents.filter((c) => c.state === "pending"), (c) => c.requestedAt)
    .map(consentVersionId)
    .find((v): v is string => !!v);
  const grantedVersionId = newestFirst(consents.filter((c) => c.state === "granted"), (c) => c.decidedAt)
    .map(consentVersionId)
    .find((v): v is string => !!v);
  const versionId =
    pendingVersionId ??
    grantedVersionId ??
    overview?.version?.id ??
    overview?.scheduledVersion?.id ??
    null;
  const versionNumber =
    versionId && overview?.version?.id === versionId
      ? overview.version.versionNumber
      : versionId && overview?.scheduledVersion?.id === versionId
        ? overview.scheduledVersion.versionNumber
        : null;

  if (!versionId) {
    // Neither a consent request nor the overview names a version — there is
    // honestly nothing this account can see to sign.
    if (overviewResult.status === "error") {
      return (
        <div className="mx-auto w-full max-w-[720px] space-y-4 px-4 py-6 sm:px-6 [--focus-ring-color:var(--action-bg)]">
          <FamilyPageHeader title={t("title")} description={t("subtitle")} backHref={`/family/${encodeURIComponent(learnerId)}/iep`} backLabel={tc("backToPlan")} />
          <section className="rounded-md border border-subtle bg-card p-5 sm:p-6">
            <FamilyCanonicalErrorState
              error={overviewResult.error}
              fallbackTitle={t("loadFailed")}
              deniedTitle={t("deniedTitle")}
              deniedBody={t("deniedBody")}
              onRetry={overviewResult.reload}
            />
          </section>
        </div>
      );
    }
    return (
      <div className="mx-auto w-full max-w-[720px] space-y-5 px-4 py-6 sm:px-6 [--focus-ring-color:var(--action-bg)]">
        <FamilyPageHeader title={t("title")} description={t("subtitle")} />
        <section className="rounded-md border border-subtle bg-card p-5 sm:p-6">
          <EmptyState title={t("noVersionTitle")} body={t("noVersionBody")} />
        </section>
        <BackToPlanLink learnerId={learnerId} />
      </div>
    );
  }

  return (
    <SignatureLine
      learnerId={learnerId}
      versionId={versionId}
      versionNumber={versionNumber}
      learnerName={overview?.learnerName ?? null}
      viewer={viewer}
    />
  );
}

function SignatureLine({
  learnerId,
  versionId,
  versionNumber,
  learnerName,
  viewer,
}: {
  learnerId: string;
  versionId: string;
  versionNumber: number | null;
  learnerName: string | null;
  viewer: FamilySignatureViewer;
}) {
  const t = useTranslations("familyIep.decide.sign");
  const errorText = useErrorText();
  const tErrors = useTranslations("errors");
  const router = useRouter();
  const [status, setStatus] = React.useState<FamilySignatureStatusWire | null>(null);
  const [loadState, setLoadState] = React.useState<"loading" | "ready" | "denied" | "expired" | "error">("loading");
  const [loadError, setLoadError] = React.useState<{ code?: string; message?: string; ref?: string } | undefined>(undefined);
  const [aff, setAff] = React.useState<Record<number, boolean>>({});
  const [typedName, setTypedName] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [signError, setSignError] = React.useState<{ code: string; message: string; ref?: string } | null>(null);
  const [recorded, setRecorded] = React.useState<SignatureRowWire | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);
  // Synchronous double-submit guard so rapid clicks in the same React batch never fire twice.
  const inFlightRef = React.useRef(false);
  const targetRef = React.useRef(`${learnerId}:${versionId}`);

  // Reset all local signing state whenever learnerId or versionId changes.
  React.useEffect(() => {
    targetRef.current = `${learnerId}:${versionId}`;
    inFlightRef.current = false;
    setStatus(null);
    setTypedName("");
    setAff({});
    setSignError(null);
    setRecorded(null);
    setBusy(false);
    setLoadError(undefined);
  }, [learnerId, versionId]);

  React.useEffect(() => {
    let alive = true;
    setLoadState("loading");
    void (async () => {
      const result = await getFamilySignatureStatus(versionId);
      if (!alive) return;
      if (result.status === "success" && result.data) {
        setStatus(result.data);
        setLoadError(undefined);
        setLoadState("ready");
        return;
      }
      const error = result.status === "error" ? result.error : undefined;
      setLoadError(error);
      if (isSessionExpiredError(error)) {
        setStatus(null);
        setLoadState("expired");
        return;
      }
      if (isPermissionDenied(error)) {
        clearSignatureHandoff(learnerId);
        setStatus(null);
        setLoadState("denied");
        return;
      }
      setLoadState("error");
    })();
    return () => {
      alive = false;
    };
  }, [learnerId, versionId, reloadTick]);

  const resolvedVersionNumber = status?.versionNumber ?? versionNumber;

  if (loadState === "loading") {
    return (
      <div className="mx-auto w-full max-w-[720px] space-y-4 px-4 py-6 sm:px-6 [--focus-ring-color:var(--action-bg)]">
        <Header t={t} learnerId={learnerId} learnerName={learnerName} versionNumber={resolvedVersionNumber} />
        <section className="rounded-md border border-subtle bg-card p-5 sm:p-6">
          <Loading label={t("loading")} />
        </section>
      </div>
    );
  }

  if (loadState === "expired") {
    return (
      <div className="mx-auto w-full max-w-[720px] space-y-5 px-4 py-6 sm:px-6 [--focus-ring-color:var(--action-bg)]">
        <Header t={t} learnerId={learnerId} learnerName={learnerName} versionNumber={resolvedVersionNumber} />
        <FamilyCanonicalErrorState error={loadError ?? { code: "SVC_401" }} fallbackTitle={t("loadFailed")} />
      </div>
    );
  }

  if (loadState === "denied") {
    return (
      <div className="mx-auto w-full max-w-[720px] space-y-5 px-4 py-6 sm:px-6 [--focus-ring-color:var(--action-bg)]">
        <Header t={t} learnerId={learnerId} learnerName={learnerName} versionNumber={resolvedVersionNumber} />
        <div role="status" data-error-kind="access-denied" className="rounded-lg border border-default bg-surface p-4">
          <h2 className="text-sm font-extrabold text-ink">{t("deniedTitle")}</h2>
          <p className="mt-1.5 text-sm font-semibold leading-relaxed text-ink-2">{t("deniedBody")}</p>
          {loadError?.message && (
            <p className="mt-2 text-xs text-muted">
              {t("serverSaid")} <span className="font-bold">{loadError.message}</span>
            </p>
          )}
        </div>
        <BackToPlanLink learnerId={learnerId} />
      </div>
    );
  }

  if (loadState === "error" || !status) {
    return (
      <div className="mx-auto w-full max-w-[720px] space-y-4 px-4 py-6 sm:px-6 [--focus-ring-color:var(--action-bg)]">
        <Header t={t} learnerId={learnerId} learnerName={learnerName} versionNumber={resolvedVersionNumber} />
        <section className="rounded-md border border-subtle bg-card p-5 sm:p-6">
          <FamilyCanonicalErrorState
            error={loadError}
            fallbackTitle={t("loadFailed")}
            fallbackBody={loadError?.message ?? undefined}
            onRetry={() => setReloadTick((n) => n + 1)}
          />
        </section>
      </div>
    );
  }

  const signerRole = status.signerRole;
  const canSign = status.signable && !status.signed && !!signerRole;
  const receipts = newestFirst(status.mySignatures ?? [], (r) => r.signedAt);
  const currentReceipt = receipts.find((r) => r.validity === "valid" && r.versionHash === status.contentHash) ?? null;
  const staleReceipt = !currentReceipt ? (receipts.find((r) => r.versionHash !== status.contentHash) ?? null) : null;
  const affAll = [0, 1, 2].every((i) => aff[i]);
  const signedText = t("signedTextTemplate", { hash: shortHash(status.contentHash) });

  const sign = async () => {
    if (inFlightRef.current || !canSign || !signerRole) return;
    setSignError(null);
    if (!typedName.trim()) {
      setSignError({ code: "typed_name_required", message: t("typedNameRequired") });
      return;
    }
    const expectedTarget = `${learnerId}:${versionId}`;
    inFlightRef.current = true;
    setBusy(true);
    let result: Awaited<ReturnType<typeof createVersionSignature>>;
    try {
      result = await createVersionSignature(versionId, {
        signerRole,
        intent: "agreement",
        // consentEstablishing is deliberately NOT sent — this signed text does
        // not establish consent, and this client never claims it does.
        signedText,
        signatureKind: "typed",
        typedName: typedName.trim(),
        versionHash: status.contentHash, // EXACTLY the displayed hash
      });
    } finally {
      inFlightRef.current = false;
      if (targetRef.current === expectedTarget) {
        setBusy(false);
      }
    }
    if (targetRef.current !== expectedTarget) return;
    if (result.status === "success" && result.data) {
      // Success asserted only from the server's response row, then confirmed
      // against the persisted projection before handing off.
      const readback = await getFamilySignatureStatus(versionId);
      if (targetRef.current !== expectedTarget) return;
      const persisted =
        readback.status === "success" ? readback.data?.mySignatures?.find((r) => r.id === result.data!.id) ?? null : null;
      if (readback.status === "success" && readback.data) setStatus(readback.data);
      if (!persisted) {
        // Accepted but not yet visible in the persisted projection: never
        // claim "recorded" — say so and let the re-read settle it.
        setSignError({ code: "receipt_unconfirmed", message: t("receiptUnconfirmed") });
        setReloadTick((n) => n + 1);
        return;
      }
      let handedOff = false;
      try {
        sessionStorage.setItem(
          signatureHandoffKey(learnerId),
          JSON.stringify({ signature: result.data, versionNumber: resolvedVersionNumber, learnerName }),
        );
        handedOff = true;
      } catch {
        /* per-tab handoff unavailable — confirm inline below instead */
      }
      if (handedOff) {
        router.push(`/family/${encodeURIComponent(learnerId)}/signature/done`);
        return;
      }
      setRecorded(result.data);
      setReloadTick((n) => n + 1);
      return;
    }
    const err = result.status === "error" ? result.error : undefined;
    if (isSessionExpiredError(err)) {
      setLoadError(err);
      setLoadState("expired");
      return;
    }
    if (isPermissionDenied(err)) {
      clearSignatureHandoff(learnerId);
      setStatus(null);
      setLoadError(err);
      setLoadState("denied");
      return;
    }
    setSignError({
      code: err?.code || "error",
      message: errorText(err, t("signFailed")),
      ref: err?.ref || undefined,
    });
    const code = err?.code;
    if (code === "version_hash_mismatch" || code === "version_not_signable") {
      // The content or state changed under us — re-read so what renders is current.
      setReloadTick((n) => n + 1);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
      <div className="grid gap-6 lg:grid-cols-12">
      <main className="space-y-5 lg:col-span-8">
      <Header t={t} learnerId={learnerId} learnerName={learnerName} versionNumber={resolvedVersionNumber} />

      <p className="text-xs font-semibold text-muted">
        {t("bindingLine")} <span className="font-mono text-xs">{shortHash(status.contentHash)}</span>
      </p>

      {signError && (
        <div role="alert" className="rounded-lg border border-[#F6C6C2] bg-[#FEF5F4] px-4 py-3">
          {/* Reviewed copy for the structured code, in the reader's language.
              The bare code used to be printed underneath it: a machine token in
              a signature banner is untranslated system vocabulary, and it is
              not what the person needs in order to decide what to do. The
              support reference below replaces it when the service gave one —
              that is the value support can actually act on. */}
          <p className="text-xs font-bold text-[#B91C1C]">{signError.message}</p>
          {signError.ref ? (
            <p className="mt-0.5 font-mono text-xs text-[#7F1D1D]">
              {tErrors("supportRef", { ref: signError.ref })}
            </p>
          ) : null}
          {signError.code === "version_hash_mismatch" && (
            <p className="mt-1 text-xs leading-relaxed text-[#7F1D1D]">{t("hashMismatchHint")}</p>
          )}
        </div>
      )}

      {recorded && (
        <div role="status" className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] p-4">
          <h2 className="text-sm font-extrabold text-[#047857]">{t("recordedInlineTitle")}</h2>
          <p className="mt-1 text-sm font-semibold text-[#065F46]">
            {t("recordedInlineBody", {
              name: recorded.typedName ?? viewer.name,
              date: fmtDateTime(recorded.signedAt) ?? recorded.signedAt,
            })}
          </p>
        </div>
      )}

      {!canSign && !recorded && status.notSignableReason && status.notSignableReason !== "already_signed" && (
        <div role="status" className="rounded-lg border border-default bg-surface p-4" data-not-signable={status.notSignableReason}>
          <h2 className="text-sm font-extrabold text-ink">{t(`notSignable_${status.notSignableReason}_title`)}</h2>
          <p className="mt-1.5 text-sm font-semibold leading-relaxed text-ink-2">{t(`notSignable_${status.notSignableReason}_body`)}</p>
        </div>
      )}

      {(status.signed || status.notSignableReason === "already_signed") && !recorded && (
        <div role="status" className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] p-4">
          <h2 className="text-sm font-extrabold text-[#047857]">{t("alreadySignedTitle")}</h2>
          <p className="mt-1 text-sm font-semibold text-[#065F46]">{t("alreadySignedBody")}</p>
        </div>
      )}

      {staleReceipt && canSign && (
        <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-4" data-resign-required>
          <h2 className="text-sm font-extrabold text-amber-900">{t("resignTitle")}</h2>
          <p className="mt-1 text-sm font-semibold text-amber-900">
            {t("resignBody", { date: fmtDateTime(staleReceipt.signedAt) ?? staleReceipt.signedAt, hash: shortHash(staleReceipt.versionHash) })}
          </p>
        </div>
      )}

      {receipts.length > 0 && <SignatureReceipts receipts={receipts} contentHash={status.contentHash} />}

      {canSign && !recorded && (
      <div className="rounded-md border border-action bg-card p-5 sm:p-6">
          <div className="text-sm font-extrabold text-ink">
            {t("yourLine")}
            <span className="ml-2 rounded-sm bg-canvas-cool px-2 py-1 text-xs font-semibold text-ink">
              {viewer.name}
            </span>
          </div>

          <div className="mt-3 flex flex-col gap-1.5">
            {[t("aff1"), t("aff2"), t("aff3")].map((label, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={!!aff[i]}
                onClick={() => setAff((prev) => ({ ...prev, [i]: !prev[i] }))}
                className="flex min-h-[48px] items-center gap-2.5 rounded-md px-1 py-1 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
              >
                <span
                  aria-hidden
                  className={`grid size-7 flex-none place-items-center rounded-md border-2 text-sm font-extrabold ${
                    aff[i] ? "border-action bg-action text-action-fg" : "border-default bg-card text-transparent"
                  }`}
                >
                  <Check className="size-4" aria-hidden />
                </span>
                <span className="text-sm font-bold leading-snug text-ink-2">{label}</span>
              </button>
            ))}
          </div>

          <div className="mt-3 border-t border-dashed border-default pt-3">
            <p className="rounded-md bg-surface px-3 py-2 text-xs leading-relaxed text-ink-2">{signedText}</p>
            <label className="mt-2.5 block">
              <span className="mb-1 block text-xs font-bold text-muted">{t("typedNameLabel")}</span>
              <input
                value={typedName}
                onChange={(e) => setTypedName(e.target.value)}
                className="w-full rounded-md border border-subtle bg-surface px-3 py-2 text-sm text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-action"
              />
            </label>
            {!affAll && <p className="mt-2 text-xs font-semibold text-muted">{t("affHint")}</p>}
            <button
              type="button"
              disabled={busy || !affAll}
              onClick={() => void sign()}
              className="mt-2.5 inline-flex min-h-[44px] items-center rounded-sm bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover disabled:cursor-not-allowed disabled:bg-slate-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              {busy ? t("signing") : t("signCta")}
            </button>
          </div>
        </div>
      )}

      </main>
      <aside className="space-y-4 lg:col-span-4">
        <p className="rounded-md border border-subtle bg-card p-5 text-xs font-semibold leading-relaxed text-muted" role="note">
          {t("consentSeparate")}
        </p>
        <BackToPlanLink learnerId={learnerId} />
      </aside>
      </div>
    </div>
  );
}

function SignatureReceipts({ receipts, contentHash }: { receipts: FamilySignatureReceiptWire[]; contentHash: string }) {
  const t = useTranslations("familyIep.decide.sign");
  return (
    <section aria-labelledby="family-signature-receipts" className="rounded-md border border-subtle bg-card p-4">
      <h2 id="family-signature-receipts" className="text-sm font-extrabold text-ink">{t("receiptsTitle")}</h2>
      <ul className="mt-2 space-y-1.5">
        {receipts.map((r) => (
          <li key={r.id} className="text-xs font-semibold text-ink-2" data-signature-receipt={r.id}>
            {t("receiptLine", {
              date: fmtDateTime(r.signedAt) ?? r.signedAt,
              hash: shortHash(r.versionHash),
              id: r.id.slice(0, 8),
            })}{" "}
            <span className="font-bold">
              {r.versionHash === contentHash && r.validity === "valid" ? t("receiptCurrent") : t("receiptEarlier")}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Header({
  t,
  learnerId,
  learnerName,
  versionNumber,
}: {
  t: ReturnType<typeof useTranslations>;
  learnerId: string;
  learnerName: string | null;
  versionNumber: number | null;
}) {
  const tc = useTranslations("familyIep.decide.common");
  return (
    <FamilyPageHeader
      title={t("title")}
      description={`${versionNumber !== null ? t("subtitleVersion", { version: versionNumber }) : t("subtitle")}${learnerName ? ` ${t("subtitleFor", { name: learnerName })}` : ""}`}
      backHref={`/family/${encodeURIComponent(learnerId)}/iep`}
      backLabel={tc("backToPlan")}
    />
  );
}

function BackToPlanLink({ learnerId }: { learnerId: string }) {
  const t = useTranslations("familyIep.decide.common");
  return (
    <Link
      href={`/family/${encodeURIComponent(learnerId)}/iep`}
      className="inline-flex min-h-[44px] items-center self-start rounded-sm border border-default bg-card px-4 text-sm font-semibold text-ink hover:bg-canvas-cool focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
    >
      {t("backToPlan")}
    </Link>
  );
}
