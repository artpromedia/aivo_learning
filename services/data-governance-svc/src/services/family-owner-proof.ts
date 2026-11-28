import { familyErasureOwnerProofs } from "@aivo/db";
import { verifyFamilyErasureProof as validProof, type FamilyErasureProof as Proof } from "@aivo/enterprise-core";
export { validProof, type Proof };
import { sql } from "drizzle-orm";

// Keys are public Ed25519 keys belonging to the owner or its designated
// evidence custodian. The API and operator do not possess the signing keys.
export const SERVICE_OWNERS = [
  "comms-svc",
  "brain-svc",
  "iep-svc",
  "recommendation-svc",
  "mastery-svc",
  "math-recognizer-svc",
] as const;
export const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
export async function ownerProofs(
  tx: any,
  names: readonly string[],
  scope: { tenantId: string; subjectType: string; subjectId: string; dsarId: string },
) {
  const result = await tx.execute(sql`SELECT p.proof FROM ${familyErasureOwnerProofs} p WHERE
    p.tenant_id=${scope.tenantId}::uuid AND p.dsar_id=${scope.dsarId}::uuid AND
    ((p.owner NOT LIKE 'processor-%' AND p.owner <> 'comms-delivery-processors') OR EXISTS (
      SELECT 1 FROM family_erasure_owner_tasks w WHERE w.dsar_id=p.dsar_id AND w.tenant_id=p.tenant_id AND w.owner=p.owner
        AND w.status='confirmed' AND w.dispatched_at <= (p.proof->>'confirmedAt')::timestamptz))
    AND p.owner IN
    (${sql.join(
      names.map((n) => sql`${n}`),
      sql`, `,
    )})`);
  const records = (Array.isArray(result) ? result : result.rows).map((r: { proof: Proof }) => r.proof);
  for (const name of names) {
    const proof = records.find((p: Proof) => p.owner === name);
    if (
      !validProof(proof) ||
      proof.subjectId !== scope.subjectId ||
      proof.subjectType !== scope.subjectType ||
      proof.tenantId !== scope.tenantId ||
      proof.dsarId !== scope.dsarId
    )
      throw Error("owner_confirmation_pending:" + name);
  }
}
