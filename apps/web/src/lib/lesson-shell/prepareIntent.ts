export interface PrepareOptions { resumeSessionId?: string; startFresh?: boolean }
export interface PrepareIntent extends PrepareOptions { prepareRequestId: string }
export interface PrepareIntentStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export const webPrepareIntentStore: PrepareIntentStore = {
  async getItem(key) { return localStorage.getItem(key); },
  async setItem(key, value) { localStorage.setItem(key, value); },
  async removeItem(key) { localStorage.removeItem(key); },
};

export function prepareIntentKey(learnerId: string, tutor: string, mode: string, holiday?: string): string {
  return `aivo.prepare.${encodeURIComponent(JSON.stringify([learnerId, tutor, mode, holiday ?? null]))}`;
}

const pendingByStore = new WeakMap<PrepareIntentStore, Map<string, Promise<PrepareIntent>>>();

/** Persist BEFORE sending; serialize overlapping mounts of the same scope. */
export async function pendingPrepare(store: PrepareIntentStore, key: string, options?: PrepareOptions, makeId: () => string = () => crypto.randomUUID()): Promise<PrepareIntent> {
  let pending = pendingByStore.get(store);
  if (!pending) { pending = new Map(); pendingByStore.set(store, pending); }
  const previous = pending.get(key);
  const run = (previous ?? Promise.resolve()).catch(() => {}).then(() => readOrCreate(store, key, options, makeId));
  pending.set(key, run);
  try { return await run; }
  finally { if (pending.get(key) === run) pending.delete(key); }
}

async function readOrCreate(store: PrepareIntentStore, key: string, options: PrepareOptions | undefined, makeId: () => string): Promise<PrepareIntent> {
  const saved = await store.getItem(key);
  if (saved) {
    const intent = JSON.parse(saved) as PrepareIntent;
    if (typeof intent.prepareRequestId !== "string" || intent.prepareRequestId.length < 8) throw new Error("Invalid pending prepare identity");
    // Explicitly choosing another journey cannot silently abandon an
    // unconfirmed launch. First recover it, then choose start fresh again.
    return { prepareRequestId: intent.prepareRequestId,
      ...(typeof intent.startFresh === "boolean" ? { startFresh: intent.startFresh } : {}),
      ...(typeof intent.resumeSessionId === "string" ? { resumeSessionId: intent.resumeSessionId } : {}),
    };
  }
  const intent = { ...options, prepareRequestId: makeId() };
  await store.setItem(key, JSON.stringify(intent));
  return intent;
}
