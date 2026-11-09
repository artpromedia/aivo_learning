import { describe, it, expect, beforeEach } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { persistDraftFromAccepted, domainOf } from "../services/iep/ingestion";

/**
 * WS7: extraction + the accept/edit/reject review moved to assessment-svc
 * (services/assessment-svc — covered by its own suite: multipart validation,
 * mandatory malware scan, storage round-trip, deterministic extraction, review
 * decisions). What REMAINS web-side — and is pinned here — is the draft
 * persistence the finalize route performs from the reviewed, accepted items:
 *   · accepted/amended items land as a DRAFT iep_profile + child rows in the
 *     exact legacy shape (goals/services/accommodations/PLAAFP);
 *   · never auto-finalizes (status stays "draft"), audited;
 *   · tenant + guardian scope still applies; zero accepted items refuse.
 */

const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };
const stranger: Actor = { id: "other-parent", role: "parent", tenantId: T };
const otherTenant: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: "tenant-other" };

const INGESTION_ID = "11111111-2222-4333-8444-555555555555";

const ACCEPTED = [
  { kind: "goal", text: "By May 2026, given a grade-2 passage, the student will decode multisyllabic words with 80% accuracy across 3 consecutive probes." },
  { kind: "goal", text: "By June 2026, the student will solve single-digit math subtraction problems with 85% accuracy in 4/5 trials." },
  { kind: "service", text: "Speech-language therapy 60 min/week" },
  { kind: "accommodation", text: "extended time (1.5x), text-to-speech, visual schedule" },
  { kind: "present_level", text: "Reads CVC words and matches 9 of 10 letter sounds with calm focus." },
];

let db: Db;
beforeEach(async () => { db = await createTestDb(); await seed(db); });

const persist = (actor: Actor = teacher, items = ACCEPTED) =>
  persistDraftFromAccepted(db, actor, {
    ingestionId: INGESTION_ID,
    learnerId: "liam",
    sourceFileName: "Liam-Hill-IEP-2025.pdf",
    acceptedItems: items,
  });

describe("finalize → DRAFT (never auto-finalizes)", () => {
  it("persists accepted items as a draft profile + child rows in the legacy shape", async () => {
    const res = await persist();
    expect(res).toBeTruthy();
    expect(res!.importedCount).toBe(ACCEPTED.length);

    const [profile] = await db.select().from(s.iepProfiles).where(eq(s.iepProfiles.id, res!.profileId));
    expect(profile.status).toBe("draft"); // NOT active
    expect(profile.eligibilityPrimary).toBe("Imported (pending review)");

    const goals = await db.select().from(s.iepGoals).where(eq(s.iepGoals.profileId, res!.profileId));
    expect(goals.length).toBe(2);
    expect(goals.every((g) => g.statusKind === "monitor")).toBe(true);
    // Domain categorization is preserved for imported goals.
    expect(goals.map((g) => g.domain).sort()).toEqual(["Math", "Reading"]);

    const services = await db.select().from(s.iepServices).where(eq(s.iepServices.profileId, res!.profileId));
    expect(services.length).toBe(1);
    expect(services[0].minutesPerWeek).toBe(60);

    const acc = await db.select().from(s.iepAccommodations).where(eq(s.iepAccommodations.profileId, res!.profileId));
    expect(acc.length).toBe(1);

    const plaafp = await db.select().from(s.iepPlaafp).where(eq(s.iepPlaafp.profileId, res!.profileId));
    expect(plaafp.length).toBe(1);
  });

  it("amended text is what lands in the draft (the caller passes the final value)", async () => {
    const res = await persist(teacher, [
      { kind: "goal", text: "By June 2026, the student will solve subtraction with 85% accuracy in 4/5 trials." },
    ]);
    const goals = await db.select().from(s.iepGoals).where(eq(s.iepGoals.profileId, res!.profileId));
    expect(goals[0].text).toMatch(/85% accuracy/);
  });

  it("refuses to create a draft with no accepted items", async () => {
    await expect(persist(teacher, [])).rejects.toThrow(/no_accepted_items/);
  });
});

describe("audit", () => {
  it("writes an audit entry on finalize", async () => {
    await persist();
    const rows = await db
      .select()
      .from(s.auditEvents)
      .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "finalize_iep_ingestion")));
    expect(rows.length).toBeGreaterThan(0);
  });
});

describe("tenant + guardian scope", () => {
  it("denies a non-guardian parent and a cross-tenant actor", async () => {
    expect(await persist(stranger)).toBeNull();
    expect(await persist(otherTenant)).toBeNull();
  });
});

describe("domain categorization (kept for imported draft goals)", () => {
  it("classifies goal text into the ported domain keywords", () => {
    expect(domainOf("will decode passages with fluency")).toBe("Reading");
    expect(domainOf("solve math problems and number facts")).toBe("Math");
    expect(domainOf("self-regulation strategies")).toBe("Social/Emotional");
    expect(domainOf("something else entirely")).toBe("General");
  });
});
