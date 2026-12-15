"use client";

/**
 * TherapistScope — the therapist app's authoritative source of:
 *   - the set of organizational contexts the therapist operates in
 *     (one per district / school / "parent-granted" pseudo-context),
 *   - the currently active context,
 *   - the learners available in the active context,
 *   - the active learner,
 *   - and the effective permission set for that learner under the active
 *     context.
 *
 * Dual-context handling: a therapist who is both a district therapist for
 * learners A/B and a parent-invited therapist for learner C sees a context
 * selector. The selector flips the "active context" claim that gets sent
 * upstream — the backend re-resolves permissions for the (learner, context)
 * pair, so switching contexts NEVER widens access.
 */

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { displayName } from "@aivo/identity-display";
import * as api from "@/lib/api";
import { useResult, type UseResultState } from "@/lib/api/useResult";
import type { RosterStudent } from "@/lib/contracts/types";
import {
  listAccessibleLearners,
  type EndedGrantRef,
  listMyCaseload,
  getEffectivePermissions,
} from "@/lib/api/wire/access";
import type {
  AccessGrantSummary,
  EffectivePermissionResult,
  RelationshipKind,
} from "@/lib/contracts/learner-permissions";
import { hasPermission as catalogueHasPermission } from "@/lib/contracts/learner-permissions";
import { purgeEndedGrantStorage } from "@/lib/ended-grants";

export type TherapistContextId =
  | { kind: "district"; organizationId: string; label: string }
  | { kind: "parent_invited"; label: string };

export interface TherapistAccessibleLearner {
  learnerId: string;
  relationship: RelationshipKind;
  organizationId?: string | null;
  status: string;
}

function learnerBelongsToContext(
  learner: TherapistAccessibleLearner,
  context: TherapistContextId | undefined,
) {
  if (!context) return false;
  if (context.kind === "district") {
    return (
      learner.relationship === "district_therapist" &&
      (learner.organizationId ?? "") === context.organizationId
    );
  }
  return learner.relationship === "parent_invited_therapist";
}

interface TherapistScopeValue {
  status: "loading" | "ready" | "no-access" | "error";
  errorCode?: string;
  /** D04: grants that ended for this caller in the last 30 days — drives the
   * AccessEndedGate vs the generic no-access empty state. */
  endedGrants: EndedGrantRef[];
  contexts: TherapistContextId[];
  activeContextIdx: number;
  setActiveContextIdx: (i: number) => void;
  /** Learners available in the active context. */
  learners: TherapistAccessibleLearner[];
  activeLearner: TherapistAccessibleLearner | null;
  activeLearnerId: string | null;
  setActiveLearnerId: (id: string) => void;
  hasLearner: (id: string) => boolean;
  selectLearner: (id: string) => boolean;
  effective: EffectivePermissionResult | null;
  has: (key: string) => boolean;
  /**
   * The client's real display name, or null when the caseload read has not
   * resolved it. Callers show a localized placeholder for null — a clinician
   * choosing between "a1b2c3d4…" and "e5f6g7h8…" is not choosing between
   * clients, and an id in a clinical note is a liability, not a label.
   */
  nameFor: (learnerId: string) => string | null;
  /** Profile details only. Authorization still comes from the access reads. */
  caseload: UseResultState<RosterStudent[]>;
  reload: () => void;
}

const Ctx = React.createContext<TherapistScopeValue | null>(null);

export function useTherapistScope(): TherapistScopeValue {
  const v = React.useContext(Ctx);
  if (!v) throw new Error("useTherapistScope must be used within <TherapistScopeProvider>");
  return v;
}

export function useTherapistGate(key: string): boolean {
  return useTherapistScope().has(key);
}

