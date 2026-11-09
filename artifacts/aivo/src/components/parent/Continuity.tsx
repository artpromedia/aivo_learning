"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import {
  type ContinuityEnvelope,
  type ContinuityErrorCode,
  type ContinuityReceipt,
  type LearnerContinuityTransitionKind,
  type LearnerRecordLink,
} from "@/lib/contracts/continuity";
import type { Result } from "@/lib/contracts/types";

const TERMINAL_STATUSES = new Set(["committed", "failed", "cancelled", "compensated"]);
const IN_FLIGHT_STATUSES = new Set(["drafted", "previewed", "awaiting_decisions", "authorized", "committing", "failed"]);
const BLOCKED_DESTINATION_KINDS = new Set<LearnerContinuityTransitionKind>([
  "family_to_school_link",
  "school_change",
]);
const GUARDIAN_KINDS = new Set<LearnerContinuityTransitionKind>([
  "family_to_school_link",
  "school_programme_exit",
  "school_change",
  "payer_change",
]);

function kindTitle(t: ReturnType<typeof useTranslations>, kind: LearnerContinuityTransitionKind) {
  switch (kind) {
    case "family_to_school_link": return t("kinds.family_to_school_link.title");
    case "school_programme_exit": return t("kinds.school_programme_exit.title");
    case "school_change": return t("kinds.school_change.title");
    case "payer_change": return t("kinds.payer_change.title");
    default: return t("other");
  }
}

function kindDescription(t: ReturnType<typeof useTranslations>, kind: LearnerContinuityTransitionKind) {
  switch (kind) {
    case "family_to_school_link": return t("kinds.family_to_school_link.description");
    case "school_programme_exit": return t("kinds.school_programme_exit.description");
    case "school_change": return t("kinds.school_change.description");
    case "payer_change": return t("kinds.payer_change.description");
    default: return t("other");
  }
}

function learningEffect(t: ReturnType<typeof useTranslations>, kind: LearnerContinuityTransitionKind) {
  switch (kind) {
    case "family_to_school_link": return t("effects.family_to_school_link.learning");
    case "school_programme_exit": return t("effects.school_programme_exit.learning");
    case "school_change": return t("effects.school_change.learning");
    default: return t("other");
  }
}

function sharingEffect(t: ReturnType<typeof useTranslations>, kind: LearnerContinuityTransitionKind) {
  switch (kind) {
    case "family_to_school_link": return t("effects.family_to_school_link.sharing");
    case "school_programme_exit": return t("effects.school_programme_exit.sharing");
    case "school_change": return t("effects.school_change.sharing");
    default: return t("other");
  }
}

export function continuityErrorCode(error: unknown): string | null {
  if (!error || typeof error !== "object") return null;
  const value = error as { code?: unknown; details?: unknown };
  const details = value.details && typeof value.details === "object"
    ? (value.details as { error?: unknown; code?: unknown })
    : undefined;
  const nested = details?.error && typeof details.error === "object"
    ? (details.error as { code?: unknown }).code
    : undefined;
  for (const code of [nested, details?.code, value.code]) {
    if (typeof code === "string") return code;
  }
  return null;
}

export function continuityErrorKey(code: string | null): string {
  const keys: Record<string, string> = {
    TRANSITION_IN_FLIGHT: "errors.inFlight",
    STALE_PREVIEW: "errors.stalePreview",
    STALE_VERSION: "errors.staleVersion",
    VERIFICATION_REQUIRED: "errors.verificationRequired",
    SCOPE_NOT_ALLOWED: "errors.scopeNotAllowed",
    CROSS_TENANT_DENIED: "errors.crossTenantDenied",
    PARTY_NOT_REQUIRED: "errors.partyNotRequired",
    DECISION_ALREADY_RECORDED: "errors.decisionAlreadyRecorded",
    NOT_COMPENSABLE: "errors.notCompensable",
  };
  return keys[code ?? ""] ?? "errors.generic";
}

