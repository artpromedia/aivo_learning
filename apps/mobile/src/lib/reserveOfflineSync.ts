/**
 * WS6.4 — Mobile offline lookahead reserve sync (encrypted at rest).
 *
 * After each completed session, downloads the learner's ready reserve envelopes
 * (target 3 lessons, minimum 2, Decision D5) and stores them encrypted at rest
 * with a per-learner 256-bit key held in secure storage (`keyStore`), scoped
 * per `(accountId, learnerId)` with explicit TTL expiry (default 7 days) and
 * `learnerContextDigest`.
 *
 * When offline or when the backend is unreachable, the Learning Studio host
 * opens the next unexpired, gate-certified local envelope (refusing any
 * envelope that is expired, lacks passing `gateReceipts`, or carries a stale
 * `learnerContextDigest`) and queues learner responses for upload once
 * connectivity returns.
 *
 * Minor device data policy: `purgeLearnerReserveOfflineData(learnerId)` wipes
 * all cached encrypted envelopes, queued offline responses, AND the per-learner
 * encryption key on sign-out or account switch.
 *
 * Pure TypeScript with zero native-module imports so it runs both inside Expo
 * (injected with `secureKeyValueStore` / `chunkedSecureKeyValueStore`) and
 * under bare Node `--experimental-strip-types` unit tests.
 */

export const MOBILE_RESERVE_TARGET_LESSONS = 3;
export const MOBILE_RESERVE_MIN_LESSONS = 2;
export const DEFAULT_RESERVE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface ReserveKeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** In-memory store for tests and non-persistent fallback. */
export function createInMemoryReserveStore(seed: Record<string, string> = {}): ReserveKeyValueStore {
  const map = new Map<string, string>(Object.entries(seed));
  return {
    async getItem(key: string): Promise<string | null> {
      return map.has(key) ? (map.get(key) as string) : null;
    },
    async setItem(key: string, value: string): Promise<void> {
      map.set(key, value);
    },
    async removeItem(key: string): Promise<void> {
      map.delete(key);
    },
  };
}

export interface GateCheckReceipt {
  passed: boolean;
  reason?: string;
}

export interface ReserveGateReceipts {
  readability?: GateCheckReceipt;
  grounding?: GateCheckReceipt;
  safety?: GateCheckReceipt;
  accommodations?: GateCheckReceipt;
  disclosure?: GateCheckReceipt;
  allPassed: boolean;
  issuedAt?: string;
  [key: string]: unknown;
}

export interface OfflineReserveEnvelope {
  envelopeId: string;
  reserveItemId: string;
  tenantId: string;
  learnerId: string;
  tutorSlug: string;
  subject: string;
  objectiveId: string;
  deliveryLevel: string;
  gradeTarget: string;
  learnerContextDigest: string | null;
  title: string;
  steps: Array<Record<string, unknown>>;
  accommodationsApplied: string[];
  gateReceipts: ReserveGateReceipts | null | undefined;
  createdAt: string;
  expiresAt: string;
  consumed?: boolean;
  consumedAt?: string | null;
}

export interface QueuedOfflineLessonResponse {
  id: string;
  accountId: string;
  learnerId: string;
  envelopeId: string;
  reserveItemId: string;
  tutorSlug: string;
  stepId: string;
  response: unknown;
  completed: boolean;
  recordedAt: string;
  attempts: number;
}

interface EncryptedBlob {
  v: 1;
  alg: "AES-GCM" | "XOR-HMAC-SHA256";
  iv: string;
  ciphertext: string;
  tag?: string;
  accountId: string;
  learnerId: string;
  savedAt: string;
  expiresAt: string;
}

interface StoredReserveBundle {
  v: 1;
  accountId: string;
  learnerId: string;
  syncedAt: string;
  envelopes: OfflineReserveEnvelope[];
  consumedItems?: Record<string, string>;
}

interface StoredResponseQueue {
  v: 1;
  accountId: string;
  learnerId: string;
  items: QueuedOfflineLessonResponse[];
}

/* ----------------------------- Key naming --------------------------------- */

const KEY_PREFIX = "aivo.reserve.key.v1";
const DATA_PREFIX = "aivo.reserve.envelopes.v1";
const QUEUE_PREFIX = "aivo.reserve.responses.v1";
const INDEX_PREFIX = "aivo.reserve.learner_accounts.v1";
const ACCOUNT_INDEX_PREFIX = "aivo.reserve.account_learners.v1";

function safePart(raw: string): string {
  return encodeURIComponent(raw.trim()).replace(/%/g, "_");
}

function learnerKeyStorageKey(accountId: string, learnerId: string): string {
  return `${KEY_PREFIX}.${safePart(accountId)}.${safePart(learnerId)}`;
}

function learnerDataStorageKey(accountId: string, learnerId: string): string {
  return `${DATA_PREFIX}.${safePart(accountId)}.${safePart(learnerId)}`;
}

