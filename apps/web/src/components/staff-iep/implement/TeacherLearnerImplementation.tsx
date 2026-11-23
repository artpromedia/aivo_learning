"use client";

/**
 * `/teacher/implementation/[learnerId]` — Surface F2, one learner's
 * active-version implementation view in THIS teacher's class context
 * (design handoff 2026-09; red-team P0-05 / P0-08).
 *
 * Reads `getTeacherImplementationLearner` (iep-svc teacher projection):
 * accommodation instruction cards, the measures assigned to this teacher,
 * their own responsibilities and blockers, the case-manager contact and the
 * next meeting time. The server pins the exact active version; if a newer
 * version activates or the roster relationship ends, the read flips to the
 * superseded / denied state on the next fetch.
 *
 * Controls (all server-authorized, all idempotent):
 *   - "Acknowledge received": one tap per pending assignment, receipt-not-
 *     consent copy verbatim, receipt rendered from the response.
 *   - Observation quick entry: date/setting prefilled, value first, notes
 *     optional; an unsent entry is shown as a local draft with retry (never
 *     silently dropped); corrections are append-only server-side.
 *   - "I can't implement this": reason / urgency / context / mitigation →
 *     case manager notified, receipt shown, plan never paused.
 * There are NO authoring, transition, approval, signing or activation
 * affordances on this surface.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import {
  acknowledgeResponsibility,
  createObservation,
  getTeacherImplementationLearner,
  isCanonicalNotEnabled,
  isCanonicalRetired,
  isSupportReasonRequired,
  onCanonicalAccessDenied,
  raiseImplementationBlocker,
  type AccommodationCardWire,
  type ActiveVersionSummaryWire,
  type AssignedMeasureWire,
  type IepPlanStatus,
  type RaiseBlockerInput,
  type ResponsibilityWire,
  type TeacherLearnerImplementationWire,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { ReceiptChip } from "@/components/iep-canonical/ReceiptChip";
import { Freshness } from "@/components/iep-canonical/Freshness";
import { HomeSkeleton } from "../StaffHomeChrome";
import { LearnerSupportCasesCard } from "@/components/shared/LearnerSupportCasesCard";
import { WritingAssistPanel } from "@/components/iep/WritingAssistPanel";

const DENIED_CODES = new Set(["IEP_CAPABILITY_REQUIRED", "FORBIDDEN", "SVC_403"]);
const SUPERSEDED_CODES = new Set(["version_superseded", "responsibility_superseded"]);

function isUnauthorizedError(error?: { code: string; ref?: string }): boolean {
  if (!error) return false;
  return (
    error.code === "SVC_401" ||
    error.code === "UNAUTHENTICATED" ||
    error.code === "UNAUTHORIZED" ||
    error.ref === "AIVO-IEP-CANONICAL-401"
  );
}

function isForbiddenError(error?: { code: string; ref?: string }): boolean {
  if (!error) return false;
  if (isSupportReasonRequired(error)) return false;
  return DENIED_CODES.has(error.code) || error.ref === "AIVO-IEP-CANONICAL-403";
}

function isSupersededError(error?: { code: string }): boolean {
  return !!error && SUPERSEDED_CODES.has(error.code);
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString();
}

function resolvePlanStatus(data: TeacherLearnerImplementationWire): IepPlanStatus {
  if (data.planStatus) return data.planStatus;
  if (data.activeVersion) return "in_force";
  if (data.scheduledVersion) return "scheduled_only";
  return "none_in_force";
}

interface AccommodationDiff {
  added: AccommodationCardWire[];
  removed: AccommodationCardWire[];
  updated: { previous: AccommodationCardWire; next: AccommodationCardWire; changes: string[] }[];
}

function accommodationKey(a: AccommodationCardWire): string {
  return a.name.trim().toLowerCase();
}

function listEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sa = [...a].sort();
  const sb = [...b].sort();
  return sa.every((v, i) => v === sb[i]);
}

function diffAccommodations(current: AccommodationCardWire[], scheduled: AccommodationCardWire[]): AccommodationDiff {
  const currentById = new Map(current.map((a) => [a.id, a]));
  const currentByName = new Map(current.map((a) => [accommodationKey(a), a]));
  const matchedCurrentIds = new Set<string>();
  const added: AccommodationCardWire[] = [];
  const updated: { previous: AccommodationCardWire; next: AccommodationCardWire; changes: string[] }[] = [];

  for (const next of scheduled) {
    const prev = currentById.get(next.id) ?? currentByName.get(accommodationKey(next));
    if (!prev) {
      added.push(next);
      continue;
    }
    matchedCurrentIds.add(prev.id);
    const changes: string[] = [];
    if (prev.description.trim() !== next.description.trim()) changes.push("description");
    if ((prev.frequency ?? "").trim() !== (next.frequency ?? "").trim()) changes.push("frequency");
    if (!listEqual(prev.settings, next.settings)) changes.push("settings");
    if (!listEqual(prev.contexts, next.contexts)) changes.push("contexts");
    if (changes.length > 0) {
      updated.push({ previous: prev, next, changes });
    }
  }

  const removed = current.filter((a) => !matchedCurrentIds.has(a.id));
  return { added, removed, updated };
}

export function TeacherLearnerImplementation({ learnerId }: { learnerId: string }) {
  const t = useTranslations("staffIep.implement.learner");
  const tName = useTranslations("iep.canonical");
  const r = useResult(() => getTeacherImplementationLearner(learnerId), [learnerId], { identity: learnerId });
  const [fetchedAt, setFetchedAt] = React.useState<number | null>(null);
  const [purgeKey, setPurgeKey] = React.useState(0);
  const [revokedReason, setRevokedReason] = React.useState<"401" | "403" | null>(null);

  // Purge local drafts/state whenever learnerId changes.
  React.useEffect(() => {
    setFetchedAt(null);
    setRevokedReason(null);
    setPurgeKey((k) => k + 1);
  }, [learnerId]);

  React.useEffect(() => {
    if (r.status === "success") {
      setFetchedAt(Date.now());
      setRevokedReason(null);
    } else if (r.status === "error") {
      setFetchedAt(null);
      if (isForbiddenError(r.error)) {
        setPurgeKey((k) => k + 1);
      }
    }
  }, [r.status, r.data, r.error]);

  // Subscribe to global 401/403 canonical denials so local drafts purge immediately.
  React.useEffect(() => {
    return onCanonicalAccessDenied((ev) => {
      setFetchedAt(null);
      setPurgeKey((k) => k + 1);
      if (ev.status === 401) setRevokedReason("401");
      else if (ev.status === 403 && !isSupportReasonRequired({ code: ev.code })) setRevokedReason("403");
    });
  }, []);

  if (revokedReason === "401") {
    return (
      <div className="mx-auto max-w-md py-10">
        <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-5">
          <h1 className="text-sm font-extrabold text-amber-950">Your session has expired</h1>
          <p className="mt-1.5 text-xs text-amber-900">
            Local drafts were cleared. Log in again to view this learner&apos;s implementation duties.
          </p>
          <Link
            href="/signin"
            className="mt-3 inline-flex min-h-[40px] items-center rounded-pill bg-primary px-4 text-xs font-extrabold text-white"
          >
            Log in again
          </Link>
        </div>
      </div>
    );
  }

  if (revokedReason === "403") {
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied title={t("revokedTitle")} body={t("revokedBody")} actionLabel={t("backToInbox")} actionHref="/teacher/implementation" />
      </div>
    );
  }

  if (r.status === "loading") {
    return (
      <div className="mx-auto max-w-[960px] p-5">
        <HomeSkeleton />
      </div>
    );
  }
  if (r.status === "error") {
    if (isCanonicalNotEnabled(r.error)) return <div className="mx-auto max-w-[960px] p-5"><NotEnabledState backHref="/teacher/implementation" /></div>;
    if (isCanonicalRetired(r.error)) {
      return (
        <div className="mx-auto max-w-lg p-5">
          <div role="alert" className="rounded-lg border border-default bg-card p-5">
            <h1 className="text-sm font-extrabold text-ink">This implementation view has been retired</h1>
            <p className="mt-1.5 text-xs text-ink-2">
              {r.error?.message || "This canonical route has been retired. Return to your inbox or contact your administrator."}
            </p>
            <Link href="/teacher/implementation" className="mt-3 inline-block text-xs font-extrabold text-primary underline underline-offset-2">
              {t("backToInbox")}
            </Link>
          </div>
        </div>
      );
    }
    if (isSupportReasonRequired(r.error)) {
      return (
        <div className="mx-auto max-w-md py-10">
          <PermissionDenied
            title="Audited support reason required"
            body="Viewing this learner's implementation record outside a classroom roster assignment requires an audited support reason."
            actionLabel={t("backToInbox")}
            actionHref="/teacher/implementation"
          />
        </div>
      );
    }
    if (isUnauthorizedError(r.error)) {
      return (
        <div className="mx-auto max-w-md py-10">
          <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-5">
            <h1 className="text-sm font-extrabold text-amber-950">Your session has expired</h1>
            <p className="mt-1.5 text-xs text-amber-900">
              Please log in again to view this learner&apos;s implementation duties.
            </p>
            <Link
              href="/signin"
              className="mt-3 inline-flex min-h-[40px] items-center rounded-pill bg-primary px-4 text-xs font-extrabold text-white"
            >
              Log in again
            </Link>
          </div>
        </div>
      );
    }
    if (isForbiddenError(r.error)) {
      return (
        <div className="mx-auto max-w-md py-10">
          <PermissionDenied title={t("revokedTitle")} body={t("revokedBody")} actionLabel={t("backToInbox")} actionHref="/teacher/implementation" />
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-lg p-5">
        <ErrorState title={t("loadErrorTitle")} onRetry={r.reload} />
      </div>
    );
  }

  const data = r.data!;
  const name = data.learnerName ?? tName("nameUnavailable");
  const planStatus = resolvePlanStatus(data);
  const hasRenderableVersion = Boolean(data.activeVersion || data.scheduledVersion);
  if ((data.state === "no_active_version" && !data.scheduledVersion) || !hasRenderableVersion) {
    return (
      <div className="mx-auto flex max-w-[960px] flex-col gap-4 p-5">
        <h1 className="font-heading text-xl font-bold text-ink">{name}</h1>
        <EmptyState title={t("noActiveTitle")} body={t("noActiveBody")} />
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/teacher/implementation" className="text-xs font-extrabold text-primary underline underline-offset-2">{t("backToInbox")}</Link>
          <Link href={`/learners/${encodeURIComponent(learnerId)}/iep`} className="text-xs font-extrabold text-primary underline underline-offset-2">
            View current authorized plan
          </Link>
        </div>
        <LearnerSupportCasesCard learnerId={learnerId} />
      </div>
    );
  }

  return (
    <ActiveLearnerView
      key={`${learnerId}-${purgeKey}`}
      data={data}
      planStatus={planStatus}
      learnerId={learnerId}
      name={name}
      fetchedAt={fetchedAt}
      onRefresh={r.reload}
      onAccessDenied={(status) => {
        setPurgeKey((k) => k + 1);
        setRevokedReason(status);
      }}
    />
  );
}

function ActiveLearnerView({
  data,
  planStatus,
  learnerId,
  name,
  fetchedAt,
  onRefresh,
  onAccessDenied,
}: {
  data: TeacherLearnerImplementationWire;
  planStatus: IepPlanStatus;
  learnerId: string;
  name: string;
  fetchedAt: number | null;
  onRefresh: () => void;
  onAccessDenied: (status: "401" | "403") => void;
}) {
  const t = useTranslations("staffIep.implement.learner");
  const primaryVersion =
    planStatus === "scheduled_only"
      ? (data.scheduledVersion ?? data.activeVersion)!
      : (data.activeVersion ?? data.scheduledVersion)!;
  const scheduledVersion = data.scheduledVersion ?? null;
  const responsibilities = data.responsibilities ?? [];
  const pending = responsibilities.filter((x) => !x.acknowledgedAt && x.state !== "superseded" && x.state !== "reassigned");
  const accommodations = data.accommodations ?? [];
  const scheduledAccommodations = data.scheduledAccommodations ?? [];
  const measures = data.measures ?? [];
  const showScheduledComparison = Boolean(scheduledVersion || scheduledAccommodations.length > 0);
  const comparison = React.useMemo(
    () => (showScheduledComparison ? diffAccommodations(accommodations, scheduledAccommodations) : null),
    [showScheduledComparison, accommodations, scheduledAccommodations],
  );

  const versionLine =
    planStatus === "scheduled_only"
      ? `Scheduled version ${primaryVersion.versionNumber} · takes effect ${formatDate(primaryVersion.effectiveStart)}`
      : planStatus === "lapsed"
        ? `Lapsed version ${primaryVersion.versionNumber} · ended ${formatDate(primaryVersion.effectiveEnd ?? primaryVersion.effectiveStart)}`
        : t("versionLine", { version: primaryVersion.versionNumber, date: formatDate(primaryVersion.effectiveStart) });

  return (
    <div className="mx-auto flex max-w-[960px] flex-col gap-5 p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-heading text-xl font-bold text-ink">{name}</h1>
            {planStatus === "scheduled_only" ? (
              <span className="rounded-pill bg-sky-100 px-2.5 py-0.5 text-xs font-extrabold text-sky-900">
                Scheduled — not yet in effect
              </span>
            ) : planStatus === "lapsed" ? (
              <span className="rounded-pill bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-900">
                Lapsed
              </span>
            ) : (
              <span className="rounded-pill bg-emerald-50 px-2.5 py-0.5 text-xs font-extrabold text-emerald-800">
                In force
              </span>
            )}
          </div>
          <p className="text-sm font-semibold text-muted-strong">
            {versionLine}
            {data.caseManager ? ` · ${t("caseManager", { name: data.caseManager.name ?? data.caseManager.personId.slice(0, 8) })}` : ""}
          </p>
          <p className="mt-0.5 font-mono text-xs text-muted">sha256 · {primaryVersion.contentHash8}</p>
          <div className="mt-2">
            <Link
              href={`/learners/${encodeURIComponent(learnerId)}/iep`}
              className="inline-flex min-h-[32px] items-center text-xs font-extrabold text-primary underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              View current authorized plan →
            </Link>
          </div>
        </div>
        <Freshness fetchedAt={fetchedAt} onRefresh={onRefresh} />
      </header>

      {scheduledVersion && planStatus !== "scheduled_only" && (
        <section
          aria-label="Scheduled IEP update"
          className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-950"
        >
          <div className="font-extrabold">
            Scheduled update: Version {scheduledVersion.versionNumber} · takes effect {formatDate(scheduledVersion.effectiveStart)}
          </div>
          <p className="mt-0.5 text-sky-900">
            Continue following the current in-force plan until {formatDate(scheduledVersion.effectiveStart)}.
            <span className="ml-2 font-mono text-sky-800">sha256 · {scheduledVersion.contentHash8}</span>
          </p>
        </section>
      )}

      <LearnerSupportCasesCard learnerId={learnerId} />
      <AcknowledgeBar pending={pending} scheduledVersion={scheduledVersion} onDone={onRefresh} onAccessDenied={onAccessDenied} />

      <section aria-labelledby="impl-accommodations" className="flex flex-col gap-2.5">
        <h2 id="impl-accommodations" className="text-sm font-extrabold text-ink">{t("accommodationsHeading")}</h2>
        {accommodations.length === 0 ? (
          <EmptyState variant="compact" title={t("noAccommodationsTitle")} body={t("noAccommodationsBody")} />
        ) : (
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {accommodations.map((a) => (
              <AccommodationCard key={a.id} accommodation={a} />
            ))}
          </ul>
        )}
      </section>

      {showScheduledComparison && comparison && (
        <section aria-labelledby="impl-what-changed" className="flex flex-col gap-3 rounded-lg border border-sky-200 bg-sky-50/40 p-4">
          <div>
            <h2 id="impl-what-changed" className="text-sm font-extrabold text-ink">
              What changed{scheduledVersion ? ` — starting ${formatDate(scheduledVersion.effectiveStart)}` : ""}
            </h2>
            <p className="mt-0.5 text-xs text-ink-2">
              {scheduledVersion
                ? `Scheduled version ${scheduledVersion.versionNumber} compared against current classroom accommodations.`
                : "Upcoming classroom accommodation changes."}
            </p>
          </div>

          {comparison.added.length === 0 && comparison.updated.length === 0 && comparison.removed.length === 0 ? (
            <p className="text-xs font-semibold text-muted-strong">
              No classroom accommodation changes in the scheduled version.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {comparison.added.map((a) => (
                <li key={`add-${a.id}`} className="rounded-lg border border-emerald-200 bg-card p-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-pill bg-emerald-100 px-2 py-0.5 font-extrabold text-emerald-800">Added</span>
                    <span className="font-extrabold text-ink">{a.name}</span>
                  </div>
                  <p className="mt-1 text-ink-2">{a.description}</p>
                </li>
              ))}
              {comparison.updated.map(({ previous, next, changes }) => (
                <li key={`upd-${next.id}`} className="rounded-lg border border-amber-200 bg-card p-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-pill bg-amber-100 px-2 py-0.5 font-extrabold text-amber-900">Updated</span>
                    <span className="font-extrabold text-ink">{next.name}</span>
                    <span className="text-muted">({changes.join(", ")})</span>
                  </div>
                  {previous.description !== next.description && (
                    <div className="mt-1 space-y-0.5">
                      <p className="text-muted line-through">Current: {previous.description}</p>
                      <p className="text-ink-2">Upcoming: {next.description}</p>
                    </div>
                  )}
                  {(previous.frequency ?? "") !== (next.frequency ?? "") && (
                    <p className="mt-1 text-ink-2">
                      Frequency: <span className="line-through text-muted">{previous.frequency || "—"}</span> → {next.frequency || "—"}
                    </p>
                  )}
                </li>
              ))}
              {comparison.removed.map((a) => (
                <li key={`rem-${a.id}`} className="rounded-lg border border-red-200 bg-card p-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-pill bg-red-100 px-2 py-0.5 font-extrabold text-red-800">Removed</span>
                    <span className="font-extrabold text-ink line-through">{a.name}</span>
                  </div>
                  <p className="mt-1 text-muted">{a.description}</p>
                </li>
              ))}
            </ul>
          )}

          {scheduledAccommodations.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-sky-900">
                Upcoming accommodations{scheduledVersion?.effectiveStart ? ` (starting ${formatDate(scheduledVersion.effectiveStart)})` : ""}
              </h3>
              <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {scheduledAccommodations.map((a) => (
                  <AccommodationCard key={`sched-${a.id}`} accommodation={a} scheduled />
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <section aria-labelledby="impl-measures" className="flex flex-col gap-2.5">
        <h2 id="impl-measures" className="text-sm font-extrabold text-ink">{t("measuresHeading")}</h2>
        {measures.length === 0 ? (
          <EmptyState variant="compact" title={t("noMeasuresTitle")} body={t("noMeasuresBody")} />
        ) : (
          <ul className="flex flex-col gap-2">
            {measures.map((m) => (
              <MeasureCard key={m.goalId} measure={m} learnerId={learnerId} onRecorded={onRefresh} onAccessDenied={onAccessDenied} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="impl-blocker" className="flex flex-col gap-2.5">
        <h2 id="impl-blocker" className="text-sm font-extrabold text-ink">{t("blockerHeading")}</h2>
        <p className="text-xs text-muted-strong">{t("blockerIntro")}</p>
        {responsibilities.length === 0 ? (
          <p className="text-xs text-muted">{t("blockerNoDuties")}</p>
        ) : (
          <BlockerEscalationForm
            responsibilities={responsibilities}
            scheduledVersion={scheduledVersion}
            caseManagerName={data.caseManager?.name ?? null}
            onRaised={onRefresh}
            onAccessDenied={onAccessDenied}
          />
        )}
        {(data.blockers ?? []).length > 0 && (
          <ul className="flex flex-col gap-1.5">
            {data.blockers!.map((b) => (
              <li key={b.id} className="rounded-lg border border-default bg-surface px-3 py-2 text-xs">
                <span className="font-extrabold text-ink">{t(`blockerState.${b.state}` as "blockerState.open")}</span>
                {" · "}
                <span className="font-mono text-xs text-muted">{b.id.slice(0, 8)}</span>
                {b.response ? <p className="mt-1 text-ink-2">{b.response}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-xs text-muted-strong">
        <Link href="/teacher/implementation" className="font-extrabold text-primary underline underline-offset-2">{t("backToInbox")}</Link>
      </p>
    </div>
  );
}

function AccommodationCard({ accommodation: a, scheduled = false }: { accommodation: AccommodationCardWire; scheduled?: boolean }) {
  const t = useTranslations("staffIep.implement.learner");
  return (
    <li className={`rounded-lg border bg-card p-4 ${scheduled ? "border-sky-200" : "border-default"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-extrabold text-ink">{a.name}</div>
        <div className="flex flex-wrap items-center gap-1.5">
          {scheduled && (
            <span className="rounded-pill bg-sky-100 px-2 py-0.5 text-xs font-extrabold text-sky-900">
              Upcoming
            </span>
          )}
          {a.responsibilityId ? (
            <span className={a.acknowledgedAt ? "rounded-pill bg-emerald-50 px-2 py-0.5 text-xs font-extrabold text-emerald-700" : "rounded-pill bg-amber-50 px-2 py-0.5 text-xs font-extrabold text-amber-800"}>
              {a.acknowledgedAt ? t("acknowledgedOn", { date: formatDate(a.acknowledgedAt) }) : t("awaitingAck")}
            </span>
          ) : null}
        </div>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-ink-2">{a.description}</p>
      <dl className="mt-2 grid grid-cols-[max-content_1fr] gap-x-3 gap-y-0.5 text-xs">
        {a.frequency ? (<><dt className="font-bold text-muted">{t("frequency")}</dt><dd className="text-ink-2">{a.frequency}</dd></>) : null}
        {a.settings.length > 0 ? (<><dt className="font-bold text-muted">{t("settings")}</dt><dd className="text-ink-2">{a.settings.join(", ")}</dd></>) : null}
        {a.contexts.length > 0 ? (<><dt className="font-bold text-muted">{t("contexts")}</dt><dd className="text-ink-2">{a.contexts.join(", ")}</dd></>) : null}
      </dl>
    </li>
  );
}

/* ------------------------------ Acknowledge ------------------------------ */

