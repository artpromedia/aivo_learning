import { describe, it, expect, beforeEach } from "vitest";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../../../core/rbac";
import { createSessionNote, listSessionNotes } from "../service";

const therapist: Actor = { id: "david-reyes", role: "therapist", tenantId: T };
const otherTherapist: Actor = { id: "unassigned-slp", role: "therapist", tenantId: T };
const LEARNER = "liam";
const SESSION = "sess-1";

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  // The learner must exist in-tenant (scope reads the learner row first).
  await db.insert(s.learners).values({ id: LEARNER, tenantId: T, firstName: "Liam", lastName: "Hill" });
  // Therapist caseload = an IEP service line this therapist delivers for the learner.
  const [profile] = await db
    .insert(s.iepProfiles)
    .values({ tenantId: T, learnerId: LEARNER, status: "active", reviewDate: new Date() })
    .returning();
  await db.insert(s.iepServices).values({
    tenantId: T,
    profileId: profile.id,
    name: "Speech-Language Therapy",
    providerId: therapist.id,
    providerName: "David Reyes",
  });
});

describe("F-37b therapy session note persists", () => {
  it("writes a real note row that survives re-read", async () => {
    const created = await createSessionNote(db, therapist, {
      learnerId: LEARNER,
      sessionId: SESSION,
      body: "Worked on /s/ blends; 8/10 trials correct.",
      kind: "note",
    });
    expect(created).not.toBeNull();
    expect(created!.id).toBeTruthy();
    expect(created!.body).toBe("Worked on /s/ blends; 8/10 trials correct.");

    // Re-read from the DB (fresh query, not the in-memory return value).
    const notes = await listSessionNotes(db, therapist, LEARNER);
    expect(notes).not.toBeNull();
    expect(notes!.length).toBe(1);
    expect(notes![0].body).toBe("Worked on /s/ blends; 8/10 trials correct.");
    expect(notes![0].sessionId).toBe(SESSION);
    expect(notes![0].therapistId).toBe(therapist.id);

    // The raw row is really persisted (independent of the service layer).
    const rows = await db.select().from(s.therapySessionNotes);
    expect(rows.length).toBe(1);
    expect(rows[0].learnerId).toBe(LEARNER);
  });

  it("filters notes by session id", async () => {
    await createSessionNote(db, therapist, { learnerId: LEARNER, sessionId: "sess-a", body: "note A" });
    await createSessionNote(db, therapist, { learnerId: LEARNER, sessionId: "sess-b", body: "note B" });

    const onlyA = await listSessionNotes(db, therapist, LEARNER, { sessionId: "sess-a" });
    expect(onlyA!.map((n) => n.body)).toEqual(["note A"]);
    const all = await listSessionNotes(db, therapist, LEARNER);
    expect(all!.length).toBe(2);
  });

  it("rejects a note for a learner NOT on the therapist's caseload (returns null → 403)", async () => {
    const created = await createSessionNote(db, otherTherapist, {
      learnerId: LEARNER,
      sessionId: SESSION,
      body: "should not persist",
    });
    expect(created).toBeNull();
    // Nothing was written.
    const rows = await db.select().from(s.therapySessionNotes);
    expect(rows.length).toBe(0);
    // And they cannot read either.
    expect(await listSessionNotes(db, otherTherapist, LEARNER)).toBeNull();
  });

  it("rejects an empty note body", async () => {
    await expect(
      createSessionNote(db, therapist, { learnerId: LEARNER, sessionId: SESSION, body: "   " }),
    ).rejects.toThrow();
  });
});
