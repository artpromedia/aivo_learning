"use client";

import { useCallback, useEffect, useState } from "react";
import { bffGet, bffMutate } from "@/lib/platform-api/client";

type Qualification =
  | "certified_teacher"
  | "sped_specialist"
  | "speech_language_pathologist"
  | "family_engagement_specialist"
  | "curriculum_specialist";

type ReviewGroup = {
  id: string;
  label: string;
  anyOf: Qualification[];
  subjectKey?: string;
};

type Approval = {
  reviewerName: string;
  qualification: Qualification;
  qualificationDetail: string;
  reviewedAt: string;
};

type ReviewItem = {
  kind: "scored_lesson_forms";
  key: string;
  version: number;
  title: string;
  digest: string;
  intendedUse: string;
  requiredGroups: ReviewGroup[];
  checklist: string[];
  content: unknown;
  review: {
    status: string;
    satisfiedGroups: string[];
    missingGroups: string[];
    approvals: Approval[];
    changesRequested: Array<{ reviewerName: string; notes: string | null; reviewedAt: string }>;
  };
  latestDecisions: Array<{ reviewerId: string; decision: "approved" | "changes_requested"; reviewedAt: string }>;
};

type QueueGroup = {
  groupId: string;
  label: string;
  state: "assigned" | "unassigned" | "no_qualified_reviewer" | "escalated";
  assignment: { id: string; reviewerId: string; leaseExpiresAt: string; attempt: number } | null;
  eligibleReviewers: number;
  expiredLeases: number;
};

type QueueItem = {
  kind: "scored_lesson_forms";
  key: string;
  version: number;
  digest: string;
  title: string;
  groups: QueueGroup[];
};

type Reviewer = {
  reviewerId: string;
  reviewerName: string;
  qualifications: Qualification[];
  qualificationDetail: string;
  subjectKeys: string[];
  active: boolean;
};

type ReviewForm = {
  reviewerId: string;
  qualification: Qualification | "";
  reviewedAt: string;
  reason: string;
  clientRequestId: string;
  requestSignature: string;
};

type Assignment = {
  reviewerId: string;
  reason: string;
};

type ReviewQueueResponse = { queue: QueueItem[] };
type ReviewItemsResponse = { items: ReviewItem[] };
type ReviewersResponse = { reviewers: Reviewer[] };

