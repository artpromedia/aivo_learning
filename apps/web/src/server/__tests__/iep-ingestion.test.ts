import { describe, it, expect, beforeEach } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { createIngestion, getIngestion, decideItem, finalizeDraft, validateSmart } from "../services/iep/ingestion";

const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };
const stranger: Actor = { id: "other-parent", role: "parent", tenantId: T };
const otherTenant: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: "tenant-other" };

const SAMPLE = `PRESENT LEVELS OF PERFORMANCE
Liam reads CVC words and matches 9 of 10 letter sounds with calm focus. Reading stamina drops after approximately 6 minutes.

ANNUAL GOALS
1. By May 2026, given a grade-2 passage, the student will decode multisyllabic words with 80% accuracy across 3 consecutive probes.
2. The student will solve single-digit subtraction with regrouping with 80% accuracy in 4/5 trials.

SERVICES & ACCOMMODATIONS
Specialized academic instruction 300 min/week; speech-language therapy 60 min/week. Accommodations: extended time (1.5x), text-to-speech, visual schedule, frequent sensory breaks.`;

let db: Db;
beforeEach(async () => { db = await createTestDb(); await seed(db); });

const ingest = () => createIngestion(db, teacher, { learnerId: "liam", fileName: "Liam-Hill-IEP-2025.pdf", text: SAMPLE });

describe("extraction", () => {
  it("extracts goals / services / accommodations / present-levels with source offsets", async () => {
    const r = await ingest();
    expect(r).toBeTruthy();
    expect(r!.items.filter((i) => i.kind === "goal").length).toBe(2);
    expect(r!.items.filter((i) => i.kind === "service").length).toBe(2);
    expect(r!.items.filter((i) => i.kind === "accommodation").length).toBe(1);
    expect(r!.items.filter((i) => i.kind === "present_level").length).toBe(1);
    // every extracted item carries non-empty source offsets (evidence link)
    expect(r!.items.every((i) => i.sourceEnd > i.sourceStart)).toBe(true);
  });

  it("scores a fully-SMART goal high and flags a goal with no timeframe", async () => {
    const r = await ingest();
    const decode = r!.items.find((i) => i.text.includes("decode"))!;
    const subtraction = r!.items.find((i) => i.text.includes("subtraction"))!;
    expect(decode.confidence).toBe("high");
    expect(decode.flag).toBe("");
    expect(subtraction.confidence).toBe("low");
    expect(subtraction.flag).toMatch(/timeframe/i);
  });
});

describe("SMART validator (ported rules)", () => {
  it("detects measurable + time-bound criteria", () => {
    const noTime = validateSmart("The student will solve subtraction with 80% accuracy in 4/5 trials.");
    expect(noTime.measurable).toBe(true);
    expect(noTime.timeBound).toBe(false);
    const full = validateSmart("By May 2026, given a passage, the student will decode words with 80% accuracy across 3 probes.");
    expect(full.timeBound).toBe(true);
    expect(full.specific).toBe(true);
    expect(full.measurable).toBe(true);
  });
});

describe("audit", () => {
  it("writes an audit entry on ingestion", async () => {
    await ingest();
    const rows = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "ingest_iep")));
    expect(rows.length).toBeGreaterThan(0);
  });
});

describe("review decision loop", () => {
  it("accept / amend / reject update the counts and persist the edited value", async () => {
    const r = await ingest();
    const goals = r!.items.filter((i) => i.kind === "goal");
    const svc = r!.items.find((i) => i.kind === "service")!;
    await decideItem(db, teacher, r!.id, goals[0].id, { decision: "accepted" });
    await decideItem(db, teacher, r!.id, goals[1].id, { decision: "amended", editedText: "By June 2026, the student will solve subtraction with 85% accuracy in 4/5 trials." });
    const after = await decideItem(db, teacher, r!.id, svc.id, { decision: "rejected" });
    expect(after!.counts.accepted).toBe(2); // accepted + amended
    expect(after!.counts.rejected).toBe(1);
    const amended = after!.items.find((i) => i.id === goals[1].id)!;
    expect(amended.text).toMatch(/85% accuracy/);
  });
});

describe("finalize → DRAFT (never auto-finalizes)", () => {
  it("promotes accepted items into a draft profile, leaving it non-active", async () => {
    const r = await ingest();
    for (const it of r!.items) await decideItem(db, teacher, r!.id, it.id, { decision: "accepted" });
    const res = await finalizeDraft(db, teacher, r!.id);
    expect(res).toBeTruthy();
    expect(res!.importedCount).toBe(r!.items.length);

    const [profile] = await db.select().from(s.iepProfiles).where(eq(s.iepProfiles.id, res!.profileId));
    expect(profile.status).toBe("draft"); // NOT active
    const goals = await db.select().from(s.iepGoals).where(eq(s.iepGoals.profileId, res!.profileId));
    expect(goals.length).toBe(2);

    const [ing] = await db.select().from(s.iepIngestions).where(eq(s.iepIngestions.id, r!.id));
    expect(ing.status).toBe("done");
    expect(ing.draftProfileId).toBe(res!.profileId);
  });

  it("refuses to create a draft with no accepted items", async () => {
    const r = await ingest();
    await expect(finalizeDraft(db, teacher, r!.id)).rejects.toThrow(/no_accepted_items/);
  });
});

describe("tenant + guardian scope", () => {
  it("denies a non-guardian parent and a cross-tenant actor", async () => {
    expect(await createIngestion(db, stranger, { learnerId: "liam", fileName: "x.pdf", text: SAMPLE })).toBeNull();
    expect(await createIngestion(db, otherTenant, { learnerId: "liam", fileName: "x.pdf", text: SAMPLE })).toBeNull();
  });

  it("does not leak an ingestion across tenants", async () => {
    const r = await ingest();
    expect(await getIngestion(db, otherTenant, r!.id)).toBeNull();
  });
});