function learnerQueueStorageKey(accountId: string, learnerId: string): string {
  return `${QUEUE_PREFIX}.${safePart(accountId)}.${safePart(learnerId)}`;
}

function learnerAccountsIndexKey(learnerId: string): string {
  return `${INDEX_PREFIX}.${safePart(learnerId)}`;
}

function accountLearnersIndexKey(accountId: string): string {
  return `${ACCOUNT_INDEX_PREFIX}.${safePart(accountId)}`;
}

/* --------------------------- Base64 / bytes ------------------------------- */

type BufferLike = {
  from(input: Uint8Array | string, encoding?: string): { toString(enc: string): string } & Uint8Array;
};

function nodeBuffer(): BufferLike | undefined {
  return (globalThis as unknown as { Buffer?: BufferLike }).Buffer;
}

function bytesToBase64(bytes: Uint8Array): string {
  const Buf = nodeBuffer();
  if (Buf) {
    return Buf.from(bytes).toString("base64");
  }
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const Buf = nodeBuffer();
  if (Buf) {
    return new Uint8Array(Buf.from(b64, "base64"));
  }
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(out);
    return out;
  }
  // Deterministic-free fallback only if WebCrypto RNG is absent in a bare test runtime.
  for (let i = 0; i < length; i += 1) {
    out[i] = Math.floor(Math.random() * 256) & 0xff;
  }
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i]! ^ b[i]!;
  }
  return diff === 0;
}

/* ---------------------- Pure SHA-256 / HMAC fallback ---------------------- */

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

function sha256Bytes(data: Uint8Array): Uint8Array {
  const bitLen = data.length * 8;
  const paddedLen = Math.ceil((data.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15]!, 7) ^ rotr(w[i - 15]!, 18) ^ (w[i - 15]! >>> 3);
      const s1 = rotr(w[i - 2]!, 17) ^ rotr(w[i - 2]!, 19) ^ (w[i - 2]! >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i]! + w[i]!) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  outView.setUint32(20, h5, false);
  outView.setUint32(24, h6, false);
  outView.setUint32(28, h7, false);
  return out;
}

