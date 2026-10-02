/**
 * Canonical therapy session-note domain (GL-F06).
 *
 * THE DEFECT THIS REPLACES
 *
 * Four note paths existed with no common completion operation:
 *
 *   1. the web therapist Notes page POSTed a COLLABORATION INSIGHT
 *      (`/api/family/collaboration/:learnerId/insight`) carrying no
 *      sessionId at all;
 *   2. the mobile therapist Notes screen POSTed a CAREGIVER OBSERVATION
 *      (`caregiver_observations`), likewise sessionless;
 *   3. the notes-due badge counted `therapy_sessions.notes` being blank;
 *   4. a fourth route (apps/web `/api/therapist/session-notes`) wrote to a
 *      table of the same name in the web BFF's OWN, SEPARATE database — so
 *      by construction it could never clear that badge or appear in the
 *      other client's history.
 *
 * A therapist could therefore save a note successfully and still be told the
 * session's note was outstanding, and a note written on one client was
 * invisible on the other.
 *
 * THE MODEL
 *
 * One entry per write, keyed by (sessionId, author):
 *
 *   draft    a working copy. At most one per (session, author) — replacing a
 *            draft updates it in place rather than logging a new row.
 *   final    the note of record. Mirrored onto `therapy_sessions.notes` in
 *            the SAME transaction, which is what makes the notes-due badge
 *            and the note agree.
 *   amended  a later final that SUPERSEDES an earlier one. Append-only: the
 *            superseded row stays, because a clinical record keeps its
 *            history.
 *
 * Authorization is re-checked on the server at submit time, against the
 * session's own learner — never against a learner the client asserts.
 */
import { createHash } from "node:crypto";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import {
  learnerTherapists,
  therapySessionNoteEntries,
  therapySessions,
} from "@aivo/db";
import { authorizeLearnerRead, SESSION_NOTE_CONTRIBUTE } from "./learner-read-access.js";

/**
 * Width of `therapy_session_note_entries.client_request_id` (varchar(64),
 * migration 0266).
 */
export const CLIENT_REQUEST_ID_COLUMN_WIDTH = 64;

/**
 * The idempotency key as STORED.
 *
 * P05 (run 35815707186, job 107041748555 — therapist "File note" ended on
 * "Something went wrong on our side"): the mobile and web Notes composers
 * minted `${learnerId}::${sessionId}:${Date.now()}` — 88 characters — and the
 * INSERT failed with SQLSTATE 22001 ("value too long for type character
 * varying(64)"), so EVERY first draft or final from those clients was a 500.
 * The key's width is this service's storage detail, not something each
 * client must know: a key that fits is stored verbatim; a longer one is
 * stored as a fixed-width SHA-256 digest of itself. The mapping is
 * deterministic, so a retry with the same key still lands on the same row,
 * and builds already in the field keep working. Blank means "no key".
 */
export function normalizeClientRequestId(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const key = raw.trim();
  if (!key) return null;
  if (key.length <= CLIENT_REQUEST_ID_COLUMN_WIDTH) return key;
  return `sha256:${createHash("sha256").update(key, "utf8").digest("base64url")}`;
}

export type NoteState = "draft" | "final" | "amended";
export type NoteVisibility = "care_team" | "parent_visible";

