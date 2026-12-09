import * as React from "react";
import type { KeyValueStore } from "@/lib/offline/storage";
import type { IepIngestion } from "@/lib/contracts/types";
import { matchesOfficialReview } from "./official-record-review";

export type ReviewOwner = { tenantId?: string; userId: string; role: string };
type ResumeApi = Pick<typeof import("@/lib/api"), "resumeOfficialIepReview">;
type Store = KeyValueStore & { digest: (input: string) => Promise<string> };
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const storageKey = (digest: string) => "aivo.official-review." + digest;

/** One pointer per reviewer, role, tenant and learner. Persist no claims, file
 * names or review tokens. The server recomputes the scope from its own actor. */
export function usePendingOfficialReview(
  api: ResumeApi, store: Store, learnerId: string | null, owner?: ReviewOwner | null,
) {
  const role = owner?.role.toUpperCase();
  const identity = owner?.tenantId && owner.userId && learnerId && (role === "PARENT" || role === "TEACHER")
    ? JSON.stringify(["official-review-v1", owner.tenantId, owner.userId, role, learnerId]) : null;
  const [saved, setSaved] = React.useState<{ identity: string; id: string; digest: string } | null>(null);
  const pending = saved?.identity === identity ? saved : null;
  const generation = React.useRef(0);

  React.useEffect(() => {
    const version = ++generation.current;
    if (identity) {
      void (async () => {
        const digest = await store.digest(identity);
        const id = await store.getItem(storageKey(digest));
        if (generation.current !== version || !id) return;
        if (uuid.test(id)) setSaved({ identity, id, digest });
        else await store.removeItem(storageKey(digest));
      })().catch(() => { /* The optional upload still works when local storage is unavailable. */ });
    }
    return () => { generation.current++; };
  }, [identity, store]);

  async function remember(id: string) {
    if (!identity || !uuid.test(id)) return;
    generation.current++;
    try {
      const digest = await store.digest(identity);
      await store.setItem(storageKey(digest), id);
    } catch { /* Never strand an uploaded document on a storage failure. */ }
  }

  async function clear(id: string) {
    if (!identity || !uuid.test(id)) return;
    generation.current++;
    setSaved(null);
    try {
      const key = storageKey(await store.digest(identity));
      if (await store.getItem(key) === id) await store.removeItem(key);
    } catch { /* A stale pointer must still pass a new server check on return. */ }
  }

  async function restore(): Promise<IepIngestion | null> {
    if (!pending || !learnerId) return null;
    const version = generation.current;
    const result = await api.resumeOfficialIepReview(pending.id, pending.digest);
    if (version !== generation.current) return null;
    if (result.status === "success") {
      const row = result.data;
      if (row?.resumeVerified === true && matchesOfficialReview(row, learnerId, pending.id)) return row;
      await clear(pending.id);
    } else if (["FORBIDDEN", "NOT_FOUND", "UNAUTHENTICATED"].includes(result.error?.code ?? "")) {
      await clear(pending.id);
    }
    // A network interruption keeps the same pointer available for retry.
    return null;
  }

  return { available: !!pending, remember, restore, clear };
}
