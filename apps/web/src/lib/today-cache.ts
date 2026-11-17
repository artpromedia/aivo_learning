import { TodayTasksVMSchema, type TodayTasksVM } from "@aivo/tutor-surface-protocol";
import type { TodayScope } from "@aivo/stage-runtime/learner/today";
import { MISSION_CACHE_MAX_AGE_MS } from "@/components/learner/home/missionCache";

export const TODAY_CACHE_KEY = "aivo.today.v1";
type Store = {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem(key: string): void | Promise<void>;
};
export interface TodayHintCache {
  read(scope: TodayScope): Promise<TodayTasksVM | null>;
  write(scope: TodayScope, vm: TodayTasksVM): Promise<void>;
}
const ownerKey = (scope: TodayScope) => JSON.stringify([scope.accountId, scope.tenantId, scope.learnerId]);

export function createTodayHintCache(storage: Store, now = () => Date.now()) {
  const key = (accountId: string) => `${TODAY_CACHE_KEY}.${encodeURIComponent(accountId)}`;
  let writing = Promise.resolve();
  const enqueue = (work: () => void | Promise<void>) => { writing = writing.then(work).catch(() => undefined); return writing; };
  return {
    async read(scope: TodayScope): Promise<TodayTasksVM | null> {
      try {
        await writing;
        const raw = await storage.getItem(key(scope.accountId));
        if (!raw) return null;
        const envelope = JSON.parse(raw) as { owner?: TodayScope; vm?: unknown };
        if (!envelope.owner || ownerKey(envelope.owner) !== ownerKey(scope)) return null;
        const parsed = TodayTasksVMSchema.safeParse(envelope.vm);
        if (!parsed.success) return null;
        const age = now() - Date.parse(parsed.data.asOf);
        if (age < 0 || age > MISSION_CACHE_MAX_AGE_MS || parsed.data.primary?.target.kind !== "resume") return null;
        const { id, title, target } = parsed.data.primary;
        return { ...parsed.data, primary: { id, title, target, state: "in-progress" }, additional: [],
          planId: null, civilDay: null, civilDayEndsAt: null, timeZone: null, availability: "cached" };
      } catch { return null; }
    },
    async write(scope: TodayScope, vm: TodayTasksVM): Promise<void> {
      if (vm.source !== "mission" || vm.availability !== "live" || vm.primary?.target.kind !== "resume") return;
      try {
        const { id, title, target } = vm.primary;
        const snapshot: TodayTasksVM = { ...vm, primary: { id, title, target, state: "in-progress" }, additional: [],
          planId: null, civilDay: null, civilDayEndsAt: null, timeZone: null };
        await enqueue(() => storage.setItem(key(scope.accountId), JSON.stringify({ owner: scope, vm: snapshot })));
      } catch { /* A hint never controls entitlement or availability. */ }
    },
    async purge(accountId: string): Promise<void> { await enqueue(() => storage.removeItem(key(accountId))); },
  };
}

export const browserTodayCache = createTodayHintCache({
  getItem: (key) => typeof window === "undefined" ? null : window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
  removeItem: (key) => window.localStorage.removeItem(key),
});

export function purgeBrowserTodayHints(): void {
  if (typeof window === "undefined") return;
  try {
    Object.keys(window.localStorage).filter((key) => key.startsWith(`${TODAY_CACHE_KEY}.`)).forEach((key) => window.localStorage.removeItem(key));
  } catch { /* Leaving learner mode must work with blocked storage. */ }
}
