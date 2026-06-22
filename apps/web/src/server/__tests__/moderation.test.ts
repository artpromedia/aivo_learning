/**
 * T&S content-moderation queue + appeals: a block opens a case, a moderator decides
 * (approve/soft/hard/escalate), a learner/guardian appeals a block, and a reviewer upholds or
 * overturns it. The guardrail screen() opens a case automatically on a block. Tenant-scoped + audited.
 */
import { beforeEach, afterEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { _resetSubscribers } from "../events/bus";
import { screen } from "../brain/guardrails";
import { openModerationCase, getModerationQueue, decideModeration, requestAppeal, resolveAppeal, moderationBacklog } from "../services/trust/moderation";

let db: Db;
const mod: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
const parent: Actor = { id: "ppl-sarah", role: "parent", tenantId: T };
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});
afterEach(() => _resetSubscribers());

describe("moderation lifecycle", () => {
  it("decide → appeal → overturn flips a hard block to approved", async () => {
    const c = await openModerationCase(db, { tenantId: T, learnerId: "liam", guardrailKey: "content_filter", severity: "high", excerptRedacted: "…", reason: "unsafe topic" });
    expect(c.decision).toBe("pending");

    const decided = await decideModeration(db, mod, c.id, "hard_block", "violates policy");
    expect(decided!.decision).toBe("hard_block");

    const appealed = await requestAppeal(db, parent, c.id, "This was a science question about volcanoes");
    expect(appealed!.appealStatus).toBe("requested");

    const resolved = await resolveAppeal(db, mod, c.id, "overturn");
    expect(resolved!.appealStatus).toBe("overturned");
    expect(resolved!.decision).toBe("approved");

    const audit = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "moderation_appeal_resolve")));
    expect(audit.length).toBe(1);
  });

  it("only a block can be appealed; the queue + backlog reflect open work", async () => {
    const approved = await openModerationCase(db, { tenantId: T, learnerId: "liam", guardrailKey: "content_filter", severity: "low", excerptRedacted: "x", reason: "r" });
    await decideModeration(db, mod, approved.id, "approved");
    expect(await requestAppeal(db, parent, approved.id, "n")).toBeNull(); // approved → nothing to appeal

    await openModerationCase(db, { tenantId: T, learnerId: "liam", guardrailKey: "bias_scan", severity: "high", excerptRedacted: "y", reason: "r" }); // pending
    const queue = await getModerationQueue(db, mod);
    expect(queue.length).toBe(1); // the still-pending case
    expect(await moderationBacklog(db, T)).toBe(1);
  });

  it("guardrail screen() opens a moderation case on a blocked output", async () => {
    await screen(db, { tenantId: T, learnerId: "liam", text: "this involves a gun and a weapon" }); // content_filter → block
    const cases = await db.select().from(s.moderationCases).where(and(eq(s.moderationCases.tenantId, T), eq(s.moderationCases.guardrailKey, "content_filter")));
    expect(cases.length).toBe(1);
    expect(cases[0].decision).toBe("pending");
  });

  it("is tenant-scoped", async () => {
    const c = await openModerationCase(db, { tenantId: T, learnerId: "liam", guardrailKey: "content_filter", severity: "high", excerptRedacted: "x", reason: "r" });
    const other: Actor = { id: "x", role: "district_admin", tenantId: "tenant-other" };
    expect(await decideModeration(db, other, c.id, "approved")).toBeNull();
  });
});