function hmacSha256(key: Uint8Array, message: Uint8Array): Uint8Array {
  const blockSize = 64;
  const k = key.length > blockSize ? sha256Bytes(key) : key;
  const oKeyPad = new Uint8Array(blockSize + 32);
  const iKeyPad = new Uint8Array(blockSize + message.length);
  for (let i = 0; i < blockSize; i += 1) {
    const kb = i < k.length ? k[i]! : 0;
    oKeyPad[i] = kb ^ 0x5c;
    iKeyPad[i] = kb ^ 0x36;
  }
  iKeyPad.set(message, blockSize);
  const inner = sha256Bytes(iKeyPad);
  oKeyPad.set(inner, blockSize);
  return sha256Bytes(oKeyPad);
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function xorKeystream(key: Uint8Array, iv: Uint8Array, input: Uint8Array): Uint8Array {
  const out = new Uint8Array(input.length);
  let blockIndex = 0;
  for (let offset = 0; offset < input.length; offset += 32, blockIndex += 1) {
    const counter = new Uint8Array(4);
    new DataView(counter.buffer).setUint32(0, blockIndex, false);
    const block = hmacSha256(key, concatBytes(iv, counter));
    const len = Math.min(32, input.length - offset);
    for (let i = 0; i < len; i += 1) {
      out[offset + i] = input[offset + i]! ^ block[i]!;
    }
  }
  return out;
}

/* --------------------- Encryption at rest (per-learner) ------------------- */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function hasSubtleCrypto(preferFallback?: boolean): boolean {
  if (preferFallback) return false;
  return Boolean(globalThis.crypto?.subtle && typeof globalThis.crypto.subtle.importKey === "function");
}

async function encryptPayload(
  keyBytes: Uint8Array,
  plaintextJson: string,
  meta: { accountId: string; learnerId: string; savedAt: string; expiresAt: string; preferFallbackCrypto?: boolean },
): Promise<EncryptedBlob> {
  const iv = randomBytes(12);
  const plainBytes = textEncoder.encode(plaintextJson);
  const aad = textEncoder.encode(`aivo-reserve-v1:${meta.accountId}:${meta.learnerId}`);

  if (hasSubtleCrypto(meta.preferFallbackCrypto)) {
    const subtle = globalThis.crypto.subtle;
    const cryptoKey = await subtle.importKey("raw", keyBytes as BufferSource, { name: "AES-GCM" }, false, ["encrypt"]);
    const encrypted = await subtle.encrypt(
      { name: "AES-GCM", iv: iv as BufferSource, additionalData: aad as BufferSource },
      cryptoKey,
      plainBytes as BufferSource,
    );
    return {
      v: 1,
      alg: "AES-GCM",
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(new Uint8Array(encrypted)),
      accountId: meta.accountId,
      learnerId: meta.learnerId,
      savedAt: meta.savedAt,
      expiresAt: meta.expiresAt,
    };
  }

  // Authenticated encrypt-then-MAC fallback when WebCrypto SubtleCrypto is unavailable.
  const encKey = hmacSha256(keyBytes, textEncoder.encode("aivo-reserve-enc"));
  const macKey = hmacSha256(keyBytes, textEncoder.encode("aivo-reserve-mac"));
  const ciphertext = xorKeystream(encKey, iv, plainBytes);
  const tag = hmacSha256(macKey, concatBytes(aad, iv, ciphertext));
  return {
    v: 1,
    alg: "XOR-HMAC-SHA256",
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(ciphertext),
    tag: bytesToBase64(tag),
    accountId: meta.accountId,
    learnerId: meta.learnerId,
    savedAt: meta.savedAt,
    expiresAt: meta.expiresAt,
  };
}

async function decryptPayload(
  keyBytes: Uint8Array,
  blob: EncryptedBlob,
  expected: { accountId: string; learnerId: string },
): Promise<string | null> {
  if (!blob || blob.v !== 1) return null;
  if (blob.accountId !== expected.accountId || blob.learnerId !== expected.learnerId) return null;
  const iv = base64ToBytes(blob.iv);
  const ciphertext = base64ToBytes(blob.ciphertext);
  const aad = textEncoder.encode(`aivo-reserve-v1:${expected.accountId}:${expected.learnerId}`);

  try {
    if (blob.alg === "AES-GCM") {
      if (!globalThis.crypto?.subtle) return null;
      const cryptoKey = await globalThis.crypto.subtle.importKey("raw", keyBytes as BufferSource, { name: "AES-GCM" }, false, ["decrypt"]);
      const plain = await globalThis.crypto.subtle.decrypt(
        { name: "AES-GCM", iv: iv as BufferSource, additionalData: aad as BufferSource },
        cryptoKey,
        ciphertext as BufferSource,
      );
      return textDecoder.decode(new Uint8Array(plain));
    }
    if (blob.alg === "XOR-HMAC-SHA256") {
      if (!blob.tag) return null;
      const encKey = hmacSha256(keyBytes, textEncoder.encode("aivo-reserve-enc"));
      const macKey = hmacSha256(keyBytes, textEncoder.encode("aivo-reserve-mac"));
      const expectedTag = hmacSha256(macKey, concatBytes(aad, iv, ciphertext));
      const actualTag = base64ToBytes(blob.tag);
      if (!constantTimeEqual(expectedTag, actualTag)) return null;
      const plain = xorKeystream(encKey, iv, ciphertext);
      return textDecoder.decode(plain);
    }
    return null;
  } catch {
    return null;
  }
}

/* ----------------------------- Gate checks -------------------------------- */

/**
 * Verify that a reserve envelope carries passing gate receipts (WS5/WS6
 * contract: an envelope without passing gate receipts is NEVER opened).
 */
export function hasPassingGateReceipts(envelope: Pick<OfflineReserveEnvelope, "gateReceipts"> | null | undefined): boolean {
  const receipts = envelope?.gateReceipts;
  if (!receipts || typeof receipts !== "object") return false;
  if (receipts.allPassed !== true) return false;
  for (const key of ["readability", "grounding", "safety", "accommodations", "disclosure"] as const) {
    const check = receipts[key];
    if (check !== undefined && (!check || typeof check !== "object" || check.passed !== true)) {
      return false;
    }
  }
  return true;
}

export function isReserveEnvelopeExpired(envelope: Pick<OfflineReserveEnvelope, "expiresAt">, nowMs = Date.now()): boolean {
  const exp = Date.parse(envelope.expiresAt);
  if (!Number.isFinite(exp)) return true;
  return exp <= nowMs;
}

/* ---------------------------- Store registry ------------------------------ */

const defaultKeyStore = createInMemoryReserveStore();
const defaultDataStore = createInMemoryReserveStore();
const storeOperations = new WeakMap<ReserveKeyValueStore, Map<string, Promise<void>>>();

/** Serialize mutations of the same storage record across manager instances. */
async function withStoreOperation<T>(
  store: ReserveKeyValueStore,
  key: string,
  operation: () => Promise<T>,
): Promise<T> {
  let operations = storeOperations.get(store);
  if (!operations) {
    operations = new Map();
    storeOperations.set(store, operations);
  }
  const result = (operations.get(key) ?? Promise.resolve()).then(operation);
  const settled = result.then(() => undefined, () => undefined);
  operations.set(key, settled);
  try {
    return await result;
  } finally {
    if (operations.get(key) === settled) operations.delete(key);
  }
}

async function readIndex(store: ReserveKeyValueStore, key: string): Promise<string[]> {
  const raw = await store.getItem(key);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === "string") : [];
  } catch {
    return [];
  }
}

async function trackIndexEntry(store: ReserveKeyValueStore, key: string, entry: string): Promise<void> {
  const entries = await readIndex(store, key);
  if (!entries.includes(entry)) await store.setItem(key, JSON.stringify([...entries, entry]));
}

