"use client";

/**
 * Evidence Map — design_handoff_iep_agent `01-information-architecture.md`
 * `/learners/:learnerId/iep/evidence`.
 *
 * Reads `getIepEvidenceReadiness` (per-goal observation counts vs the
 * measurement plan's minimum, freshness vs cadence, excluded-observation
 * counts, the unlinked-evidence backlog count, the evidence-snapshot id/hash
 * bound to the active version, and the source-document ledger state — which
 * this service honestly reports as unavailable, since iep-svc owns no
 * source-document table).
 *
 * IRON RULES enforced here (see the co-located test file):
 *   1. Every EvidenceState chip is glyph + text + color — never color-only —
 *      and an unrecognized/absent state never gets silently coerced to "ok".
 *   2. The unlinked-evidence count is real (or names its own unavailable
 *      reason) — it is never displayed as a fabricated 0.
 *   3. iep-svc ships NO route that lists the unlinked observation ROWS (only
 *      their count) — the assign-goal action is therefore a manual
 *      observation-id entry, not a browsable queue, and that limitation is
 *      stated in the UI rather than faked with an empty list that implies
 *      "nothing to assign".
 *   4. A denied assign attempt (403) renders ONLY the id the caller typed
 *      and an "Access denied" chip — no content is ever shown, because none
 *      was ever fetched (there is no GET-by-id evidence endpoint at all).
 */
import * as React from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import {
  assignObservationGoal,
  getEvidenceReadiness,
  isCanonicalNotEnabled,
  isCanonicalRetired,
  type EvidenceReadinessGoalWire,
  type EvidenceReadinessWire,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { NotEnabledState } from "./NotEnabledState";
import { Pill } from "./Pill";
import { Freshness } from "./Freshness";
import { EVIDENCE_STATE_META } from "./tokens";
import type { StateVisual } from "./tokens";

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
  return (
    error.code === "SVC_403" ||
    error.code === "FORBIDDEN" ||
    error.code === "IEP_CAPABILITY_REQUIRED" ||
    error.ref === "AIVO-IEP-CANONICAL-403"
  );
}

/**
 * Safe lookup into the closed 7-state map for a wire field the backend types
 * as a bare `string` (or a narrower literal union) — an unrecognized value
 * falls back to `missing` rather than being coerced into "ok".
 */
function evidenceStateMeta(state: string): StateVisual {
  return (EVIDENCE_STATE_META as Record<string, StateVisual>)[state] ?? EVIDENCE_STATE_META.missing;
}

