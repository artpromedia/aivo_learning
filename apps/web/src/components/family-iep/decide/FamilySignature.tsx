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
 *   - The sign control exists ONLY when `GET /versions/:id/signature-status`
 *     succeeds and returns the viewer's own required line — the displayed
 *     hash comes from that read and the capture call sends EXACTLY that
 *     hash. No server-served hash → no sign control, ever.
 *   - AUTHORIZATION GAP (verified in services/iep-svc/src/routes/
 *     signatures.ts, recorded): the signature-status read is
 *     `requireStaffOnLearner`-gated, so a bare guardian gets 403 TODAY even
 *     though the signature CAPTURE route admits them (`parent_guardian` →
 *     `requireGuardianOnLearner`). On that denial this screen renders the
 *     honest not-available state — it cannot show the exact content a
 *     signature would bind to, so it offers no way to sign blind. The
 *     screen lights up automatically the day iep-svc admits families to
 *     the status read.
 *   - A 409 `version_hash_mismatch` renders the server's words verbatim
 *     (message + code) and re-reads the status so the rendered hash is
 *     current; the line is never shown as signed.
 *   - Success is asserted ONLY from the server's 201 response; the recorded
 *     facts are handed to the confirmation screen exactly as the server
 *     returned them. `consentEstablishing` is NEVER sent true (the field is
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
import { FamilyPageHeader } from "@/components/family-iep/home/FamilyChrome";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import {
  getCanonicalFamilyOverview,
  getSignatureStatus,
  isCanonicalNotEnabled,
  listConsents,
  type SignatureStatusWire,
} from "@/lib/api/iepCanonical";
// SEAM (recorded): the one existing client for POST /versions/:id/signatures
// lives in the W4 staff module; composed here, not duplicated.
import { createVersionSignature, type SignatureRowWire } from "@/components/staff-iep/decide/canonicalWire";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { consentVersionId, fmtDateTime, isPermissionDenied, newestFirst, shortHash, signatureHandoffKey } from "./shared";

export interface FamilySignatureViewer {
  /** The signed-in guardian's person id (server session) — used only to find THEIR line. */
  id: string;
  name: string;
}

export function FamilySignature({ learnerId, viewer }: { learnerId: string; viewer: FamilySignatureViewer }) {
  const t = useTranslations("familyIep.decide.sign");
  const tc = useTranslations("familyIep.decide.common");
  const overviewResult = useResult(() => getCanonicalFamilyOverview(learnerId), [learnerId]);
  const consentsResult = useResult(() => listConsents(learnerId), [learnerId]);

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

  const overview = overviewResult.status === "success" ? overviewResult.data : null;
  const consents = consentsResult.status === "success" ? (consentsResult.data ?? []) : [];

  // Guardian-readable version identity, newest decision-relevant first.
  const pendingVersionId = newestFirst(consents.filter((c) => c.state === "pending"), (c) => c.requestedAt)
    .map(consentVersionId)
    .find((v): v is string => !!v);
  const grantedVersionId = newestFirst(consents.filter((c) => c.state === "granted"), (c) => c.decidedAt)
    .map(consentVersionId)
    .find((v): v is string => !!v);
  const versionId = pendingVersionId ?? grantedVersionId ?? overview?.version?.id ?? null;
  const versionNumber = versionId && overview?.version?.id === versionId ? overview.version.versionNumber : null;

  if (!versionId) {
    // Neither a consent request nor the overview names a version — there is
    // honestly nothing this account can see to sign.
    if (overviewResult.status === "error") {
      return (
        <div className="mx-auto w-full max-w-[720px] space-y-4 px-4 py-6 sm:px-6 [--focus-ring-color:var(--action-bg)]">
          <FamilyPageHeader title={t("title")} description={t("subtitle")} backHref={`/family/${encodeURIComponent(learnerId)}/iep`} backLabel={tc("backToPlan")} />
          <section className="rounded-md border border-subtle bg-card p-5 sm:p-6">
            <ErrorState title={t("loadFailed")} onRetry={overviewResult.reload} />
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
  const [status, setStatus] = React.useState<SignatureStatusWire | null>(null);
  const [loadState, setLoadState] = React.useState<"loading" | "ready" | "denied" | "error">("loading");
  const [loadMessage, setLoadMessage] = React.useState<string | null>(null);
  const [aff, setAff] = React.useState<Record<number, boolean>>({});
  const [typedName, setTypedName] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [signError, setSignError] = React.useState<{ code: string; message: string; ref?: string } | null>(null);
  const [recorded, setRecorded] = React.useState<SignatureRowWire | null>(null);
  const [reloadTick, setReloadTick] = React.useState(0);

  React.useEffect(() => {
    let alive = true;
    setLoadState("loading");
    void (async () => {
      const result = await getSignatureStatus(versionId);
      if (!alive) return;
      if (result.status === "success" && result.data) {
        setStatus(result.data);
        setLoadState("ready");
        return;
      }
      const error = result.status === "error" ? result.error : undefined;
      if (isPermissionDenied(error)) {
        // The recorded authorization gap — see the module doc comment.
        setLoadState("denied");
        setLoadMessage(error?.message ?? null);
        return;
      }
      setLoadState("error");
      setLoadMessage(error?.message ?? null);
    })();
    return () => {
      alive = false;
    };
  }, [versionId, reloadTick]);

  if (loadState === "loading") {
    return (
      <div className="mx-auto w-full max-w-[720px] space-y-4 px-4 py-6 sm:px-6 [--focus-ring-color:var(--action-bg)]">
        <Header t={t} learnerId={learnerId} learnerName={learnerName} versionNumber={versionNumber} />
        <section className="rounded-md border border-subtle bg-card p-5 sm:p-6">
          <Loading label={t("loading")} />
        </section>
      </div>
    );
  }

  if (loadState === "denied") {
    return (
      <div className="mx-auto w-full max-w-[720px] space-y-5 px-4 py-6 sm:px-6 [--focus-ring-color:var(--action-bg)]">
        <Header t={t} learnerId={learnerId} learnerName={learnerName} versionNumber={versionNumber} />
        <div role="status" className="rounded-lg border border-default bg-surface p-4">
          <h2 className="text-sm font-extrabold text-ink">{t("statusUnavailableTitle")}</h2>
          <p className="mt-1.5 text-sm font-semibold leading-relaxed text-ink-2">{t("statusUnavailableBody")}</p>
          {loadMessage && (
            <p className="mt-2 text-xs text-muted">
              {t("serverSaid")} <span className="font-bold">{loadMessage}</span>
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
        <Header t={t} learnerId={learnerId} learnerName={learnerName} versionNumber={versionNumber} />
        <section className="rounded-md border border-subtle bg-card p-5 sm:p-6">
          <ErrorState title={t("loadFailed")} body={loadMessage ?? undefined} onRetry={() => setReloadTick((n) => n + 1)} />
        </section>
      </div>
    );
  }

  const myLine = status.required.find((line) => line.personId === viewer.id) ?? null;
  const affAll = [0, 1, 2].every((i) => aff[i]);
  const signedText = t("signedTextTemplate", { hash: shortHash(status.contentHash) });

  const sign = async () => {
    if (!myLine) return;
    setSignError(null);
    if (!typedName.trim()) {
      setSignError({ code: "typed_name_required", message: t("typedNameRequired") });
      return;
    }
    setBusy(true);
    const result = await createVersionSignature(versionId, {
      signerRole: myLine.role,
      intent: "agreement",
      // consentEstablishing is deliberately NOT sent — this signed text does
      // not establish consent, and this client never claims it does.
      signedText,
      signatureKind: "typed",
      typedName: typedName.trim(),
      versionHash: status.contentHash, // EXACTLY the displayed hash
    });
    setBusy(false);
    if (result.status === "success" && result.data) {
      // Success asserted only from the server's response row.
      let handedOff = false;
      try {
        sessionStorage.setItem(
          signatureHandoffKey(learnerId),
          JSON.stringify({ signature: result.data, versionNumber, learnerName }),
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
    setSignError({
      code: (result.status === "error" && result.error?.code) || "error",
      message: errorText(result.error, t("signFailed")),
      ref: (result.status === "error" && result.error?.ref) || undefined,
    });
    if (result.status === "error" && result.error?.code === "version_hash_mismatch") {
      // The content changed under us — re-read so the rendered hash is current.
      setReloadTick((n) => n + 1);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
      <div className="grid gap-6 lg:grid-cols-12">
      <main className="space-y-5 lg:col-span-8">
      <Header t={t} learnerId={learnerId} learnerName={learnerName} versionNumber={versionNumber} />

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

      {!myLine && !recorded && (
        <div role="status" className="rounded-lg border border-default bg-surface p-4">
          <h2 className="text-sm font-extrabold text-ink">{t("notYourLineTitle")}</h2>
          <p className="mt-1.5 text-sm font-semibold leading-relaxed text-ink-2">{t("notYourLineBody")}</p>
        </div>
      )}

      {myLine?.signed && !recorded && (
        <div role="status" className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] p-4">
          <h2 className="text-sm font-extrabold text-[#047857]">{t("alreadySignedTitle")}</h2>
          <p className="mt-1 text-sm font-semibold text-[#065F46]">{t("alreadySignedBody")}</p>
        </div>
      )}

      {myLine && !myLine.signed && !recorded && (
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
