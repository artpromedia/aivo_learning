import { createPublicKey, verify } from "node:crypto";

// Verify signed evidence against public Ed25519 keys pinned for each data owner.
const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
const OWNER = /^[a-z][a-z0-9-]{0,60}$/;
export interface FamilyErasureProof {
  version: "aivo.family-erasure/v1";
  owner: string;
  tenantId: string;
  subjectType: "learner" | "user";
  subjectId: string;
  dsarId: string;
  disposition: "erased" | "no_records" | "inventory";
  processors?: { owner: string; refs: string[] }[];
  evidenceSha256: string;
  confirmedAt: string;
  signature: string;
}
function signedProofBytes(p: Omit<FamilyErasureProof, "signature">) {
  return Buffer.from(
    JSON.stringify([
      p.version,
      p.owner,
      p.tenantId,
      p.subjectType,
      p.subjectId,
      p.dsarId,
      p.disposition,
      p.evidenceSha256,
      p.confirmedAt,
      ...(p.disposition === "inventory" ? [p.processors?.map((r) => [r.owner, r.refs])] : []),
    ]),
  );
}
export function verifyFamilyErasureProof(
  value: unknown,
  env = process.env,
  now = Date.now(),
): value is FamilyErasureProof {
  if (!value || typeof value !== "object") return false;
  const p = value as FamilyErasureProof;
  if (
    p.version !== "aivo.family-erasure/v1" ||
    !OWNER.test(p.owner) ||
    ![p.tenantId, p.subjectId, p.dsarId].every((id) => typeof id === "string" && UUID.test(id)) ||
    !["learner", "user"].includes(p.subjectType) ||
    !["erased", "no_records", "inventory"].includes(p.disposition) ||
    !/^[a-f0-9]{64}$/.test(p.evidenceSha256) ||
    typeof p.confirmedAt !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(p.confirmedAt) ||
    !(Date.parse(p.confirmedAt) <= now) ||
    typeof p.signature !== "string" ||
    !/^[a-zA-Z0-9_-]{86}$/.test(p.signature)
  )
    return false;
  if (p.owner === "model-inventory") {
    if (p.disposition !== "inventory" || !Array.isArray(p.processors) || p.processors.length > 32)
      return false;
    const seen = new Set<string>();
    for (const record of p.processors) {
      if (
        !record ||
        typeof record.owner !== "string" ||
        !/^processor-[a-z][a-z0-9-]{0,44}$/.test(record.owner) ||
        seen.has(record.owner) ||
        !Array.isArray(record.refs) ||
        !record.refs.length ||
        record.refs.length > 500 ||
        record.refs.some(
          (ref) =>
            typeof ref !== "string" ||
            !/^[A-Za-z0-9_.:-]{1,160}$/.test(ref) ||
            [p.subjectId, p.tenantId, p.dsarId].includes(ref),
        )
      )
        return false;
      seen.add(record.owner);
    }
  } else if (p.disposition === "inventory" || p.processors !== undefined) return false;
  try {
    const pinned = JSON.parse(env.FAMILY_ERASURE_OWNER_PUBLIC_KEYS ?? "{}");
    if (!Object.hasOwn(pinned, p.owner) || typeof pinned[p.owner] !== "string") return false;
    const key = createPublicKey(pinned[p.owner]);
    return (
      key.asymmetricKeyType === "ed25519" &&
      verify(null, signedProofBytes(p), key, Buffer.from(p.signature, "base64url"))
    );
  } catch {
    return false;
  }
}