export async function pollContinuityUntilTerminal(
  transitionId: string,
  initial: ContinuityEnvelope,
  read: typeof api.getContinuityTransition = api.getContinuityTransition,
  pause: () => Promise<void> = () => new Promise((resolve) => setTimeout(resolve, 800)),
): Promise<Result<ContinuityEnvelope>> {
  let current = initial;
  while (!TERMINAL_STATUSES.has(current.transition.status)) {
    await pause();
    const next = await read(transitionId);
    if (next.status !== "success" || !next.data) {
      return { status: "error", error: next.error ?? { code: "CONTINUITY_UNAVAILABLE", message: "Transition status is unavailable." } };
    }
    current = next.data;
  }
  return { status: "success", data: current };
}

function statusForError(code: string | null): "forbidden" | "empty" | "unavailable" {
  if (code === "SVC_403" || code === "FORBIDDEN") return "forbidden";
  if (code === "SVC_404" || code === "NOT_FOUND") return "empty";
  return "unavailable";
}

function StatusCard({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-default bg-card p-5" role="status">
      <h2 className="font-heading text-base font-bold text-ink">{title}</h2>
      {body ? <p className="mt-1.5 text-sm leading-relaxed text-muted">{body}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </section>
  );
}

function ActionButton({
  children,
  onClick,
  disabled,
  tone = "primary",
  type = "button",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  tone?: "primary" | "secondary" | "danger";
  type?: "button" | "submit";
}) {
  const colors = tone === "danger"
    ? "border-red-200 bg-red-50 text-red-800 hover:bg-red-100"
    : tone === "secondary"
      ? "border-default bg-card text-ink-2 hover:bg-surface"
      : "border-action bg-action text-white hover:bg-action-hover";
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex min-h-11 items-center justify-center rounded-xl border px-4 py-2 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-55 ${colors}`}
    >
      {children}
    </button>
  );
}

function formatError(t: ReturnType<typeof useTranslations>, code: string | null) {
  return t(continuityErrorKey(code));
}

export function ParentContinuityOverviewView({ learnerId }: { learnerId: string }) {
  const t = useTranslations("continuity");
  const [links, setLinks] = React.useState<LearnerRecordLink[] | null>(null);
  const [linksError, setLinksError] = React.useState<string | null>(null);
  const [transitions, setTransitions] = React.useState<ContinuityEnvelope[] | null>(null);
  const [transitionsError, setTransitionsError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);

  const reload = React.useCallback(async () => {
    setLoading(true);
    const [linkResult, transitionResult] = await Promise.all([
      api.listContinuityLinks(learnerId),
      api.listContinuityTransitions(learnerId),
    ]);
    if (linkResult.status === "success" && linkResult.data) {
      setLinks(linkResult.data);
      setLinksError(null);
    } else {
      setLinksError(linkResult.error?.code ?? "CONTINUITY_UNAVAILABLE");
    }
    if (transitionResult.status === "success" && transitionResult.data) {
      setTransitions(transitionResult.data.transitions);
      setTransitionsError(null);
    } else {
      setTransitionsError(transitionResult.error?.code ?? "CONTINUITY_UNAVAILABLE");
    }
    setLoading(false);
  }, [learnerId]);

  React.useEffect(() => { void reload(); }, [reload]);

  if (loading) return <StatusCard title={t("states.loading")} />;
  if (links === null && transitions === null) {
    const code = linksError ?? transitionsError;
    const status = statusForError(code);
    return <StatusCard title={t(`states.${status}`)} body={t("states.readUnavailable")} action={<ActionButton onClick={() => void reload()}>{t("actions.reload")}</ActionButton>} />;
  }

  const activeLinks = (links ?? []).filter((link) => link.status === "active");
  const inFlight = (transitions ?? []).find(({ transition }) => IN_FLIGHT_STATUSES.has(transition.status));
  const partial = linksError !== null || transitionsError !== null;

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-6">
      <header>
        <h1 className="font-heading text-2xl font-bold text-ink">{t("overview.title")}</h1>
        <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-muted">{t("overview.intro")}</p>
      </header>

      {partial ? <StatusCard title={t("states.partial")} body={t("states.partialBody")} /> : null}

      {inFlight ? (
        <section className="rounded-2xl border border-default bg-surface p-5">
          <h2 className="font-heading text-lg font-bold text-ink">{t("overview.inFlight")}</h2>
          <p className="mt-1 text-sm text-muted">{kindTitle(t, inFlight.transition.kind)} - {t(`statuses.${inFlight.transition.status}`)}</p>
          <Link className="mt-3 inline-flex min-h-11 items-center font-bold text-action underline" href={`/parent/learners/${encodeURIComponent(learnerId)}/continuity/${encodeURIComponent(inFlight.transition.id)}`}>
            {t("actions.openTransition")}
          </Link>
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="font-heading text-lg font-bold text-ink">{t("overview.links")}</h2>
        {linksError ? (
          <StatusCard title={t(`states.${statusForError(linksError)}`)} body={t("states.readUnavailable")} action={<ActionButton onClick={() => void reload()}>{t("actions.reload")}</ActionButton>} />
        ) : activeLinks.length === 0 ? (
          <StatusCard title={t("states.empty")} body={t("overview.noLinks")} />
        ) : activeLinks.map((link) => (
          <article key={link.id} className="rounded-2xl border border-default bg-card p-4">
            <h3 className="font-bold text-ink">{t("overview.activeLink")}</h3>
            <p className="mt-1 text-sm text-muted">{t("overview.scope")}: {(link.scope ?? []).map((scope) => t(`scopes.${scope}`, { defaultValue: t("other") })).join(", ") || t("overview.noScopes")}</p>
          </article>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="font-heading text-lg font-bold text-ink">{t("overview.start")}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {(["family_to_school_link", "school_programme_exit", "school_change", "payer_change"] as const).map((kind) => {
            const blocked = BLOCKED_DESTINATION_KINDS.has(kind);
            const canExit = kind !== "school_programme_exit" || activeLinks.length > 0;
            const available = !blocked && canExit;
            return (
              <article key={kind} className="rounded-2xl border border-default bg-card p-4">
                <h3 className="font-bold text-ink">{kindTitle(t, kind)}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{kindDescription(t, kind)}</p>
                {available ? (
                  <Link className="mt-3 inline-flex min-h-11 items-center font-bold text-action underline" href={`/parent/learners/${encodeURIComponent(learnerId)}/continuity/new?kind=${kind}`}>
                    {t("actions.start")}
                  </Link>
                ) : (
                  <p className="mt-3 text-sm font-semibold text-muted">{blocked ? t("overview.schoolLookupUnavailable") : t("overview.noActiveLink")}</p>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-heading text-lg font-bold text-ink">{t("overview.history")}</h2>
        {transitionsError ? (
          <StatusCard title={t(`states.${statusForError(transitionsError)}`)} body={t("states.readUnavailable")} action={<ActionButton onClick={() => void reload()}>{t("actions.reload")}</ActionButton>} />
        ) : transitions?.length ? transitions.map(({ transition }) => (
          <Link key={transition.id} href={`/parent/learners/${encodeURIComponent(learnerId)}/continuity/${encodeURIComponent(transition.id)}`} className="block rounded-2xl border border-default bg-card p-4 hover:bg-surface">
            <span className="font-bold text-ink">{kindTitle(t, transition.kind)}</span>
            <span className="ml-2 text-sm text-muted">{t(`statuses.${transition.status}`)}</span>
          </Link>
        )) : (
          <StatusCard title={t("states.empty")} body={t("overview.noHistory")} />
        )}
      </section>

      {!partial && activeLinks.length + (transitions?.length ?? 0) > 0 ? <p className="text-xs text-muted">{t("states.success")}</p> : null}
    </main>
  );
}

export function ParentContinuityDraftView({ learnerId, kind }: { learnerId: string; kind: string | null }) {
  const t = useTranslations("continuity");
  const router = useRouter();
  const [activeLinks, setActiveLinks] = React.useState<LearnerRecordLink[] | null>(null);
  const [selectedTenantId, setSelectedTenantId] = React.useState("");
  const [linksError, setLinksError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [errorCode, setErrorCode] = React.useState<string | null>(null);
  const [inFlightId, setInFlightId] = React.useState<string | null>(null);
  const [loaded, setLoaded] = React.useState(false);
  const idempotencyKey = React.useRef(
    `continuity-${learnerId}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  ).current;
  const supportedKind = kind === "school_programme_exit" || kind === "payer_change";
  const blockedKind = kind === "family_to_school_link" || kind === "school_change";

  React.useEffect(() => {
    if (kind !== "school_programme_exit") {
      setLoaded(true);
      return;
    }
    let current = true;
    void api.listContinuityLinks(learnerId).then((result) => {
      if (!current) return;
      if (result.status === "success" && result.data) {
        const active = result.data.filter((link) => link.status === "active");
        setActiveLinks(active);
        setSelectedTenantId(active.length === 1 ? active[0].linkedTenantId : "");
      } else {
        setLinksError(result.error?.code ?? "CONTINUITY_UNAVAILABLE");
      }
      setLoaded(true);
    });
    return () => { current = false; };
  }, [kind, learnerId]);

  const create = async () => {
    if (!supportedKind || busy) return;
    setBusy(true);
    setErrorCode(null);
    setInFlightId(null);
    const input = kind === "school_programme_exit"
      ? {
          idempotencyKey,
          kind: "school_programme_exit" as const,
          learnerId,
          ...(selectedTenantId ? { destinationTenantId: selectedTenantId } : {}),
          request: {},
        }
      : {
          idempotencyKey,
          kind: "payer_change" as const,
          learnerId,
          request: { toProviderOwnership: "aivo:household" },
        };
    const result = await api.createContinuityTransition(input);
    if (result.status === "success" && result.data) {
      router.push(`/parent/learners/${encodeURIComponent(learnerId)}/continuity/${encodeURIComponent(result.data.transition.id)}`);
      setBusy(false);
      return;
    }
    const code = continuityErrorCode(result.error);
      setErrorCode(code ?? result.error?.code ?? "CONTINUITY_UNAVAILABLE");
    if (code === "TRANSITION_IN_FLIGHT") {
      const list = await api.listContinuityTransitions(learnerId);
      if (list.status === "success" && list.data) {
        const row = list.data.transitions.find(({ transition }) => IN_FLIGHT_STATUSES.has(transition.status));
        if (row) setInFlightId(row.transition.id);
      }
    }
    setBusy(false);
  };

  if (blockedKind) {
    return <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
      <h1 className="font-heading text-2xl font-bold text-ink">{t("draft.title")}</h1>
      <StatusCard title={t("states.unavailable")} body={t("overview.schoolLookupUnavailable")} action={<Link className="font-bold text-action underline" href={`/parent/learners/${encodeURIComponent(learnerId)}/continuity`}>{t("actions.backToOverview")}</Link>} />
    </main>;
  }

  if (!supportedKind) {
    return <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
      <StatusCard title={t("states.unavailable")} body={t("draft.unknownKind")} />
    </main>;
  }

  if (!loaded) return <main className="mx-auto max-w-3xl px-4 py-6"><StatusCard title={t("states.loading")} /></main>;
  if (linksError) return <main className="mx-auto max-w-3xl px-4 py-6"><StatusCard title={t(`states.${statusForError(linksError)}`)} body={t("states.readUnavailable")} /></main>;
  if (kind === "school_programme_exit" && (!activeLinks || activeLinks.length === 0)) {
    return <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
      <StatusCard title={t("states.empty")} body={t("overview.noActiveLink")} action={<Link className="font-bold text-action underline" href={`/parent/learners/${encodeURIComponent(learnerId)}/continuity`}>{t("actions.backToOverview")}</Link>} />
    </main>;
  }

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-6">
      <header>
        <h1 className="font-heading text-2xl font-bold text-ink">{kindTitle(t, kind)}</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">{kindDescription(t, kind)}</p>
      </header>
      {kind === "school_programme_exit" ? (
        <label className="block text-sm font-bold text-ink">
          {t("draft.activeLink")}
          <select value={selectedTenantId} onChange={(event) => setSelectedTenantId(event.target.value)} className="mt-2 min-h-11 w-full rounded-xl border border-default bg-card px-3 font-normal">
            {activeLinks?.length !== 1 ? <option value="">{t("draft.chooseLink")}</option> : null}
            {activeLinks?.map((link, index) => <option value={link.linkedTenantId} key={link.id}>{t("draft.activeLinkChoice", { number: index + 1 })}</option>)}
          </select>
        </label>
      ) : (
        <section className="rounded-2xl border border-default bg-card p-4">
          <h2 className="font-bold text-ink">{t("headings.paymentResponsibility")}</h2>
          <p className="mt-1 text-sm text-muted">{t("draft.householdTarget")}</p>
          <p className="mt-2 font-semibold text-ink">{t("draft.householdPayer")}</p>
          <p className="mt-2 text-sm text-muted">{t("draft.sponsorUnavailable")}</p>
        </section>
      )}
      {errorCode ? (
        <StatusCard
          title={formatError(t, errorCode as ContinuityErrorCode)}
          body={errorCode === "STALE_PREVIEW" || errorCode === "STALE_VERSION" ? t("actions.reloadLatest") : undefined}
          action={inFlightId ? <Link className="font-bold text-action underline" href={`/parent/learners/${encodeURIComponent(learnerId)}/continuity/${encodeURIComponent(inFlightId)}`}>{t("actions.openTransition")}</Link> : null}
        />
      ) : null}
      <div className="flex flex-wrap gap-3">
        <ActionButton onClick={() => void create()} disabled={busy || (kind === "school_programme_exit" && !selectedTenantId)}>
          {busy ? t("states.pending") : t("actions.createDraft")}
        </ActionButton>
        <Link className="inline-flex min-h-11 items-center font-bold text-action underline" href={`/parent/learners/${encodeURIComponent(learnerId)}/continuity`}>{t("actions.backToOverview")}</Link>
      </div>
    </main>
  );
}