const STALE_REVIEW_COPY = "This lesson changed after it was reviewed. Review the new version.";
const EMPTY_REVIEW_FORM: ReviewForm = {
  reviewerId: "",
  qualification: "",
  reviewedAt: "",
  reason: "",
  clientRequestId: "",
  requestSignature: "",
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function StructuredValue({ value }: { value: unknown }) {
  if (Array.isArray(value)) {
    return (
      <ol className="list-decimal space-y-1 pl-5">
        {value.map((entry, index) => <li key={index}><StructuredValue value={entry} /></li>)}
      </ol>
    );
  }
  const record = asRecord(value);
  if (record) {
    return (
      <dl className="space-y-1">
        {Object.entries(record).map(([key, entry]) => (
          <div key={key} className="grid gap-1 sm:grid-cols-[9rem_minmax(0,1fr)]">
            <dt className="font-semibold">{key}</dt>
            <dd className="min-w-0 break-words"><StructuredValue value={entry} /></dd>
          </div>
        ))}
      </dl>
    );
  }
  return <span className="whitespace-pre-wrap">{value === null ? "null" : String(value)}</span>;
}

function ReviewStepView({ step, label }: { step: Record<string, unknown>; label: string }) {
  const reteach = asRecord(step.misconceptionReteach);
  const reteachSteps = asArray(reteach?.steps).map(asRecord).filter((entry): entry is Record<string, unknown> => entry !== null);
  const evidenceForm = asRecord(step.evidenceForm);
  const id = typeof step.id === "string" ? ` · ${step.id}` : "";
  return (
    <>
      <article className="rounded-lg border border-plane-200 p-3">
        <h5 className="font-semibold">{label}{id}</h5>
        <div data-testid="lesson-review-step-prompt" className="mt-2 whitespace-pre-wrap text-sm">
          {step.prompt === undefined ? "" : <StructuredValue value={step.prompt} />}
        </div>
        {evidenceForm ? (
          <section className="mt-3">
            <h6 className="font-semibold">Evidence form served on this step</h6>
            <StructuredValue value={evidenceForm} />
          </section>
        ) : null}
      </article>
      {reteachSteps.map((reteachStep, index) => (
        <ReviewStepView key={`${label}-reteach-${index}`} step={reteachStep} label={`${label} · misconception reteach ${index + 1}`} />
      ))}
    </>
  );
}

function StructuredReviewerCopy({ content }: { content: unknown }) {
  const copy = asRecord(content);
  const lesson = asRecord(copy?.lesson);
  const reserve = asRecord(copy?.reserve);
  const definitions = asArray(copy?.constructedResponses);
  const steps = asArray(lesson?.steps).map(asRecord).filter((entry): entry is Record<string, unknown> => entry !== null);
  const recheck = asArray(reserve?.recheck).map(asRecord).filter((entry): entry is Record<string, unknown> => entry !== null);
  const delayed = asArray(reserve?.delayed).map(asRecord).filter((entry): entry is Record<string, unknown> => entry !== null);
  return (
    <div data-testid="lesson-review-structured-copy" className="space-y-4">
      <section className="space-y-2">
        <h4 className="font-semibold">Lesson steps</h4>
        {steps.map((step, index) => <ReviewStepView key={`lesson-${index}`} step={step} label={`Lesson step ${index + 1}`} />)}
      </section>
      {recheck.length > 0 ? (
        <section className="space-y-2">
          <h4 className="font-semibold">Reserve recheck steps</h4>
          {recheck.map((step, index) => <ReviewStepView key={`recheck-${index}`} step={step} label={`Reserve recheck ${index + 1}`} />)}
        </section>
      ) : null}
      {delayed.length > 0 ? (
        <section className="space-y-2">
          <h4 className="font-semibold">Delayed steps</h4>
          {delayed.map((step, index) => <ReviewStepView key={`delayed-${index}`} step={step} label={`Delayed step ${index + 1}`} />)}
        </section>
      ) : null}
      {definitions.length > 0 ? (
        <section className="space-y-2">
          <h4 className="font-semibold">Evidence form definitions, checks and cues</h4>
          {definitions.map((definition, index) => (
            <article key={index} className="rounded-lg border border-plane-200 p-3">
              <StructuredValue value={definition} />
            </article>
          ))}
        </section>
      ) : null}
    </div>
  );
}

function resultCode(result: unknown): string {
  if (!result || typeof result !== "object") return "";
  const value = result as { code?: unknown; error?: unknown };
  return String(value.code ?? value.error ?? "");
}

function currentDigest(result: unknown): { version: number; digest: string } | null {
  if (!result || typeof result !== "object") return null;
  const current = asRecord((result as { current?: unknown }).current);
  return typeof current?.version === "number" && typeof current.digest === "string"
    ? { version: current.version, digest: current.digest }
    : null;
}

function refusalCopy(result: unknown): string {
  const code = resultCode(result);
  switch (code.toLowerCase()) {
    case "review_digest_mismatch":
      return STALE_REVIEW_COPY;
    case "content_item_not_found":
      return "This lesson is no longer in the review list. Reload.";
    case "idempotency_key_conflict":
      return "This request ID was used for a different review. A new ID is ready; submit again.";
    case "reason_required":
      return "A reason is required before this action can be completed.";
    case "assignment_held_by_other":
      return "This review is assigned to another reviewer. Release the assignment before reviewing.";
    case "no_qualified_reviewer":
      return "No qualified reviewer is available for this group.";
    case "reviewer_not_eligible":
      return "That reviewer is not eligible for this lesson and group.";
    case "group_not_pending":
      return "This reviewer group is no longer pending. Reload the current review state.";
    case "assignment_not_active":
      return "This assignment is no longer active. Reload the current review state.";
    case "invalid_review":
      return "Complete every required reviewer and decision field.";
    case "invalid_assignment":
      return "The assignment details are invalid. Reload the current review state.";
    case "http_401":
    case "session_expired":
      return "Your session has expired. Sign in again, then retry.";
    case "http_403":
    case "platform_admin_required":
      return "Your account cannot manage lesson reviews.";
    case "network":
    case "http_503":
      return "The lesson review service is unavailable. Retry.";
    default:
      return "The request could not be completed. Reload the current review state and retry.";
  }
}

function groupApprovals(item: ReviewItem, group: ReviewGroup): Approval[] {
  return item.review.approvals.filter((approval) => group.anyOf.includes(approval.qualification));
}

function queueKey(item: Pick<QueueItem, "key" | "version" | "digest">): string {
  return `${item.key}|${item.version}|${item.digest}`;
}

function gradeBand(item: ReviewItem): string | null {
  if (!item.content || typeof item.content !== "object") return null;
  const value = (item.content as Record<string, unknown>).gradeBand;
  return typeof value === "string" || typeof value === "number" ? String(value) : null;
}

function makeClientRequestId(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `review:${Date.now()}:${Math.random().toString(36).slice(2)}`;
}

export function LessonContentReviewClient({ canManage }: { canManage: boolean }) {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [items, setItems] = useState<ReviewItem[]>([]);
  const [reviewers, setReviewers] = useState<Reviewer[]>([]);
  const [selectedKey, setSelectedKey] = useState("");
  const [forms, setForms] = useState<Record<string, ReviewForm>>({});
  const [assignments, setAssignments] = useState<Record<string, Assignment>>({});
  const [loading, setLoading] = useState(true);
  const [reviewersUnavailable, setReviewersUnavailable] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [mismatchReloaded, setMismatchReloaded] = useState("");
  const [mismatchCurrent, setMismatchCurrent] = useState<{ version: number; digest: string } | null>(null);

  const load = useCallback(async (preserveMessages = false) => {
    setLoading(true);
    if (!preserveMessages) {
      setError("");
      setNotice("");
      setMismatchCurrent(null);
    }
    const [queueRead, itemsRead, reviewerRead] = await Promise.all([
      bffGet<ReviewQueueResponse>(
        "learning/api/learning/content-reviews/queue?kind=scored_lesson_forms",
        () => null,
      ),
      bffGet<ReviewItemsResponse>("learning/api/learning/content-reviews/items", () => null),
      canManage
        ? bffGet<ReviewersResponse>("learning/api/learning/content-reviewers", () => null)
        : null,
    ]);
    if (queueRead.status !== "success" || itemsRead.status !== "success") {
      setError(refusalCopy(queueRead.status !== "success" ? queueRead : itemsRead));
      setLoading(false);
      return;
    }
    const nextQueue = queueRead.data.queue.filter((item) => item.kind === "scored_lesson_forms");
    setQueue(nextQueue);
    setItems(itemsRead.data.items.filter((item) => item.kind === "scored_lesson_forms"));
    if (reviewerRead?.status === "success") {
      setReviewers(reviewerRead.data.reviewers.filter((reviewer) => reviewer.active));
      setReviewersUnavailable(false);
    } else {
      setReviewers([]);
      setReviewersUnavailable(canManage);
    }
    setSelectedKey((current) =>
      current && nextQueue.some((item) => queueKey(item) === current)
        ? current
        : nextQueue[0]
          ? queueKey(nextQueue[0])
          : "",
    );
    setLoading(false);
  }, [canManage]);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = queue.find((item) => queueKey(item) === selectedKey) ?? queue[0] ?? null;
  const currentCopy = selected
    ? items.find((candidate) =>
        candidate.key === selected.key &&
        candidate.version === selected.version,
      ) ?? null
    : null;
  const item = selected
    ? items.find((candidate) =>
        candidate.key === selected.key &&
        candidate.version === selected.version &&
        candidate.digest === selected.digest,
      ) ?? null
    : null;
  const mismatchKey = selected && currentCopy && currentCopy.digest !== selected.digest
    ? `${queueKey(selected)}:${currentCopy.digest}`
    : "";
  useEffect(() => {
    if (!mismatchKey) {
      setMismatchReloaded("");
      return;
    }
    setError(STALE_REVIEW_COPY);
    if (mismatchReloaded !== mismatchKey) {
      setMismatchReloaded(mismatchKey);
      void load(true);
    }
  }, [load, mismatchKey, mismatchReloaded]);

  const updateReviewForm = (formKey: string, field: keyof ReviewForm, value: string) => {
    setForms((current) => {
      const form = current[formKey] ?? EMPTY_REVIEW_FORM;
      return {
        ...current,
        [formKey]: {
          ...form,
          [field]: value,
          clientRequestId: makeClientRequestId(),
          requestSignature: "",
        },
      };
    });
  };

  const selectReviewer = (formKey: string, reviewerId: string) => {
    setForms((current) => {
      const form = current[formKey] ?? EMPTY_REVIEW_FORM;
      return {
        ...current,
        [formKey]: {
          ...form,
          reviewerId,
          qualification: "",
          clientRequestId: makeClientRequestId(),
          requestSignature: "",
        },
      };
    });
  };

  const updateAssignment = (formKey: string, field: keyof Assignment, value: string) => {
    setAssignments((current) => ({
      ...current,
      [formKey]: { ...(current[formKey] ?? { reviewerId: "", reason: "" }), [field]: value },
    }));
  };

  const submitReview = async (
    group: ReviewGroup,
    reviewer: Reviewer | null,
    decision: "approved" | "changes_requested",
  ) => {
    if (!selected || !item) return;
    const formKey = `${queueKey(selected)}:${group.id}`;
    const form = forms[formKey] ?? EMPTY_REVIEW_FORM;
    if (selected.digest !== item.digest || selected.version !== item.version) {
      setError(STALE_REVIEW_COPY);
      await load(true);
      return;
    }
    if (reviewersUnavailable) {
      setError("Reviewer list unavailable. Retry.");
      return;
    }
    if (!reviewer || !form.qualification || !group.anyOf.includes(form.qualification) ||
        !reviewer.qualifications.includes(form.qualification) || !form.reviewedAt || !form.reason.trim()) {
      setError("Complete every required reviewer and decision field.");
      return;
    }
    const reviewedAt = new Date(form.reviewedAt);
    if (!Number.isFinite(reviewedAt.getTime())) {
      setError("Enter a valid review date and time.");
      return;
    }
    const reviewerAlreadyApproved = item.latestDecisions.some(
      (latest) => latest.reviewerId === reviewer.reviewerId && latest.decision === "approved",
    );
    if (decision === "approved" && reviewerAlreadyApproved) {
      setError("A different reviewer must give this approval.");
      return;
    }
    const signature = JSON.stringify({
      item: queueKey(selected),
      reviewer: {
        id: reviewer.reviewerId,
        name: reviewer.reviewerName,
        qualification: form.qualification,
        qualificationDetail: reviewer.qualificationDetail,
      },
      decision,
      reviewedAt: reviewedAt.toISOString(),
      reason: form.reason.trim(),
    });
    const clientRequestId = form.requestSignature === signature && form.clientRequestId
      ? form.clientRequestId
      : makeClientRequestId();
    setForms((current) => ({
      ...current,
      [formKey]: {
        ...(current[formKey] ?? form),
        clientRequestId,
        requestSignature: signature,
      },
    }));
    setBusy(`${group.id}:${decision}`);
    setError("");
    setNotice("");
    setMismatchCurrent(null);
    const result = await bffMutate(
      "POST",
      "learning/api/learning/content-reviews",
      {
        clientRequestId,
        contentKind: item.kind,
        contentKey: item.key,
        contentVersion: item.version,
        contentDigest: item.digest,
        reviewer: {
          id: reviewer.reviewerId,
          name: reviewer.reviewerName,
          qualification: form.qualification,
          qualificationDetail: reviewer.qualificationDetail,
        },
        decision,
        reviewedAt: reviewedAt.toISOString(),
        notes: form.reason.trim(),
      },
    );
    setBusy(null);
    if (result.status !== "success") {
      const message = refusalCopy(result);
      setError(message);
      if (resultCode(result).toLowerCase() === "idempotency_key_conflict") {
        setForms((current) => ({
          ...current,
          [formKey]: {
            ...(current[formKey] ?? form),
            clientRequestId: makeClientRequestId(),
            requestSignature: signature,
          },
        }));
      }
      if (message === STALE_REVIEW_COPY) {
        await load(true);
        setMismatchCurrent(currentDigest(result));
      } else if (resultCode(result).toLowerCase() === "content_item_not_found") {
        await load(true);
      }
      return;
    }
    setForms((current) => ({
      ...current,
      [formKey]: {
        ...(current[formKey] ?? form),
        clientRequestId: makeClientRequestId(),
        requestSignature: "",
      },
    }));
    setNotice("Review recorded. Reloading the current server state.");
    await load(true);
  };

  const assign = async (group: ReviewGroup, queueGroup: QueueGroup) => {
    if (!selected) return;
    const form = assignments[`${queueKey(selected)}:${group.id}`] ?? { reviewerId: "", reason: "" };
    if (!form.reviewerId) {
      setError("Choose a reviewer before assigning this group.");
      return;
    }
    setBusy(`${group.id}:assign`);
    setError("");
    setNotice("");
    const result = await bffMutate(
      "POST",
      "learning/api/learning/content-reviews/assignments",
      {
        contentKind: selected.kind,
        contentKey: selected.key,
        groupId: queueGroup.groupId,
        reviewerId: form.reviewerId,
      },
    );
    setBusy(null);
    if (result.status !== "success") {
      setError(refusalCopy(result));
      return;
    }
    setNotice("Reviewer assignment recorded.");
    await load(true);
  };

  const release = async (group: ReviewGroup, queueGroup: QueueGroup) => {
    if (!selected) return;
    const reason = (assignments[`${queueKey(selected)}:${group.id}`]?.reason ?? "").trim();
    if (!queueGroup.assignment || reason.length < 3) {
      setError("Enter a reason of at least three characters to release the assignment.");
      return;
    }
    setBusy(`${group.id}:release`);
    setError("");
    setNotice("");
    const result = await bffMutate(
      "POST",
      `learning/api/learning/content-reviews/assignments/${encodeURIComponent(queueGroup.assignment.id)}/release`,
      { reason },
    );
    setBusy(null);
    if (result.status !== "success") {
      setError(refusalCopy(result));
      return;
    }
    setNotice("Reviewer assignment released.");
    await load(true);
  };

  return (
    <section aria-labelledby="lesson-review-heading" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="lesson-review-heading" className="text-lg font-bold text-ink">Lesson content review</h2>
          <p className="text-sm text-slate-600">Review the exact server-returned lesson copy and its fingerprint.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className="rounded-lg border px-3 py-2 text-sm font-semibold disabled:opacity-50">
          {loading ? "Loading…" : "Retry / reload"}
        </button>
      </div>
      {error ? <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{error}</p> : null}
      {notice ? <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">{notice}</p> : null}
      {mismatchCurrent ? (
        <p role="status" data-testid="lesson-review-current-fingerprint" className="rounded-lg bg-amber-50 px-3 py-2 text-sm">
          Current version: {mismatchCurrent.version} · New fingerprint: <code className="break-all">{mismatchCurrent.digest}</code>
        </p>
      ) : null}
      {loading && queue.length === 0 ? <p role="status">Loading the review queue…</p> : null}
      {!loading && !error && queue.length === 0 ? <p role="status">No lessons are awaiting review.</p> : null}
      {queue.length > 0 ? (
        <div className="grid gap-4 xl:grid-cols-[minmax(16rem,0.8fr)_minmax(0,1.6fr)]">
          <nav aria-label="Lessons awaiting review" className="space-y-2">
            {queue.map((candidate) => {
              const candidateItem = items.find((entry) =>
                entry.key === candidate.key &&
                entry.version === candidate.version &&
                entry.digest === candidate.digest,
              );
              const candidateGrade = candidateItem ? gradeBand(candidateItem) : null;
              return (
                <button
                  key={queueKey(candidate)}
                  type="button"
                  aria-current={selectedKey === queueKey(candidate) ? "true" : undefined}
                  onClick={() => setSelectedKey(queueKey(candidate))}
                  className={`block w-full rounded-xl border p-3 text-left ${selectedKey === queueKey(candidate) ? "border-aivo-primary bg-indigo-50" : "border-plane-200 bg-white"}`}
                >
                  <span className="block font-semibold text-ink">{candidate.title}</span>
                  <span className="mt-1 block text-xs text-slate-600">Lesson ID: {candidate.key}</span>
                  <span className="block text-xs text-slate-600">Grade: {candidateGrade ?? "Not present in reviewer copy"}</span>
                  <span className="block text-xs text-slate-600">Version {candidate.version} · Fingerprint {candidate.digest.slice(0, 16)}</span>
                  {candidateItem ? candidateItem.requiredGroups.map((group) => {
                    const approvals = groupApprovals(candidateItem, group);
                    const satisfied = candidateItem.review.satisfiedGroups.includes(group.id);
                    return (
                      <span key={group.id} className="mt-1 block text-xs text-slate-600">
                        {group.label}: {satisfied && approvals.length ? `Approved by ${approvals.map((approval) => approval.reviewerName).join(", ")}` : "Approval pending"}
                      </span>
                    );
                  }) : <span className="block text-xs text-amber-800">Reviewer copy unavailable; retry the read.</span>}
                </button>
              );
            })}
          </nav>
          <div className="min-w-0 space-y-4">
            {!item ? (
              <p role="alert">The reviewer copy for this queue entry is unavailable. Reload before reviewing.</p>
            ) : (
              <>
                <article className="rounded-xl border border-plane-200 bg-white p-4">
                  <h3 className="font-heading text-lg font-bold text-ink">{item.title}</h3>
                  <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
                    <div><dt className="font-semibold">Lesson ID</dt><dd>{item.key}</dd></div>
                    <div><dt className="font-semibold">Grade</dt><dd>{gradeBand(item) ?? "Not present in reviewer copy"}</dd></div>
                    <div><dt className="font-semibold">Version</dt><dd>{item.version}</dd></div>
                    <div><dt className="font-semibold">Fingerprint</dt><dd><code data-testid="lesson-review-fingerprint" className="break-all">{item.digest}</code></dd></div>
                  </dl>
                  <p className="mt-3 text-sm text-slate-700">{item.intendedUse}</p>
                  <div className="mt-4">
                    <h4 className="font-semibold">Required checks</h4>
                    <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
                      {item.checklist.map((check, index) => <li key={index}>{check}</li>)}
                    </ul>
                  </div>
                  <div className="mt-4">
                    <h4 className="font-semibold">Scored lesson as served</h4>
                    <StructuredReviewerCopy content={item.content} />
                  </div>
                  <details open className="mt-4">
                    <summary className="cursor-pointer font-semibold">Exact served JSON</summary>
                    <pre data-testid="lesson-review-copy" className="mt-2 max-h-[32rem] overflow-auto rounded-lg bg-slate-50 p-3 text-xs">{JSON.stringify(item.content, null, 2) ?? "null"}</pre>
                  </details>
                  {item.review.changesRequested.length > 0 ? (
                    <div className="mt-3 rounded-lg bg-amber-50 p-3 text-sm">
                      <h4 className="font-semibold">Changes requested</h4>
                      {item.review.changesRequested.map((change, index) => <p key={index}>{change.reviewerName}: {change.notes ?? "No note recorded."}</p>)}
                    </div>
                  ) : null}
                </article>

                <section aria-label="Review decisions" className="space-y-3">
                  {canManage ? <h3 className="font-heading text-lg font-bold text-ink">Record a review</h3> : null}
                  {!canManage ? <p className="rounded-lg bg-amber-50 p-3 text-sm">Your account has read-only access to lesson reviews.</p> : null}
                  {item.requiredGroups.map((group) => {
                    const groupFormKey = `${queueKey(selected)}:${group.id}`;
                    const queueGroup = selected.groups.find((entry) => entry.groupId === group.id);
                    const approvals = groupApprovals(item, group);
                    const satisfied = item.review.satisfiedGroups.includes(group.id);
                    const form = forms[groupFormKey] ?? EMPTY_REVIEW_FORM;
                    const assignForm = assignments[groupFormKey] ?? { reviewerId: "", reason: "" };
                    const candidates = reviewers.filter((reviewer) =>
                      reviewer.active &&
                      reviewer.qualifications.some((qualification) => group.anyOf.includes(qualification)) &&
                      (!group.subjectKey || reviewer.subjectKeys.includes(group.subjectKey)),
                    );
                    const selectedReviewer = candidates.find((reviewer) => reviewer.reviewerId === form.reviewerId) ?? null;
                    const qualifications = selectedReviewer
                      ? selectedReviewer.qualifications.filter((qualification) => group.anyOf.includes(qualification))
                      : [];
                    const reviewerAlreadyApproved = !!selectedReviewer && item.latestDecisions.some(
                      (latest) => latest.reviewerId === selectedReviewer.reviewerId && latest.decision === "approved",
                    );
                    const missing = item.review.missingGroups.includes(group.id);
                    return (
                      <article key={group.id} data-testid={`review-group-${group.id}`} className="rounded-xl border border-plane-200 bg-white p-4">
                        <h4 className="font-semibold">{group.label}</h4>
                        <p className="mt-1 text-sm">{satisfied && approvals.length ? `Approved by ${approvals.map((approval) => `${approval.reviewerName} (${approval.qualification})`).join(", ")}` : "Approval pending"}</p>
                        {queueGroup ? (
                          <div className="mt-3 rounded-lg bg-slate-50 p-3">
                            <h5 className="font-semibold">Assignment · {queueGroup.state.replaceAll("_", " ")}</h5>
                            {queueGroup.assignment ? (
                              <>
                                <p className="text-sm">Reviewer {queueGroup.assignment.reviewerId} · lease through {queueGroup.assignment.leaseExpiresAt}</p>
                                {canManage ? (
                                  <>
                                    <label className="mt-2 block text-sm">Reason to release
                                      <input
                                        value={assignForm.reason}
                                        onChange={(event) => updateAssignment(groupFormKey, "reason", event.target.value)}
                                        className="mt-1 block w-full rounded border px-2 py-1"
                                      />
                                    </label>
                                    <button type="button" disabled={busy !== null} onClick={() => void release(group, queueGroup)} className="mt-2 rounded-lg border px-3 py-1.5 text-sm font-semibold disabled:opacity-50">
                                      {busy === `${group.id}:release` ? "Releasing…" : "Release assignment"}
                                    </button>
                                  </>
                                ) : null}
                              </>
                            ) : queueGroup.state === "no_qualified_reviewer" ? (
                              <p className="text-sm">No qualified reviewer is available for this group.</p>
                            ) : queueGroup.state === "escalated" ? (
                              <p className="text-sm">This review lease has expired repeatedly and is escalated.</p>
                            ) : canManage ? (
                              <>
                                <label className="mt-2 block text-sm">Assign reviewer
                                  <select
                                    value={assignForm.reviewerId}
                                    onChange={(event) => updateAssignment(groupFormKey, "reviewerId", event.target.value)}
                                    className="mt-1 block w-full rounded border px-2 py-1"
                                  >
                                    <option value="">Choose a reviewer</option>
                                    {candidates.map((reviewer) => <option key={reviewer.reviewerId} value={reviewer.reviewerId}>{reviewer.reviewerName} · {reviewer.reviewerId}</option>)}
                                  </select>
                                </label>
                                {reviewersUnavailable ? <p role="alert" className="mt-2 text-sm text-amber-800">Reviewer list unavailable. Retry.</p> : null}
                                <button type="button" disabled={busy !== null || reviewersUnavailable || !assignForm.reviewerId} onClick={() => void assign(group, queueGroup)} className="mt-2 rounded-lg border px-3 py-1.5 text-sm font-semibold disabled:opacity-50">
                                  {busy === `${group.id}:assign` ? "Assigning…" : "Assign reviewer"}
                                </button>
                              </>
                            ) : null}
                          </div>
                        ) : null}
                        {canManage && missing ? (
                          <>
                          {reviewersUnavailable ? <p role="alert" className="mt-3 text-sm font-semibold text-amber-800">Reviewer list unavailable. Retry.</p> : null}
                          <fieldset disabled={busy !== null || reviewersUnavailable} className="mt-4 space-y-2 disabled:opacity-60">
                            <legend className="font-semibold">Review details</legend>
                            <label className="block text-sm">Reviewer
                              <select value={form.reviewerId} onChange={(event) => selectReviewer(groupFormKey, event.target.value)} className="mt-1 block w-full rounded border px-2 py-1">
                                <option value="">Choose reviewer</option>
                                {candidates.map((reviewer) => <option key={reviewer.reviewerId} value={reviewer.reviewerId}>{reviewer.reviewerName} · {reviewer.reviewerId}</option>)}
                              </select>
                            </label>
                            {selectedReviewer ? (
                              <dl className="grid gap-1 text-sm sm:grid-cols-2">
                                <div><dt className="font-semibold">Reviewer name</dt><dd>{selectedReviewer.reviewerName}</dd></div>
                                <div><dt className="font-semibold">Qualification detail</dt><dd>{selectedReviewer.qualificationDetail}</dd></div>
                              </dl>
                            ) : null}
                            <label className="block text-sm">Reviewer qualification
                              <select value={form.qualification} disabled={!selectedReviewer} onChange={(event) => updateReviewForm(groupFormKey, "qualification", event.target.value as Qualification | "")} className="mt-1 block w-full rounded border px-2 py-1 disabled:opacity-60">
                                <option value="">Choose a qualification</option>
                                {qualifications.map((qualification) => <option key={qualification} value={qualification}>{qualification.replaceAll("_", " ")}</option>)}
                              </select>
                            </label>
                            <label className="block text-sm">Reviewed at
                              <input type="datetime-local" value={form.reviewedAt} onChange={(event) => updateReviewForm(groupFormKey, "reviewedAt", event.target.value)} className="mt-1 block w-full rounded border px-2 py-1" />
                            </label>
                            <label className="block text-sm">Reason / review notes
                              <textarea value={form.reason} onChange={(event) => updateReviewForm(groupFormKey, "reason", event.target.value)} rows={3} className="mt-1 block w-full rounded border px-2 py-1" />
                            </label>
                            {reviewerAlreadyApproved ? <p className="text-sm font-semibold text-amber-800">A different reviewer must give this approval.</p> : null}
                            <div className="flex flex-wrap gap-2">
                              <button type="button" disabled={busy !== null || reviewersUnavailable || reviewerAlreadyApproved} onClick={() => void submitReview(group, selectedReviewer, "approved")} className="rounded-lg bg-aivo-primary px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
                                {busy === `${group.id}:approved` ? "Submitting…" : "Approve"}
                              </button>
                              <button type="button" disabled={busy !== null || reviewersUnavailable} onClick={() => void submitReview(group, selectedReviewer, "changes_requested")} className="rounded-lg border px-3 py-2 text-sm font-semibold disabled:opacity-50">
                                {busy === `${group.id}:changes_requested` ? "Submitting…" : "Request changes"}
                              </button>
                            </div>
                          </fieldset>
                          </>
                        ) : null}
                      </article>
                    );
                  })}
                </section>
              </>
            )}
            {currentCopy && !item && !mismatchKey ? <p role="alert">The current lesson item is not on the review queue. Reload before submitting a decision.</p> : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