export function EvidenceMap({ learnerId }: { learnerId: string }) {
  const r = useResult(() => getEvidenceReadiness(learnerId), [learnerId], { identity: learnerId });
  const [fetchedAt, setFetchedAt] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (r.status === "success") setFetchedAt(Date.now());
  }, [r.status, r.data]);

  if (r.status === "loading") {
    return (
      <div className="mx-auto max-w-[900px] p-5">
        <div aria-hidden className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      </div>
    );
  }
  if (r.status === "error") {
    if (isCanonicalNotEnabled(r.error)) return <NotEnabledState />;
    if (isCanonicalRetired(r.error)) {
      return (
        <div className="mx-auto max-w-lg p-5">
          <div role="alert" className="rounded-lg border border-default bg-card p-5">
            <h1 className="text-sm font-extrabold text-ink">This evidence map route has been retired</h1>
            <p className="mt-1.5 text-xs text-ink-2">
              {r.error?.message || "This canonical evidence readiness route has been retired."}
            </p>
          </div>
        </div>
      );
    }
    if (isUnauthorizedError(r.error)) {
      return (
        <div className="mx-auto max-w-md p-5">
          <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-5">
            <h1 className="text-sm font-extrabold text-amber-950">Your session has expired</h1>
            <p className="mt-1.5 text-xs text-amber-900">
              Please log in again to load this learner&apos;s evidence map.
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
        <div className="mx-auto max-w-md p-5">
          <PermissionDenied
            title="You don't have access to this learner's evidence map"
            body="Your account is not authorized to view evidence readiness for this learner. This access attempt was logged."
            actionLabel="Back to caseload"
            actionHref="/staff/me/caseload"
          />
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-lg p-5">
        <ErrorState title="Could not load evidence readiness" onRetry={r.reload} />
      </div>
    );
  }

  const data = r.data;
  if (!data) return null;

  return (
    <div className="mx-auto flex max-w-[900px] flex-col gap-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-bold text-ink">Evidence map</h1>
          <p className="text-sm text-muted-faint">
            Observation readiness per goal, the unlinked-evidence queue, and source snapshot metadata for this
            learner&apos;s active version.
          </p>
        </div>
        <Freshness fetchedAt={fetchedAt} onRefresh={r.reload} />
      </div>

      <SnapshotCard snapshot={data.evidenceSnapshot} sourceDocuments={data.sourceDocuments} />

      <section aria-labelledby="goals-heading" className="flex flex-col gap-3">
        <h2 id="goals-heading" className="text-sm font-bold text-ink">
          Per-goal readiness ({data.goals.length})
        </h2>
        {!data.versionId ? (
          <EmptyState
            variant="compact"
            title="No active version yet"
            body="This plan has no active version, so there is no goal-level evidence to evaluate."
          />
        ) : data.goals.length === 0 ? (
          <EmptyState variant="compact" title="No goals on the active version" body="Evidence readiness has nothing to report yet." />
        ) : (
          <ul className="flex flex-col gap-2.5">
            {data.goals.map((g) => (
              <GoalReadinessRow key={g.goalId} goal={g} />
            ))}
          </ul>
        )}
      </section>

      <UnlinkedEvidenceQueue goals={data.goals} unlinked={data.unlinkedEvidence} onAssigned={r.reload} />

      <AgentReviewNote learnerId={learnerId} />
    </div>
  );
}

function SnapshotCard({
  snapshot,
  sourceDocuments,
}: {
  snapshot: EvidenceReadinessWire["evidenceSnapshot"];
  sourceDocuments: EvidenceReadinessWire["sourceDocuments"];
}) {
  const docMeta = evidenceStateMeta(sourceDocuments.state);
  return (
    <section aria-label="Snapshot metadata" className="rounded-lg border border-default bg-card p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <div className="text-xs font-bold uppercase tracking-wide text-muted-faint">Evidence snapshot</div>
          {snapshot ? (
            <div className="mt-1 space-y-0.5">
              <div className="font-mono text-xs font-bold text-ink-2">{snapshot.id}</div>
              <div className="break-all font-mono  text-muted-faint">hash {snapshot.hash}</div>
            </div>
          ) : (
            <p className="mt-1  text-muted">No evidence snapshot is bound to this version yet.</p>
          )}
        </div>
        <div>
          <div className="text-xs font-bold uppercase tracking-wide text-muted-faint">Source documents</div>
          <div className="mt-1 flex items-center gap-2">
            <Pill visual={docMeta} />
            {sourceDocuments.count != null ? (
              <span className="text-xs font-bold text-ink-2">{sourceDocuments.count}</span>
            ) : null}
          </div>
          {sourceDocuments.unavailableReason && (
            <p className="mt-1  text-muted-faint">{sourceDocuments.unavailableReason}</p>
          )}
        </div>
      </div>
    </section>
  );
}

