"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  acknowledgeLearnerVoiceShare,
  listAdultSharedVoice,
  type LearnerVoiceShare,
} from "@/lib/api/learning-experience/learner-voice";
import type { Result } from "@/lib/contracts/types";

export type InboxState = "loading" | "ready" | "unavailable" | "denied";
type Entry = { state: InboxState; shares: LearnerVoiceShare[] };
type AckState = "pending" | "failed";

export function supportAccessDenied(result: Result<unknown>): boolean {
  if (result.error?.code === "authorization_unavailable" || result.error?.details?.policy === "authorization_unavailable") return false;
  return result.status === "error" && (
    ["relationship_required", "learner_not_found", "share_not_found", "access_revoked", "relationship_not_found", "learner_not_permitted", "SVC_401", "SVC_403", "SVC_404"].includes(result.error?.code ?? "") ||
    /AIVO-SVC-40[134]/.test(result.error?.ref ?? "")
  );
}

function validShare(value: unknown): value is LearnerVoiceShare {
  if (!value || typeof value !== "object") return false;
  const share = value as LearnerVoiceShare;
  return typeof share.id === "string" &&
    ["support_card", "goal", "reflection"].includes(share.subjectKind) &&
    ["active", "revoked"].includes(share.status) &&
    ["pending", "acknowledged", "routed_for_review"].includes(share.ackStatus) &&
    !!share.preview && typeof share.preview === "object" && !Array.isArray(share.preview) &&
    ["strengths", "preferences", "usefulSupports", "requests"].every((field) => {
      const items = share.preview[field];
      return items === undefined || (Array.isArray(items) && items.every((item: unknown) => {
        if (!item || typeof item !== "object") return false;
        const entry = item as { key?: unknown; requestKey?: unknown; expression?: { value?: unknown } | null };
        return (entry.key == null || typeof entry.key === "string") &&
          (entry.requestKey == null || typeof entry.requestKey === "string") &&
          (entry.expression == null || typeof entry.expression.value === "string");
      }));
    });
}

// Mount under an actor/learner-scope key on both web and native. Nothing is cached across mounts.
export function useSupportRequests(learnerIds: string[]) {
  const idsKey = JSON.stringify(learnerIds);
  const ids = useMemo<string[]>(() => JSON.parse(idsKey), [idsKey]);
  const initial = () => Object.fromEntries(ids.map((id) => [id, { state: "loading" as const, shares: [] }]));
  const [entries, setEntries] = useState<Record<string, Entry>>(initial);
  const current = useRef(entries);
  const [acks, setAcks] = useState<Record<string, AckState>>({});
  const pending = useRef(new Set<string>());
  const generation = useRef(0);
  const mounted = useRef(false);
  const publish = useCallback((next: Record<string, Entry>) => {
    current.current = next;
    setEntries(next);
  }, []);

  const reload = useCallback(async () => {
    if (!mounted.current || pending.current.size) return;
    const request = ++generation.current;
    publish(Object.fromEntries(ids.map((id) => [id, { state: "loading", shares: current.current[id]?.shares ?? [] }])));
    await Promise.all(ids.map(async (id) => {
      let result: Result<{ shares: LearnerVoiceShare[] }>;
      try { result = await listAdultSharedVoice(id); }
      catch { result = { status: "error" }; }
      if (!mounted.current || request !== generation.current) return;
      const valid = result.status === "success" && Array.isArray(result.data?.shares) && result.data.shares.every(validShare);
      const denied = supportAccessDenied(result);
      publish({ ...current.current, [id]: valid
        ? { state: "ready", shares: result.data!.shares.filter((share) => share.subjectKind === "support_card" && share.status === "active") }
        : { state: denied ? "denied" : "unavailable", shares: denied ? [] : current.current[id]?.shares ?? [] },
      });
      if (valid || denied) setAcks((old) => Object.fromEntries(Object.entries(old).filter(([key]) => JSON.parse(key)[0] !== id)));
    }));
  }, [ids, publish]);

  const endScope = useCallback(() => { mounted.current = false; ++generation.current; }, []);
  useEffect(() => {
    mounted.current = true;
    void reload();
    return endScope;
  }, [reload, endScope]);

  const acknowledge = async (learnerId: string, shareId: string) => {
    const key = JSON.stringify([learnerId, shareId]);
    const entry = current.current[learnerId];
    if (!mounted.current || Object.values(current.current).some((item) => item.state === "loading") ||
      entry?.state !== "ready" || pending.current.has(key) ||
      !entry.shares.some((share) => share.id === shareId && share.ackStatus === "pending")) return;
    const request = generation.current;
    pending.current.add(key);
    setAcks((old) => ({ ...old, [key]: "pending" }));
    let result: Result<{ share: LearnerVoiceShare }>;
    // The service replays acknowledgement of the same share/status; retries keep that identity.
    try { result = await acknowledgeLearnerVoiceShare(learnerId, shareId); }
    catch { result = { status: "error" }; }
    if (!mounted.current || request !== generation.current) return;
    pending.current.delete(key);
    if (current.current[learnerId]?.state !== "ready") {
      setAcks((old) => { const next = { ...old }; delete next[key]; return next; });
      return;
    }
    const share = result.data?.share;
    if (result.status === "success" && validShare(share) && share.id === shareId &&
      share.subjectKind === "support_card" && (share.status === "revoked" || share.ackStatus !== "pending")) {
      publish({ ...current.current, [learnerId]: { state: "ready", shares: current.current[learnerId].shares
        .flatMap((old) => old.id !== shareId ? [old] : share.status === "active" ? [share] : []) } });
      setAcks((old) => { const next = { ...old }; delete next[key]; return next; });
    } else {
      if (supportAccessDenied(result)) {
        publish({ ...current.current, [learnerId]: { state: "denied", shares: [] } });
      }
      setAcks((old) => ({ ...old, [key]: "failed" }));
    }
  };

  return { entries, reload, acknowledge, ackState: (learnerId: string, shareId: string) => acks[JSON.stringify([learnerId, shareId])],
    loading: Object.values(entries).some((entry) => entry.state === "loading"),
    acknowledging: Object.values(acks).some((state) => state === "pending"),
  };
}
