import type { Result, Learner } from "@/lib/contracts/types";
import { resolveEnrolledGrade } from "@/lib/onboarding/exact-grade";
import { createLearner, updateLearner, type LearnerProfileUpdate } from "./index";
import { mintOperationKey } from "./operation-key";
import { isSameUnsavedChild } from "./pending-learner-create";

export type CreateLearnerBody = Omit<Parameters<typeof createLearner>[0], "idempotencyKey">;

export interface PendingLearnerCreate {
  key: string;
  body: CreateLearnerBody;
  /**
   * Set on a record read back from storage after a reload
   * (./pending-learner-create.ts). The form was empty again, so the draft now
   * on it may be another child: a restored record is replayed only for the
   * same child.
   */
  restored?: boolean;
}

export function isUncertainLearnerCreate(result: Result<unknown>): boolean {
  if (result.status !== "error" || !result.error) return false;
  const { code, retryable, details } = result.error;
  return code === "NETWORK"
    || code === "REQUEST_TIMEOUT"
    || code === "IDENTITY_UNAVAILABLE"
    || retryable === true
    || details?.retryable === true;
}

export type LearnerCreateCorrection =
  | "firstName"
  | "grade"
  | "dateOfBirth"
  | "iep"
  | "zipCode"
  | "country"
  | "region"
  | "lastName";

export interface LearnerCreateSubmission {
  result: Result<Learner>;
  pending: PendingLearnerCreate | null;
  /** Edits made after an uncertain save that could not be written to the adopted learner. */
  unappliedCorrections?: LearnerCreateCorrection[];
}

const UPDATABLE: readonly LearnerCreateCorrection[] = ["firstName", "grade", "dateOfBirth", "zipCode", "country"];

function changedFields(before: CreateLearnerBody, after: CreateLearnerBody): LearnerCreateCorrection[] {
  const keys: LearnerCreateCorrection[] = ["firstName", "lastName", "grade", "dateOfBirth", "iep", "zipCode", "country", "region"];
  return keys.filter((k) => (before[k] ?? "") !== (after[k] ?? ""));
}

/**
 * The replayed save landed, so the learner already exists: write the parent's
 * later edits onto it instead of creating a second child.
 */
async function applyCorrections(
  learnerId: string,
  before: CreateLearnerBody,
  after: CreateLearnerBody,
  update: typeof updateLearner | undefined,
): Promise<LearnerCreateCorrection[]> {
  const changed = changedFields(before, after);
  if (changed.length === 0) return [];
  const patch: LearnerProfileUpdate = {};
  if (changed.includes("firstName")) patch.name = after.firstName;
  if (changed.includes("dateOfBirth") && after.dateOfBirth) patch.dateOfBirth = after.dateOfBirth;
  if (changed.includes("zipCode") || changed.includes("country")) {
    if (after.zipCode) patch.location = { zip: after.zipCode };
    else if (after.country) patch.location = { country: after.country };
  }
  if (changed.includes("grade")) {
    const resolved = resolveEnrolledGrade(after.grade);
    if (resolved.kind === "exact" || resolved.kind === "legacy_band") patch.gradeLevel = resolved.gradeLevel;
  }
  const carried: Partial<Record<LearnerCreateCorrection, unknown>> = {
    firstName: patch.name,
    grade: patch.gradeLevel,
    dateOfBirth: patch.dateOfBirth,
    zipCode: patch.location,
    country: patch.location,
  };
  const writable = changed.filter((k) => UPDATABLE.includes(k) && carried[k] !== undefined);
  const unwritable = changed.filter((k) => !writable.includes(k));
  if (writable.length === 0) return unwritable;
  const res = await (update ?? updateLearner)(learnerId, patch);
  return res.status === "success" ? unwritable : changed;
}

export async function submitLearnerCreate(
  pending: PendingLearnerCreate | null,
  body: CreateLearnerBody,
  create: typeof createLearner = createLearner,
  update?: typeof updateLearner,
): Promise<LearnerCreateSubmission> {
  // On an open page the pending save belongs to the draft on screen, and an
  // edit is a correction to it. A record restored after a reload has no such
  // tie: it is replayed for the same child only, and dropped for any other,
  // so a second child is never deduplicated into the first.
  if (pending?.restored && !isSameUnsavedChild(pending.body, body)) pending = null;
  if (pending) {
    const result = await create({ ...pending.body, idempotencyKey: pending.key });
    if (result.status === "success") {
      const unapplied = result.data?.id ? await applyCorrections(result.data.id, pending.body, body, update) : [];
      return unapplied.length ? { result, pending: null, unappliedCorrections: unapplied } : { result, pending: null };
    }
    // Replayed from this page now: from here it is this page's own pending save.
    if (isUncertainLearnerCreate(result)) return { result, pending: pending.restored ? { key: pending.key, body: pending.body } : pending };
    if (JSON.stringify(body) === JSON.stringify(pending.body)) return { result, pending: null };
  }

  const next: PendingLearnerCreate = {
    key: mintOperationKey("learner-create"),
    body: { ...body },
  };
  const result = await create({ ...next.body, idempotencyKey: next.key });
  return { result, pending: isUncertainLearnerCreate(result) ? next : null };
}