async function trackReserveLearner(store: ReserveKeyValueStore, accountId: string, learnerId: string): Promise<void> {
  await trackIndexEntry(store, learnerAccountsIndexKey(learnerId), accountId);
  const key = accountLearnersIndexKey(accountId);
  await withStoreOperation(store, key, () => trackIndexEntry(store, key, learnerId));
}

async function getOrCreateLearnerKey(
  keyStore: ReserveKeyValueStore,
  accountId: string,
  learnerId: string,
): Promise<Uint8Array> {
  const key = learnerKeyStorageKey(accountId, learnerId);
  const existing = await keyStore.getItem(key);
  if (existing) {
    const bytes = base64ToBytes(existing);
    if (bytes.length === 32) return bytes;
  }
  const fresh = randomBytes(32);
  await trackIndexEntry(keyStore, learnerAccountsIndexKey(learnerId), accountId);
  await keyStore.setItem(key, bytesToBase64(fresh));
  return fresh;
}

async function loadExistingLearnerKey(
  keyStore: ReserveKeyValueStore,
  accountId: string,
  learnerId: string,
): Promise<Uint8Array | null> {
  const existing = await keyStore.getItem(learnerKeyStorageKey(accountId, learnerId));
  if (!existing) return null;
  const bytes = base64ToBytes(existing);
  return bytes.length === 32 ? bytes : null;
}

/* ---------------------------- Sync Manager -------------------------------- */

export interface ReserveOfflineSyncOptions {
  /** Secure storage holding per-learner 256-bit encryption keys (e.g. expo-secure-store). */
  keyStore?: ReserveKeyValueStore;
  /** Durable storage holding encrypted reserve envelopes & offline response queues. */
  dataStore?: ReserveKeyValueStore;
  /** Default TTL for cached reserve envelopes (defaults to 7 days). */
  ttlMs?: number;
  /** Test hook to force the authenticated XOR+HMAC-SHA256 fallback path. */
  preferFallbackCrypto?: boolean;
}

export interface SyncAfterSessionInput {
  accountId: string;
  learnerId: string;
  tutorSlug?: string;
  expectedContextDigest?: string | null;
  /** Fetches the learner's ready reserve envelopes from learning-svc (target 3, min 2). */
  fetchReserve: (args: { learnerId: string; tutorSlug?: string; limit: number }) => Promise<OfflineReserveEnvelope[]>;
  nowMs?: number;
}

export interface SyncAfterSessionResult {
  syncedCount: number;
  validCount: number;
  belowMinimum: boolean;
  rejectedExpired: number;
  rejectedMissingReceipts: number;
  rejectedContextMismatch: number;
  expiresAt: string;
}

export type OpenOfflineEnvelopeResult =
  | { ok: true; envelope: OfflineReserveEnvelope; remainingCount: number }
  | {
      ok: false;
      reason:
        | "empty"
        | "expired"
        | "missing_gate_receipts"
        | "context_digest_mismatch"
        | "key_missing_or_corrupt";
    };

interface ReserveScope {
  accountId: string;
  learnerId: string;
}

interface OpenOfflineEnvelopeInput extends ReserveScope {
  tutorSlug?: string;
  tenantId?: string;
  envelopeId?: string;
  signal?: AbortSignal;
  expectedContextDigest?: string | null;
  nowMs?: number;
  markConsumed?: boolean;
}

export interface QueueOfflineResponseInput {
  accountId: string;
  learnerId: string;
  envelopeId: string;
  reserveItemId: string;
  tutorSlug: string;
  stepId: string;
  response: unknown;
  completed?: boolean;
  id?: string;
  nowMs?: number;
}

export interface FlushOfflineResponsesResult {
  uploaded: number;
  remaining: number;
  failed: number;
}

export class ReserveOfflineSyncManager {
  private readonly keyStore: ReserveKeyValueStore;
  private readonly dataStore: ReserveKeyValueStore;
  private readonly ttlMs: number;
  private readonly preferFallbackCrypto: boolean;

  constructor(opts: ReserveOfflineSyncOptions = {}) {
    this.keyStore = opts.keyStore ?? defaultKeyStore;
    this.dataStore = opts.dataStore ?? defaultDataStore;
    this.ttlMs = opts.ttlMs ?? DEFAULT_RESERVE_TTL_MS;
    this.preferFallbackCrypto = Boolean(opts.preferFallbackCrypto);
  }

  /**
   * After a session finishes, download the learner's ready reserve envelopes
   * (target 3, minimum 2), filter out expired or uncertified envelopes, and
   * persist them encrypted at rest under a per-learner key in secure storage.
   */
  async syncAfterSession(input: SyncAfterSessionInput): Promise<SyncAfterSessionResult> {
    const nowMs = input.nowMs ?? Date.now();
    const fetched = await input.fetchReserve({
      learnerId: input.learnerId,
      tutorSlug: input.tutorSlug,
      limit: MOBILE_RESERVE_TARGET_LESSONS,
    });
    return withStoreOperation(this.dataStore, learnerAccountsIndexKey(input.learnerId), () =>
      this.storeReserveEnvelopes(input, fetched, nowMs),
    );
  }