function GoalReadinessRow({ goal }: { goal: EvidenceReadinessGoalWire }) {
  const obsMeta = evidenceStateMeta(goal.observations.state);
  const freshMeta = evidenceStateMeta(goal.freshness.state);
  return (
    <li className="rounded-lg border border-default bg-card p-4">
      <div className="text-sm font-bold text-ink">{goal.statement}</div>
      {!goal.measurementPlan ? (
        <p className="mt-1.5  text-amber-700">No active team-approved measurement plan for this goal.</p>
      ) : (
        <p className="mt-1  text-muted">
          Minimum {goal.measurementPlan.minimumObservations} observation(s) per {goal.measurementPlan.cadence.perPeriod}×{" "}
          {goal.measurementPlan.cadence.period}.
        </p>
      )}
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <Pill visual={obsMeta} />
        <span className="text-xs font-bold text-muted-strong">
          {goal.observations.count != null
            ? `${goal.observations.count}${goal.observations.minimumRequired != null ? ` / ${goal.observations.minimumRequired}` : ""} observation(s)`
            : "count unavailable"}
        </span>
        <Pill visual={freshMeta} />
        {goal.freshness.latestObservedAt && (
          <span className="text-xs text-muted-faint">
            latest {new Date(goal.freshness.latestObservedAt).toLocaleDateString()}
          </span>
        )}
        {goal.excluded.count > 0 && (
          <>
            <Pill visual={EVIDENCE_STATE_META.excluded} />
            <span className="text-xs font-bold text-muted-strong">{goal.excluded.count} excluded observation(s)</span>
          </>
        )}
      </div>
      {(goal.observations.reason || goal.freshness.reason) && (
        <p className="mt-1.5  text-muted-faint">
          {goal.observations.reason}
          {goal.observations.reason && goal.freshness.reason ? " · " : ""}
          {goal.freshness.reason}
        </p>
      )}
    </li>
  );
}

/**
 * Manual assign flow — iep-svc has no `GET` route that lists unassigned
 * observation rows (only the COUNT, via evidence-readiness). A goal picker
 * is populated from the ACTIVE plan's goals (fetched once) so the human only
 * has to know the observation id, not retype the goal id by hand.
 */