export function useRequestedTherapistLearner(requestedLearnerId: string | null) {
  const scope = useTherapistScope();
  const lastAppliedRequestedLearnerId = React.useRef<string | null>(null);
  const [attemptedLearnerId, setAttemptedLearnerId] = React.useState<string | null>(null);
  const [selectionFailureId, setSelectionFailureId] = React.useState<string | null>(null);
  const requestedLearnerAvailable = Boolean(
    requestedLearnerId && scope.hasLearner(requestedLearnerId),
  );

  React.useEffect(() => {
    if (!requestedLearnerId) {
      lastAppliedRequestedLearnerId.current = null;
      setAttemptedLearnerId(null);
      setSelectionFailureId(null);
      return;
    }
    if (scope.status !== "ready" || lastAppliedRequestedLearnerId.current === requestedLearnerId) {
      return;
    }
    lastAppliedRequestedLearnerId.current = requestedLearnerId;
    setAttemptedLearnerId(requestedLearnerId);
    if (!requestedLearnerAvailable || scope.activeLearnerId === requestedLearnerId) {
      setSelectionFailureId(null);
      return;
    }
    setSelectionFailureId(scope.selectLearner(requestedLearnerId) ? null : requestedLearnerId);
  }, [
    requestedLearnerId,
    requestedLearnerAvailable,
    scope,
    scope.status,
    scope.activeLearnerId,
    scope.selectLearner,
  ]);

  const routeSelectionFailed = Boolean(
    requestedLearnerId &&
      (selectionFailureId === requestedLearnerId ||
        (attemptedLearnerId === requestedLearnerId &&
          scope.activeLearnerId !== requestedLearnerId &&
          scope.status === "ready")),
  );

  return {
    scope,
    selectionLoading: Boolean(
      requestedLearnerId &&
        requestedLearnerAvailable &&
        scope.activeLearnerId !== requestedLearnerId &&
        attemptedLearnerId !== requestedLearnerId,
    ),
    unavailable: Boolean(
      requestedLearnerId &&
        (scope.status === "ready" || scope.status === "no-access") &&
        (!requestedLearnerAvailable || routeSelectionFailed),
    ),
  };
}

const EXACT_LEARNER_QUERY_KEYS = ["learner", "assignment", "session", "goal", "grant"] as const;

export function useTherapistExactRouteOverride() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryString = searchParams.toString();
  const [unpinned, setUnpinned] = React.useState(false);

  React.useEffect(() => {
    if (
      unpinned &&
      !EXACT_LEARNER_QUERY_KEYS.some((key) => searchParams.has(key))
    ) {
      setUnpinned(false);
    }
  }, [unpinned, queryString, searchParams]);

  const clearExactRoute = React.useCallback(() => {
    const params = new URLSearchParams(queryString);
    if (!EXACT_LEARNER_QUERY_KEYS.some((key) => params.has(key))) return;
    for (const key of EXACT_LEARNER_QUERY_KEYS) params.delete(key);
    setUnpinned(true);
    const query = params.toString();
    router.replace(`${pathname}${query ? `?${query}` : ""}`, { scroll: false });
  }, [pathname, queryString, router]);

  return { unpinned, clearExactRoute };
}

// The access client throws HTTP errors. Keep 401/403 distinct from a transient outage.
function scopeErrorCode(error: unknown) {
  if (!error || typeof error !== "object") return undefined;
  if ("status" in error && (error.status === 401 || error.status === 403)) return `SVC_${error.status}`;
  return "code" in error && typeof error.code === "string" ? error.code : undefined;
}

