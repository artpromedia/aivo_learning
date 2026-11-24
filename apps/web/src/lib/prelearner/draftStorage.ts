"use client";

import {
  draftOwnerKey,
  draftScopeKey,
  invalidateDraftSessions,
  invalidateActorDraftSessions,
  ConcurrentDeviceDraft,
} from "@aivo/prelearner/draft-session";
import type { DraftStorage, LocalDraft, RequestScope } from "@aivo/prelearner";

interface KeyRow {
  id: string;
  key: CryptoKey;
}
interface CipherRow {
  stamp?: string;
  scope: string;
  owner: string;
  keyId: string;
  iv: Uint8Array<ArrayBuffer>;
  data: ArrayBuffer;
}
const encoder = new TextEncoder();
let opening: Promise<IDBDatabase> | undefined;

const purgeSignal = "aivo.prelearner.purge";
let listening = false;
function signal() {
  try {
    localStorage.setItem(purgeSignal, crypto.randomUUID());
  } catch {
    /* IndexedDB deletion remains authoritative. */
  }
}
function listen() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("storage", (event) => {
    if (event.key === purgeSignal)
      invalidateActorDraftSessions(browserDraftStorage);
  });
}
function db(): Promise<IDBDatabase> {
  listen();
  if (!opening) {
    opening = new Promise<IDBDatabase>((ok, fail) => {
      const request = indexedDB.open("aivo.assessment.drafts", 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("owners");
        const records = request.result.createObjectStore("drafts", {
          keyPath: "scope",
        });
        records.createIndex("owner", "owner");
      };
      request.onerror = () => fail(request.error);
      request.onsuccess = () => {
        const connection = request.result;
        connection.onversionchange = () => {
          connection.close();
          opening = undefined;
        };
        ok(connection);
      };
    }).catch((e) => {
      opening = undefined;
      throw e;
    });
  }
  return opening;
}

async function read<T>(name: string, key: string): Promise<T | undefined> {
  const conn = await db();
  return new Promise((ok, fail) => {
    const tx = conn.transaction(name);
    const req = tx.objectStore(name).get(key);
    tx.oncomplete = () => ok(req.result as T | undefined);
    tx.onabort = tx.onerror = () => fail(tx.error);
  });
}

async function ownerKey(owner: string): Promise<KeyRow> {
  const existing = await read<KeyRow>("owners", owner);
  if (existing) return existing;
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  const candidate: KeyRow = { id: crypto.randomUUID(), key };
  const conn = await db();
  return new Promise((ok, fail) => {
    const tx = conn.transaction("owners", "readwrite");
    const store = tx.objectStore("owners");
    const get = store.get(owner);
    let chosen = candidate;
    get.onsuccess = () => {
      if (get.result) chosen = get.result as KeyRow;
      else store.put(candidate, owner);
    };
    tx.oncomplete = () => ok(chosen);
    tx.onabort = tx.onerror = () => fail(tx.error);
  });
}

// Serializes local edits with logout in this document. The IndexedDB transaction below also
// compares the encryption-key generation, fencing writes that started in another tab before logout.
let io: Promise<unknown> = Promise.resolve();
function ordered<T>(action: () => Promise<T>): Promise<T> {
  const work = io.then(action, action);
  io = work.catch(() => undefined);
  return work;
}
const scopeKey = draftScopeKey;
const owner = (s: RequestScope) => draftOwnerKey(s.tenantId, s.respondentId);

export const browserDraftStorage: DraftStorage = {
  read: (s) =>
    ordered(async () => {
      const id = scopeKey(s),
        row = await read<CipherRow>("drafts", id);
      if (!row) return null;
      const keys = await read<KeyRow>("owners", owner(s));
      if (!keys || row.owner !== owner(s) || keys.id !== row.keyId)
        throw new Error("Draft storage is unavailable");
      const bytes = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: row.iv, additionalData: encoder.encode(id) },
        keys.key,
        row.data,
      );
      return JSON.parse(new TextDecoder().decode(bytes)) as LocalDraft;
    }),
  write: (s, draft, expected) =>
    ordered(async () => {
      const id = scopeKey(s),
        o = owner(s),
        keys = await ownerKey(o);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv, additionalData: encoder.encode(id) },
        keys.key,
        encoder.encode(JSON.stringify(draft)),
      );
      const conn = await db();
      await new Promise<void>((ok, fail) => {
        const tx = conn.transaction(["owners", "drafts"], "readwrite");
        const get = tx.objectStore("owners").get(o);
        let stale = false;
        get.onsuccess = () => {
          if (get.result?.id !== keys.id) {
            stale = true;
            tx.abort();
            return;
          }
          const records = tx.objectStore("drafts"),
            previous = records.get(id);
          previous.onsuccess = () => {
            if (
              expected !== undefined &&
              (previous.result?.stamp ?? null) !== expected
            ) {
              stale = true;
              return;
            }
            records.put({
              scope: id,
              owner: o,
              keyId: keys.id,
              iv,
              data,
              stamp: draft.stamp,
            } satisfies CipherRow);
          };
        };
        tx.oncomplete = () =>
          stale ? fail(new ConcurrentDeviceDraft()) : ok();
        tx.onabort = tx.onerror = () =>
          fail(
            stale
              ? new ConcurrentDeviceDraft()
              : (tx.error ?? new Error("Draft storage is unavailable")),
          );
      });
    }),
  remove: (s) =>
    ordered(async () => {
      const conn = await db();
      await new Promise<void>((ok, fail) => {
        const tx = conn.transaction("drafts", "readwrite");
        tx.objectStore("drafts").delete(scopeKey(s));
        tx.oncomplete = () => ok();
        tx.onabort = tx.onerror = () => fail(tx.error);
      });
    }),
  clearOwner(tenant, adult) {
    invalidateDraftSessions(browserDraftStorage, tenant, adult);
    signal();
    return ordered(async () => {
      const conn = await db(),
        o = draftOwnerKey(tenant, adult);
      await new Promise<void>((ok, fail) => {
        const tx = conn.transaction(["owners", "drafts"], "readwrite");
        tx.objectStore("owners").delete(o);
        const store = tx.objectStore("drafts"),
          cursor = store.index("owner").openKeyCursor(IDBKeyRange.only(o));
        cursor.onsuccess = () => {
          const c = cursor.result;
          if (!c) return;
          store.delete(c.primaryKey);
          c.continue();
        };
        tx.oncomplete = () => ok();
        tx.onabort = tx.onerror = () => fail(tx.error);
      });
    });
  },
};

// Explicit sign-out on a shared browser discards signed-out/cached local assessments for all
// accounts on this device. The server copy remains available to the authorized author.
export function purgeBrowserPreparationDrafts(): Promise<void> {
  invalidateActorDraftSessions(browserDraftStorage);
  signal();
  return ordered(async () => {
    const conn = await db();
    await new Promise<void>((ok, fail) => {
      const tx = conn.transaction(["owners", "drafts"], "readwrite");
      tx.objectStore("owners").clear();
      tx.objectStore("drafts").clear();
      tx.oncomplete = () => ok();
      tx.onabort = tx.onerror = () => fail(tx.error);
    });
  });
}
