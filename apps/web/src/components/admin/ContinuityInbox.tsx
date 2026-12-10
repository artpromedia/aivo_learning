"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useResult } from "@/lib/api/useResult";
import {
  continuityDecisionErrorCode,
  decideContinuityTransition,
  getContinuityInbox,
  getContinuityTransition,
  type ContinuityDecision,
} from "@/lib/api/continuity-admin";
import type { ContinuityTransitionRead } from "@/lib/api/continuity-admin";
import { completePreview } from "@/lib/api/continuity-response";
import { AdminButton } from "@/components/admin/ui/AdminButton";
import { Eye, FileCheck2, LockKeyhole, ListChecks, CircleOff } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminDataGrid, type AdminGridColumn, type AdminGridState } from "@/components/admin/ui/AdminDataGrid";
import { AdminPermissionDeniedPanel, AdminUnavailablePanel } from "@/components/admin/ui/AdminStatePanels";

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
  conversations: "scopes.conversations",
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
    <section aria-label={title} className="rounded-panel border border-ws-border bg-ws-panel p-4">
      <h2 className="flex items-center gap-2 font-heading font-bold text-ink"><FileCheck2 aria-hidden className="size-5 text-primary" />{title}</h2>
      <dl className="mt-2 grid gap-2 text-sm text-ink-2 sm:grid-cols-2">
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
  const continuity = useTranslations("continuity");
  const t = useTranslations("continuityAdmin");
  const ts = useTranslations("admin.schoolConsole");
  const labels = useTranslations("productSuccessLabels");
  const format = useFormatter();
  const [filter, setFilter] = React.useState<Filter>("pending");
  const result = useResult(
    () => getContinuityInbox(filter === "pending" ? undefined : filter),
    [filter],
  );
  const rows = result.status === "success" && Array.isArray(result.data) ? result.data : [];

  type InboxRow = (typeof rows)[number] & { id: string };
  const gridRows: InboxRow[] = rows.map((row) => ({ ...row, id: row.transition.id }));
  const forbidden = result.status === "error" && ["SVC_401", "SVC_403"].includes(result.error?.code ?? "");
  const gridState: AdminGridState<InboxRow> =
    result.status === "loading"
      ? { status: "loading" }
      : result.status !== "success" || !Array.isArray(result.data)
        ? { status: "error", reference: result.error?.ref }
        : { status: "ready", rows: gridRows };
  const columns: AdminGridColumn<InboxRow>[] = [
    {
      key: "kind",
      label: ts("continuity.colKind"),
      cardRole: "title",
      cell: ({ transition }) => t("kind", { kind: translatedLabel(transition.kind, KIND_LABELS, labels) }),
    },
    {
      key: "status",
      label: ts("continuity.colStatus"),
      cardRole: "badge",
      cell: ({ transition }) =>
        t("statusVersion", { status: translatedLabel(transition.status, STATUS_LABELS, labels), version: transition.version }),
    },
    { key: "learner", label: ts("continuity.colLearner"), cell: ({ transition }) => <span className="font-mono text-xs">{transition.learnerId}</span> },
    {
      key: "requested",
      label: ts("continuity.colRequested"),
      cell: ({ requestedAt }) => {
        const formatted = formattedTimestamp(requestedAt, format);
        return formatted ? <time dateTime={requestedAt}>{formatted}</time> : ts("notRecorded");
      },
    },
    {
      key: "pending",
      label: ts("continuity.colPending"),
      cell: ({ pendingDecision }) =>
        pendingDecision ? t("pendingDecision", { party: translatedLabel(pendingDecision.party, PARTY_LABELS, labels) }) : ts("continuity.noPending"),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <AdminPageHeader title={t("inboxTitle")} lede={ts("continuity.lede")} className="mb-0" />
      <div className="flex w-fit max-w-full flex-wrap gap-2 rounded-panel border border-ws-border bg-ws-panel p-2" role="group" aria-label={t("filterLabel")}>
        {(["pending", "authorized", "committed", "cancelled"] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
            className="min-h-11 rounded-sm border border-default bg-card px-4 py-2 text-sm font-bold text-ink-2 hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action aria-pressed:border-primary aria-pressed:bg-ws-panel aria-pressed:text-ink"
          >
            {t(`filters.${value}`)}
          </button>
        ))}
      </div>
      {forbidden ? (
        <AdminPermissionDeniedPanel body={t("forbidden")} />
      ) : (
        <AdminDataGrid
          heading={t(`filters.${filter}`)}
          columns={columns}
          state={gridState}
          sourceId="continuity-inbox"
          onRetry={result.reload}
          rowName={({ transition }) => t("kind", { kind: translatedLabel(transition.kind, KIND_LABELS, labels) })}
          rowHref={({ transition }) => `/admin/continuity/${encodeURIComponent(transition.id)}`}
          emptyTitle={filter === "pending" ? t("empty") : continuity("states.empty")}
        />
      )}
    </div>
  );
}

