"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useResult } from "@/lib/api/useResult";
import {
  continuityDecisionErrorCode,
  decideContinuityTransition,
  getContinuityInbox,
  getContinuityTransition,
  type ContinuityDecision,
  type ContinuityTransition,
} from "@/lib/api/continuity-admin";
import type { ContinuityTransitionRead } from "@/lib/api/continuity-admin";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";

type Filter = "pending" | "authorized" | "committed" | "cancelled";
type RecoveryVerificationMethod = "guardian_verification" | "admin_review";

const KIND_LABELS: Record<string, string> = {
  family_to_school_link: "transitionKinds.familyToSchoolLink",
  school_programme_exit: "transitionKinds.schoolProgrammeExit",
  school_change: "transitionKinds.schoolChange",
  payer_change: "transitionKinds.payerChange",
  duplicate_review: "transitionKinds.duplicateReview",
  account_manager_recovery: "transitionKinds.accountManagerRecovery",
};
const STATUS_LABELS: Record<string, string> = {
  drafted: "statuses.drafted",
  previewed: "statuses.previewed",
  awaiting_decisions: "statuses.awaitingDecisions",
  authorized: "statuses.authorized",
  committing: "statuses.committing",
  committed: "statuses.committed",
  cancelled: "statuses.cancelled",
  compensated: "statuses.compensated",
  failed: "statuses.failed",
};
const PARTY_LABELS: Record<string, string> = {
  source_guardian: "decisionParties.sourceGuardian",
  source_admin: "decisionParties.sourceAdmin",
  destination_admin: "decisionParties.destinationAdmin",
  destination_guardian: "decisionParties.destinationGuardian",
  platform_reviewer: "decisionParties.platformReviewer",
  second_guardian: "decisionParties.secondGuardian",
};
const DECISION_LABELS: Record<string, string> = {
  approve: "decisions.approve",
  reject: "decisions.reject",
};
const PREVIEW_ITEM_LABELS: Record<string, string> = {
  profile_basics: "scopes.profile_basics",
  progress_summary: "scopes.progress_summary",
  mastery_estimates: "scopes.mastery_estimates",
  accommodations_active: "scopes.accommodations_active",
  assessment_history: "scopes.assessment_history",
  iep_documents: "scopes.iep_documents",
  affiliation: "previewItems.affiliation",
  external_school: "previewItems.affiliation",
  school_affiliation: "previewItems.affiliation",
  payer: "previewItems.payer",
  account_management: "previewItems.accountManagement",
  reassessment: "previewItems.reassessment",
  reassessment_routing: "previewItems.reassessment",
  guardian_verification: "previewItems.guardianVerification",
  second_guardian: "previewItems.secondGuardian",
  evidence_compatibility: "previewItems.evidenceCompatibility",
  plan_assignment: "previewItems.planAssignment",
  link: "previewItems.link",
  candidate: "previewItems.candidate",
};

function translatedLabel(value: string, labels: Record<string, string>, t: (key: string) => string) {
  return t(labels[value] ?? "other");
}

function translatedPreviewItem(
  value: string,
  continuity: ReturnType<typeof useTranslations>,
  labels: ReturnType<typeof useTranslations>,
) {
  const key = value.startsWith("staff:") ? "previewItems.staff" : PREVIEW_ITEM_LABELS[value];
  return key ? continuity(key) : labels("other");
}

function formattedTimestamp(value: string | undefined, format: ReturnType<typeof useFormatter>) {
  if (!value || Number.isNaN(Date.parse(value))) return null;
  return format.dateTime(new Date(value), { dateStyle: "medium", timeStyle: "short" });
}

