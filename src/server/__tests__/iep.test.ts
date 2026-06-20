import { describe, it, expect, beforeAll } from "vitest";
import { eq, and } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { getLivingIep, listGoalBank, agreeProposal } from "../services/iep/service";
import { registerIepEngine } from "../services/iep/engine";
import { publish, _resetSubscribers } from "../events/bus";
import { EVENTS } from "../events/types";

const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };
const parentSarah: Actor = { id: "sarah", role: "parent", tenantId: T };
const stranger: Actor = { id: "other-parent", role: "parent", tenantId: T };

let db: Db;
beforeAll(async () => { db = await createTestDb(); await seed(db); _resetSubscribers(); registerIepEngine(); });

describe("getLivingIep (computed assembly)", () => {
  it("assembles the LivingIEP contract with computed fields", async () => {
    const iep = await getLivingIep(db, teacher, "liam");
    expect(iep).toBeTruthy();
    expect(iep!.learnerName).toBe("Liam Hill");
    expect(iep!.goals.length).toBe(3);
    expect(iep!.proposal).toBeTruthy();
    expect(iep!.proposal!.needed).toBe(3);
    expect(iep!.proposal!.agreed).toBe(1); // one seeded vote
    // service delivery % is computed from delivery rows, not echoed
    expect(iep!.serviceSummary.minutesPerWeek).toBe(420);
    expect(iep!.services.every((x) => x.deliveredPct >= 0 && x.deliveredPct <= 100)).toBe(true);
    expect(iep!.signers.filter((g) => g.signed).length).toBe(2);
    expect(iep!.completeness.total).toBe(9);
  });

  it("writes an audit entry on every read", async () => {
    await getLivingIep(db, teacher, "liam");
    const rows = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "view_iep")));
    expect(rows.length).toBeGreaterThan(0);
  });

  it("scopes parents to learners they guard", async () => {
    expect(await getLivingIep(db, parentSarah, "liam")).toBeTruthy(); // sarah guards liam
    expect(await getLivingIep(db, stranger, "liam")).toBeNull();      // not a guardian → denied
  });

  it("lists + searches the goal bank", async () => {
    expect((await listGoalBank(db, teacher)).length).toBe(5);
    expect((await listGoalBank(db, teacher, "math")).length).toBe(1);
  });
});

describe("N-of-M team-agreement state machine", () => {
  it("applies the proposal when distinct agree votes reach N, updating the goal + revision", async () => {
    const r1 = await agreeProposal(db, parentSarah, "liam", "prop-1"); // 2nd distinct voter
    expect(r1.applied).toBe(false);
    expect(r1.agreed).toBe(2);
    const r2 = await agreeProposal(db, { id: "ppl-okafor", role: "district_admin", tenantId: T }, "liam", "prop-1"); // 3rd → applies
    expect(r2.applied).toBe(true);
    expect(r2.status).toBe("applied");

    const [goal] = await db.select().from(s.iepGoals).where(eq(s.iepGoals.id, "g1"));
    expect(goal.target).toBe("85%"); // proposedChange applied
    const revs = await db.select().from(s.iepRevisions).where(eq(s.iepRevisions.proposalId, "prop-1"));
    expect(revs.length).toBe(1);
  });

  it("is idempotent per actor (re-voting does not double-count)", async () => {
    const before = await agreeProposal(db, parentSarah, "liam", "prop-1");
    const after = await agreeProposal(db, parentSarah, "liam", "prop-1");
    expect(after.agreed).toBe(before.agreed);
  });
});

describe("dynamic-update engine (the living loop)", () => {
  it("generates a proposal from 4 probes above the aim line — never auto-applying", async () => {
    // a fresh math goal + series with no open proposal
    await db.insert(s.iepGoals).values({ id: "g-math", tenantId: T, profileId: "iep-liam", learnerId: "liam", domain: "Math", standard: "CCSS.3.OA", text: "Subtraction with regrouping", statusKind: "monitor", statusLabel: "Monitor", pct: 45, baseline: "20%", target: "40%", measure: "Work samples", probesLabel: "4 of 12", objectives: 2 });
    await db.insert(s.cbmSeries).values({ id: "s-math", tenantId: T, learnerId: "liam", goalId: "g-math", subject: "Math", baseline: 20, goal: 40, instrument: "CBM-M", cadence: "Weekly", decisionRule: "4-point" });
    const above = [30, 35, 38, 42];
    await db.insert(s.cbmProbes).values(above.map((score, i) => ({ tenantId: T, seriesId: "s-math", week: i + 1, task: "math probe", score })));

    await publish(db, { type: EVENTS.PROBE_RECORDED, tenantId: T, subjectId: "liam", source: "test", payload: { learnerId: "liam", seriesId: "s-math", subject: "Math", score: 42, week: 4 } });

    const proposals = await db.select().from(s.iepProposals).where(eq(s.iepProposals.learnerId, "liam"));
    const created = proposals.find((p) => (p.proposedChange as { goalId?: string }).goalId === "g-math");
    expect(created).toBeTruthy();
    expect(created!.status).toBe("open"); // proposed, NOT auto-applied
    expect(created!.needed).toBe(3);
  });
});