export interface SessionNoteEntry {
  id: string;
  sessionId: string;
  learnerId: string;
  authorUserId: string;
  authorLinkId: string | null;
  state: NoteState;
  visibility: NoteVisibility;
  body: string;
  structured: Record<string, unknown>;
  version: number;
  supersedesId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SaveSessionNoteInput {
  sessionId: string;
  /**
   * The learner the CLIENT believes this note is for. It is verified against
   * the session's own learner and a mismatch is REFUSED — that is the guard
   * against a draft that followed the user to a different learner.
   */
  expectedLearnerId?: string | null;
  authorUserId: string;
  /** The author's verified role claim (PLATFORM_ADMIN holds every learner; see `allowAnyLearner`). */
  authorRole?: string;
  tenantId: string;
  body: string;
  state: "draft" | "final";
  visibility?: NoteVisibility;
  structured?: Record<string, unknown>;
  /** Idempotency key: a retried submit is the SAME note. */
  clientRequestId?: string | null;
  /**
   * The version the author was editing. Supplied when finalizing over an
   * existing final note; a mismatch means someone else amended it first.
   */
  baseVersion?: number | null;
}

export type SaveSessionNoteResult =
  | { ok: true; entry: SessionNoteEntry; mirrored: boolean; deduped: boolean }
  | { ok: false; code: "session_not_found" }
  | { ok: false; code: "learner_mismatch"; sessionLearnerId: string }
  | { ok: false; code: "not_authorized" }
  | { ok: false; code: "version_conflict"; currentVersion: number; currentBody: string }
  | { ok: false; code: "idempotency_key_conflict" }
  | { ok: false; code: "empty_body" }
  | { ok: false; code: "unstorable_characters" };

/**
 * PostgreSQL `text` and `jsonb` cannot hold U+0000. A note carrying one used
 * to reach the INSERT and fail there (SQLSTATE 22021 / 22P05) as the
 * sanitized, RETRYABLE 500 — but retrying the same text can never succeed
 * (P05 unresolved, closed in h4). It is refused up front as a validation
 * error instead, and the text is never altered: a clinical note is stored as
 * written or not at all.
 */
function hasUnstorableCharacters(body: string, structured: Record<string, unknown>): boolean {
  return body.includes("\u0000") || JSON.stringify(structured).includes("\\u0000");
}

function toEntry(row: Record<string, any>): SessionNoteEntry {
  return {
    id: row.id,
    sessionId: row.sessionId,
    learnerId: row.learnerId,
    authorUserId: row.authorUserId,
    authorLinkId: row.authorLinkId ?? null,
    state: row.state as NoteState,
    visibility: row.visibility as NoteVisibility,
    body: row.body,
    structured: (row.structured ?? {}) as Record<string, unknown>,
    version: Number(row.version ?? 1),
    supersedesId: row.supersedesId ?? null,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

/**
 * The author's accepted legacy care-team link for this learner, or null.
 *
 * ATTRIBUTION only (audit A01 / C01 fix round 4, F5): a note records which
 * legacy link the author acted under when one exists. The AUTHORIZATION is
 * the canonical decision below (`SESSION_NOTE_CONTRIBUTE`), so an author
 * whose only path is a canonical grant or a district caseload files with a
 * null link id, and an author whose canonical relationship the parent
 * revoked / suspended (or whose grant expired) is refused although this
 * stale ACCEPTED row still exists.
 */
async function acceptedLink(
  db: any,
  authorUserId: string,
  learnerId: string,
): Promise<string | null> {
  const rows = await db
    .select({ id: learnerTherapists.id })
    .from(learnerTherapists)
    .where(
      and(
        eq(learnerTherapists.learnerId, learnerId),
        eq(learnerTherapists.therapistUserId, authorUserId),
        eq(learnerTherapists.status, "ACCEPTED"),
      ),
    )
    .limit(1);
  return rows[0]?.id ?? null;
}

/**
 * Save a draft or final session note.
 *
 * Everything that must agree is done in ONE transaction: the entry, the
 * version chain, and the `therapy_sessions.notes` mirror the notes-due badge
 * reads. A partial write here is exactly the state the four-path version was
 * permanently in.
 */
export async function saveSessionNote(
  db: any,
  input: SaveSessionNoteInput,
  opts: { allowAnyLearner?: boolean } = {},
): Promise<SaveSessionNoteResult> {
  const body = input.body.trim();
  if (!body) return { ok: false, code: "empty_body" };
  if (hasUnstorableCharacters(body, input.structured ?? {})) return { ok: false, code: "unstorable_characters" };

  const [session] = await db
    .select({
      id: therapySessions.id,
      learnerId: therapySessions.learnerId,
      tenantId: therapySessions.tenantId,
      therapistId: therapySessions.therapistId,
    })
    .from(therapySessions)
    .where(eq(therapySessions.id, input.sessionId))
    .limit(1);
  if (!session) return { ok: false, code: "session_not_found" };

  // GL-F06: the note belongs to the SESSION's learner. If the client asked
  // for a different one, the editor's context moved after the draft was
  // typed — refuse rather than file a clinical note under the wrong child.
  if (input.expectedLearnerId && input.expectedLearnerId !== session.learnerId) {
    return { ok: false, code: "learner_mismatch", sessionLearnerId: session.learnerId };
  }

  // Re-checked HERE, at submit time: a grant revoked while the note was being
  // typed must stop the write, not be trusted from whatever the client held.
  // The decision is canonical (tombstones, expiry, permission rows — the same
  // schedule/progress authority as the note READ); a lookup failure denies.
  if (!opts.allowAnyLearner) {
    const decision = await authorizeLearnerRead(
      db,
      { sub: input.authorUserId, tenantId: input.tenantId, role: input.authorRole ?? "" },
      session.learnerId,
      SESSION_NOTE_CONTRIBUTE,
    );
    if (!decision.allow) return { ok: false, code: "not_authorized" };
  }
  const linkId = await acceptedLink(db, input.authorUserId, session.learnerId);

  const visibility: NoteVisibility = input.visibility ?? "care_team";
  const structured = input.structured ?? {};
  const clientRequestId = normalizeClientRequestId(input.clientRequestId);

  return db.transaction(async (tx: any) => {
    // Serialize every note write for THIS session. Without it two concurrent
    // finals both read "no current note" and both insert version 1 (two
    // notes of record), and a double-tap that races past the idempotency
    // read trips the unique index instead of resolving to the same note.
    // The lock is the session row the mirror below updates anyway.
    await tx
      .select({ id: therapySessions.id })
      .from(therapySessions)
      .where(eq(therapySessions.id, input.sessionId))
      .for("update");

    // Idempotency first: a retried submit must not create a second record.
    if (clientRequestId) {
      const [existing] = await tx
        .select()
        .from(therapySessionNoteEntries)
        .where(
          and(
            eq(therapySessionNoteEntries.sessionId, input.sessionId),
            eq(therapySessionNoteEntries.authorUserId, input.authorUserId),
            eq(therapySessionNoteEntries.clientRequestId, clientRequestId),
          ),
        )
        .limit(1);
      if (existing) {
        // A retry is the SAME write. A key reused for a different write (a
        // draft key re-sent as a final, or any key re-sent with other text)
        // must not be answered "saved" with a note that does not hold what
        // the author submitted — that would silently drop their text.
        //
        // Drafts included (h4, P05 review): this used to count every draft
        // as "the same body", so a draft re-sent under its key with EDITED
        // text was answered 200 deduped with the OLD text and the edit was
        // dropped — what a composer that keeps one key across edits (the web
        // Sessions page did, for prep notes on upcoming sessions) produced.
        // The body is compared with what the keyed row holds NOW. A draft is
        // updated in place, so a mismatch cannot tell "this key was reused
        // for new text" from "a stale replay of an older submit arrived after
        // a newer one" — it is REFUSED either way rather than applied:
        // refusing drops nothing (the author still has the text and the
        // client re-sends it under a fresh key), applying a stale replay
        // would overwrite the newer working copy. (A key that only ever
        // UPDATED an open draft is not stored on the row, so its reuse is an
        // ordinary draft update — the text is saved, never dropped.)
        const sameKind = (existing.state === "draft") === (input.state === "draft");
        const sameBody = existing.body === body;
        if (!sameKind || !sameBody) {
          return { ok: false as const, code: "idempotency_key_conflict" as const };
        }
        return { ok: true as const, entry: toEntry(existing), mirrored: false, deduped: true };
      }
    }

    const [openDraft] = await tx
      .select()
      .from(therapySessionNoteEntries)
      .where(
        and(
          eq(therapySessionNoteEntries.sessionId, input.sessionId),
          eq(therapySessionNoteEntries.authorUserId, input.authorUserId),
          eq(therapySessionNoteEntries.state, "draft"),
        ),
      )
      .limit(1);

    // ── Draft ───────────────────────────────────────────────────────────────
    if (input.state === "draft") {
      if (openDraft) {
        const [updated] = await tx
          .update(therapySessionNoteEntries)
          .set({ body, structured, visibility, updatedAt: new Date() })
          .where(eq(therapySessionNoteEntries.id, openDraft.id))
          .returning();
        return { ok: true as const, entry: toEntry(updated), mirrored: false, deduped: false };
      }
      const [created] = await tx
        .insert(therapySessionNoteEntries)
        .values({
          tenantId: session.tenantId ?? input.tenantId,
          learnerId: session.learnerId,
          sessionId: input.sessionId,
          authorUserId: input.authorUserId,
          authorLinkId: linkId,
          state: "draft",
          visibility,
          body,
          structured,
          version: 1,
          clientRequestId,
        })
        .returning();
      // A draft is NOT the note of record, so the mirror is untouched and the
      // notes-due badge stays lit. Saving a draft must not look like filing.
      return { ok: true as const, entry: toEntry(created), mirrored: false, deduped: false };
    }

    // ── Final / amendment ───────────────────────────────────────────────────
    const finals = await tx
      .select()
      .from(therapySessionNoteEntries)
      .where(
        and(
          eq(therapySessionNoteEntries.sessionId, input.sessionId),
          sql`${therapySessionNoteEntries.state} in ('final', 'amended')`,
        ),
      )
      .orderBy(desc(therapySessionNoteEntries.version))
      .limit(1);
    const current = finals[0];

    if (current && input.baseVersion !== null && input.baseVersion !== undefined) {
      if (Number(current.version) !== input.baseVersion) {
        // Someone amended this note since the author loaded it. Hand back
        // what is there so they can reconcile instead of overwriting it.
        return {
          ok: false as const,
          code: "version_conflict" as const,
          currentVersion: Number(current.version),
          currentBody: current.body,
        };
      }
    }

    const [created] = await tx
      .insert(therapySessionNoteEntries)
      .values({
        tenantId: session.tenantId ?? input.tenantId,
        learnerId: session.learnerId,
        sessionId: input.sessionId,
        authorUserId: input.authorUserId,
        authorLinkId: linkId,
        // A note over an existing final one is an AMENDMENT, not a rewrite.
        state: current ? "amended" : "final",
        visibility,
        body,
        structured,
        version: current ? Number(current.version) + 1 : 1,
        supersedesId: current?.id ?? null,
        clientRequestId,
      })
      .returning();

    // The author's draft has become the note of record; drop it so a stale
    // working copy cannot be re-filed later.
    if (openDraft) {
      await tx
        .delete(therapySessionNoteEntries)
        .where(eq(therapySessionNoteEntries.id, openDraft.id));
    }

    // THE MIRROR — same transaction. This is what makes the notes-due badge
    // clear when, and only when, a note of record exists.
    await tx
      .update(therapySessions)
      .set({ notes: body })
      .where(eq(therapySessions.id, input.sessionId));

    return { ok: true as const, entry: toEntry(created), mirrored: true, deduped: false };
  });
}

export interface ListSessionNotesFilter {
  sessionId?: string;
  learnerId?: string;
  /** Include the author's own draft (never another author's). */
  forAuthorUserId?: string;
  limit?: number;
  /**
   * Server-side authorization predicate (R13): when set, only notes for
   * these learners can leave the query — whatever the other filters say.
   * An empty array means the viewer is authorized for no learner and the
   * list is empty without touching the database. Leave undefined ONLY for
   * a caller that has already established an unscoped read (platform admin).
   */
  allowedLearnerIds?: string[];
}

/**
 * The note history both clients read. Drafts are private to their author;
 * finals and amendments are shared, newest first within a session.
 */
export async function listSessionNotes(
  db: any,
  tenantId: string,
  filter: ListSessionNotesFilter,
): Promise<SessionNoteEntry[]> {
  const conds = filter.allowedLearnerIds ? [] : [eq(therapySessionNoteEntries.tenantId, tenantId)];
  if (filter.allowedLearnerIds) {
    if (filter.allowedLearnerIds.length === 0) return [];
    conds.push(inArray(therapySessionNoteEntries.learnerId, filter.allowedLearnerIds));
  }
  if (filter.sessionId) conds.push(eq(therapySessionNoteEntries.sessionId, filter.sessionId));
  if (filter.learnerId) conds.push(eq(therapySessionNoteEntries.learnerId, filter.learnerId));
  // A draft is a working copy: visible to the author who typed it, nobody else.
  conds.push(
    filter.forAuthorUserId
      ? sql`(${therapySessionNoteEntries.state} <> 'draft' OR ${therapySessionNoteEntries.authorUserId} = ${filter.forAuthorUserId})`
      : sql`${therapySessionNoteEntries.state} <> 'draft'`,
  );
  const rows = await db
    .select()
    .from(therapySessionNoteEntries)
    .where(and(...conds))
    .orderBy(desc(therapySessionNoteEntries.createdAt))
    .limit(Math.min(Math.max(filter.limit ?? 50, 1), 200));
  return rows.map(toEntry);
}

/** The full version chain for one session, oldest first — the audit view. */
export async function sessionNoteHistory(
  db: any,
  sessionId: string,
): Promise<SessionNoteEntry[]> {
  const rows = await db
    .select()
    .from(therapySessionNoteEntries)
    .where(
      and(
        eq(therapySessionNoteEntries.sessionId, sessionId),
        sql`${therapySessionNoteEntries.state} <> 'draft'`,
      ),
    )
    .orderBy(asc(therapySessionNoteEntries.version));
  return rows.map(toEntry);
}