export function ContinuityDecisionDetail({ actorId }: { actorId?: string }) {
  const { transitionId } = useParams<{ transitionId: string }>();
  return <ScopedDecisionDetail key={transitionId} transitionId={transitionId} actorId={actorId} />;
}

function ScopedDecisionDetail({ transitionId, actorId }: { transitionId: string; actorId?: string }) {
  const t = useTranslations("continuityAdmin");
  const ts = useTranslations("admin.schoolConsole");
  const continuity = useTranslations("continuity");
  const labels = useTranslations("productSuccessLabels");
  const format = useFormatter();
  const result = useResult(() => getContinuityTransition(transitionId), [transitionId]);
  const [busy, setBusy] = React.useState(false);
  const [rejectConfirm, setRejectConfirm] = React.useState(false);
  const [stale, setStale] = React.useState<"changed" | "unconfirmed" | null>(null);
  const reloadFrom = React.useRef<ContinuityTransitionRead | null>(null);
  const [denied, setDenied] = React.useState(false);
  const [errorCode, setErrorCode] = React.useState<string | null>(null);
  // The decide response carries the fresh envelope — apply it immediately so
  // the header/status reflect the recorded decision without waiting for a
  // reload (and a manual reload clears it back to server state).
  const [override, setOverride] = React.useState<ContinuityTransitionRead | null>(null);
  const [verificationMethod, setVerificationMethod] = React.useState<RecoveryVerificationMethod | "">("");
  const [verificationRef, setVerificationRef] = React.useState("");
  const inFlight = React.useRef(false);
  React.useEffect(() => {
    if (reloadFrom.current && result.status === "success" && result.data &&
        result.data !== reloadFrom.current && !result.isFetching) {
      reloadFrom.current = null;
      setStale(null);
      setErrorCode(null);
    }
  }, [result.data, result.status, result.isFetching]);

  const crumbs = [{ label: t("inboxTitle"), href: "/admin/continuity" }, { label: ts("continuity.detailCrumb") }];
  if (result.status === "loading")
    return (
      <div className="flex flex-col gap-4">
        <AdminPageHeader crumbs={crumbs} crumbsLabel={ts("breadcrumb")} title={ts("continuity.detailCrumb")} className="mb-0" />
        <p role="status" className="text-sm text-ink-2">{t("loading")}</p>
      </div>
    );
  if (denied || result.status !== "success" || !result.data || result.data.transition?.id !== transitionId) {
    return (
      <div className="flex flex-col gap-4">
        <AdminPageHeader crumbs={crumbs} crumbsLabel={ts("breadcrumb")} title={ts("continuity.detailCrumb")} className="mb-0" />
        {denied || (result.status === "error" && ["SVC_401", "SVC_403"].includes(result.error?.code ?? ""))
          ? <AdminPermissionDeniedPanel body={t("forbidden")} backHref="/admin/continuity" backLabel={t("back")} />
          : <AdminUnavailablePanel reference={result.status === "error" ? result.error?.ref : undefined} onRetry={result.reload} />}
      </div>
    );
  }

  const { transition, decisions } = override ?? result.data;
  const preview = transition.preview;
  const readyPreview = completePreview(preview);
  const receipt = decisions.find(item => item.party === "destination_admin" &&
    item.transitionId === transition.id && item.previewVersion === transition.previewVersion);

  const requiresVerification = transition.kind === "account_manager_recovery";
  const verificationReady =
    !requiresVerification || (verificationMethod !== "" && verificationRef.trim().length > 0);
  const needsDecision =
    ["previewed", "awaiting_decisions"].includes(transition.status) &&
    readyPreview && transition.previewVersion > 0 &&
    transition.requiredDecisions.some(({ party, alternatives, satisfiedBy }) => {
      const candidates = [party, ...(alternatives ?? [])];
      return candidates.includes("destination_admin") && !satisfiedBy &&
        !decisions.some(d => d.previewVersion === transition.previewVersion && d.decision === "approve" && candidates.includes(d.party));
    }) &&
    !(decisions ?? []).some((item) => item.party === "destination_admin" && item.previewVersion === transition.previewVersion);

  const submit = async (decision: "approve" | "reject") => {
    if (requiresVerification && (!verificationMethod || !verificationRef.trim())) {
      setErrorCode("VERIFICATION_REQUIRED");
      return;
    }
    if (inFlight.current || stale || result.isFetching || !needsDecision) return;
    inFlight.current = true;
    setBusy(true);
    setErrorCode(null);
    try {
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
        const saved = response.data.decisions?.find(item => item.transitionId === transition.id &&
          item.party === "destination_admin" && item.decision === decision && item.previewVersion === transition.previewVersion &&
          (!actorId || item.actorId === actorId));
        if (response.data.transition.id !== transition.id || response.data.transition.learnerId !== transition.learnerId || !saved) {
          setErrorCode("unknown");
          setStale("unconfirmed");
          return;
        }
        setOverride(response.data);
        setVerificationRef("");
        setVerificationMethod("");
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
        if (["FORBIDDEN", "SVC_403", "SVC_401", "CROSS_TENANT_DENIED", "SCOPE_NOT_ALLOWED", "AUTHORITY_REVOKED"].includes(code)) {
          setDenied(true);
          return;
        }
        setErrorCode(knownCodes.includes(code) ? code : "unknown");
        if (["STALE_VERSION", "STALE_PREVIEW", "VERSION_CONFLICT", "SVC_409", "DECISION_ALREADY_RECORDED", "ILLEGAL_TRANSITION", "PARTY_NOT_REQUIRED"].includes(code)) {
          setStale("changed");
        } else if (!["VERIFICATION_REQUIRED", "VALIDATION_FAILED"].includes(code)) {
          // An unconfirmed write may have reached the service. Check before offering another decision.
          setStale("unconfirmed");
        }
      }
    } catch {
      setErrorCode("unknown");
      setStale("unconfirmed");
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <AdminPageHeader
        crumbs={crumbs}
        crumbsLabel={ts("breadcrumb")}
        title={t("detailTitle", { kind: translatedLabel(transition.kind, KIND_LABELS, labels) })}
        lede={t("statusVersion", {
          status: translatedLabel(transition.status, STATUS_LABELS, labels),
          version: transition.version,
        })}
        className="mb-0"
      />
      {stale && (
        <div role="alert" className="rounded-panel border border-warning bg-ws-panel p-4 text-sm">
          <span>{stale === "changed" ? t("stale") : continuity("states.readUnavailable")}</span>
          <AdminButton className="ms-3" disabled={result.isFetching} onClick={() => {
            reloadFrom.current = result.data ?? null;
            setOverride(null); setErrorCode(null); setRejectConfirm(false);
            setVerificationMethod(""); setVerificationRef(""); result.reload();
          }}>{t("reloadLatest")}</AdminButton>
        </div>
      )}
      {!stale && errorCode && <p role="alert" className="rounded-panel border border-error bg-ws-panel p-4 text-sm">{t(`errors.${errorCode}` as never)}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-panel border border-ws-border bg-ws-panel px-4 py-3 text-sm text-ink">
        <span className="min-w-0 break-all">{t("learnerId", { id: transition.learnerId })}</span>
        <span className="rounded-full bg-surface-hover px-3 py-1 font-semibold">{labels("previewVersion")} {transition.previewVersion}</span>
      </div>
      {readyPreview ? <div className="grid gap-3 sm:grid-cols-2">
        <PreviewSection icon={Eye} title={t("shared")} values={[...(preview.willLink ?? []), ...(preview.willTransfer ?? [])]} continuity={continuity} labels={labels} />
        <PreviewSection icon={LockKeyhole} title={t("private")} values={preview.staysPrivate ?? []} continuity={continuity} labels={labels} />
        <PreviewSection icon={ListChecks} title={t("review")} values={preview.requiresReview ?? []} continuity={continuity} labels={labels} />
        <PreviewSection icon={CircleOff} title={t("unavailable")} values={preview.unavailable ?? []} continuity={continuity} labels={labels} />
        {preview.irreversibleExternal.length > 0 && <p className="rounded-panel border border-default bg-card p-4 text-sm text-ink sm:col-span-2">
          {continuity("detail.irreversibleWarning", { count: preview.irreversibleExternal.length })}
        </p>}
      </div> : <AdminUnavailablePanel reason={continuity("states.partialBody")} onRetry={result.reload} />}
      {requiresVerification && needsDecision && !stale && (
        <section className="space-y-3 rounded-xl border border-default bg-card p-4">
          <h2 className="font-bold text-ink">{t("verification.title")}</h2>
          <p className="text-sm text-ink-2">{t("verification.required")}</p>
          <label className="block space-y-1 text-sm font-bold">
            <span>{t("verification.methodLabel")}</span>
            <select
              disabled={busy || result.isFetching}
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
              disabled={busy || result.isFetching}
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
        <div aria-busy={busy} className="flex flex-wrap gap-3 rounded-panel border border-ws-border bg-ws-panel p-4">
          <AdminButton variant="primary" disabled={busy || result.isFetching || !verificationReady} onClick={() => void submit("approve")}>{busy ? t("saving") : t("approve")}</AdminButton>
          {rejectConfirm ? (
            <div className="flex items-center gap-2" role="group" aria-label={t("rejectConfirmTitle")}>
              <span className="text-sm">{t("rejectConfirmTitle")}</span>
              <AdminButton variant="danger" disabled={busy || result.isFetching || !verificationReady} onClick={() => void submit("reject")}>{t("confirmReject")}</AdminButton>
              <AdminButton variant="ghost" disabled={busy} onClick={() => setRejectConfirm(false)}>{t("cancel")}</AdminButton>
            </div>
          ) : (
            <AdminButton disabled={busy || result.isFetching} onClick={() => setRejectConfirm(true)}>{t("reject")}</AdminButton>
          )}
        </div>
      )}
    </div>
  );
}

function PreviewSection({
  icon: Icon, title,
  values,
  continuity,
  labels,
}: {
  icon: typeof Eye; title: string;
  values: string[];
  continuity: ReturnType<typeof useTranslations>;
  labels: ReturnType<typeof useTranslations>;
}) {
  return (
    <section className="min-w-0 rounded-panel border border-ws-border bg-ws-panel p-4">
      <h2 className="flex items-center gap-2 font-heading font-bold text-ink"><Icon className="size-4 shrink-0 text-primary" aria-hidden />{title}</h2>
      {values.length > 0 ? (
        <ul className="mt-2 list-disc space-y-1 ps-5 text-sm">{values.map((value, index) => <li key={`${value}-${index}`}>{translatedPreviewItem(value, continuity, labels)}</li>)}</ul>
      ) : <p className="mt-2 text-sm text-ink-2">{continuity("detail.none")}</p>}
    </section>
  );
}