function DecisionReceipt({ receipt, title }: { receipt: ContinuityDecision; title: string }) {
  const t = useTranslations("continuityAdmin");
  const labels = useTranslations("productSuccessLabels");
  const format = useFormatter();
  const recordedAt = formattedTimestamp(receipt.createdAt, format);
  return (
    <section className="rounded-xl border border-emerald-300 bg-emerald-50 p-4">
      <h2 className="font-bold text-emerald-900">{title}</h2>
      <dl className="mt-2 grid gap-2 text-sm text-emerald-950 sm:grid-cols-2">
        <div><dt className="font-semibold">{labels("decision")}</dt><dd>{translatedLabel(receipt.decision, DECISION_LABELS, labels)}</dd></div>
        <div><dt className="font-semibold">{labels("party")}</dt><dd>{translatedLabel(receipt.party, PARTY_LABELS, labels)}</dd></div>
        <div><dt className="font-semibold">{labels("previewVersion")}</dt><dd>{receipt.previewVersion}</dd></div>
        {recordedAt && <div><dt className="font-semibold">{labels("recordedAt")}</dt><dd><time dateTime={receipt.createdAt}>{recordedAt}</time></dd></div>}
        {receipt.verificationMethod && (
          <div>
            <dt className="font-semibold">{labels("verificationMethod")}</dt>
            <dd>{receipt.verificationMethod === "guardian_verification"
              ? t("verification.guardian")
              : receipt.verificationMethod === "admin_review"
                ? t("verification.adminReview")
                : labels("other")}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}

export function ContinuityInbox() {
  const t = useTranslations("continuityAdmin");
  const labels = useTranslations("productSuccessLabels");
  const format = useFormatter();
  const [filter, setFilter] = React.useState<Filter>("pending");
  const result = useResult(
    () => getContinuityInbox(filter === "pending" ? undefined : filter),
    [filter],
  );
  const rows = result.status === "success" ? result.data ?? [] : [];

  return (
    <main className="mx-auto max-w-5xl space-y-5 px-4 py-8">
      <h1 className="font-heading text-2xl font-bold text-ink">{t("inboxTitle")}</h1>
      <div className="flex flex-wrap gap-2" aria-label={t("filterLabel")}>
        {(["pending", "authorized", "committed", "cancelled"] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
            className="min-h-11 rounded-full border border-default px-4 py-2 text-sm font-bold aria-pressed:border-primary aria-pressed:bg-primary/10"
          >
            {t(`filters.${value}`)}
          </button>
        ))}
      </div>
      {result.status === "loading" && <Loading label={t("loading")} />}
      {result.status === "error" && (
        result.error?.code === "SVC_403" ? (
          <p role="status" className="rounded-xl border border-default bg-card p-4 text-sm">{t("forbidden")}</p>
        ) : (
          <ErrorState onRetry={result.reload} retryLabel={t("retry")} />
        )
      )}
      {result.status === "success" && (rows.length === 0 ? (
        <p className="rounded-xl border border-default bg-card p-5 text-sm text-muted">{t("empty")}</p>
      ) : (
        <div className="overflow-hidden rounded-xl border border-default bg-card">
          {rows.map(({ transition, requestedAt, pendingDecision }) => {
            const formattedRequestedAt = formattedTimestamp(requestedAt, format);
            return (
            <Link
              key={transition.id}
              href={`/admin/continuity/${encodeURIComponent(transition.id)}`}
              className="grid gap-2 border-b border-default p-4 last:border-0 hover:bg-surface sm:grid-cols-[1fr_auto]"
            >
              <span>
                <span className="block font-bold text-ink">{t("kind", { kind: translatedLabel(transition.kind, KIND_LABELS, labels) })}</span>
                <span className="mt-1 block text-xs text-muted">{t("statusVersion", {
                  status: translatedLabel(transition.status, STATUS_LABELS, labels),
                  version: transition.version,
                })}</span>
                <span className="mt-1 block text-xs text-muted">{t("learnerId", { id: transition.learnerId })}</span>
              </span>
              <span className="text-sm text-muted sm:text-right">
                {formattedRequestedAt && <time className="block" dateTime={requestedAt}>{formattedRequestedAt}</time>}
                {pendingDecision && <span className="block font-bold">{t("pendingDecision", {
                  party: translatedLabel(pendingDecision.party, PARTY_LABELS, labels),
                })}</span>}
              </span>
            </Link>
            );
          })}
        </div>
      ))}
    </main>
  );
}

export function ContinuityDecisionDetail() {
  const { transitionId } = useParams<{ transitionId: string }>();
  const t = useTranslations("continuityAdmin");
  const continuity = useTranslations("continuity");
  const labels = useTranslations("productSuccessLabels");
  const format = useFormatter();
  const result = useResult(() => getContinuityTransition(transitionId), [transitionId]);
  const [busy, setBusy] = React.useState(false);
  const [rejectConfirm, setRejectConfirm] = React.useState(false);
  const [stale, setStale] = React.useState(false);
  const [receipt, setReceipt] = React.useState<ContinuityDecision | null>(null);
  const [errorCode, setErrorCode] = React.useState<string | null>(null);
  // The decide response carries the fresh envelope — apply it immediately so
  // the header/status reflect the recorded decision without waiting for a
  // reload (and a manual reload clears it back to server state).
  const [override, setOverride] = React.useState<ContinuityTransitionRead | null>(null);
  const [verificationMethod, setVerificationMethod] = React.useState<RecoveryVerificationMethod | "">("");
  const [verificationRef, setVerificationRef] = React.useState("");
  const inFlight = React.useRef(false);

  if (result.status === "loading") return <main className="mx-auto max-w-4xl p-5"><Loading label={t("loading")} /></main>;
  if (result.status !== "success" || !result.data) {
    return (
      <main className="mx-auto max-w-4xl space-y-4 p-5">
        {result.status === "error" && result.error?.code === "SVC_403"
          ? <p role="status">{t("forbidden")}</p>
          : <ErrorState onRetry={result.reload} retryLabel={t("retry")} />}
      </main>
    );
  }

  const { transition, decisions } = override ?? result.data;
  const preview = transition.preview ?? {};
  const requiresVerification = transition.kind === "account_manager_recovery";
  const verificationReady =
    !requiresVerification || (verificationMethod !== "" && verificationRef.trim().length > 0);
  const needsDecision =
    ["previewed", "awaiting_decisions"].includes(transition.status) &&
    transition.requiredDecisions?.some((item) => item.party === "destination_admin") === true &&
    !(decisions ?? []).some((item) => item.party === "destination_admin" && item.previewVersion === transition.previewVersion);

  const submit = async (decision: "approve" | "reject") => {
    if (requiresVerification && (!verificationMethod || !verificationRef.trim())) {
      setErrorCode("VERIFICATION_REQUIRED");
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setErrorCode(null);
    const response = await decideContinuityTransition(transition.id, {
      party: "destination_admin",
      decision,
      expectedVersion: transition.version,
      previewVersion: transition.previewVersion,
      ...(requiresVerification
        ? {
            verification: {
              method: verificationMethod as RecoveryVerificationMethod,
              ref: verificationRef.trim(),
            },
          }
        : {}),
    });
    if (response.status === "success" && response.data) {
      setOverride(response.data);
      const latest = response.data.decisions.find((item) =>
        item.party === "destination_admin" && item.previewVersion === transition.previewVersion,
      );
      if (latest) setReceipt(latest);
      setRejectConfirm(false);
    } else {
      const code = continuityDecisionErrorCode(response);
      const knownCodes = [
        "TRANSITION_IN_FLIGHT", "STALE_PREVIEW", "STALE_VERSION", "ILLEGAL_TRANSITION",
        "PARTY_NOT_REQUIRED", "DECISION_ALREADY_RECORDED", "VERIFICATION_REQUIRED",
        "SCOPE_NOT_ALLOWED", "CROSS_TENANT_DENIED", "NOT_COMPENSABLE", "AUTHORITY_REVOKED",
        "IDEMPOTENCY_KEY_REUSED", "VALIDATION_FAILED", "NOT_FOUND", "FORBIDDEN",
        "VERSION_CONFLICT", "SVC_403", "SVC_409",
      ];
      setErrorCode(knownCodes.includes(code) ? code : "unknown");
      if (["STALE_VERSION", "STALE_PREVIEW", "VERSION_CONFLICT", "SVC_409"].includes(code)) setStale(true);
    }
    setBusy(false);
    inFlight.current = false;
  };

  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-8">
      <Link href="/admin/continuity" className="text-sm font-bold text-primary underline">{t("back")}</Link>
      <header>
        <h1 className="font-heading text-2xl font-bold text-ink">{t("detailTitle", { kind: translatedLabel(transition.kind, KIND_LABELS, labels) })}</h1>
        <p className="mt-1 text-sm text-muted">{t("statusVersion", {
          status: translatedLabel(transition.status, STATUS_LABELS, labels),
          version: transition.version,
        })}</p>
      </header>
      {stale && (
        <div role="alert" className="rounded-xl border border-amber-400 bg-amber-50 p-4 text-sm">
          <span>{t("stale")}</span>
          <button type="button" className="ml-3 font-bold underline" onClick={() => { setStale(false); setErrorCode(null); setOverride(null); result.reload(); }}>
            {t("reloadLatest")}
          </button>
        </div>
      )}
      {errorCode && <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm">{t(`errors.${errorCode}` as never)}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        <PreviewSection title={t("shared")} values={[...(preview.willLink ?? []), ...(preview.willTransfer ?? [])]} continuity={continuity} labels={labels} />
        <PreviewSection title={t("private")} values={preview.staysPrivate ?? []} continuity={continuity} labels={labels} />
        <PreviewSection title={t("review")} values={preview.requiresReview ?? []} continuity={continuity} labels={labels} />
        <PreviewSection title={t("unavailable")} values={preview.unavailable ?? []} continuity={continuity} labels={labels} />
      </div>
      {requiresVerification && (
        <section className="space-y-3 rounded-xl border border-default bg-card p-4">
          <h2 className="font-bold text-ink">{t("verification.title")}</h2>
          <p className="text-sm text-muted">{t("verification.required")}</p>
          <label className="block space-y-1 text-sm font-bold">
            <span>{t("verification.methodLabel")}</span>
            <select
              value={verificationMethod}
              onChange={(event) => {
                setVerificationMethod(event.target.value as RecoveryVerificationMethod | "");
                setErrorCode(null);
              }}
              className="min-h-11 w-full rounded-lg border border-default bg-card px-3 font-normal"
            >
              <option value="">{t("verification.methodPlaceholder")}</option>
              <option value="guardian_verification">{t("verification.guardian")}</option>
              <option value="admin_review">{t("verification.adminReview")}</option>
            </select>
          </label>
          <label className="block space-y-1 text-sm font-bold">
            <span>{t("verification.referenceLabel")}</span>
            <input
              aria-label={t("verification.referenceLabel")}
              value={verificationRef}
              maxLength={256}
              onChange={(event) => {
                setVerificationRef(event.target.value);
                setErrorCode(null);
              }}
              className="min-h-11 w-full rounded-lg border border-default bg-card px-3 font-normal"
            />
          </label>
        </section>
      )}
      {receipt && <DecisionReceipt receipt={receipt} title={t("receiptTitle")} />}
      {!receipt && needsDecision && !stale && (
        <div className="flex flex-wrap gap-3">
          <button type="button" disabled={busy || !verificationReady} onClick={() => void submit("approve")} className="min-h-11 rounded-xl bg-primary px-5 font-bold text-white disabled:opacity-50">{busy ? t("saving") : t("approve")}</button>
          {rejectConfirm ? (
            <div className="flex items-center gap-2" role="group" aria-label={t("rejectConfirmTitle")}>
              <span className="text-sm">{t("rejectConfirmTitle")}</span>
              <button type="button" disabled={busy || !verificationReady} onClick={() => void submit("reject")} className="min-h-11 rounded-xl border border-red-400 px-4 font-bold disabled:opacity-50">{t("confirmReject")}</button>
              <button type="button" onClick={() => setRejectConfirm(false)} className="min-h-11 px-4 underline">{t("cancel")}</button>
            </div>
          ) : (
            <button type="button" disabled={busy} onClick={() => setRejectConfirm(true)} className="min-h-11 rounded-xl border border-default px-5 font-bold disabled:opacity-50">{t("reject")}</button>
          )}
        </div>
      )}
    </main>
  );
}

function PreviewSection({
  title,
  values,
  continuity,
  labels,
}: {
  title: string;
  values: string[];
  continuity: ReturnType<typeof useTranslations>;
  labels: ReturnType<typeof useTranslations>;
}) {
  return (
    <section className="rounded-xl border border-default bg-card p-4">
      <h2 className="font-bold text-ink">{title}</h2>
      {values.length > 0 ? (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{values.map((value, index) => <li key={`${value}-${index}`}>{translatedPreviewItem(value, continuity, labels)}</li>)}</ul>
      ) : <p className="mt-2 text-sm text-muted">-</p>}
    </section>
  );
}
