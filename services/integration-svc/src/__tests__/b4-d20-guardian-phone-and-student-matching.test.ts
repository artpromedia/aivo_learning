import { describe, it, expect } from "vitest";
import {
  extractCleverGuardianContacts,
  syncGuardianContactsAndSendFamilyNotices,
} from "../services/guardian-notices.js";
import {
  matchExternalStudents,
  resolveStudentMatchQueueItem,
} from "../instructional/student-matching.js";
import { actorSchoolIds } from "../routes/connectors.js";

describe("B4.1 (D20): guardian phone values are omitted and never persisted", () => {
  it("extractCleverGuardianContacts strips phone from both roles.contact.phone and top-level u.phone", () => {
    const contacts = extractCleverGuardianContacts([
      {
        id: "con-1",
        email: "Guardian@Example.org",
        phone: "+1-555-0199",
        name: { first: "Sam", last: "Patel" },
        roles: {
          contact: {
            phone: "+1-555-0100",
            student_relationships: [{ student: "stu-1", relationship: "Parent" }],
          },
        },
      },
    ]);
    expect(contacts).toHaveLength(1);
    expect(contacts[0]).toEqual({
      externalContactId: "con-1",
      externalStudentId: "stu-1",
      fullName: "Sam Patel",
      email: "guardian@example.org",
      relationship: "Parent",
    });
    expect("phone" in contacts[0]).toBe(false);
  });

  it("syncGuardianContactsAndSendFamilyNotices always writes phone: null on insert and conflict update", async () => {
    const writtenValues: any[] = [];
    const writtenSets: any[] = [];
    let selectCall = 0;
    const fakeDb: any = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => {
              selectCall++;
              if (selectCall === 1) return [{ basis: "district_ferpa" }];
              if (selectCall === 2) return [{ id: "lr-1" }];
              return [];
            },
          }),
        }),
      }),
      insert: () => ({
        values: (vals: any) => {
          writtenValues.push(vals);
          return {
            onConflictDoUpdate: (cfg: any) => {
              writtenSets.push(cfg.set);
              return { returning: async () => [{ id: "row-1" }] };
            },
            returning: async () => [{ id: "notice-1" }],
          };
        },
      }),
    };

    const res = await syncGuardianContactsAndSendFamilyNotices(fakeDb, {
      tenantId: "t-1",
      connectionId: "conn-1",
      provider: "clever",
      providerDisplayName: "Clever",
      contacts: [
        {
          externalContactId: "con-1",
          externalStudentId: "stu-1",
          fullName: "Sam Patel",
          email: "guardian@example.org",
          relationship: "Parent",
        },
      ],
      learnerByExternalStudentId: new Map([["stu-1", "lr-1"]]),
      sendNoticeFn: async () => ({ ok: true }),
    });

    expect(res.upsertedContacts).toBe(1);
    expect(writtenValues[0].phone).toBeNull();
    expect(writtenSets[0].phone).toBeNull();
  });
});

describe("B4.2 (D20): student matching verified-email rule, existing-link fallback, and SCHOOL_ADMIN scoping", () => {
  it("auto-matches verified email only, queues unverified email as unmatched, and falls back to existing roster link", async () => {
    const queued: any[] = [];
    const mapped: any[] = [];
    let selectIdx = 0;

    const fakeDb: any = {
      select: () => ({
        from: () => ({
          innerJoin: () => ({
            where: async () => [
              { learnerId: "lr-verified", userId: "u-1", externalId: null, email: "verified@school.edu", emailVerified: true },
              { learnerId: "lr-unverified", userId: "u-2", externalId: null, email: "unverified@school.edu", emailVerified: false },
              { learnerId: "lr-linked", userId: "u-3", externalId: null, email: null, emailVerified: false },
            ],
          }),
          where: () => {
            selectIdx++;
            if (selectIdx === 1) {
              return Promise.resolve([{ externalId: "ext-linked", aivoId: "lr-linked" }]);
            }
            return { limit: async () => [] };
          },
        }),
      }),
      insert: () => ({
        values: (vals: any) => {
          if ("externalStudentId" in vals) {
            queued.push(vals);
            return { onConflictDoUpdate: async () => undefined };
          }
          mapped.push(vals);
          return Promise.resolve(undefined);
        },
      }),
      update: () => ({
        set: () => ({ where: async () => undefined }),
      }),
    };

    const summary = await matchExternalStudents(fakeDb, {
      tenantId: "t-1",
      connectionId: "conn-1",
      provider: "clever",
      students: [
        { externalStudentId: "ext-v", email: "VERIFIED@school.edu", displayName: "Verified Student", schoolId: "sch-a" },
        { externalStudentId: "ext-u", email: "unverified@school.edu", displayName: "Unverified Student", schoolId: "sch-a" },
        { externalStudentId: "ext-linked", displayName: "Linked Student", schoolId: "sch-a" },
      ],
    });

    expect(summary.matchedByEmail).toBe(1);
    expect(summary.matchedByExistingLink).toBe(1);
    expect(summary.queuedUnmatched).toBe(1);
    expect(queued).toHaveLength(1);
    expect(queued[0].externalStudentId).toBe("ext-u");
    expect(queued[0].reason).toBe("unmatched");
  });

  it("resolveStudentMatchQueueItem enforces SCHOOL_ADMIN school scoping (own school allowed, other school returns queue_item_not_found)", async () => {
    const makeDb = (schoolId: string | null): any => ({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [{ id: "q-1", tenantId: "t-1", connectionId: "conn-1", externalStudentId: "ext-1", schoolId }],
          }),
        }),
      }),
      update: () => ({ set: () => ({ where: async () => undefined }) }),
    });

    const deniedOtherSchool = await resolveStudentMatchQueueItem(makeDb("sch-b"), {
      tenantId: "t-1",
      queueItemId: "q-1",
      actorUserId: "u-school-admin",
      action: "dismiss",
      allowedSchoolIds: ["sch-a"],
    });
    expect(deniedOtherSchool).toEqual({ ok: false, error: "queue_item_not_found" });

    const deniedNullSchool = await resolveStudentMatchQueueItem(makeDb(null), {
      tenantId: "t-1",
      queueItemId: "q-1",
      actorUserId: "u-school-admin",
      action: "dismiss",
      allowedSchoolIds: ["sch-a"],
    });
    expect(deniedNullSchool).toEqual({ ok: false, error: "queue_item_not_found" });

    const allowedOwnSchool = await resolveStudentMatchQueueItem(makeDb("sch-a"), {
      tenantId: "t-1",
      queueItemId: "q-1",
      actorUserId: "u-school-admin",
      action: "dismiss",
      allowedSchoolIds: ["sch-a"],
    });
    expect(allowedOwnSchool).toEqual({ ok: true, status: "dismissed" });
  });
});

