import * as React from "react";
import { AppState } from "react-native";
import { listPendingProfileRecommendations, type ProfileRecommendation } from "@/lib/api/recommendation-approvals";
import type { Result } from "@/lib/contracts/types";

/** PROVISIONAL: docs/adaptive-learning/frontend/f1-provisional-contract.md. */
export type ParentSuggestion = Omit<ProfileRecommendation, "status"> & {
  status: string;
  undoUntil?: string;
  parties?: { role: string; status: string }[];
  expiresAt?: string;
  policyReason?: string;
};

export function suggestionOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export function validSuggestionId(id: string | undefined): id is string {
  return !!id && /^[A-Za-z0-9_-]{1,128}$/.test(id);
}

export function renderSuggestionValue(value: unknown): string | null {
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

export function useSuggestionConnection() {
  const [offline, setOffline] = React.useState(suggestionOffline);
  const refresh = React.useCallback(() => {
    const next = suggestionOffline();
    setOffline(next);
    return next;
  }, []);
  React.useEffect(() => {
    const sub = AppState.addEventListener("change", refresh);
    if (typeof window !== "undefined" && window.addEventListener) {
      window.addEventListener("focus", refresh);
      window.addEventListener("online", refresh);
      window.addEventListener("offline", refresh);
    }
    return () => {
      sub.remove();
      if (typeof window !== "undefined" && window.removeEventListener) {
        window.removeEventListener("focus", refresh);
        window.removeEventListener("online", refresh);
        window.removeEventListener("offline", refresh);
      }
    };
  }, [refresh]);
  return { offline, refresh };
}

export function usePendingSuggestions(learnerId: string, offline: boolean) {
  const [revision, setRevision] = React.useState(0);
  const [state, setState] = React.useState<{ learnerId: string; result: Result<ProfileRecommendation[]> | null }>({ learnerId: "", result: null });
  React.useEffect(() => {
    let alive = true;
    if (offline) return () => { alive = false; };
    setState({ learnerId, result: null });
    if (learnerId && !offline) {
      void listPendingProfileRecommendations(learnerId).catch(() => ({ status: "error", error: { code: "RECOMMENDATIONS_UNAVAILABLE" } } as Result<ProfileRecommendation[]>)).then(result => {
        if (alive) setState({ learnerId, result });
      });
    }
    return () => { alive = false; };
  }, [learnerId, revision, offline]);
  return { result: state.learnerId === learnerId ? state.result : null, reload: () => setRevision(v => v + 1) };
}