export function TherapistScopeProvider({ children }: { children: React.ReactNode }) {
  const [allLearners, setAllLearners] = React.useState<TherapistAccessibleLearner[]>([]);
  const [contexts, setContexts] = React.useState<TherapistContextId[]>([]);
  const [activeContextIdx, setActiveContextIdx] = React.useState(0);
  const [activeLearnerId, setActiveLearnerId] = React.useState<string | null>(null);
  const [effective, setEffective] = React.useState<EffectivePermissionResult | null>(null);
  const [status, setStatus] = React.useState<TherapistScopeValue["status"]>("loading");
  const [errorCode, setErrorCode] = React.useState<string>();
  const [endedGrants, setEndedGrants] = React.useState<EndedGrantRef[]>([]);
  const [version, setVersion] = React.useState(0);
  const [loadedVersion, setLoadedVersion] = React.useState<number | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    Promise.all([listAccessibleLearners(), listMyCaseload()])
      .then(([learnersRes, caseloadRes]) => {
        if (cancelled) return;
        setEndedGrants(learnersRes.endedGrants ?? []);
        // Build the (district + parent-invited) context list from the learners
        // and caseload responses.
        const onlyTherapist = learnersRes.learners.filter(
          (l) => l.relationship === "district_therapist" || l.relationship === "parent_invited_therapist",
        );

        const caseloadByOrg = new Map<string, TherapistAccessibleLearner[]>();
        for (const c of caseloadRes.caseload) {
          const arr = caseloadByOrg.get(c.organizationId ?? "") ?? [];
          arr.push({
            learnerId: c.learnerId,
            relationship: "district_therapist",
            organizationId: c.organizationId,
            status: c.status,
          });
          caseloadByOrg.set(c.organizationId ?? "", arr);
        }

        const districtContexts: TherapistContextId[] = [...caseloadByOrg.keys()].map((orgId) => ({
          kind: "district",
          organizationId: orgId,
          label: `District ${orgId.slice(0, 6)}…`,
        }));
        const piContext: TherapistContextId | null = onlyTherapist.some(
          (l) => l.relationship === "parent_invited_therapist",
        )
          ? { kind: "parent_invited", label: "Parent-invited learners" }
          : null;

        const allContexts: TherapistContextId[] = [
          ...districtContexts,
          ...(piContext ? [piContext] : []),
        ];

        if (allContexts.length === 0) {
          setAllLearners([]);
          setContexts([]);
          setActiveContextIdx(0);
          setActiveLearnerId(null);
          setEffective(null);
          setLoadedVersion(version);
          setStatus("no-access");
          return;
        }

        // Aggregate all learners (with their org id annotation) so the active
        // filter below can pick the right subset cheaply.
        const aggregated = new Map<string, TherapistAccessibleLearner>();
        for (const l of onlyTherapist) {
          if (l.relationship === "district_therapist") {
            // Caseload table is the source of truth for district learners.
          } else {
            aggregated.set(`${l.relationship}:${l.learnerId}`, l as TherapistAccessibleLearner);
          }
        }
        for (const c of caseloadRes.caseload) {
          aggregated.set(`district:${c.organizationId ?? ""}:${c.learnerId}`, {
            learnerId: c.learnerId,
            relationship: "district_therapist",
            organizationId: c.organizationId,
            status: c.status,
          });
        }
        setAllLearners([...aggregated.values()]);
        setContexts(allContexts);
        setActiveContextIdx((i) => (i < allContexts.length ? i : 0));
        setLoadedVersion(version);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setErrorCode(scopeErrorCode(error));
        setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [version]);

  // Filter learners by the active context.
  const activeContext = contexts[activeContextIdx];
  const learners = React.useMemo(() => {
    if (!activeContext) return [];
    if (activeContext.kind === "district") {
      return allLearners.filter(
        (l) =>
          l.relationship === "district_therapist" &&
          (l.organizationId ?? "") === activeContext.organizationId,
      );
    }
    return allLearners.filter((l) => l.relationship === "parent_invited_therapist");
  }, [allLearners, activeContext]);

  React.useEffect(() => {
    if (loadedVersion !== version || contexts.length === 0) return;
    if (learners.length === 0) {
      setActiveLearnerId(null);
      setEffective(null);
      setStatus("ready");
      return;
    }
    if (!activeLearnerId || !learners.some((l) => l.learnerId === activeLearnerId)) {
      setActiveLearnerId(learners[0].learnerId);
    }
  }, [loadedVersion, version, contexts.length, learners, activeLearnerId]);

  React.useEffect(() => {
    if (!activeLearnerId) return;
    let cancelled = false;
    getEffectivePermissions(activeLearnerId)
      .then((res) => {
        if (cancelled) return;
        setEffective(res);
        setStatus("ready");
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setErrorCode(scopeErrorCode(error));
        setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [activeLearnerId, activeContextIdx, version]);

  const activeLearner = React.useMemo(
    () => learners.find((l) => l.learnerId === activeLearnerId) ?? null,
    [learners, activeLearnerId],
  );
  const hasLearner = React.useCallback(
    (id: string) => allLearners.some((learner) => learner.learnerId === id),
    [allLearners],
  );
  const selectLearner = React.useCallback(
    (id: string) => {
      const matches = allLearners.filter((item) => item.learnerId === id);
      if (matches.length === 0) return false;
      const learner =
        matches.find((item) => learnerBelongsToContext(item, contexts[activeContextIdx])) ??
        matches[0];
      const contextIdx = contexts.findIndex((context) => learnerBelongsToContext(learner, context));
      if (contextIdx < 0) return false;
      if (contextIdx === activeContextIdx && activeLearnerId === id) return true;
      setEffective(null);
      setStatus("loading");
      setActiveContextIdx(contextIdx);
      setActiveLearnerId(id);
      return true;
    },
    [activeContextIdx, activeLearnerId, allLearners, contexts],
  );
  const chooseContext = React.useCallback(
    (index: number) => {
      if (index === activeContextIdx) return;
      const nextLearner = allLearners.find((learner) =>
        learnerBelongsToContext(learner, contexts[index]),
      );
      setEffective(null);
      setStatus("loading");
      setActiveContextIdx(index);
      setActiveLearnerId(nextLearner?.learnerId ?? null);
    },
    [activeContextIdx, allLearners, contexts],
  );

  // Share one result and retry between the roster and the pages that need
  // names. A failed refresh must not leave the previous names in the picker.
  const pathname = usePathname();
  const caseload = useResult(() => api.listCaseload(), [pathname, version], {
    // Goals owns its independent heading lookup. Never issue the same read twice.
    enabled: !pathname?.endsWith("/therapist/goals"),
  });
  const names = React.useMemo(() => {
    const next = new Map<string, string>();
    for (const row of caseload.data ?? []) {
      const name = displayName(row.name);
      if (name) next.set(row.id, name);
    }
    return next;
  }, [caseload.data]);
  const nameFor = React.useCallback((learnerId: string) => names.get(learnerId) ?? null, [names]);

  // D04: ended grants purge learner-scoped caches — a stale selection must
  // never shadow the ended-access gate.
  React.useEffect(() => {
    if (endedGrants.length > 0) purgeEndedGrantStorage(endedGrants);
  }, [endedGrants]);

  const value = React.useMemo<TherapistScopeValue>(
    () => ({
      status,
      errorCode: status === "error" ? errorCode : undefined,
      endedGrants,
      contexts,
      activeContextIdx,
      setActiveContextIdx: chooseContext,
      learners,
      activeLearner,
      activeLearnerId,
      setActiveLearnerId: (id: string) => setActiveLearnerId(id),
      hasLearner,
      selectLearner,
      effective,
      has: (key: string) => {
        if (!effective) return false;
        // For dual-context users, only count grants/caseload that match the
        // active context. The backend is the source of truth — this is UX.
        const matching = effective.grants.filter((g) => {
          if (!activeContext) return false;
          if (activeContext.kind === "district") {
            return (
              g.relationship === "district_therapist" &&
              (g.organizationId ?? "") === activeContext.organizationId &&
              g.status === "ACCEPTED"
            );
          }
          return (
            g.relationship === "parent_invited_therapist" && g.status === "ACCEPTED"
          );
        });
        return matching.some((g) => g.permissions.includes(key));
      },
      nameFor,
      caseload,
      reload: () => setVersion((v) => v + 1),
    }),
    [status, errorCode, endedGrants, contexts, activeContextIdx, learners, activeLearner, activeLearnerId, hasLearner, selectLearner, effective, activeContext, nameFor, caseload, chooseContext],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