describe("F4 (#607 review): a school admin matches only to a learner in one of its own schools", () => {
  // select #1 is the queue item (school sch-a), #2 the target learner, #3 the
  // existing roster mapping lookup. Every write is recorded.
  const makeDb = (learner: { id: string; schoolId: string | null } | null) => {
    const writes: string[] = [];
    let selectIdx = 0;
    const db: any = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => {
              selectIdx++;
              if (selectIdx === 1) return [{ id: "q-1", tenantId: "t-1", connectionId: "conn-1", externalStudentId: "ext-1", schoolId: "sch-a" }];
              if (selectIdx === 2) return learner ? [learner] : [];
              return [];
            },
          }),
        }),
      }),
      insert: () => ({ values: async () => { writes.push("insert"); } }),
      update: () => ({ set: () => ({ where: async () => { writes.push("update"); } }) }),
    };
    return { db, writes };
  };
  const match = (db: any, allowedSchoolIds?: string[]) =>
    resolveStudentMatchQueueItem(db, {
      tenantId: "t-1",
      queueItemId: "q-1",
      actorUserId: "u-admin",
      action: "match",
      learnerId: "lr-1",
      ...(allowedSchoolIds ? { allowedSchoolIds } : {}),
    });

  it("school admin: a learner in the admin's school is matched", async () => {
    const { db, writes } = makeDb({ id: "lr-1", schoolId: "sch-a" });
    expect(await match(db, ["sch-a"])).toEqual({ ok: true, status: "matched" });
    expect(writes).toEqual(["insert", "update"]);
  });

  it("school admin: a learner in another school of the tenant is refused like an unknown one, and nothing is written", async () => {
    const { db, writes } = makeDb({ id: "lr-1", schoolId: "sch-b" });
    expect(await match(db, ["sch-a"])).toEqual({ ok: false, error: "learner_not_in_tenant" });
    expect(writes).toEqual([]);
  });

  it("school admin: a learner with no school is refused, and nothing is written", async () => {
    const { db, writes } = makeDb({ id: "lr-1", schoolId: null });
    expect(await match(db, ["sch-a"])).toEqual({ ok: false, error: "learner_not_in_tenant" });
    expect(writes).toEqual([]);
  });

  it("school admin with two schools: a learner in the second school is matched", async () => {
    const { db } = makeDb({ id: "lr-1", schoolId: "sch-b" });
    expect(await match(db, ["sch-a", "sch-b"])).toEqual({ ok: true, status: "matched" });
  });

  it("district admin (no school scope): a learner in any school of the tenant is still matched", async () => {
    const { db } = makeDb({ id: "lr-1", schoolId: "sch-b" });
    expect(await match(db)).toEqual({ ok: true, status: "matched" });
  });
});

describe("F5 (#607 review): a school admin's schools come from the token identity-svc issues", () => {
  it("reads availableSchoolIds, so an admin assigned to two schools reaches both", () => {
    expect(actorSchoolIds({ role: "SCHOOL_ADMIN", schoolId: "sch-a", availableSchoolIds: ["sch-a", "sch-b"] })).toEqual(["sch-a", "sch-b"]);
  });
  it("keeps the primary school when it is missing from the list, and never adds a school the token does not name", () => {
    expect(actorSchoolIds({ schoolId: "sch-a", availableSchoolIds: ["sch-b"] })).toEqual(["sch-b", "sch-a"]);
  });
  it("still reads a legacy token with only schoolId, or with schoolIds", () => {
    expect(actorSchoolIds({ schoolId: "sch-a" })).toEqual(["sch-a"]);
    expect(actorSchoolIds({ schoolId: "sch-a", schoolIds: ["sch-a", "sch-c"] })).toEqual(["sch-a", "sch-c"]);
  });
  it("ignores empty and non-string entries", () => {
    expect(actorSchoolIds({ availableSchoolIds: ["", "  ", 7, null, " sch-a "] })).toEqual(["sch-a"]);
    expect(actorSchoolIds({})).toEqual([]);
  });
});
