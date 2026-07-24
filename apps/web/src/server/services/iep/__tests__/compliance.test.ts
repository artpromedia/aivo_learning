import { describe, it, expect, beforeEach } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import { seed } from "../../../db/seed";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../../../core/rbac";
import { _resetSubscribers } from "../../../events/bus";
import { createIep, promoteToActive } from "../service";
import { driveToActive } from "./lifecycle-helpers";
import { createIngestion, decideItem, finalizeDraft } from "../ingestion";
import {
  getDistrictIepSummary,
  getDistrictIepLearners,
  getDistrictIepEvaluations,
} from "../compliance";

// District-admin actor has ALL permissions and reads across the tenant.
const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
// The staff actor that authors/ingests; needs an ACCEPTED caseload link per learner (F-15 read scope).
const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  // Give the authoring teacher accepted caseload links to the learners this suite targets.
  for (const learnerId of ["eli", "noah", "zoe"]) {
    await db.insert(s.learnerTeachers).values({ tenantId: T, learnerId, teacherId: teacher.id, status: "ACCEPTED" });
  }
  _resetSubscribers();
});

describe("F-14 district compliance reads the LOCAL iep_* tables", () => {
  it("baseline reflects only the seeded active IEP", async () => {
    const sum = await getDistrictIepSummary(db, admin);
    // Seed creates exactly one active profile (iep-liam) with 2 unsigned required signers on it.
    expect(sum.active).toBe(1);
    expect(sum.drafts).toBe(0);
    const { iepLearners } = await getDistrictIepLearners(db, admin);
    expect(iepLearners.some((r) => r.learnerId === "liam")).toBe(true);
  });

  it("an AUTHORED draft IEP appears in drafts + learner rows + awaitingSignatures", async () => {
    const before = await getDistrictIepSummary(db, admin);

    await createIep(db, teacher, {
      learnerId: "eli",
      eligibilityPrimary: "Specific Learning Disability",
      eligibilitySecondary: "Resource room",
      reviewDate: new Date(Date.now() + 200 * 86_400_000).toISOString(),
      goals: [{ domain: "Reading", text: "By May 2027, Eli will decode multisyllabic words with 80% accuracy across 3 probes." }],
      signers: [{ personId: "ppl-sarah", role: "Parent / Guardian", required: true }],
    });

    const after = await getDistrictIepSummary(db, admin);
    expect(after.drafts).toBe(before.drafts + 1);
    // The authored draft has an unsigned required signer -> counts toward awaitingSignatures.
    expect(after.awaitingSignatures).toBe(before.awaitingSignatures + 1);

    const { iepLearners } = await getDistrictIepLearners(db, admin);
    const row = iepLearners.find((r) => r.learnerId === "eli");
    expect(row).toBeDefined();
    expect(row!.status).toBe("draft");
    expect(row!.learnerName).toBe("Eli Brooks");
    expect(row!.disabilityCategory).toBe("Specific Learning Disability");
  });

  it("activating the authored draft via the governed chain moves it into active + finalisedThisMonth", async () => {
    const created = await createIep(db, teacher, {
      learnerId: "noah",
      eligibilityPrimary: "Autism",
      presentLevels: [{ area: "Social", text: "Initiates peer greetings with prompting in 2 of 5 opportunities." }],
      goals: [{ domain: "Social", text: "By May 2027, Noah will initiate a peer greeting in 4 of 5 opportunities.", baseline: "2 of 5", target: "4 of 5", measure: "Structured observation", criteria: "4 of 5 across 3 weeks" }],
      accommodations: [{ name: "Visual schedule" }],
    });
    const beforePromote = await getDistrictIepSummary(db, admin);
    await driveToActive(db, "noah", created.profileId);
    const after = await getDistrictIepSummary(db, admin);

    expect(after.active).toBe(beforePromote.active + 1);
    expect(after.drafts).toBe(beforePromote.drafts - 1);
    // promoteToActive bumps updatedAt on activation, so it lands in this calendar month.
    expect(after.finalisedThisMonth).toBeGreaterThanOrEqual(1);

    const { iepLearners } = await getDistrictIepLearners(db, admin);
    expect(iepLearners.find((r) => r.learnerId === "noah")!.status).toBe("active");
  });

  it("an IN-REVIEW ingestion shows in evaluationsInProgress + evaluations list", async () => {
    const before = await getDistrictIepSummary(db, admin);
    const ing = await createIngestion(db, teacher, {
      learnerId: "zoe",
      fileName: "zoe-prior-iep.txt",
      text: "PRESENT LEVELS\nZoe reads at a grade-2 level with 60% accuracy on grade-4 text.\n\nGOALS\n1. By June 2027, Zoe will read grade-4 passages with 85% accuracy across 3 consecutive probes.\n\nSpeech therapy 30 min/week in the resource room.\n\nAccommodations: extended time, small-group testing.",
    });
    expect(ing).toBeTruthy();

    const after = await getDistrictIepSummary(db, admin);
    expect(after.evaluationsInProgress).toBe(before.evaluationsInProgress + 1);

    const { evaluations } = await getDistrictIepEvaluations(db, admin);
    const ev = evaluations.find((e) => e.learnerId === "zoe");
    expect(ev).toBeDefined();
    expect(ev!.status).toBe("review");
    expect(ev!.learnerName).toBe("Zoe Diaz");
    expect(ev!.gradeLevel).toBe("Grade 4");
  });

  it("finalizing an ingestion creates a LOCAL draft profile counted by compliance", async () => {
    const ing = await createIngestion(db, teacher, {
      learnerId: "zoe",
      fileName: "zoe-prior-iep.txt",
      text: "GOALS\n1. By June 2027, Zoe will read grade-4 passages with 85% accuracy across 3 consecutive probes.",
    });
    expect(ing).toBeTruthy();
    // Accept the extracted goal item, then promote to a draft profile.
    const items = await db.select().from(s.iepIngestionItems).where(eq(s.iepIngestionItems.ingestionId, ing!.id));
    expect(items.length).toBeGreaterThan(0);
    await decideItem(db, teacher, ing!.id, items[0].id, { decision: "accepted" });

    const beforeFinalize = await getDistrictIepSummary(db, admin);
    const res = await finalizeDraft(db, teacher, ing!.id);
    expect(res).toBeTruthy();

    const after = await getDistrictIepSummary(db, admin);
    // The finalized ingestion becomes a DRAFT profile (drafts +1) and leaves the review pipeline.
    expect(after.drafts).toBe(beforeFinalize.drafts + 1);
    expect(after.evaluationsInProgress).toBe(beforeFinalize.evaluationsInProgress - 1);

    const { iepLearners } = await getDistrictIepLearners(db, admin);
    expect(iepLearners.find((r) => r.learnerId === "zoe" && r.status === "draft")).toBeDefined();
  });

  it("is tenant-scoped: another tenant's admin sees no rows", async () => {
    const other: Actor = { id: "x", role: "district_admin", tenantId: "tenant-other" };
    const sum = await getDistrictIepSummary(db, other);
    expect(sum.active).toBe(0);
    expect(sum.drafts).toBe(0);
    const { iepLearners } = await getDistrictIepLearners(db, other);
    expect(iepLearners.length).toBe(0);
  });
});