  private async storeReserveEnvelopes(
    input: SyncAfterSessionInput,
    fetched: OfflineReserveEnvelope[],
    nowMs: number,
  ): Promise<SyncAfterSessionResult> {
    const maxExpiresAtMs = nowMs + this.ttlMs;
    const keyBytes = await getOrCreateLearnerKey(this.keyStore, input.accountId, input.learnerId);
    const storageKey = learnerDataStorageKey(input.accountId, input.learnerId);
    const consumedItems = new Map<string, string>();
    const previous = await this.dataStore.getItem(storageKey);
    if (previous) {
      try {
        const clear = await decryptPayload(keyBytes, JSON.parse(previous) as EncryptedBlob, input);
        const bundle = clear ? JSON.parse(clear) as StoredReserveBundle : null;
        for (const [id, expiresAt] of Object.entries(bundle?.consumedItems ?? {})) {
          if (!isReserveEnvelopeExpired({ expiresAt }, nowMs)) consumedItems.set(id, expiresAt);
        }
        for (const env of bundle?.envelopes ?? []) {
          if (env.consumed && !isReserveEnvelopeExpired(env, nowMs)) consumedItems.set(env.reserveItemId, env.expiresAt);
        }
      } catch {
        // A corrupt prior bundle cannot contribute local consumption receipts.
      }
    }

    let rejectedExpired = 0;
    let rejectedMissingReceipts = 0;
    let rejectedContextMismatch = 0;
    const accepted: OfflineReserveEnvelope[] = [];

    for (const raw of fetched) {
      if (raw.learnerId !== input.learnerId) continue;
      if (consumedItems.has(raw.reserveItemId) || accepted.some(env => env.reserveItemId === raw.reserveItemId)) continue;
      if (!hasPassingGateReceipts(raw)) {
        rejectedMissingReceipts += 1;
        continue;
      }
      const rawExpMs = raw.expiresAt ? Date.parse(raw.expiresAt) : maxExpiresAtMs;
      const effectiveExpMs = Number.isFinite(rawExpMs) ? Math.min(rawExpMs, maxExpiresAtMs) : maxExpiresAtMs;
      if (effectiveExpMs <= nowMs) {
        rejectedExpired += 1;
        continue;
      }
      if (
        input.expectedContextDigest !== undefined &&
        input.expectedContextDigest !== null &&
        raw.learnerContextDigest !== input.expectedContextDigest
      ) {
        rejectedContextMismatch += 1;
        continue;
      }
      accepted.push({
        ...raw,
        expiresAt: new Date(effectiveExpMs).toISOString(),
        consumed: false,
        consumedAt: null,
      });
      if (accepted.length >= MOBILE_RESERVE_TARGET_LESSONS) break;
    }

    const bundleExpiresAt = new Date(maxExpiresAtMs).toISOString();
    await trackReserveLearner(this.dataStore, input.accountId, input.learnerId);

    const bundle: StoredReserveBundle = {
      v: 1,
      accountId: input.accountId,
      learnerId: input.learnerId,
      syncedAt: new Date(nowMs).toISOString(),
      envelopes: accepted,
      consumedItems: Object.fromEntries(consumedItems),
    };
    const encrypted = await encryptPayload(keyBytes, JSON.stringify(bundle), {
      accountId: input.accountId,
      learnerId: input.learnerId,
      savedAt: bundle.syncedAt,
      expiresAt: bundleExpiresAt,
      preferFallbackCrypto: this.preferFallbackCrypto,
    });
    await this.dataStore.setItem(
      storageKey,
      JSON.stringify(encrypted),
    );

    return {
      syncedCount: accepted.length,
      validCount: accepted.length,
      belowMinimum: accepted.length < MOBILE_RESERVE_MIN_LESSONS,
      rejectedExpired,
      rejectedMissingReceipts,
      rejectedContextMismatch,
      expiresAt: bundleExpiresAt,
    };
  }

  /**
   * When offline or the backend is unreachable, decrypt and open the next
   * unexpired, gate-certified local envelope for the learner.
   */
  async openNextOfflineEnvelope(input: OpenOfflineEnvelopeInput): Promise<OpenOfflineEnvelopeResult> {
    return withStoreOperation(this.dataStore, learnerAccountsIndexKey(input.learnerId), () =>
      this.readOfflineEnvelope(input),
    );
  }

