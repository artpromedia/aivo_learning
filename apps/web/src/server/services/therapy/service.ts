/**
 * Therapy session-note service (F-37b). Real persistence behind the therapist
 * Sessions surface: a therapist writes a note against a scheduled/past therapy
 * session for one of their assigned learners, and it survives re-read.
 *
 * Access is relationship-scoped: `assertCanReadLearner` restricts a therapist to
 * learners on their caseload (an IEP service line they deliver), so a therapist
 * cannot write notes for learners they aren't assigned to. Every write is audited.
 */
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";
import { appendAudit } from "../../core/audit";

export interface TherapySessionNoteDto {
  id: string;
  learnerId: string;
  sessionId: string;
  therapistId: string;
  kind: "note" | "prep";
  body: string;
  createdAt: string;
}

export interface CreateSessionNoteInput {
  learnerId: string;
  sessionId: string;
  body: string;
  kind?: "note" | "prep";
}

function toDto(row: s.TherapySessionNote): TherapySessionNoteDto {
  return {
    id: row.id,
    learnerId: row.learnerId,
    sessionId: row.sessionId,
    therapistId: row.therapistId,
    kind: row.kind === "prep" ? "prep" : "note",
    body: row.body,
    createdAt: (row.createdAt instanceof Date ? row.createdAt : new Date(row.createdAt as unknown as string)).toISOString(),
  };
}

/**
 * Persist a session note for the actor's assigned learner. Returns the created
 * note, or `null` when the actor may not access the learner (caller → 403).
 */
export async function createSessionNote(
  db: Db,
  actor: Actor,
  input: CreateSessionNoteInput,
): Promise<TherapySessionNoteDto | null> {
  const body = input.body.trim();
  if (!body) throw new Error("EMPTY_BODY");
  if (!(await assertCanReadLearner(db, actor, input.learnerId))) return null;

  const kind = input.kind === "prep" ? "prep" : "note";
  const [row] = await db
    .insert(s.therapySessionNotes)
    .values({
      tenantId: actor.tenantId,
      learnerId: input.learnerId,
      sessionId: input.sessionId,
      therapistId: actor.id,
      kind,
      body,
    })
    .returning();

  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "therapy_session_note_created",
    resource: `therapy_session_note/${row.id}`,
    subjectId: input.learnerId,
    details: { sessionId: input.sessionId, kind },
  });

  return toDto(row);
}

/**
 * List a learner's session notes (newest first), scoped to the actor's access.
 * Returns `null` when the actor may not read the learner (caller → 403).
 */
export async function listSessionNotes(
  db: Db,
  actor: Actor,
  learnerId: string,
  opts: { sessionId?: string } = {},
): Promise<TherapySessionNoteDto[] | null> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) return null;

  const conds = [
    eq(s.therapySessionNotes.tenantId, actor.tenantId),
    eq(s.therapySessionNotes.learnerId, learnerId),
  ];
  if (opts.sessionId) conds.push(eq(s.therapySessionNotes.sessionId, opts.sessionId));

  const rows = await db
    .select()
    .from(s.therapySessionNotes)
    .where(and(...conds))
    .orderBy(desc(s.therapySessionNotes.createdAt));

  return rows.map(toDto);
}