function AcknowledgeBar({
  pending,
  scheduledVersion,
  onDone,
  onAccessDenied,
}: {
  pending: ResponsibilityWire[];
  scheduledVersion: ActiveVersionSummaryWire | null;
  onDone: () => void;
  onAccessDenied: (status: "401" | "403") => void;
}) {
  const t = useTranslations("staffIep.implement.learner.acknowledge");
  const errorText = useErrorText();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [receipts, setReceipts] = React.useState<{ id: string; at: string | null }[]>([]);

  if (pending.length === 0 && receipts.length === 0) return null;

  const currentPending = pending.filter((r) => !r.appliesFromScheduledVersion);
  const scheduledPending = pending.filter((r) => r.appliesFromScheduledVersion === true);

  const acknowledgeAll = async () => {
    setBusy(true);
    setError(null);
    const done: { id: string; at: string | null }[] = [];
    let shouldRefresh = false;
    for (const r of pending) {
      const res = await acknowledgeResponsibility(r.id);
      if (res.status === "success" && res.data) {
        done.push({ id: res.data.receipt.id, at: res.data.receipt.acknowledgedAt ?? res.data.receipt.at });
      } else {
        if (isUnauthorizedError(res.error)) {
          setBusy(false);
          onAccessDenied("401");
          return;
        }
        if (isForbiddenError(res.error)) {
          setBusy(false);
          onAccessDenied("403");
          return;
        }
        if (isSupersededError(res.error)) {
          setError("This responsibility or plan version was superseded. Refreshing your duties now.");
          shouldRefresh = true;
          break;
        }
        setError(errorText(res.error, t("failed")));
        break;
      }
    }
    setReceipts((prev) => [...prev, ...done]);
    setBusy(false);
    if (shouldRefresh || done.length === pending.length) onDone();
  };

  return (
    <section aria-labelledby="impl-ack" className="rounded-lg border border-amber-200 bg-amber-50 p-4">
      <h2 id="impl-ack" className="text-sm font-extrabold text-amber-900">
        {pending.length > 0 ? t("heading", { count: pending.length }) : t("headingDone")}
      </h2>
      <p className="mt-1 text-xs text-amber-900">{t("statement")}</p>
      {currentPending.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1 text-xs text-amber-950">
          {currentPending.map((r) => (
            <li key={r.id}>
              • {r.subjectSummary}
              {r.classContext ? <span className="text-amber-800"> — {r.classContext}</span> : null}
            </li>
          ))}
        </ul>
      )}
      {scheduledPending.length > 0 && (
        <div className="mt-2.5 rounded border border-sky-200 bg-sky-50/70 p-2.5">
          <div className="text-xs font-extrabold text-sky-950">
            Upcoming duties — early acknowledgment available
          </div>
          <ul className="mt-1 flex flex-col gap-1 text-xs text-sky-950">
            {scheduledPending.map((r) => {
              const startDate = formatDate(r.effectiveStart ?? scheduledVersion?.effectiveStart);
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-1.5">
                  <span>• {r.subjectSummary}</span>
                  {r.classContext ? <span className="text-sky-800"> — {r.classContext}</span> : null}
                  <span className="rounded-pill bg-sky-100 px-2 py-0.5 text-xs font-extrabold text-sky-900">
                    Applies starting {startDate}
                    {scheduledVersion ? ` · Version ${scheduledVersion.versionNumber}` : ""}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-xs font-bold text-red-700">{error}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {pending.length > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void acknowledgeAll()}
            className="inline-flex min-h-[44px] items-center justify-center rounded-pill bg-primary px-5 text-sm font-extrabold text-white hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
          >
            {busy ? t("working") : t("cta")}
          </button>
        )}
        {receipts.map((rc) => (
          <ReceiptChip key={rc.id} id={rc.id} at={rc.at} label={t("receiptLabel")} />
        ))}
      </div>
    </section>
  );
}

/* --------------------------- Observation entry --------------------------- */

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}
function nowIsoTime(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

const SETTINGS = ["classroom", "small_group", "testing", "other"] as const;

interface DraftObservation {
  goalId: string;
  measurementPlanId: string;
  date: string;
  time: string;
  setting: string;
  value: string;
  /** Collected from the teacher — never defaulted: independent and supported evidence are never merged. */
  channel: "" | "independent" | "supported";
  quality: "" | "high" | "medium" | "low";
  instrument: string;
  support: string;
  sourceEventId: string;
}

const CHANNELS = ["independent", "supported"] as const;
const QUALITIES = ["high", "medium", "low"] as const;

function MeasureCard({
  measure,
  learnerId,
  onRecorded,
  onAccessDenied,
}: {
  measure: AssignedMeasureWire;
  learnerId: string;
  onRecorded: () => void;
  onAccessDenied: (status: "401" | "403") => void;
}) {
  const t = useTranslations("staffIep.implement.learner.observation");
  const errorText = useErrorText();
  const tMeasure = useTranslations("staffIep.implement.learner");
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState<DraftObservation | null>(null);
  const [sending, setSending] = React.useState(false);
  const [unsent, setUnsent] = React.useState<string | null>(null);
  const [receipt, setReceipt] = React.useState<{ id: string; at: string } | null>(null);
  const [review, setReview] = React.useState<string | null>(null);
  const valueRef = React.useRef<HTMLInputElement | null>(null);

  const start = () => {
    setDraft({
      goalId: measure.goalId,
      measurementPlanId: measure.measurementPlan?.id ?? "",
      date: todayIsoDate(),
      time: nowIsoTime(),
      setting: "classroom",
      value: "",
      channel: "",
      quality: "",
      instrument: "",
      support: "",
      // A stable client key per entry: a retry of the SAME draft re-sends
      // the same sourceEventId, so the server dedupes instead of duplicating.
      sourceEventId: `teacher-obs-${learnerId}-${measure.goalId}-${Date.now()}`,
    });
    setReceipt(null);
    setReview(null);
    setUnsent(null);
    setOpen(true);
    setTimeout(() => valueRef.current?.focus(), 0);
  };

  const save = async () => {
    if (!draft) return;
    const raw = Number(draft.value);
    if (!Number.isFinite(raw)) {
      setUnsent(t("invalidValue"));
      return;
    }
    if (!draft.channel) { setUnsent(t("chooseChannel")); return; }
    if (!draft.quality) { setUnsent(t("chooseQuality")); return; }
    if (draft.instrument.trim() === "") { setUnsent(t("instrumentRequired")); return; }
    if (draft.channel === "supported" && draft.support.trim() === "") { setUnsent(t("supportRequired")); return; }
    setSending(true);
    setUnsent(null);
    const observedAt = new Date(`${draft.date}T${draft.time}:00`).toISOString();
    const res = await createObservation({
      learnerId,
      goalId: draft.goalId,
      measurementPlanId: draft.measurementPlanId || undefined,
      sourceKind: "probe",
      instrument: draft.instrument.trim(),
      observerRole: "classroom_teacher",
      setting: draft.setting,
      channel: draft.channel,
      value: { raw },
      quality: draft.quality,
      observedAt,
      sourceEventId: draft.sourceEventId,
      ...(draft.support.trim() ? { supportDetail: draft.support.trim() } : {}),
    } as never);
    setSending(false);
    if (res.status === "success" && res.data) {
      const obs = res.data.observations?.[0];
      // Only a persisted observation id is a receipt; unlinked evidence is
      // held for review and says so instead of claiming it was recorded.
      if (obs?.id) setReceipt({ id: obs.id, at: observedAt });
      else setReview(t("reviewRequired"));
      setOpen(false);
      setDraft(null);
      onRecorded();
      return;
    }
    if (isUnauthorizedError(res.error)) {
      setOpen(false);
      setDraft(null);
      onAccessDenied("401");
      return;
    }
    if (isForbiddenError(res.error)) {
      setOpen(false);
      setDraft(null);
      onAccessDenied("403");
      return;
    }
    if (isSupersededError(res.error)) {
      setUnsent("The plan version changed while you were entering this observation. Refreshing now.");
      onRecorded();
      return;
    }
    // Draft/offline honesty: the entry stays on this device and says so.
    setUnsent(errorText(res.error, t("notSent")));
  };

  return (
    <li className="rounded-lg border border-default bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-extrabold text-ink">{measure.statement}</div>
          <div className="mt-0.5 text-xs text-muted">
            {measure.measurementPlan
              ? tMeasure("measureMeta", { cadence: `${measure.measurementPlan.cadencePerPeriod}×/${measure.measurementPlan.cadencePeriod}`, version: measure.measurementPlan.planVersion, unit: measure.measurementPlan.unit })
              : tMeasure("measureNoPlan")}
          </div>
          {measure.lastObservationByMe ? (
            <div className="mt-0.5 text-xs text-ink-2">
              {tMeasure("lastByMe", { value: measure.lastObservationByMe.valueRaw, date: formatDate(measure.lastObservationByMe.observedAt) })}
              {measure.lastObservationByMe.corrected ? ` · ${tMeasure("corrected")}` : ""}
            </div>
          ) : (
            <div className="mt-0.5 text-xs text-muted">{tMeasure("noneByMe")}</div>
          )}
        </div>
        {!open && (
          <button
            type="button"
            onClick={start}
            className="inline-flex min-h-[44px] items-center rounded-pill bg-primary px-4 text-xs font-extrabold text-white hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("cta")}
          </button>
        )}
      </div>

      {receipt && <div className="mt-2"><ReceiptChip id={receipt.id} at={receipt.at} label={t("receiptLabel")} /></div>}
      {review && <p role="status" className="mt-2 text-xs font-bold text-amber-800">{review}</p>}

      {open && draft && (
        <form
          className="mt-3 grid grid-cols-1 gap-3 rounded-lg border border-default bg-surface p-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          aria-label={t("formLabel")}
        >
          <label className="flex flex-col gap-1 text-xs font-bold text-muted">
            {t("date")}
            <input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted">
            {t("time")}
            <input type="time" value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted">
            {t("setting")}
            <select value={draft.setting} onChange={(e) => setDraft({ ...draft, setting: e.target.value })} className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink">
              {SETTINGS.map((s) => (
                <option key={s} value={s}>{t(`settings.${s}`)}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted">
            {t("value", { unit: measure.measurementPlan?.unit ?? "" })}
            <input
              ref={valueRef}
              type="number"
              inputMode="decimal"
              step="any"
              required
              value={draft.value}
              onChange={(e) => setDraft({ ...draft, value: e.target.value })}
              className="min-h-[44px] rounded-input border border-default px-3 text-base font-bold text-ink"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted">
            {t("channelLabel")}
            <select required value={draft.channel} onChange={(e) => setDraft({ ...draft, channel: e.target.value as DraftObservation["channel"] })} className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink">
              <option value="">{t("chooseChannel")}</option>
              {CHANNELS.map((c) => (
                <option key={c} value={c}>{t(`channel_${c}`)}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted">
            {t("qualityLabel")}
            <select required value={draft.quality} onChange={(e) => setDraft({ ...draft, quality: e.target.value as DraftObservation["quality"] })} className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink">
              <option value="">{t("chooseQuality")}</option>
              {QUALITIES.map((q) => (
                <option key={q} value={q}>{t(`quality_${q}`)}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted sm:col-span-2">
            {t("instrumentLabel")}
            <input required value={draft.instrument} onChange={(e) => setDraft({ ...draft, instrument: e.target.value })} className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted sm:col-span-2">
            {draft.channel === "supported" ? t("supportLabelRequired") : t("supportLabel")}
            <textarea value={draft.support} required={draft.channel === "supported"} onChange={(e) => setDraft({ ...draft, support: e.target.value })} rows={2} className="rounded-input border border-default px-3 py-2 text-sm text-ink" />
          </label>
          <div className="sm:col-span-2">
            <WritingAssistPanel
              learnerId={learnerId}
              purpose="classroom_observation"
              recipientLabel="IEP progress evidence record (classroom observation — teacher authored)"
              currentText={draft.support}
              onApplyText={(next) => setDraft((prev) => (prev ? { ...prev, support: next } : prev))}
              testIdPrefix="teacher-observation-writing-assist"
            />
          </div>
          {unsent && (
            <p role="alert" className="text-xs font-bold text-amber-800 sm:col-span-2">{t("draftOnDevice", { reason: unsent })}</p>
          )}
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <button
              type="submit"
              disabled={sending}
              className="inline-flex min-h-[48px] items-center justify-center rounded-pill bg-primary px-5 text-sm font-extrabold text-white hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70"
            >
              {sending ? t("sending") : unsent ? t("retry") : t("save")}
            </button>
            <button type="button" onClick={() => { setOpen(false); setDraft(null); setUnsent(null); }} className="inline-flex min-h-[48px] items-center rounded-pill border border-default bg-card px-4 text-sm font-extrabold text-ink-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              {t("cancel")}
            </button>
            <span className="text-xs text-muted">{t("correctionsNote")}</span>
          </div>
        </form>
      )}
    </li>
  );
}

/* --------------------------- Blocker escalation -------------------------- */

const REASON_CODES: RaiseBlockerInput["reasonCode"][] = ["scheduling", "staffing", "materials", "training", "conflict", "safety", "other"];
const URGENCIES: RaiseBlockerInput["urgency"][] = ["today", "this_week", "next_review"];
const CONTEXTS: NonNullable<RaiseBlockerInput["contextCode"]>[] = ["classroom", "testing", "transition", "related_service", "other"];

function BlockerEscalationForm({
  responsibilities,
  scheduledVersion,
  caseManagerName,
  onRaised,
  onAccessDenied,
}: {
  responsibilities: ResponsibilityWire[];
  scheduledVersion: ActiveVersionSummaryWire | null;
  caseManagerName: string | null;
  onRaised: () => void;
  onAccessDenied: (status: "401" | "403") => void;
}) {
  const t = useTranslations("staffIep.implement.learner.blocker");
  const errorText = useErrorText();
  const live = React.useMemo(
    () => responsibilities.filter((r) => r.state !== "superseded" && r.state !== "reassigned"),
    [responsibilities],
  );
  const [open, setOpen] = React.useState(false);
  const [responsibilityId, setResponsibilityId] = React.useState(live[0]?.id ?? "");
  const [reasonCode, setReasonCode] = React.useState<RaiseBlockerInput["reasonCode"]>("scheduling");
  const [urgency, setUrgency] = React.useState<RaiseBlockerInput["urgency"]>("this_week");
  const [contextCode, setContextCode] = React.useState<NonNullable<RaiseBlockerInput["contextCode"]>>("classroom");
  const [reason, setReason] = React.useState("");
  const [mitigation, setMitigation] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [receipt, setReceipt] = React.useState<{ id: string; at: string; statement: string } | null>(null);
  const idemKey = React.useRef<string>(`blk-${Date.now()}`);

  // Keep selected responsibilityId synced whenever live responsibilities update.
  React.useEffect(() => {
    if (live.length === 0) {
      setResponsibilityId("");
    } else if (!live.some((r) => r.id === responsibilityId)) {
      setResponsibilityId(live[0]!.id);
    }
  }, [live, responsibilityId]);

  if (live.length === 0) return null;

  const submit = async () => {
    if (!reason.trim()) {
      setError(t("reasonRequired"));
      return;
    }
    setBusy(true);
    setError(null);
    const res = await raiseImplementationBlocker(responsibilityId, {
      reasonCode,
      reason: reason.trim(),
      urgency,
      contextCode,
      ...(mitigation.trim() ? { temporaryMitigation: mitigation.trim() } : {}),
      idempotencyKey: idemKey.current,
    });
    setBusy(false);
    if (res.status === "success" && res.data) {
      setReceipt({ id: res.data.receipt.id, at: res.data.receipt.at, statement: res.data.receipt.statement });
      setOpen(false);
      setReason("");
      setMitigation("");
      idemKey.current = `blk-${Date.now()}`;
      onRaised();
      return;
    }
    if (isUnauthorizedError(res.error)) {
      setOpen(false);
      setReason("");
      setMitigation("");
      onAccessDenied("401");
      return;
    }
    if (isForbiddenError(res.error)) {
      setOpen(false);
      setReason("");
      setMitigation("");
      onAccessDenied("403");
      return;
    }
    if (isSupersededError(res.error)) {
      setError("This responsibility or plan version was superseded. Refreshing your current duties.");
      idemKey.current = `blk-${Date.now()}`;
      onRaised();
      return;
    }
    setError(errorText(res.error, t("failed")));
  };

  return (
    <div className="flex flex-col gap-2">
      {receipt && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
          <p className="font-bold">{caseManagerName ? t("confirmationNamed", { name: caseManagerName }) : receipt.statement}</p>
          <div className="mt-1"><ReceiptChip id={receipt.id} at={receipt.at} label={t("receiptLabel")} /></div>
        </div>
      )}
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-[44px] w-fit items-center rounded-pill border border-red-300 bg-card px-4 text-xs font-extrabold text-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t("trigger")}
        </button>
      ) : (
        <form
          className="grid grid-cols-1 gap-3 rounded-lg border border-default bg-surface p-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          aria-label={t("formLabel")}
        >
          <label className="flex flex-col gap-1 text-xs font-bold text-muted sm:col-span-2">
            {t("which")}
            <select value={responsibilityId} onChange={(e) => setResponsibilityId(e.target.value)} className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink">
              {live.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.appliesFromScheduledVersion
                    ? `${r.subjectSummary} (Upcoming — applies starting ${formatDate(r.effectiveStart ?? scheduledVersion?.effectiveStart)})`
                    : r.subjectSummary}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted">
            {t("reasonCode")}
            <select value={reasonCode} onChange={(e) => setReasonCode(e.target.value as RaiseBlockerInput["reasonCode"])} className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink">
              {REASON_CODES.map((c) => (<option key={c} value={c}>{t(`reasons.${c}`)}</option>))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted">
            {t("urgency")}
            <select value={urgency} onChange={(e) => setUrgency(e.target.value as RaiseBlockerInput["urgency"])} className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink">
              {URGENCIES.map((u) => (<option key={u} value={u}>{t(`urgencies.${u}`)}</option>))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted">
            {t("context")}
            <select value={contextCode} onChange={(e) => setContextCode(e.target.value as NonNullable<RaiseBlockerInput["contextCode"]>)} className="min-h-[44px] rounded-input border border-default px-3 text-sm text-ink">
              {CONTEXTS.map((c) => (<option key={c} value={c}>{t(`contexts.${c}`)}</option>))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted sm:col-span-2">
            {t("reason")}
            <textarea required value={reason} onChange={(e) => setReason(e.target.value)} rows={2} className="rounded-input border border-default px-3 py-2 text-sm text-ink" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-bold text-muted sm:col-span-2">
            {t("mitigation")}
            <textarea value={mitigation} onChange={(e) => setMitigation(e.target.value)} rows={2} className="rounded-input border border-default px-3 py-2 text-sm text-ink" />
          </label>
          {error && <p role="alert" className="text-xs font-bold text-red-700 sm:col-span-2">{error}</p>}
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button type="submit" disabled={busy} className="inline-flex min-h-[48px] items-center justify-center rounded-pill bg-red-700 px-5 text-sm font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-70">
              {busy ? t("sending") : t("submit")}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="inline-flex min-h-[48px] items-center rounded-pill border border-default bg-card px-4 text-sm font-extrabold text-ink-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              {t("cancel")}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
