/**
 * The family language cascade: preview, apply, undo.
 *
 * A parent switching to Spanish is offered "use Spanish for family learning too". The whole
 * risk of that offer is that it quietly overwrites a decision they made earlier for one
 * child — the bilingual household with one kid in an immersion programme. Everything here
 * exists to make that impossible and, more importantly, to make it VISIBLE before it happens:
 *
 *   • preview and apply share one planner (`planCascade` in `@aivo/i18n-contract`), so what
 *     the review screen shows is what the write does — not a second implementation that
 *     agrees today and drifts next quarter;
 *   • an axis is written only where the stored value is null, or where the parent explicitly
 *     named that learner in `overrideLearnerIds`; there is no "override everyone" flag,
 *     because the parent has to see whose choice they are replacing before replacing it;
 *   • the batch record keeps the REPLACED values, so Undo restores from the audit record
 *     rather than from client state a closed tab would have lost;
 *   • a per-learner failure is a per-learner result. A cascade over three children that fails
 *     on one returns 200 with two updated and one failed, never a 500 that leaves the parent
 *     unable to tell which children changed.
 */
import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { languageCascadeBatches } from "@aivo/db";
import {
  LEARNER_SCOPE_FIELD,
  planCascade,
  type CascadeOutcome,
  type LearnerLanguageAxes,
  type LearnerLanguageRecord,
  type LearnerLanguageRepository,
  type LearnerLanguageScope,
  type PreferenceActor,
  type SupportedLocale,
} from "@aivo/i18n-contract";

/** How long a parent has to undo a cascade. */
export const UNDO_WINDOW_MS = 24 * 60 * 60 * 1000;

export interface CascadePreviewLearner extends CascadeOutcome {
  /**
   * The locale values that would be preserved, by scope — so the review screen can say
   * "keeps English" rather than the bare word "preserved".
   */
  preservedValues: Partial<Record<LearnerLanguageScope, SupportedLocale>>;
  /** When the preserved choice was made, for the "you chose this on…" line. */
  setAt: string | null;
}

export interface CascadePreview {
  locale: SupportedLocale;
  scopes: LearnerLanguageScope[];
  learners: CascadePreviewLearner[];
  counts: { willChange: number; preserved: number; partiallyPreserved: number };
}

export type CascadeLearnerStatus = "updated" | "preserved" | "failed";

export interface CascadeResultLearner {
  learnerId: string;
  status: CascadeLearnerStatus;
  appliedScopes: LearnerLanguageScope[];
  preservedScopes: LearnerLanguageScope[];
  /**
   * A STABLE CODE, not a sentence. The client renders the family-safe wording from its own
   * catalog, in the parent's language — a server-authored English message would be the one
   * untranslated string in an otherwise Spanish receipt.
   */
  code: string;
}

export interface CascadeResult {
  batchId: string;
  /** Returned exactly once; only its hash is stored. */
  undoToken: string;
  undoExpiresAt: string;
  locale: SupportedLocale;
  learners: CascadeResultLearner[];
  counts: { updated: number; preserved: number; failed: number };
}

const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

/** Axis patch that sets exactly the requested scopes to `locale`. */
function patchFor(
  scopes: readonly LearnerLanguageScope[],
  locale: SupportedLocale,
): Partial<LearnerLanguageAxes> {
  const patch: Partial<LearnerLanguageAxes> = {};
  for (const scope of scopes) patch[LEARNER_SCOPE_FIELD[scope]] = locale;
  return patch;
}

function preservedValuesOf(
  record: LearnerLanguageRecord,
  scopes: readonly LearnerLanguageScope[],
): Partial<Record<LearnerLanguageScope, SupportedLocale>> {
  const out: Partial<Record<LearnerLanguageScope, SupportedLocale>> = {};
  for (const scope of scopes) {
    const value = record[LEARNER_SCOPE_FIELD[scope]];
    if (value !== null) out[scope] = value;
  }
  return out;
}

/**
 * What a cascade WOULD do. Read-only and side-effect free, so a client may call it as often
 * as the parent toggles an override checkbox.
 */
export async function previewCascade(
  repo: LearnerLanguageRepository,
  guardianId: string,
  locale: SupportedLocale,
  scopes: readonly LearnerLanguageScope[],
  overrideLearnerIds: readonly string[] = [],
): Promise<CascadePreview> {
  const family = await repo.listForFamily(guardianId);
  const plans = planCascade(family, scopes, overrideLearnerIds);
  const byId = new Map(family.map((r) => [r.learnerId, r]));

  const learners: CascadePreviewLearner[] = plans.map((plan) => {
    const record = byId.get(plan.learnerId)!;
    return {
      ...plan,
      preservedValues: preservedValuesOf(record, plan.preservedScopes),
      setAt: record.setAt,
    };
  });

  return {
    locale,
    scopes: [...scopes],
    learners,
    counts: {
      willChange: learners.filter((l) => l.outcome === "will_change").length,
      preserved: learners.filter((l) => l.outcome === "preserved").length,
      // Counted separately so the review screen can say "one child keeps some of their own
      // settings" rather than rounding them into either bucket.
      partiallyPreserved: learners.filter((l) => l.outcome === "partially_preserved").length,
    },
  };
}

