"use client";

/**
 * W5 §6.9 — Decline consent (`/family/:learnerId/consent/decline`).
 *
 * SAME-WEIGHT decline: declining here is ONE step — the same
 * `POST /consents/:id/decision` route granting uses, with only the decision
 * word differing (iep-svc: "Grand and decline are the SAME code path with no
 * added friction for decline"). No guilt copy, no confirmation maze, no
 * default selection.
 *
 * Honesty rules applied to the prototype's copy (each claim checked against
 * `services/iep-svc/src/routes/consents.ts`):
 *   - KEPT  "your decision is recorded with the exact request and the time" —
 *           the decision write stamps decidedAt/decidedByPersonId on the row
 *           holding the exact consentText.
 *   - KEPT  "nothing else changes by itself" — a decline updates ONLY the
 *           consent row (no service, plan, or version write; no saga
 *           re-trigger fires on decline).
 *   - CHANGED "you can give consent later at any time" → a declined request
 *           CANNOT be re-decided (the decision route 409s `already_decided`);
 *           only the team can send a fresh request. The copy says that.
 *   - DROPPED "the team will reach out within 3 school days" — no server
 *           behavior backs a follow-up promise. Overclaiming here is a hard
 *           failure.
 *   - DROPPED the prototype's optional reason picker — the decision route's
 *           body schema accepts NO reason field (`additionalProperties:
 *           false`), so a picker would silently discard what the parent
 *           wrote. The copy states plainly that no reason is sent.
 *
 * The declined state renders ONLY from the server's response row.
 */
