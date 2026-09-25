/**
 * Fetch + cache + offline for the native Learning Profile. Cache key = learnerId + grantVersion so a
 * narrowed/revoked grant can never surface stale fields; entries are cleared on 401/403 and account change.
 * Verify: storage module (AsyncStorage vs MMKV) and the API client used by ParentBrainProfile.tsx.
 */
import { useCallback, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { api } from "../../lib/api";                       // ← align with the client ParentBrainProfile.tsx uses
import { useNetworkStatus } from "../../lib/network";       // ← { online: boolean }

export type LearningProfileStatus =
  | { status: "loading" }
  | { status: "ready"; view: unknown; fromCache: boolean; syncedAtLabel?: string }
  | { status: "empty" }
  | { status: "wrongLearner" }
  | { status: "revoked" }
  | { status: "error"; retry: () => void };

const KEY = (learnerId: string, grantVersion: string) => `lp:${learnerId}:${grantVersion}`;

export async function clearLearningProfileCache(learnerId?: string) {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(learnerId ? `lp:${learnerId}:` : "lp:"));
  if (keys.length) await AsyncStorage.multiRemove(keys);
}

export function useFamilyLearningProfile(learnerId: string | null, grantVersion: string): LearningProfileStatus {
  const { online } = useNetworkStatus();
  const [state, setState] = useState<LearningProfileStatus>({ status: "loading" });
  const [tick, setTick] = useState(0);
  const retry = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (!learnerId) { setState({ status: "wrongLearner" }); return; }
    let cancelled = false;
    (async () => {
      setState({ status: "loading" });
      const cacheKey = KEY(learnerId, grantVersion);
      if (!online) {
        const raw = await AsyncStorage.getItem(cacheKey);
        if (cancelled) return;
        if (!raw) { setState({ status: "error", retry }); return; }
        const cached = JSON.parse(raw) as { view: unknown; syncedAtLabel: string };
        setState({ status: "ready", view: cached.view, fromCache: true, syncedAtLabel: cached.syncedAtLabel });
        return;
      }
      try {
        const res = await api.get(`/api/assessments/learner/${encodeURIComponent(learnerId)}/profile/family-view`);
        if (cancelled) return;
        if (res.status === 404) { setState({ status: "empty" }); return; }
        if (res.status === 403 || res.status === 401) {
          await clearLearningProfileCache(learnerId);
          setState({ status: res.data?.code === "learner_not_in_grant" ? "wrongLearner" : "revoked" });
          return;
        }
        const syncedAtLabel = new Date().toLocaleString();
        await AsyncStorage.setItem(cacheKey, JSON.stringify({ view: res.data, syncedAtLabel }));
        setState({ status: "ready", view: res.data, fromCache: false, syncedAtLabel });
      } catch {
        if (!cancelled) setState({ status: "error", retry });
      }
    })();
    return () => { cancelled = true; };
  }, [learnerId, grantVersion, online, tick, retry]);

  return state;
}