export interface ApplyCascadeInput {
  db: any;
  repo: LearnerLanguageRepository;
  guardianId: string;
  tenantId: string | null;
  actor: PreferenceActor;
  locale: SupportedLocale;
  scopes: readonly LearnerLanguageScope[];
  overrideLearnerIds?: readonly string[];
  idempotencyKey: string;
  now?: Date;
}

/**
 * Apply the cascade and record the batch.
 *
 * Idempotent on `(guardianId, idempotencyKey)`: a retried request returns the ORIGINAL
 * batch's shape rather than cascading a second time. A double-tapped Apply button that ran
 * twice would replace an override the parent had deliberately left alone on the first pass,
 * because the second pass would see a non-null value it had itself just written.
 */
export async function applyCascade(input: ApplyCascadeInput): Promise<CascadeResult> {
  const {
    db,
    repo,
    guardianId,
    tenantId,
    actor,
    locale,
    scopes,
    overrideLearnerIds = [],
    idempotencyKey,
  } = input;
  const now = input.now ?? new Date();

  const [existing] = await db
    .select()
    .from(languageCascadeBatches)
    .where(
      and(
        eq(languageCascadeBatches.guardianId, guardianId),
        eq(languageCascadeBatches.idempotencyKey, idempotencyKey),
      ),
    )
    .limit(1);
  if (existing) return replayBatch(existing);

  const family = await repo.listForFamily(guardianId);
  const plans = planCascade(family, scopes, overrideLearnerIds);
  const byId = new Map(family.map((r) => [r.learnerId, r]));

  const results: CascadeResultLearner[] = [];
  const entries: Record<string, unknown> = {};

  for (const plan of plans) {
    const record = byId.get(plan.learnerId)!;
    if (plan.changingScopes.length === 0) {
      results.push({
        learnerId: plan.learnerId,
        status: "preserved",
        appliedScopes: [],
        preservedScopes: plan.preservedScopes,
        code: "CASCADE_PRESERVED_OWN_LANGUAGE",
      });
      entries[plan.learnerId] = {
        status: "preserved",
        applied: {},
        previous: preservedValuesOf(record, plan.preservedScopes),
      };
      continue;
    }

    // The values about to be replaced, captured BEFORE the write so Undo has something to
    // restore. For an inheriting axis this is null, and restoring null is the whole point:
    // undo must put the learner back to inheriting, not to the cascaded value.
    const previous: Record<string, SupportedLocale | null> = {};
    for (const scope of plan.changingScopes) {
      previous[scope] = record[LEARNER_SCOPE_FIELD[scope]];
    }

    try {
      await repo.setAxes(plan.learnerId, patchFor(plan.changingScopes, locale), actor);
      results.push({
        learnerId: plan.learnerId,
        status: "updated",
        appliedScopes: plan.changingScopes,
        preservedScopes: plan.preservedScopes,
        // A learner who kept some scopes gets a distinct code so the receipt can say which
        // half moved, instead of a flat "updated" that hides the preserved half.
        code:
          plan.preservedScopes.length > 0
            ? "CASCADE_UPDATED_PARTIALLY_PRESERVED"
            : "CASCADE_UPDATED",
      });
      entries[plan.learnerId] = {
        status: "updated",
        applied: Object.fromEntries(plan.changingScopes.map((s) => [s, locale])),
        previous,
      };
    } catch {
      // One learner failing is one learner's problem. The parent gets a row they can retry,
      // and the children who did change stay changed — rolling the whole batch back would
      // discard successful work and tell them nothing about which child broke.
      results.push({
        learnerId: plan.learnerId,
        status: "failed",
        appliedScopes: [],
        preservedScopes: plan.preservedScopes,
        code: "CASCADE_LEARNER_WRITE_FAILED",
      });
      entries[plan.learnerId] = { status: "failed", applied: {}, previous };
    }
  }

  const undoToken = crypto.randomBytes(32).toString("base64url");
  const undoExpiresAt = new Date(now.getTime() + UNDO_WINDOW_MS);

  const [batch] = await db
    .insert(languageCascadeBatches)
    .values({
      tenantId,
      guardianId,
      actorId: actor.actorId,
      locale,
      scopes: [...scopes],
      entries,
      undoTokenHash: hashToken(undoToken),
      undoExpiresAt,
      idempotencyKey,
      createdAt: now,
    })
    .returning();

  return {
    batchId: batch.id,
    undoToken,
    undoExpiresAt: undoExpiresAt.toISOString(),
    locale,
    learners: results,
    counts: {
      updated: results.filter((r) => r.status === "updated").length,
      preserved: results.filter((r) => r.status === "preserved").length,
      failed: results.filter((r) => r.status === "failed").length,
    },
  };
}