import * as React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { FamilyCanonicalErrorState, FamilyPageHeader } from "@/components/family-iep/home/FamilyChrome";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import {
  decideConsent,
  isCanonicalNotEnabled,
  listConsents,
  type ConsentWire,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { Pill } from "@/components/iep-canonical/Pill";
import { CONSENT_STATE_META } from "@/components/iep-canonical/tokens";
import { fmtDateTime, newestFirst } from "./shared";

const CONSENT_KIND_LABEL: Record<string, string> = {
  initial_evaluation: "Consent to initial evaluation",
  reevaluation: "Consent to reevaluation",
  initial_services: "Consent to initial services",
  amendment: "Consent to amendment",
  records_release: "Consent to release records",
  excusal: "Consent to member excusal",
  medicaid_billing: "Consent to Medicaid billing",
};

export function FamilyConsentDecline({
  learnerId,
  preselectConsentId,
}: {
  learnerId: string;
  /** `?consent=<id>` deep link from the consent screen — preselects, never auto-declines. */
  preselectConsentId?: string | null;
}) {
  const t = useTranslations("familyIep.decide.decline");
  const errorText = useErrorText();
  const consentsResult = useResult(() => listConsents(learnerId), [learnerId], {
    identity: learnerId,
  });
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [declined, setDeclined] = React.useState<ConsentWire | null>(null);
  const [error, setError] = React.useState<{ code: string; message: string } | null>(null);
  const inFlightRef = React.useRef(false);
  const learnerRef = React.useRef(learnerId);

  React.useEffect(() => {
    learnerRef.current = learnerId;
    inFlightRef.current = false;
    setSelectedId(null);
    setBusy(false);
    setDeclined(null);
    setError(null);
  }, [learnerId]);

  const pending = React.useMemo(() => {
    if (consentsResult.status !== "success") return [];
    return newestFirst((consentsResult.data ?? []).filter((c) => c.state === "pending"), (c) => c.requestedAt);
  }, [consentsResult.status, consentsResult.data]);

  // Selection: the deep-linked request when it is really pending, else the
  // only pending request; multiple requests require an explicit pick.
  React.useEffect(() => {
    if (pending.length === 0) return;
    setSelectedId((prev) => {
      if (prev && pending.some((c) => c.id === prev)) return prev;
      if (preselectConsentId && pending.some((c) => c.id === preselectConsentId)) return preselectConsentId;
      if (pending.length === 1) return pending[0]!.id;
      return null;
    });
  }, [pending, preselectConsentId]);

  if (consentsResult.status === "loading") {
    return (
      <div className="p-7">
        <Loading label={t("loading")} />
      </div>
    );
  }
  if (consentsResult.status === "error") {
    if (isCanonicalNotEnabled(consentsResult.error)) return <NotEnabledState />;
    return (
      <div className="p-7">
        <FamilyCanonicalErrorState
          error={consentsResult.error}
          fallbackTitle={t("loadFailed")}
          onRetry={consentsResult.reload}
        />
      </div>
    );
  }

  // The server-confirmed declined state — rendered ONLY from the response row.
  if (declined && declined.learnerId === learnerId) {
    const meta = CONSENT_STATE_META[declined.state] ?? CONSENT_STATE_META.declined;
    return (
        <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
        <FamilyPageHeader title={t("title")} backHref={`/family/${encodeURIComponent(learnerId)}/consent`} backLabel={t("backToConsent")} />
        <div role="status" className="rounded-lg border border-default bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="font-heading text-lg font-extrabold text-ink">{t("declinedTitle")}</h1>
            <Pill visual={meta!} />
          </div>
          {fmtDateTime(declined.decidedAt) && (
            <p className="mt-1.5 text-sm font-semibold text-ink-2">{t("declinedBody", { date: fmtDateTime(declined.decidedAt)! })}</p>
          )}
          <p className="mt-2 rounded-md bg-surface px-3 py-2 text-xs leading-relaxed text-muted-strong">
            {declined.consentText}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-muted">{t("declinedNext")}</p>
        </div>
        <BackToConsentLink learnerId={learnerId} label={t("backToConsent")} />
      </div>
    );
  }

  const selected = pending.find((c) => c.id === selectedId) ?? null;

  return (
    <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
      <FamilyPageHeader title={t("title")} description={t("subtitle")} backHref={`/family/${encodeURIComponent(learnerId)}/consent`} backLabel={t("backToConsent")} />

      <div className="grid gap-6 lg:grid-cols-12">
      <main className="space-y-5 lg:col-span-8">
      {pending.length === 0 && (
        <>
          <EmptyState title={t("nonePendingTitle")} body={t("nonePendingBody")} />
          <BackToConsentLink learnerId={learnerId} label={t("backToConsent")} />
        </>
      )}

      {pending.length > 1 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-extrabold text-ink">{t("chooseHeading")}</legend>
          {pending.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={selectedId === c.id}
              onClick={() => setSelectedId(c.id)}
              className={`min-h-[48px] rounded-lg border-2 p-3 text-left ${
                selectedId === c.id ? "border-[#5E5750] bg-surface" : "border-default bg-card"
              } focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action`}
            >
              <span className="block text-sm font-extrabold text-ink">{CONSENT_KIND_LABEL[c.kind] ?? c.kind}</span>
              {fmtDateTime(c.requestedAt) && (
                <span className="mt-0.5 block text-xs font-bold text-muted">{t("requestedOn", { date: fmtDateTime(c.requestedAt)! })}</span>
              )}
            </button>
          ))}
        </fieldset>
      )}

      {selected && (
        <>
          <section aria-labelledby="decline-exact-heading" className="rounded-lg border border-default bg-card p-4">
            <h2 id="decline-exact-heading" className="text-xs font-extrabold uppercase tracking-wide text-muted">
              {t("exactTextLabel")}
            </h2>
            <p className="mt-1 text-sm font-extrabold text-ink">{CONSENT_KIND_LABEL[selected.kind] ?? selected.kind}</p>
            {/* The exact stored consentText, verbatim — the person sees precisely what they are declining. */}
            <p className="mt-1.5 rounded-md bg-surface px-3 py-2 text-sm leading-relaxed text-ink-2">
              {selected.consentText}
            </p>
          </section>

          {error && (
            <div role="alert" className="rounded-lg border border-[#F6C6C2] bg-[#FEF5F4] px-4 py-3">
              <p className="text-xs font-bold text-[#B91C1C]">{error.message}</p>
              <p className="mt-0.5 font-mono text-xs text-[#7F1D1D]">{error.code}</p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            {/* One step, one call — the same decision route granting uses.
                Neutral color on purpose: named, not biased against. */}
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (inFlightRef.current) return;
                const activeLearner = learnerId;
                inFlightRef.current = true;
                void (async () => {
                  setError(null);
                  setBusy(true);
                  let result: Awaited<ReturnType<typeof decideConsent>>;
                  try {
                    result = await decideConsent(selected.id, "declined");
                  } finally {
                    inFlightRef.current = false;
                    if (learnerRef.current === activeLearner) setBusy(false);
                  }
                  if (learnerRef.current !== activeLearner) return;
                  if (result.status === "success" && result.data) {
                    setDeclined(result.data);
                    return;
                  }
                  setError({
                    code: (result.status === "error" && result.error?.code) || "error",
                    message: errorText(result.error, t("failed")),
                  });
                })();
              }}
              className="inline-flex min-h-[44px] items-center rounded-sm bg-action px-4 text-sm font-semibold text-action-fg hover:bg-action-hover disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              {busy ? t("declining") : t("declineCta")}
            </button>
            <BackToConsentLink learnerId={learnerId} label={t("backToConsent")} />
          </div>
        </>
      )}
      </main>
      {selected && (
        <aside className="lg:col-span-4">
          <section aria-labelledby="decline-facts-heading" className="rounded-md border border-subtle bg-card p-5 sm:p-6">
            <h2 id="decline-facts-heading" className="text-xs font-extrabold uppercase !tracking-[0.06em] text-muted">
              {t("whatHappensHeading")}
            </h2>
            <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-sm font-semibold leading-relaxed text-ink-2">
              <li>{t("fact1")}</li>
              <li>{t("fact2")}</li>
              <li>{t("fact3")}</li>
              <li>{t("fact4")}</li>
            </ul>
          </section>
        </aside>
      )}
      </div>
    </div>
  );
}

function BackToConsentLink({ learnerId, label }: { learnerId: string; label: string }) {
  return (
    <Link
      href={`/family/${encodeURIComponent(learnerId)}/consent`}
      className="inline-flex min-h-[44px] items-center gap-2 rounded-sm border border-default bg-card px-4 text-sm font-semibold text-ink hover:bg-canvas-cool focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
    >
      <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden />
      {label}
    </Link>
  );
}
