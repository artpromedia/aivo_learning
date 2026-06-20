import { describe, it, expect, beforeAll } from "vitest";
import { eq, and } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { getIntegrations, connectIntegration } from "../services/integrations/service";
import { normalizeOneRoster, mapRole } from "../services/integrations/oneroster";
import { formatAgsScore, mapLtiRole, postScore } from "../services/integrations/lti";

const admin: Actor = { id: "dist-okafor", role: "district_admin", tenantId: T };
let db: Db;
beforeAll(async () => { db = await createTestDb(); await seed(db); });

describe("getIntegrations", () => {
  it("assembles rostering, write-back, specs, and analytics", async () => {
    const d = await getIntegrations(db, admin);
    expect(d.district).toBe("Oakland Unified");
    expect(d.rostering.length).toBe(4);
    expect(d.rostering.find((r) => r.id === "clever")!.connected).toBe(true);
    expect(d.writeback.length).toBe(3);
    expect(d.specs).toContain("OneRoster 1.2");
    expect(d.specs).toContain("Caliper 1.2");
    expect(d.analytics.subgroups.length).toBe(5);
  });
  it("connects a disconnected provider and records a sync run", async () => {
    const r = await connectIntegration(db, admin, "google");
    expect(r.connected).toBe(true);
    const runs = await db.select().from(s.syncRuns).where(and(eq(s.syncRuns.tenantId, T), eq(s.syncRuns.connectionId, "google")));
    expect(runs.length).toBe(1);
    expect(runs[0].status).toBe("success");
  });
});

describe("OneRoster 1.2 normalization", () => {
  it("maps roles and unpacks orgs/users/classes/enrollments", () => {
    const out = normalizeOneRoster({
      orgs: [{ sourcedId: "o1", name: "Lincoln", type: "school" }],
      users: [
        { sourcedId: "u1", role: "teacher", givenName: "A", familyName: "B", orgSourcedIds: ["o1"] },
        { sourcedId: "u2", role: "student", givenName: "C", familyName: "D" },
        { sourcedId: "u3", role: "guardian", givenName: "E", familyName: "F" },
      ],
      classes: [{ sourcedId: "c1", title: "Math 3", orgSourcedId: "o1" }],
      enrollments: [{ sourcedId: "e1", userSourcedId: "u2", classSourcedId: "c1", role: "student" }],
    });
    expect(out.counts).toEqual({ orgs: 1, people: 3, classes: 1, enrollments: 1 });
    expect(out.people.map((p) => p.role)).toEqual(["TEACHER", "LEARNER", "CAREGIVER"]);
    expect(mapRole("administrator")).toBe("DISTRICT_ADMIN");
  });
});

describe("LTI 1.3 AGS write-back", () => {
  it("formats an AGS score and maps LTI roles", () => {
    const payload = formatAgsScore({ userId: "u1", scoreGiven: 8, scoreMaximum: 10 });
    expect(payload.activityProgress).toBe("Completed");
    expect(payload.gradingProgress).toBe("FullyGraded");
    expect(payload.scoreGiven).toBe(8);
    expect(mapLtiRole(["http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor"])).toBe("TEACHER");
  });
  it("records a line-item write-back", async () => {
    const [platform] = await db.select().from(s.ltiPlatforms).where(eq(s.ltiPlatforms.tenantId, T));
    const r = await postScore(db, admin, platform.id, "rl-1", { userId: "liam", scoreGiven: 9, scoreMaximum: 10 });
    expect(r.payload.scoreGiven).toBe(9);
    const li = await db.select().from(s.ltiLineItems).where(eq(s.ltiLineItems.id, r.lineItemId));
    expect(li[0].lastScore).toBe(9);
  });
});