  private async readOfflineEnvelope(input: OpenOfflineEnvelopeInput): Promise<OpenOfflineEnvelopeResult> {
    const nowMs = input.nowMs ?? Date.now();
    const keyBytes = await loadExistingLearnerKey(this.keyStore, input.accountId, input.learnerId);
    const rawBlob = await this.dataStore.getItem(learnerDataStorageKey(input.accountId, input.learnerId));
    if (!rawBlob) return { ok: false, reason: "empty" };
    if (!keyBytes) return { ok: false, reason: "key_missing_or_corrupt" };

    let blob: EncryptedBlob;
    try {
      blob = JSON.parse(rawBlob) as EncryptedBlob;
    } catch {
      return { ok: false, reason: "key_missing_or_corrupt" };
    }
    if (Date.parse(blob.expiresAt) <= nowMs) {
      return { ok: false, reason: "expired" };
    }

    const decrypted = await decryptPayload(keyBytes, blob, {
      accountId: input.accountId,
      learnerId: input.learnerId,
    });
    if (!decrypted) return { ok: false, reason: "key_missing_or_corrupt" };

    let bundle: StoredReserveBundle;
    try {
      bundle = JSON.parse(decrypted) as StoredReserveBundle;
    } catch {
      return { ok: false, reason: "key_missing_or_corrupt" };
    }

    const matchesScope = (env: OfflineReserveEnvelope) => !env.consumed &&
      env.learnerId === input.learnerId &&
      (!input.tenantId || env.tenantId === input.tenantId) &&
      (!input.tutorSlug || env.tutorSlug === input.tutorSlug);
    const candidates = bundle.envelopes.filter(matchesScope);
    if (candidates.length === 0) return { ok: false, reason: "empty" };

    let sawExpired = false;
    let sawMissingReceipts = false;
    let sawContextMismatch = false;
    let chosen: OfflineReserveEnvelope | null = null;

    for (const env of candidates) {
      if (input.envelopeId && env.envelopeId !== input.envelopeId) continue;
      if (isReserveEnvelopeExpired(env, nowMs)) {
        sawExpired = true;
        continue;
      }
      if (!hasPassingGateReceipts(env)) {
        sawMissingReceipts = true;
        continue;
      }
      if (
        input.expectedContextDigest !== undefined &&
        input.expectedContextDigest !== null &&
        env.learnerContextDigest !== input.expectedContextDigest
      ) {
        sawContextMismatch = true;
        continue;
      }
      chosen = env;
      break;
    }

    if (!chosen) {
      if (sawMissingReceipts) return { ok: false, reason: "missing_gate_receipts" };
      if (sawContextMismatch) return { ok: false, reason: "context_digest_mismatch" };
      if (sawExpired) return { ok: false, reason: "expired" };
      return { ok: false, reason: "empty" };
    }

    if (input.signal?.aborted) return { ok: false, reason: "empty" };
    if (input.markConsumed !== false) {
      await trackReserveLearner(this.dataStore, input.accountId, input.learnerId);
      chosen.consumed = true;
      chosen.consumedAt = new Date(nowMs).toISOString();
      const updated = await encryptPayload(keyBytes, JSON.stringify(bundle), {
        accountId: input.accountId,
        learnerId: input.learnerId,
        savedAt: new Date(nowMs).toISOString(),
        expiresAt: blob.expiresAt,
        preferFallbackCrypto: this.preferFallbackCrypto,
      });
      if (input.signal?.aborted) return { ok: false, reason: "empty" };
      await this.dataStore.setItem(
        learnerDataStorageKey(input.accountId, input.learnerId),
        JSON.stringify(updated),
      );
    }

    const remainingCount = bundle.envelopes.filter(
      (env) =>
        matchesScope(env) &&
        !isReserveEnvelopeExpired(env, nowMs) &&
        hasPassingGateReceipts(env) &&
        (!input.expectedContextDigest || env.learnerContextDigest === input.expectedContextDigest),
    ).length;

    return { ok: true, envelope: chosen, remainingCount };
  }

  /** Inspect how many valid, unexpired, unconsumed envelopes remain locally. */
  async localReserveDepth(input: ReserveScope & {
    tutorSlug?: string;
    nowMs?: number;
  }): Promise<number> {
    return withStoreOperation(this.dataStore, learnerAccountsIndexKey(input.learnerId), () =>
      this.readLocalReserveDepth(input),
    );
  }

  private async readLocalReserveDepth(input: ReserveScope & { tutorSlug?: string; nowMs?: number }): Promise<number> {
    const nowMs = input.nowMs ?? Date.now();
    const keyBytes = await loadExistingLearnerKey(this.keyStore, input.accountId, input.learnerId);
    const rawBlob = await this.dataStore.getItem(learnerDataStorageKey(input.accountId, input.learnerId));
    if (!keyBytes || !rawBlob) return 0;
    try {
      const blob = JSON.parse(rawBlob) as EncryptedBlob;
      if (Date.parse(blob.expiresAt) <= nowMs) return 0;
      const decrypted = await decryptPayload(keyBytes, blob, {
        accountId: input.accountId,
        learnerId: input.learnerId,
      });
      if (!decrypted) return 0;
      const bundle = JSON.parse(decrypted) as StoredReserveBundle;
      return bundle.envelopes.filter(
        (env) =>
          !env.consumed &&
          (!input.tutorSlug || env.tutorSlug === input.tutorSlug) &&
          !isReserveEnvelopeExpired(env, nowMs) &&
          hasPassingGateReceipts(env),
      ).length;
    } catch {
      return 0;
    }
  }