function UnlinkedEvidenceQueue({
  goals,
  unlinked,
  onAssigned,
}: {
  goals: EvidenceReadinessGoalWire[];
  unlinked: EvidenceReadinessWire["unlinkedEvidence"];
  onAssigned: () => void;
}) {
  const [observationId, setObservationId] = React.useState("");
  const [goalId, setGoalId] = React.useState("");
  const [otherGoalId, setOtherGoalId] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<
    | { kind: "success"; observationId: string; goalId: string }
    | { kind: "denied"; observationId: string }
    | { kind: "error"; observationId: string; message: string }
    | null
  >(null);

  const effectiveGoalId = goalId === "__other__" ? otherGoalId.trim() : goalId;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!observationId.trim() || !effectiveGoalId) return;
    setBusy(true);
    setResult(null);
    try {
      const res = await assignObservationGoal(observationId.trim(), effectiveGoalId);
      if (res.status === "success") {
        setResult({ kind: "success", observationId: observationId.trim(), goalId: effectiveGoalId });
        setObservationId("");
        onAssigned();
        return;
      }
      // A denied assignment renders id+existence-attempt only — no content,
      // because none was ever fetched for this observation.
      const denied = res.error?.code === "SVC_403" || !!res.error?.message?.toLowerCase().includes("forbidden");
      if (denied) {
        setResult({ kind: "denied", observationId: observationId.trim() });
      } else {
        setResult({ kind: "error", observationId: observationId.trim(), message: res.error?.message ?? "Could not assign this observation." });
      }
    } catch {
      setResult({ kind: "error", observationId: observationId.trim(), message: "Could not reach the canonical IEP plane." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="unlinked-heading" className="rounded-lg border border-default bg-card p-4">
      <h2 id="unlinked-heading" className="text-sm font-bold text-ink">
        Unlinked-evidence queue
      </h2>
      <div className="mt-1.5 flex items-center gap-2">
        {unlinked.count == null ? (
          <span className="rounded-chip bg-surface px-2.5 py-1 text-xs font-bold text-muted">
            unavailable{unlinked.unavailableReason ? ` — ${unlinked.unavailableReason}` : ""}
          </span>
        ) : (
          <span className="rounded-chip bg-surface px-2.5 py-1 text-xs font-bold text-ink-2">
            {unlinked.count} observation(s) recorded with no goal
          </span>
        )}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted-faint">
        Aivo does not yet expose a browsable list of unlinked observation rows — only the count above. Paste the
        observation id (from an evidence citation, intake record, or the source system) below to assign it to a
        goal.
      </p>

      <form onSubmit={submit} className="mt-3 flex flex-wrap items-end gap-2.5">
        <div>
          <label htmlFor="ev-obs-id" className="block text-xs font-bold text-ink-2">
            Observation id
          </label>
          <input
            id="ev-obs-id"
            value={observationId}
            onChange={(e) => setObservationId(e.target.value)}
            placeholder="e.g. 8f14e45f-…"
            className="mt-1 w-64 rounded-input border border-default bg-surface px-2.5 py-1.5 font-mono text-xs text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          />
        </div>
        <div>
          <label htmlFor="ev-goal-id" className="block text-xs font-bold text-ink-2">
            Assign to goal
          </label>
          <select
            id="ev-goal-id"
            value={goalId}
            onChange={(e) => setGoalId(e.target.value)}
            className="mt-1 w-64 rounded-input border border-default bg-surface px-2.5 py-1.5 text-xs text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            <option value="">Select a goal…</option>
            {goals.map((g) => (
              <option key={g.goalId} value={g.goalId}>
                {g.statement.length > 48 ? `${g.statement.slice(0, 48)}…` : g.statement}
              </option>
            ))}
            <option value="__other__">Other goal id…</option>
          </select>
        </div>
        {goalId === "__other__" && (
          <div>
            <label htmlFor="ev-goal-id-other" className="block text-xs font-bold text-ink-2">
              Goal id
            </label>
            <input
              id="ev-goal-id-other"
              value={otherGoalId}
              onChange={(e) => setOtherGoalId(e.target.value)}
              placeholder="goal id"
              className="mt-1 w-56 rounded-input border border-default bg-surface px-2.5 py-1.5 font-mono text-xs text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            />
          </div>
        )}
        <button
          type="submit"
          disabled={busy || !observationId.trim() || !effectiveGoalId}
          className="rounded-input bg-action px-3.5 py-2 text-xs font-bold text-white disabled:opacity-50"
        >
          {busy ? "Assigning…" : "Assign"}
        </button>
      </form>

      {result?.kind === "success" && (
        <p role="status" className="mt-2.5 text-xs font-bold text-emerald-700">
          Assigned observation {result.observationId.slice(0, 8)}… to goal {result.goalId.slice(0, 8)}…
        </p>
      )}
      {result?.kind === "denied" && (
        <div role="alert" className="mt-2.5 flex items-center gap-2">
          <Pill visual={EVIDENCE_STATE_META.denied} />
          <span className="font-mono text-xs text-muted-strong">{result.observationId}</span>
          <span className="text-xs text-muted-faint">— existence not confirmed, no content was fetched or shown</span>
        </div>
      )}
      {result?.kind === "error" && (
        <p role="alert" className="mt-2.5 text-xs font-bold text-error">
          {result.message}
        </p>
      )}
    </section>
  );
}

function AgentReviewNote({ learnerId }: { learnerId: string }) {
  return (
    <section className="rounded-lg border border-dashed border-default bg-surface p-4">
      <div className="flex items-center gap-2">
        <Sparkles className="size-4 text-ink-2" aria-hidden />
        <h2 className="text-sm font-bold text-ink">Need more detail on one goal?</h2>
      </div>
      <p className="mt-1 text-xs text-muted-faint">
        Open the{" "}
        <a
          href={`/learners/${encodeURIComponent(learnerId)}/iep/agent?mode=missing_evidence_review`}
          className="font-bold text-ink-2 underline underline-offset-2"
        >
          IEP Agent&apos;s missing-evidence review
        </a>{" "}
        for a cited walkthrough of every gap shown above.
      </p>
    </section>
  );
}
