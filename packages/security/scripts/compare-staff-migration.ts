import { createPublicKey, verify, type KeyObject } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { compareStaffMigration, type StaffMigrationSubject } from "../src/staff-migration.js";

interface SignedInventory { payload: string; signature: string }
interface Inventory {
  version: 1;
  audience: "aivo.workforce.migration";
  batchRef: string;
  policyVersion: "workforce.v1";
  asOfMs: number;
  expiresAtMs: number;
  subjects: (StaffMigrationSubject & { staffRef: string })[];
}

/** The pinned public key belongs to an inventory signer independently authorized by the owning services. */
export function compareSignedInventory(input: SignedInventory, key: KeyObject, nowMs: number) {
  if (key.asymmetricKeyType !== "ed25519" || typeof input.payload !== "string" || input.payload.length > 28_000_000 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(input.payload) || typeof input.signature !== "string") throw new Error("Invalid inventory envelope");
  const bytes = Buffer.from(input.payload, "base64");
  const signature = Buffer.from(input.signature, "base64");
  if (bytes.toString("base64") !== input.payload || signature.length !== 64 ||
      !verify(null, bytes, key, signature)) throw new Error("Inventory signature did not verify");
  const inventory: Inventory = JSON.parse(bytes.toString("utf8"));
  if (inventory.version !== 1 || inventory.audience !== "aivo.workforce.migration" || inventory.policyVersion !== "workforce.v1" ||
      !Number.isSafeInteger(nowMs) || !Number.isSafeInteger(inventory.asOfMs) || !Number.isSafeInteger(inventory.expiresAtMs) ||
      typeof inventory.batchRef !== "string" || !/^[a-z0-9_-]{1,96}$/i.test(inventory.batchRef) ||
      inventory.asOfMs <= 0 || inventory.asOfMs > nowMs || inventory.expiresAtMs <= nowMs ||
      !Array.isArray(inventory.subjects)) throw new Error("Invalid or expired inventory");
  const seen = new Set<string>();
  return {
    batchRef: inventory.batchRef, asOfMs: inventory.asOfMs, policyVersion: inventory.policyVersion,
    rows: inventory.subjects.map(subject => {
      if (typeof subject.staffRef !== "string" || !/^[a-f0-9]{64}$/.test(subject.staffRef) || seen.has(subject.staffRef) ||
          typeof subject.verifiedWorkforceIdentity !== "boolean" || typeof subject.sourceComplete !== "boolean" ||
          typeof subject.revoked !== "boolean" || !Array.isArray(subject.oldRights) || !Array.isArray(subject.proposedRights))
        throw new Error("Incomplete or duplicate subject");
      seen.add(subject.staffRef);
      const { retained, ...impact } = compareStaffMigration(subject, inventory.asOfMs);
      // Output is an impact report, never an importable entitlement grant.
      return { pseudonymousStaffRef: subject.staffRef, ...impact, retainedCount: retained.length };
    }),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [input, publicKey] = process.argv.slice(2);
  if (!input || !publicKey) throw new Error("Usage: compare-staff-migration.ts signed-inventory.json trusted-inventory-signer.pem");
  const result = compareSignedInventory(JSON.parse(readFileSync(input, "utf8")), createPublicKey(readFileSync(publicKey)), Date.now());
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
}