  /** Queue a learner response recorded during an offline reserve lesson. */
  async queueOfflineResponse(input: QueueOfflineResponseInput): Promise<QueuedOfflineLessonResponse> {
    return withStoreOperation(this.dataStore, learnerAccountsIndexKey(input.learnerId), () =>
      this.appendOfflineResponse(input),
    );
  }

  private async appendOfflineResponse(input: QueueOfflineResponseInput): Promise<QueuedOfflineLessonResponse> {
    const nowMs = input.nowMs ?? Date.now();
    const existing = await this.readResponseQueue(input);
    const duplicate = input.id && existing.find((entry) => entry.id === input.id);
    if (duplicate) return duplicate;

    const keyBytes = await getOrCreateLearnerKey(this.keyStore, input.accountId, input.learnerId);
    await trackReserveLearner(this.dataStore, input.accountId, input.learnerId);
    const entry: QueuedOfflineLessonResponse = {
      id: input.id ?? `resp_${nowMs}_${Math.random().toString(36).slice(2, 10)}`,
      accountId: input.accountId,
      learnerId: input.learnerId,
      envelopeId: input.envelopeId,
      reserveItemId: input.reserveItemId,
      tutorSlug: input.tutorSlug,
      stepId: input.stepId,
      response: input.response,
      completed: Boolean(input.completed),
      recordedAt: new Date(nowMs).toISOString(),
      attempts: 0,
    };
    await this.writeResponseQueue(input, [...existing, entry], keyBytes, nowMs);
    return entry;
  }

  private async writeResponseQueue(
    scope: ReserveScope,
    items: QueuedOfflineLessonResponse[],
    keyBytes: Uint8Array,
    nowMs: number,
  ): Promise<void> {
    const queue: StoredResponseQueue = {
      v: 1,
      accountId: scope.accountId,
      learnerId: scope.learnerId,
      items,
    };
    const encrypted = await encryptPayload(keyBytes, JSON.stringify(queue), {
      accountId: scope.accountId,
      learnerId: scope.learnerId,
      savedAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + this.ttlMs).toISOString(),
      preferFallbackCrypto: this.preferFallbackCrypto,
    });
    await this.dataStore.setItem(
      learnerQueueStorageKey(scope.accountId, scope.learnerId),
      JSON.stringify(encrypted),
    );
  }

  /** Read decrypted queued offline responses for this learner+account. */
  async getQueuedOfflineResponses(input: ReserveScope): Promise<QueuedOfflineLessonResponse[]> {
    return withStoreOperation(this.dataStore, learnerAccountsIndexKey(input.learnerId), () =>
      this.readResponseQueue(input),
    );
  }

  private async readResponseQueue(input: ReserveScope): Promise<QueuedOfflineLessonResponse[]> {
    const raw = await this.dataStore.getItem(learnerQueueStorageKey(input.accountId, input.learnerId));
    if (raw === null) return [];
    const keyBytes = await loadExistingLearnerKey(this.keyStore, input.accountId, input.learnerId);
    if (!keyBytes) throw new Error("Offline response queue key is unavailable");

    const decrypted = await decryptPayload(keyBytes, JSON.parse(raw) as EncryptedBlob, input);
    if (!decrypted) throw new Error("Offline response queue could not be opened");
    const parsed = JSON.parse(decrypted) as StoredResponseQueue;
    if (parsed.v !== 1 || parsed.accountId !== input.accountId ||
        parsed.learnerId !== input.learnerId || !Array.isArray(parsed.items)) {
      throw new Error("Offline response queue is invalid");
    }
    return parsed.items;
  }

  /** Locate the account's reserve data after a process restart. */
  async getAccountReserveLearnerIds(accountId: string): Promise<string[]> {
    const key = accountLearnersIndexKey(accountId);
    const learnerIds = await withStoreOperation(this.dataStore, key, () => readIndex(this.dataStore, key));
    // Before the index existed, native reserve lessons used the learner's account ID.
    return [...new Set([accountId, ...learnerIds])];
  }

  /** Flush queued offline responses to the backend when connectivity returns. */
  async flushOfflineResponses(input: ReserveScope & {
    uploadResponse: (entry: QueuedOfflineLessonResponse) => Promise<boolean>;
    nowMs?: number;
  }): Promise<FlushOfflineResponsesResult> {
    const queueKey = learnerQueueStorageKey(input.accountId, input.learnerId);
    return withStoreOperation(this.dataStore, queueKey, () => this.uploadQueuedResponses(input));
  }

  private async uploadQueuedResponses(input: ReserveScope & {
    uploadResponse: (entry: QueuedOfflineLessonResponse) => Promise<boolean>;
    nowMs?: number;
  }): Promise<FlushOfflineResponsesResult> {
    const nowMs = input.nowMs ?? Date.now();
    const items = await this.getQueuedOfflineResponses(input);
    if (items.length === 0) return { uploaded: 0, remaining: 0, failed: 0 };

    let uploaded = 0;
    const outcomes = new Map<string, boolean>();
    const blockedEnvelopes = new Set<string>();
    for (const entry of items) {
      if (outcomes.has(entry.id) || blockedEnvelopes.has(entry.envelopeId)) continue;
      let acknowledged = false;
      try {
        acknowledged = await input.uploadResponse(entry);
      } catch {
        // Leave an unacknowledged response in the encrypted queue for replay.
      }
      outcomes.set(entry.id, acknowledged);
      if (acknowledged) uploaded += 1;
      else blockedEnvelopes.add(entry.envelopeId);
    }

    // Uploads run outside the storage transaction, so offline work can still be
    // saved while a request is hanging. Reconcile only IDs from this upload.
    const remaining = await withStoreOperation(this.dataStore, learnerAccountsIndexKey(input.learnerId), async () => {
      const current = await this.readResponseQueue(input);
      if (!current.length) return 0;
      const retained = current.flatMap((entry) => {
        const outcome = outcomes.get(entry.id);
        if (outcome === true) return [];
        return [outcome === false ? { ...entry, attempts: entry.attempts + 1 } : entry];
      });
      if (!retained.length) {
        await this.dataStore.removeItem(learnerQueueStorageKey(input.accountId, input.learnerId));
      } else {
        const keyBytes = await loadExistingLearnerKey(this.keyStore, input.accountId, input.learnerId);
        if (!keyBytes) throw new Error("Offline response queue key is unavailable");
        await this.writeResponseQueue(input, retained, keyBytes, nowMs);
      }
      return retained.length;
    });

    return { uploaded, remaining, failed: outcomes.size - uploaded };
  }

  /**
   * Minor device data policy: wipe cached envelopes, queued offline responses,
   * AND the per-learner encryption key from secure storage on sign-out or
   * account switch.
   */
  async purgeLearnerReserveOfflineData(learnerId: string, opts: { accountId?: string } = {}): Promise<void> {
    await purgeLearnerReserveOfflineData(learnerId, {
      accountId: opts.accountId,
      keyStore: this.keyStore,
      dataStore: this.dataStore,
    });
  }

  async purgeAccountReserveOfflineData(accountId: string): Promise<void> {
    const learnerIds = await this.getAccountReserveLearnerIds(accountId);
    await Promise.all(learnerIds.map((learnerId) => this.purgeLearnerReserveOfflineData(learnerId, { accountId })));
  }
}

