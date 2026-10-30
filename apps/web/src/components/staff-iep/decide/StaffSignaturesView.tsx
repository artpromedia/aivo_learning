"use client";

/**
 * W4 §7.3 — Signatures (staff view), over the REAL canonical signature
 * plumbing:
 *
 *   - `GET /versions/:id/signature-status` — the required signer lines
 *     (from ACTIVE `sped_team_memberships` with `signatureRequired`), each
 *     line's signed flag, and the version's EXACT `contentHash`.
 *   - `GET /versions/:id/signatures` — the captured signature rows.
 *   - `POST /versions/:id/signatures` — capture the CALLER'S OWN line only,
 *     bound to the exact content hash shown; a 409 `version_hash_mismatch`
 *     is rendered verbatim and the status is re-read — never retried
 *     silently, never rendered as signed.
 *
 * Legal-state safeguards:
 *   - Every signed/unsigned state comes from the server reads; a successful
 *     POST triggers a re-read rather than a client-side "signed" flip.
 *   - The sign affordance renders ONLY on the signed-in viewer's own
 *     required line (matched by personId from the server session); other
 *     lines are labeled as theirs, with no signable control — staff never
 *     sign FOR a guardian or anyone else.
 *   - `consentEstablishing` is never sent true; the footer states that
 *     consent is a separate, separately-recorded legal step.
 *
 * Not shipped from §7.3 (recorded): nothing — every affordance here maps to
 * a real endpoint.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { getSignatureStatus, type SignatureStatusWire } from "@/lib/api/iepCanonical";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { TEAM_ROLE_LABELS } from "@/components/iep-canonical/tokens";
import { usePlanVersions } from "./usePlanVersions";
import {
  createVersionSignature,
  listVersionSignatures,
  type SignatureRowWire,
} from "./canonicalWire";
import { StaffIepPermissionDenied } from "./StaffIepPermissionDenied";

export interface SignatureViewer {
  id: string;
  name: string;
}

function shortHash(hash: string): string {
  return hash.length > 12 ? `${hash.slice(0, 12)}…` : hash;
}

export function StaffSignaturesView({ learnerId, viewer }: { learnerId: string; viewer: SignatureViewer }) {
  const t = useTranslations("staffIep.author.signatures");
  const { state } = usePlanVersions(learnerId);

  if (state.status === "loading") return <div className="p-6"><Loading label={t("loading")} /></div>;
  if (state.status === "not_enabled") return <NotEnabledState backHref={`/learners/${encodeURIComponent(learnerId)}/iep`} />;
  if (state.status === "denied") return <StaffIepPermissionDenied />;
  if (state.status === "no_plan") return <div className="p-6"><EmptyState title={t("noPlan")} body={t("noPlanBody")} /></div>;
  if (state.status === "error") return <div className="p-6"><ErrorState title={t("loadFailed")} body={state.message} /></div>;

  const version = state.versions[0];
  if (!version) return <div className="p-6"><EmptyState title={t("noVersion")} body={t("noVersionBody")} /></div>;

  return <SignatureLines learnerId={learnerId} versionId={version.id} versionNumber={version.versionNumber} viewer={viewer} />;
}

function SignatureLines({
  learnerId: _learnerId,
  versionId,
  versionNumber,
  viewer,
}: {
  learnerId: string;
  versionId: string;
  versionNumber: number;
  viewer: SignatureViewer;
}) {
  const t = useTranslations("staffIep.author.signatures");
  const errorText = useErrorText();
  const tErrors = useTranslations("errors");
  const [status, setStatus] = React.useState<SignatureStatusWire | null>(null);
  const [signatures, setSignatures] = React.useState<SignatureRowWire[] | null>(null);
  const [loadState, setLoadState] = React.useState<"loading" | "ready" | "error">("loading");
  const [loadMessage, setLoadMessage] = React.useState<string | null>(null);
  const [signError, setSignError] = React.useState<{ code: string; message: string; ref?: string } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [typedName, setTypedName] = React.useState("");
  const [reloadTick, setReloadTick] = React.useState(0);

  React.useEffect(() => {
    let alive = true;
    setLoadState("loading");
    void (async () => {
      const [statusResult, listResult] = await Promise.all([getSignatureStatus(versionId), listVersionSignatures(versionId)]);
      if (!alive) return;
      if (statusResult.status !== "success" || !statusResult.data) {
        setLoadState("error");
        setLoadMessage(statusResult.status === "error" ? (statusResult.error?.message ?? null) : null);
        return;
      }
      setStatus(statusResult.data);
      // The signature list degrades independently: status alone still renders honestly.
      setSignatures(listResult.status === "success" ? (listResult.data ?? []) : null);
      setLoadState("ready");
    })();
    return () => {
      alive = false;
    };
  }, [versionId, reloadTick]);

  if (loadState === "loading") return <div className="p-6"><Loading label={t("loading")} /></div>;
  if (loadState === "error" || !status) {
    return (
      <div className="p-6">
        <ErrorState title={t("loadFailed")} body={loadMessage ?? undefined} onRetry={() => setReloadTick((n) => n + 1)} />
      </div>
    );
  }

  const validByPerson = new Map<string, SignatureRowWire>();
  for (const s of signatures ?? []) {
    if (s.validity === "valid" && s.versionHash === status.contentHash) validByPerson.set(s.signerPersonId, s);
  }

  const signedText = t("signedTextTemplate", { version: versionNumber, hash: shortHash(status.contentHash) });

  const sign = async (signerRole: string) => {
    setSignError(null);
    if (!typedName.trim()) {
      setSignError({ code: "typed_name_required", message: t("typedNameRequired") });
      return;
    }
    setBusy(true);
    const result = await createVersionSignature(versionId, {
      signerRole,
      intent: "agreement",
      signedText,
      signatureKind: "typed",
      typedName: typedName.trim(),
      versionHash: status.contentHash,
    });
    setBusy(false);
    if (result.status === "success") {
      // Never flip the line client-side — re-read the server truth.
      setReloadTick((n) => n + 1);
      return;
    }
    setSignError({
      code: result.error?.code ?? "error",
      message: errorText(result.error, t("signFailed")),
      ref: result.error?.ref,
    });
    if (result.error?.code === "version_hash_mismatch") {
      // The content changed under us — re-read so the rendered hash is current.
      setReloadTick((n) => n + 1);
    }
  };

  return (
    <div className="mx-auto flex max-w-[720px] flex-col gap-4 p-6">
      <header>
        <h1 className="font-heading text-xl font-extrabold text-ink">{t("title", { version: versionNumber })}</h1>
        <p className="mt-1 text-[13px] text-muted">
          {t("subtitle", { name: viewer.name })}{" "}
          <span className="font-mono text-[11.5px] text-muted">{t("hashLabel", { hash: shortHash(status.contentHash) })}</span>
        </p>
      </header>

      {signError && (
        <div role="alert" className="rounded-[12px] border border-[#F6C6C2] bg-[#FEF5F4] px-4 py-3">
          {/* Reviewed copy for the structured code. The bare code used to be
              printed underneath it — untranslated system vocabulary in a
              signature banner. The support reference replaces it when the
              service gave one: that is what support can act on. */}
          <p className="text-[12.5px] font-bold text-[#B91C1C]">{signError.message}</p>
          {signError.ref ? (
            <p className="mt-0.5 font-mono text-[11px] text-[#7F1D1D]">
              {tErrors("supportRef", { ref: signError.ref })}
            </p>
          ) : null}
          {signError.code === "version_hash_mismatch" && (
            <p className="mt-1 text-[12px] text-[#7F1D1D]">{t("hashMismatchHint")}</p>
          )}
        </div>
      )}

      <div className="flex flex-col gap-2.5" aria-live="polite">
        {status.required.length === 0 && (
          <EmptyState title={t("noRequired")} body={t("noRequiredBody")} variant="compact" />
        )}
        {status.required.map((line) => {
          const mine = line.personId === viewer.id;
          const sig = validByPerson.get(line.personId);
          return (
            <div
              key={`${line.personId}-${line.role}`}
              className={`rounded-[14px] border bg-card p-4 ${mine ? "border-violet-300" : "border-default"}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[13.5px] font-extrabold text-ink">
                    {TEAM_ROLE_LABELS[line.role] ?? line.role}
                    {mine && <span className="ml-2 rounded-pill bg-primary/10 px-2 py-0.5 text-[10.5px] font-extrabold text-primary-dark">{t("yourLine")}</span>}
                  </div>
                  {!mine && <div className="mt-0.5 text-[11.5px] text-muted">{t("theirLine")}</div>}
                </div>
                {line.signed && sig ? (
                  <span className="rounded-pill bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-700">
                    {t("signedAt", { date: new Date(sig.signedAt).toLocaleString() })}
                  </span>
                ) : line.signed ? (
                  <span className="rounded-pill bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-700">{t("signed")}</span>
                ) : (
                  <span className="rounded-pill bg-amber-50 px-2.5 py-1 text-[11px] font-extrabold text-amber-700">{t("pending")}</span>
                )}
              </div>

              {mine && !line.signed && (
                <div className="mt-3 border-t border-hairline pt-3">
                  <p className="rounded-[10px] bg-surface px-3 py-2 text-[12.5px] leading-relaxed text-ink-2">{signedText}</p>
                  <label className="mt-2.5 block">
                    <span className="mb-1 block text-[11.5px] font-bold text-muted">{t("typedNameLabel")}</span>
                    <input
                      value={typedName}
                      onChange={(e) => setTypedName(e.target.value)}
                      className="w-full rounded-[10px] border border-subtle bg-surface px-3 py-2 text-[13.5px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void sign(line.role)}
                    className="mt-2.5 inline-flex min-h-[44px] items-center rounded-pill bg-primary px-5 text-[13px] font-extrabold text-white hover:bg-primary-dark disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    {busy ? t("signing") : t("signMyLine")}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <p className="text-[12px] text-muted" role="status">
        {status.complete ? t("allCollected", { count: status.collectedCount }) : t("collectedSoFar", { count: status.collectedCount })}
      </p>
      <p className="text-[11.5px] font-semibold text-muted">{t("consentSeparate")}</p>
    </div>
  );
}
