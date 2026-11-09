import { it, expect } from "vitest";
import { createTestDb } from "../../../db/client";
import * as s from "../../../db/schema";

it("0030 migration applies (signatures table + partial unique active index)", async () => {
  const db = await createTestDb();
  await db.insert(s.iepSignatures).values({ tenantId: "t", profileId: "p", signerId: "sg", typedName: "X" });
  expect((await db.select().from(s.iepSignatures)).length).toBe(1);
  // partial unique: two active profiles for same learner should be rejected
  await db.insert(s.iepProfiles).values({ tenantId: "t", learnerId: "L", status: "active", reviewDate: new Date() });
  let threw = false;
  try {
    await db.insert(s.iepProfiles).values({ tenantId: "t", learnerId: "L", status: "active", reviewDate: new Date() });
  } catch { threw = true; }
  expect(threw).toBe(true);
  // but a draft is fine alongside an active
  await db.insert(s.iepProfiles).values({ tenantId: "t", learnerId: "L", status: "draft", reviewDate: new Date() });
  expect((await db.select().from(s.iepProfiles)).length).toBe(2);
});