/**
 * Wipe all offline reserve envelopes, queued offline responses, AND per-learner
 * encryption keys for `learnerId` (minor device data policy: invoked on
 * sign-out and account switch).
 */
export async function purgeLearnerReserveOfflineData(
  learnerId: string,
  opts: {
    accountId?: string;
    keyStore?: ReserveKeyValueStore;
    dataStore?: ReserveKeyValueStore;
  } = {},
): Promise<{ purgedAccounts: string[] }> {
  const keyStore = opts.keyStore ?? defaultKeyStore;
  const dataStore = opts.dataStore ?? defaultDataStore;
  const learnerKey = learnerAccountsIndexKey(learnerId);
  return withStoreOperation(dataStore, learnerKey, async () => {
    const stores = new Set([keyStore, dataStore]);
    const registered = await Promise.all([...stores].map((store) => readIndex(store, learnerKey)));
    const accounts = new Set(registered.flat());
    const targetAccounts = opts.accountId ? [opts.accountId] : [...accounts];
    for (const accountId of targetAccounts) {
      await Promise.all([
        keyStore.removeItem(learnerKeyStorageKey(accountId, learnerId)),
        dataStore.removeItem(learnerDataStorageKey(accountId, learnerId)),
        dataStore.removeItem(learnerQueueStorageKey(accountId, learnerId)),
      ]);
      accounts.delete(accountId);
      const accountKey = accountLearnersIndexKey(accountId);
      await withStoreOperation(dataStore, accountKey, async () => {
        const entries = await readIndex(dataStore, accountKey);
        const remaining = entries.filter((entry) => entry !== learnerId);
        if (remaining.length) await dataStore.setItem(accountKey, JSON.stringify(remaining));
        else if (entries.length) await dataStore.removeItem(accountKey);
      });
    }

    await Promise.all([...stores].map((store) => accounts.size
      ? store.setItem(learnerKey, JSON.stringify([...accounts]))
      : store.removeItem(learnerKey)));
    return { purgedAccounts: targetAccounts };
  });
}

/** Storage key helpers exported for verification in security/encryption tests. */
export const _reserveStorageKeys = {
  learnerKeyStorageKey,
  learnerDataStorageKey,
  learnerQueueStorageKey,
  accountLearnersIndexKey,
};