function previewLabel(t: ReturnType<typeof useTranslations>, value: string): string {
  const known: Record<string, string> = {
    profile_basics: "scopes.profile_basics",
    progress_summary: "scopes.progress_summary",
    mastery_estimates: "scopes.mastery_estimates",
    accommodations_active: "scopes.accommodations_active",
    assessment_history: "scopes.assessment_history",
    iep_documents: "scopes.iep_documents",
    conversations: "other",
    affiliation: "previewItems.affiliation",
    payer: "previewItems.payer",
    records: "previewItems.records",
    reassessment: "previewItems.reassessment",
    school_affiliation: "previewItems.affiliation",
  };
  return t(known[value] ?? "other");
}

function ReceiptList({ receipts, t }: { receipts: ContinuityReceipt[]; t: ReturnType<typeof useTranslations> }) {
  if (!receipts.length) return null;
  return (
    <section className="space-y-3" aria-label={t("detail.receipts")}>
      <h2 className="font-heading text-lg font-bold text-ink">{t("detail.receipts")}</h2>
      {receipts.map((receipt) => {
        const detailStatus = typeof receipt.detail?.status === "string" ? receipt.detail.status : null;
        const unavailableAffiliation = detailStatus === "unavailable" && receipt.effectKind === "affiliation_updated";
        return (
          <article key={receipt.id} className="rounded-2xl border border-default bg-card p-4">
            <p className="font-semibold text-ink">{receipt.effectKind}</p>
            <p className="mt-1 text-sm text-muted">{t("detail.outcome")}: <code>{receipt.outcome}</code></p>
            {detailStatus ? <p className="mt-1 text-sm text-muted">{t("detail.externalStatus")}: <code>{detailStatus}</code></p> : null}
            {receipt.outcome === "not_compensable" ? <p className="mt-1 text-sm font-bold text-amber-800">{t("errors.notCompensable")}</p> : null}
            {unavailableAffiliation ? <p className="mt-2 text-sm text-muted">{t("detail.affiliationUnchanged")}</p> : null}
          </article>
        );
      })}
    </section>
  );
}

