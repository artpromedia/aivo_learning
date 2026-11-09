/**
 * Keyed receipt signing (Workstream A3, GL-A3-4).
 *
 * The audit chain proves ORDER (each row hashes its predecessor) but not
 * WHO issued a receipt: a DSAR erasure receipt was an unsigned jsonb blob
 * any writer with table access could fabricate. This module adds the
 * signer:
 *
 *  - HMAC-SHA256 over (signer ‖ signedAt ‖ canonical-payload-hash) with a
 *    versioned rotatable keyring (AIVO_RECEIPT_SIGNING_KEY_V<N>) — the
 *    same rotation model as the pseudonym keyring;
 *  - the signature block names its algorithm, key version, signer identity
 *    and signing time, ALL covered by the MAC — a receipt cannot be
 *    re-attributed or re-dated without the key;
 *  - verification is an issue list (house convention), and signing FAILS
 *    CLOSED — no key, no signature, never a fabricated one.
 *
 * HMAC (shared-key) rather than asymmetric signatures by design: receipts
 * are verified by our own services, key custody stays in the secret
 * manager, and rotation is the operational story we already run for
 * pseudonyms. If third-party verification is ever needed, add an
 * Ed25519 mode as a new `alg` — the block carries its algorithm.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { canonicalize } from "./audit-chain.js";

export interface SigningKeyring {
  /** Key material by version. */
  keys: Record<number, string>;
  /** Version new signatures are minted under. */
  activeVersion: number;
}

/** Load the keyring from AIVO_RECEIPT_SIGNING_KEY_V<N>; null when none. */
export function signingKeyringFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): SigningKeyring | null {
  const keys: Record<number, string> = {};
  let max = 0;
  for (const [name, value] of Object.entries(env)) {
    const match = /^AIVO_RECEIPT_SIGNING_KEY_V(\d+)$/.exec(name);
    if (match && value) {
      const version = Number(match[1]);
      keys[version] = value;
      if (version > max) max = version;
    }
  }
  if (max === 0) return null;
  return { keys, activeVersion: max };
}

export interface ReceiptSignature {
  alg: "hmac-sha256";
  keyVersion: number;
  /** Issuing identity, e.g. "data-governance-svc". Covered by the MAC. */
  signer: string;
  /** RFC3339 signing time. Covered by the MAC. */
  signedAt: string;
  /** SHA-256 of the canonicalized payload (key-order independent). */
  payloadSha256: string;
  /** Hex HMAC-SHA256 over signer, signedAt and payloadSha256. */
  signature: string;
}

function mac(key: string, sig: Omit<ReceiptSignature, "signature">): string {
  return createHmac("sha256", key)
    .update(`${sig.alg}\n${sig.keyVersion}\n${sig.signer}\n${sig.signedAt}\n${sig.payloadSha256}`)
    .digest("hex");
}

/** Sign a receipt payload. Throws without the active key — fail closed. */
export function signReceipt(
  payload: unknown,
  keyring: SigningKeyring,
  signer: string,
  signedAt: string = new Date().toISOString(),
): ReceiptSignature {
  const key = keyring.keys[keyring.activeVersion];
  if (!key) {
    throw new Error(`receipt signing key v${keyring.activeVersion} is not configured`);
  }
  if (!signer) throw new Error("signReceipt requires a signer identity");
  const base: Omit<ReceiptSignature, "signature"> = {
    alg: "hmac-sha256",
    keyVersion: keyring.activeVersion,
    signer,
    signedAt,
    payloadSha256: createHash("sha256").update(canonicalize(payload)).digest("hex"),
  };
  return { ...base, signature: mac(key, base) };
}

/** Issue-list verification: every problem reported, nothing guessed. */
export function verifyReceiptSignature(
  payload: unknown,
  signature: ReceiptSignature,
  keyring: SigningKeyring,
): { valid: boolean; issues: string[] } {
  const issues: string[] = [];
  if (signature.alg !== "hmac-sha256") issues.push(`unsupported alg: ${signature.alg}`);
  const key = keyring.keys[signature.keyVersion];
  if (!key) issues.push(`key v${signature.keyVersion} not in keyring`);
  const payloadSha256 = createHash("sha256").update(canonicalize(payload)).digest("hex");
  if (payloadSha256 !== signature.payloadSha256) issues.push("payload hash mismatch");
  if (key && issues.length === 0) {
    const expected = mac(key, {
      alg: signature.alg,
      keyVersion: signature.keyVersion,
      signer: signature.signer,
      signedAt: signature.signedAt,
      payloadSha256: signature.payloadSha256,
    });
    const a = Buffer.from(expected, "hex");
    const b = Buffer.from(signature.signature ?? "", "hex");
    if (a.length !== b.length || !timingSafeEqual(a, b)) issues.push("signature mismatch");
  }
  return { valid: issues.length === 0, issues };
}

/**
 * Signed statement anchoring an audit-chain head: "as of signedAt, the
 * chain at <headHash> is what <signer> attests to". Periodically anchoring
 * gives the sha256 chain the signer identity it lacked — rewriting history
 * now requires the signing key, not just table access.
 */
export function signAuditAnchor(
  headHash: string,
  keyring: SigningKeyring,
  signer: string,
  signedAt?: string,
): ReceiptSignature {
  return signReceipt({ kind: "audit_chain_anchor", headHash }, keyring, signer, signedAt);
}