/**
 * Rebuild a result from a stored batch, for an idempotent replay.
 *
 * The undo token is NOT returned: only its hash was stored, and minting a fresh one on replay
 * would hand out a second valid token for the same batch.
 */
function replayBatch(row: any): CascadeResult {
  const entries = (row.entries ?? {}) as Record<string, any>;
  const scopes = (row.scopes ?? []) as LearnerLanguageScope[];
  const learners: CascadeResultLearner[] = Object.entries(entries).map(([learnerId, e]) => ({
    learnerId,
    status: e.status as CascadeLearnerStatus,
    appliedScopes: Object.keys(e.applied ?? {}) as LearnerLanguageScope[],
    preservedScopes: scopes.filter((s) => !(s in (e.applied ?? {}))),
    code:
      e.status === "updated"
        ? "CASCADE_UPDATED"
        : e.status === "preserved"
          ? "CASCADE_PRESERVED_OWN_LANGUAGE"
          : "CASCADE_LEARNER_WRITE_FAILED",
  }));
  return {
    batchId: row.id,
    undoToken: "",
    undoExpiresAt: new Date(row.undoExpiresAt).toISOString(),
    locale: row.locale as SupportedLocale,
    learners,
    counts: {
      updated: learners.filter((l) => l.status === "updated").length,
      preserved: learners.filter((l) => l.status === "preserved").length,
      failed: learners.filter((l) => l.status === "failed").length,
    },
  };
}

export type UndoFailure =
  | "CASCADE_BATCH_NOT_FOUND"
  | "CASCADE_UNDO_EXPIRED"
  | "CASCADE_ALREADY_UNDONE";

export interface UndoCascadeInput {
  db: any;
  repo: LearnerLanguageRepository;
  guardianId: string;
  batchId: string;
  undoToken: string;
  actor: PreferenceActor;
  now?: Date;
}

/**
 * Restore every learner in a batch to the value the batch replaced.
 *
 * Restores from `entries.previous`, which includes nulls — a learner who was inheriting
 * before the cascade goes back to inheriting, not to the cascaded locale. Reversing to "the
 * value it had" by reading the current row would be a no-op, and reversing by clearing every
 * axis would destroy an override the cascade had honoured.
 */
export async function undoCascade(
  input: UndoCascadeInput,
): Promise<{ ok: true; restored: string[] } | { ok: false; code: UndoFailure }> {
  const { db, repo, guardianId, batchId, undoToken, actor } = input;
  const now = input.now ?? new Date();

  const [batch] = await db
    .select()
    .from(languageCascadeBatches)
    .where(
      and(eq(languageCascadeBatches.id, batchId), eq(languageCascadeBatches.guardianId, guardianId)),
    )
    .limit(1);
  if (!batch) return { ok: false, code: "CASCADE_BATCH_NOT_FOUND" };

  // Constant-time compare so a wrong token cannot be discovered by timing. A mismatch reports
  // "not found" rather than "wrong token" — confirming a batch id exists tells a caller who
  // is not the guardian something they should not learn.
  const provided = hashToken(undoToken);
  const stored = String(batch.undoTokenHash ?? "");
  const match =
    provided.length === stored.length &&
    crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(stored));
  if (!match) return { ok: false, code: "CASCADE_BATCH_NOT_FOUND" };

  if (batch.undoneAt) return { ok: false, code: "CASCADE_ALREADY_UNDONE" };
  if (new Date(batch.undoExpiresAt).getTime() < now.getTime()) {
    return { ok: false, code: "CASCADE_UNDO_EXPIRED" };
  }

  const entries = (batch.entries ?? {}) as Record<string, any>;
  const restored: string[] = [];
  for (const [learnerId, entry] of Object.entries(entries)) {
    if (entry.status !== "updated") continue;
    const previous = (entry.previous ?? {}) as Record<string, SupportedLocale | null>;
    const patch: Partial<LearnerLanguageAxes> = {};
    for (const [scope, value] of Object.entries(previous)) {
      patch[LEARNER_SCOPE_FIELD[scope as LearnerLanguageScope]] = value ?? null;
    }
    if (Object.keys(patch).length === 0) continue;
    await repo.setAxes(learnerId, patch, actor);
    restored.push(learnerId);
  }

  await db
    .update(languageCascadeBatches)
    .set({ undoneAt: now })
    .where(eq(languageCascadeBatches.id, batchId));

  return { ok: true, restored };
}