export function ParentContinuityDetailView({ learnerId, transitionId }: { learnerId: string; transitionId: string }) {
  const t = useTranslations("continuity");
  const [envelope, setEnvelope] = React.useState<ContinuityEnvelope | null>(null);
  const [readStatus, setReadStatus] = React.useState<"loading" | "success" | "forbidden" | "empty" | "unavailable">("loading");
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [polling, setPolling] = React.useState(false);
  const pollingRef = React.useRef(false);

  const readLatest = React.useCallback(async () => {
    const result = await api.getContinuityTransition(transitionId);
    if (result.status === "success" && result.data) {
      setEnvelope(result.data);
      setReadStatus("success");
      return result.data;
    }
    setReadStatus(statusForError(result.error?.code ?? null));
    setActionError(continuityErrorCode(result.error));
    return null;
  }, [transitionId]);

  React.useEffect(() => { void readLatest(); }, [readLatest]);

  const current = envelope?.transition;
  React.useEffect(() => {
    if (!current || current.status !== "committing" || pollingRef.current) return;
    let active = true;
    pollingRef.current = true;
    setPolling(true);
    void pollContinuityUntilTerminal(transitionId, envelope!).then((result) => {
      if (!active) return;
      if (result.status === "success" && result.data) {
        setEnvelope(result.data);
        setReadStatus("success");
      } else {
        setActionError(continuityErrorCode(result.error));
        setReadStatus("unavailable");
      }
      pollingRef.current = false;
      setPolling(false);
    });
    return () => { active = false; };
  }, [current?.status, envelope, transitionId]);

  const applyEnvelope = (result: Result<ContinuityEnvelope>) => {
    if (result.status === "success" && result.data) {
      setEnvelope(result.data);
      setReadStatus("success");
      setActionError(null);
    } else {
      setActionError(continuityErrorCode(result.error) ?? "CONTINUITY_UNAVAILABLE");
    }
  };

  const perform = async (action: "preview" | "approve" | "reject" | "commit" | "cancel" | "compensate") => {
    if (!current || busy) return;
    setBusy(true);
    setActionError(null);
    let result: Result<ContinuityEnvelope>;
    if (action === "preview") {
      result = await api.previewContinuityTransition(transitionId, current.version);
    } else if (action === "approve" || action === "reject") {
      result = await api.decideContinuityTransition(transitionId, {
        expectedVersion: current.version,
        party: "source_guardian",
        decision: action,
        previewVersion: current.previewVersion,
        verification: { method: "jwt" },
      });
    } else if (action === "commit") {
      result = await api.commitContinuityTransition(transitionId, current.version);
    } else if (action === "cancel") {
      result = await api.cancelContinuityTransition(transitionId, current.version, reason.trim());
    } else {
      result = await api.compensateContinuityTransition(transitionId, current.version, reason.trim());
    }
    applyEnvelope(result);
    setBusy(false);
  };

  if (readStatus === "loading") return <main className="mx-auto max-w-4xl px-4 py-6"><StatusCard title={t("states.loading")} /></main>;
  if (!envelope) return <main className="mx-auto max-w-4xl px-4 py-6"><StatusCard title={t(`states.${readStatus}`)} body={t("states.readUnavailable")} action={<ActionButton onClick={() => void readLatest()}>{t("actions.reload")}</ActionButton>} /></main>;
  const transition = envelope.transition;
  const transitionStatus = transition.status;
  const preview = transition.preview;
  const hasPreview = transition.previewVersion > 0;
  const kind = transition.kind;
  const affectsSchoolContinuity = ["family_to_school_link", "school_programme_exit", "school_change"].includes(kind);
  const affectsLearning = affectsSchoolContinuity;
  const affectsSharing = affectsSchoolContinuity;
  const affectsPayment = kind === "payer_change";
  const cancellable = ["drafted", "previewed", "awaiting_decisions", "authorized", "failed"].includes(transition.status);
  const canDecide = hasPreview && ["previewed", "awaiting_decisions"].includes(transition.status);
  const canCommit = ["authorized", "failed"].includes(transition.status);
  const canCompensate = transition.status === "committed";

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-6">
      <header>
        <h1 className="font-heading text-2xl font-bold text-ink">{t("detail.title")}</h1>
        <p className="mt-1.5 text-sm text-muted">{kindTitle(t, kind)} - {t(`statuses.${transition.status}`)}</p>
        <p className="mt-1 text-xs text-muted">{t("detail.version")}: {transition.version}</p>
      </header>

      {actionError ? (
        <StatusCard
          title={formatError(t, actionError)}
          body={actionError === "STALE_PREVIEW" || actionError === "STALE_VERSION" ? t("detail.staleBody") : undefined}
          action={actionError === "STALE_PREVIEW" || actionError === "STALE_VERSION" ? <ActionButton tone="secondary" onClick={() => { setActionError(null); void readLatest(); }}>{t("actions.reloadLatest")}</ActionButton> : undefined}
        />
      ) : null}

      <section className="grid gap-3 sm:grid-cols-3" aria-label={t("detail.effects")}>
        {affectsLearning ? <article className="rounded-2xl border border-default bg-card p-4"><h2 className="font-bold text-ink">{t("headings.learningRecords")}</h2><p className="mt-1 text-sm text-muted">{learningEffect(t, kind)}</p></article> : null}
        {affectsSharing ? <article className="rounded-2xl border border-default bg-card p-4"><h2 className="font-bold text-ink">{t("headings.sharingPermission")}</h2><p className="mt-1 text-sm text-muted">{sharingEffect(t, kind)}</p></article> : null}
        {affectsPayment ? <article className="rounded-2xl border border-default bg-card p-4"><h2 className="font-bold text-ink">{t("headings.paymentResponsibility")}</h2><p className="mt-1 text-sm text-muted">{t("effects.payer_change.payment")}</p><p className="mt-1 text-sm text-muted">{t("effects.payer_change.unchanged")}</p></article> : null}
      </section>

      <section className="space-y-3" aria-label={t("detail.preview")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-heading text-lg font-bold text-ink">{t("detail.preview")}</h2>
          {hasPreview ? <p className="text-sm text-muted">{t("detail.previewVersion")}: {transition.previewVersion}</p> : null}
        </div>
        {!hasPreview ? (
          <p className="rounded-2xl border border-default bg-card p-4 text-sm text-muted">{t("detail.previewPending")}</p>
        ) : (
          <>
            {([
              ["shared", [...(preview?.willLink ?? []), ...(preview?.willTransfer ?? [])]],
              ["private", preview?.staysPrivate ?? []],
              ["review", preview?.requiresReview ?? []],
              ["unavailable", preview?.unavailable ?? []],
            ] as const).map(([section, items]) => (
              <section key={section} className="rounded-2xl border border-default bg-card p-4">
                <h3 className="font-bold text-ink">{t(`previewSections.${section}`)}</h3>
                {items.length ? <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">{items.map((item, index) => <li key={`${item}-${index}`}>{previewLabel(t, item)}</li>)}</ul> : <p className="mt-2 text-sm text-muted">{t("detail.none")}</p>}
              </section>
            ))}
            <div className="rounded-2xl border border-default bg-card p-4">
              <h3 className="font-bold text-ink">{t("detail.evidence")}</h3>
              <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-3">
                <div><dt className="font-semibold text-ink">{t("evidence.compatible")}</dt><dd className="text-muted">{(preview?.evidence?.compatible ?? []).map((item) => previewLabel(t, item)).join(", ") || t("detail.none")}</dd></div>
                <div><dt className="font-semibold text-ink">{t("evidence.incompatible")}</dt><dd className="text-muted">{(preview?.evidence?.incompatible ?? []).map((item) => previewLabel(t, item)).join(", ") || t("detail.none")}</dd></div>
                <div><dt className="font-semibold text-ink">{t("evidence.stale")}</dt><dd className="text-muted">{(preview?.evidence?.stale ?? []).map((item) => previewLabel(t, item)).join(", ") || t("detail.none")}</dd></div>
              </dl>
              <p className="mt-3 text-sm text-muted">{t("detail.reassessment")}: {preview?.reassessmentRouted ? t("detail.yes") : t("detail.no")}</p>
              {(preview?.irreversibleExternal?.length ?? 0) > 0 ? <p className="mt-2 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900">{t("detail.irreversibleWarning", { count: preview?.irreversibleExternal?.length ?? 0 })}</p> : null}
            </div>
          </>
        )}
      </section>

      <div className="flex flex-wrap gap-3">
        {!hasPreview ? <ActionButton onClick={() => void perform("preview")} disabled={busy}>{t("actions.preview")}</ActionButton> : null}
        {canDecide ? <>
          <ActionButton onClick={() => void perform("approve")} disabled={busy}>{t("actions.approve")}</ActionButton>
          <ActionButton onClick={() => void perform("reject")} disabled={busy} tone="secondary">{t("actions.reject")}</ActionButton>
        </> : null}
        {canCommit ? <ActionButton onClick={() => void perform("commit")} disabled={busy}>{busy ? t("states.pending") : t("actions.commit")}</ActionButton> : null}
      </div>

      {cancellable || canCompensate ? (
        <section className="space-y-3 rounded-2xl border border-default bg-surface p-4">
          <label className="block text-sm font-semibold text-ink">
            {t("detail.reason")}
            <textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={3} maxLength={1000} className="mt-2 w-full rounded-xl border border-default bg-card p-3 font-normal" />
          </label>
          {cancellable ? <ActionButton tone="secondary" disabled={busy || reason.trim().length === 0} onClick={() => void perform("cancel")}>{t("actions.cancel")}</ActionButton> : null}
          {canCompensate ? <ActionButton tone="danger" disabled={busy || reason.trim().length === 0} onClick={() => void perform("compensate")}>{t("actions.compensate")}</ActionButton> : null}
        </section>
      ) : null}

      {transition.status === "committing" || polling ? <StatusCard title={t("states.pending")} body={t("detail.commitPending")} /> : null}
      {transition.status === "failed" ? <StatusCard title={t("states.partial")} body={t("detail.commitFailed")} /> : null}
      {TERMINAL_STATUSES.has(transitionStatus) && transitionStatus !== "failed" ? <StatusCard title={t("states.success")} body={t(`statuses.${transitionStatus}`)} /> : null}

      <ReceiptList receipts={envelope.receipts ?? []} t={t} />
      <Link className="inline-flex min-h-11 items-center font-bold text-action underline" href={`/parent/learners/${encodeURIComponent(learnerId)}/continuity`}>{t("actions.backToOverview")}</Link>
    </main>
  );
}
