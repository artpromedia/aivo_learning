import { eq } from "drizzle-orm";
import { learners, readCanonicalFamilyIep, type Database, type FamilyIepView } from "@aivo/db";
import { runScoped, type AuthUser } from "../auth.js";
import { isIepCanonicalCutoverEnabled } from "./iep-cutover.js";

/** Called after the endpoint has verified the relationship and subscription.
 * Resolve the learner's tenant before deciding which store supplies this read. */
export async function canonicalFamilyIep(
  db: Database,
  claims: AuthUser,
  learnerId: string,
  view: FamilyIepView = "goals",
  authorizeCanonical?: () => Promise<void>,
) {
  const [learner] = await runScoped(db, claims, (tx) =>
    tx.select({ tenantId: learners.tenantId }).from(learners).where(eq(learners.id, learnerId)),
  );
  if (!learner?.tenantId)
    throw Object.assign(new Error("Cannot select this learner's IEP workspace"), { statusCode: 503 });
  const tenantId = learner.tenantId;
  if (!(await isIepCanonicalCutoverEnabled(tenantId))) return null;
  await authorizeCanonical?.();
  return readCanonicalFamilyIep(db, tenantId, learnerId, view);
}
