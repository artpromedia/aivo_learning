import { TEST_ACTIVE_PACK_VERSION } from "./whole-learner-policy-seed.js";

if (process.env.DATABASE_URL) {
  const dbmod = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const db = dbmod.createDb(process.env.DATABASE_URL);
  try {
    const pack = dbmod.US_FEDERAL_BASELINE_PACK;
    await db
      .update(dbmod.wholeLearnerPolicyPacks)
      .set({ state: "retired", updatedAt: new Date() })
      .where(and(
        eq(dbmod.wholeLearnerPolicyPacks.domain, pack.domain),
        eq(dbmod.wholeLearnerPolicyPacks.jurisdiction, pack.jurisdiction),
        eq(dbmod.wholeLearnerPolicyPacks.layer, pack.layer),
        eq(dbmod.wholeLearnerPolicyPacks.version, TEST_ACTIVE_PACK_VERSION),
        eq(dbmod.wholeLearnerPolicyPacks.state, "active"),
      ));
  } finally {
    await dbmod.closeDb(db);
  }
} else {
  console.log("Skipping whole-learner policy fixture cleanup: DATABASE_URL is not set");
}
