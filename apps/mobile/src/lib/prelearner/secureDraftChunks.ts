import {
  draftOwnerKey,
  draftScopeKey,
  invalidateDraftSessions,
  invalidateActorDraftSessions,
  ConcurrentDeviceDraft,
} from "@aivo/prelearner/draft-session";
import type { DraftStorage, LocalDraft, RequestScope } from "@aivo/prelearner";

interface ChunkIO {
  metadata: {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
    removeItem(key: string): Promise<void>;
    getAllKeys(): Promise<readonly string[]>;
  };
  secret: {
    get(key: string): Promise<string | null>;
    put(key: string, value: string): Promise<void>;
    erase(key: string): Promise<void>;
  };
  digest(text: string): Promise<string>;
  random(): string;
}
const prefix = "aivo.discovery.draft.";
function split(text: string): string[] {
  // 320 Unicode code points never exceed 1280 UTF-8 bytes, below the historical Keychain limit.
  const chunks: string[] = [];
  let n = 0,
    block = "";
  for (const point of text) {
    if (n === 320) {
      chunks.push(block);
      n = 0;
      block = "";
    }
    block += point;
    n++;
  }
  if (block) chunks.push(block);
  return chunks;
}
interface NativeDraftStorage extends DraftStorage {
  clearActor(adult: string): Promise<void>;
}
export function createSecureDraftStorage(io: ChunkIO): NativeDraftStorage {
  let tail: Promise<unknown> = Promise.resolve();
  function ordered<T>(op: () => Promise<T>) {
    const next = tail.then(op, op);
    tail = next.catch(() => undefined);
    return next;
  }
  const actorPrefix = async (adult: string) =>
    prefix + (await io.digest(adult)) + ".";
  const ownerPrefix = async (tenant: string, adult: string) =>
    (await actorPrefix(adult)) +
    (await io.digest(draftOwnerKey(tenant, adult))) +
    ".";
  async function record(s: RequestScope) {
    return (
      (await ownerPrefix(s.tenantId, s.respondentId)) +
      (await io.digest(draftScopeKey(s)))
    );
  }
  const part = (entry: string, i: number) => entry + "." + i;
  async function eraseGeneration(entry: string) {
    const raw = await io.metadata.getItem(entry);
    if (raw === null) return;
    const count = Number(raw);
    if (!Number.isSafeInteger(count) || count < 1)
      throw new Error("Invalid secure draft index");
    // Keep the manifest until every chunk has been removed. An interrupted purge can be retried.
    for (let i = 0; i < count; i++) await io.secret.erase(part(entry, i));
    await io.metadata.removeItem(entry);
  }
  async function collect(id: string, keep: string | null) {
    for (const entry of await io.metadata.getAllKeys()) {
      if (entry.startsWith(id + ".gen.") && entry !== keep)
        await eraseGeneration(entry);
    }
  }
  async function purge(p: string) {
    const keys = (await io.metadata.getAllKeys()).filter((k) =>
      k.startsWith(p),
    );
    for (const key of keys.filter((k) => k.endsWith(".head")))
      await io.metadata.removeItem(key);
    for (const key of keys.filter((k) => k.includes(".gen.")))
      await eraseGeneration(key);
  }
  const store: NativeDraftStorage = {
    read: (s) =>
      ordered(async () => {
        const id = await record(s),
          current = await io.metadata.getItem(id + ".head");
        if (!current) {
          await collect(id, null);
          return null;
        }
        if (!current.startsWith(id + ".gen."))
          throw new Error("Invalid secure draft pointer");
        const count = Number(await io.metadata.getItem(current));
        if (!Number.isSafeInteger(count) || count < 1)
          throw new Error("Invalid secure draft index");
        const chunks: string[] = [];
        for (let i = 0; i < count; i++) {
          const value = await io.secret.get(part(current, i));
          if (value === null) throw new Error("Secure draft is unavailable");
          chunks.push(value);
        }
        await collect(id, current);
        return JSON.parse(chunks.join("")) as LocalDraft;
      }),
    write: (s, draft, expected) =>
      ordered(async () => {
        const id = await record(s),
          head = await io.metadata.getItem(id + ".head");
        if (
          expected !== undefined &&
          (head?.slice((id + ".gen.").length) ?? null) !== expected
        )
          throw new ConcurrentDeviceDraft();
        const stamp = draft.stamp ?? io.random(),
          entry = id + ".gen." + stamp,
          chunks = split(JSON.stringify({ ...draft, stamp }));
        // Journal precedes the first private chunk. Publish a new pointer after all chunks commit.
        await io.metadata.setItem(entry, String(chunks.length));
        for (let i = 0; i < chunks.length; i++)
          await io.secret.put(part(entry, i), chunks[i]);
        await io.metadata.setItem(id + ".head", entry);
        await collect(id, entry);
      }),
    remove: (s) =>
      ordered(async () => {
        const id = await record(s);
        await io.metadata.removeItem(id + ".head");
        await collect(id, null);
      }),
    clearOwner(tenant, adult) {
      invalidateDraftSessions(store, tenant, adult);
      return ordered(async () => purge(await ownerPrefix(tenant, adult)));
    },
    clearActor(adult) {
      invalidateActorDraftSessions(store, adult);
      return ordered(async () => purge(await actorPrefix(adult)));
    },
  };
  return store;
}
