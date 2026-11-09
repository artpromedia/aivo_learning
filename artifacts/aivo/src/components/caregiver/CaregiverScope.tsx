"use client";

/**
 * CaregiverScope — the caregiver app's authoritative source of:
 *   - which learners the caregiver was invited to,
 *   - the active learner,
 *   - the caregiver's effective permissions on that learner,
 *   - and the inviting parent's display name.
 *
 * Components inside the caregiver area should consume this provider instead
 * of duplicating the access-grant fetch. Pages that need a specific
 * permission should call `useCaregiverGate("caregiver.message.teacher")`
 * and render `<PermissionDenied/>` when it returns false. The backend
 * still enforces the same key — this hook is a UX hint only.
 */

import * as React from "react";
import { displayName } from "@aivo/identity-display";
import * as api from "@/lib/api";
import {
  listAccessibleLearners,
  type EndedGrantRef,
  getEffectivePermissions,
  type PermissionCatalogueDef,
  type PermissionPresetRow,
  getCatalogue,
} from "@/lib/api/wire/access";
import type {
  AccessGrantSummary,
  EffectivePermissionResult,
  RelationshipKind,
} from "@/lib/contracts/learner-permissions";
import { hasPermission as catalogueHasPermission } from "@/lib/contracts/learner-permissions";
import { purgeEndedGrantStorage } from "@/lib/ended-grants";
import { READ_TIMEOUT_MS } from "@/lib/api/wire/timeout";

function withReadDeadline<T>(read: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  const deadline = new Promise<T>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error("Request timed out"));
    }, READ_TIMEOUT_MS);
  });
  return Promise.race([read(controller.signal), deadline]).finally(() => clearTimeout(timer));
}

interface AccessibleLearner {
  learnerId: string;
  relationship: RelationshipKind;
  status: string;
}

interface CaregiverScopeValue {
  status: "loading" | "ready" | "no-access" | "error";
  learners: AccessibleLearner[];
  /** D04: grants that ended for this caller in the last 30 days (revoked /
   * expired). Drives AccessEndedGate vs the generic empty state. */
  endedGrants: EndedGrantRef[];
  activeLearner: AccessibleLearner | null;
  activeLearnerId: string | null;
  setActiveLearnerId: (id: string) => void;
  effective: EffectivePermissionResult | null;
  invitingParentName: string | null;
  /**
   * The granted learner's real display name, or null while it is resolving /
   * when the caller is not authorized to read the profile. Callers render a
   * localized placeholder for null — never the learner id. An opaque
   * identifier is not a name: it tells a grandparent nothing about which child
   * a card refers to, and it leaks a database key into the UI.
   */
  nameFor: (learnerId: string) => string | null;
  /** True when the current grant exists but is suspended. */
  suspended: boolean;
  /** True when the current grant has been revoked. */
  revoked: boolean;
  /** Inspect a permission key against the active learner. */
  has: (key: string) => boolean;
  reload: () => void;
}

const Ctx = React.createContext<CaregiverScopeValue | null>(null);

export function useCaregiverScope(): CaregiverScopeValue {
  const v = React.useContext(Ctx);
  if (!v) throw new Error("useCaregiverScope must be used within <CaregiverScopeProvider>");
  return v;
}

/**
 * The scope when the caller is inside the caregiver area, null otherwise.
 * For a component shared across role apps (the role inboxes) that must call
 * its hooks unconditionally: outside the provider there is no caregiver
 * authority to read, and null says so instead of throwing.
 */
export function useOptionalCaregiverScope(): CaregiverScopeValue | null {
  return React.useContext(Ctx);
}

/** Permission-aware gate. False ⇒ render <PermissionDenied/> or a banner. */
export function useCaregiverGate(key: string): boolean {
  const { effective } = useCaregiverScope();
  return catalogueHasPermission(effective ?? undefined, key);
}

/**
 * Filter a permission key list down to those the caregiver has, in catalogue
 * order. Used by permission-aware navigation to hide menu items.
 */
export function useCaregiverGrantedKeys(keys: readonly string[]): string[] {
  const { effective } = useCaregiverScope();
  if (!effective) return [];
  return keys.filter((k) => catalogueHasPermission(effective, k));
}

export function CaregiverScopeProvider({ children }: { children: React.ReactNode }) {
  const [learners, setLearners] = React.useState<AccessibleLearner[]>([]);
  const [endedGrants, setEndedGrants] = React.useState<EndedGrantRef[]>([]);
  const [activeLearnerId, setActiveLearnerId] = React.useState<string | null>(null);
  const [effective, setEffective] = React.useState<EffectivePermissionResult | null>(null);
  const [status, setStatus] = React.useState<CaregiverScopeValue["status"]>("loading");
  const [invitingParentName, setInvitingParentName] = React.useState<string | null>(null);
  const [version, setVersion] = React.useState(0);

  React.useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    withReadDeadline((signal) => listAccessibleLearners(signal))
      .then(({ learners, endedGrants }) => {
        if (cancelled) return;
        setEndedGrants(endedGrants ?? []);
        const onlyCaregiver = learners.filter((l) => l.relationship === "caregiver");
        setLearners(onlyCaregiver);
        if (onlyCaregiver.length === 0) {
          setStatus("no-access");
          return;
        }
        const current =
          activeLearnerId && onlyCaregiver.some((l) => l.learnerId === activeLearnerId)
            ? activeLearnerId
            : null;
        if (current) {
          setActiveLearnerId(current);
        } else if (onlyCaregiver.length === 1) {
          setActiveLearnerId(onlyCaregiver[0].learnerId);
        } else {
          // Doc-08 grant policy: with multiple accepted grants and no explicit
          // choice yet, nothing is selected and nothing learner-scoped may
          // load until the caregiver makes a deliberate pick.
          setActiveLearnerId(null);
          setStatus("ready");
        }
      })
      .catch(() => !cancelled && setStatus("error"));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  React.useEffect(() => {
    // Re-scoping clears the previous learner's permission snapshot
    // immediately — a switch must never let one learner's grants gate
    // another learner's modules, even for a frame (doc 08 leak rules).
    setEffective(null);
    if (!activeLearnerId) return;
    // ...and it re-enters `loading` for the refetch. Without this, consumers
    // that read `has()` while the status still says `ready` would treat the
    // cleared snapshot as a REFUSAL: PermissionGuarded renders its denied
    // panel, and the sidebar drops permission-gated items, for the length of
    // the round-trip. Loading is the honest state for "not known yet".
    setStatus("loading");
    let cancelled = false;
    withReadDeadline((signal) => getEffectivePermissions(activeLearnerId, signal))
      .then((res) => {
        if (cancelled) return;
        setEffective(res);
        // Pick the active caregiver grant for status / inviting-parent.
        const active = res.grants.find(
          (g): g is AccessGrantSummary & { status: "ACCEPTED" | "SUSPENDED" } =>
            g.relationship === "caregiver" &&
            (g.status === "ACCEPTED" || g.status === "SUSPENDED"),
        );
        setInvitingParentName(active?.grantedBy ?? null);
        setStatus("ready");
      })
      .catch(() => {
        // A failed grant check fails CLOSED (doc 08): the snapshot stays empty,
        // so every permission-gated surface renders its withheld panel rather
        // than a retry wall that hints the content might exist. The backend
        // refuses the reads regardless; `reload` still re-runs the check.
        if (cancelled) return;
        setEffective({ grants: [] });
        setInvitingParentName(null);
        setStatus("ready");
      });
    return () => {
      cancelled = true;
    };
  }, [activeLearnerId, version]);

  const activeLearner = React.useMemo(
    () => learners.find((l) => l.learnerId === activeLearnerId) ?? null,
    [learners, activeLearnerId],
  );

  // Resolve each granted learner's real name once. A read the server refuses
  // (the caregiver may not be authorized for the full profile) simply leaves
  // the entry unresolved — the UI then says so in words rather than printing
  // an id fragment at the user.
  const [names, setNames] = React.useState<Record<string, string>>({});
  React.useEffect(() => {
    let cancelled = false;
    const pending = learners.map((l) => l.learnerId).filter((id) => !(id in names));
    if (pending.length === 0) return;
    void Promise.all(
      pending.map(async (id) => {
        const res = await api.getLearner(id).catch(() => null);
        const learner = res && res.status === "success" ? res.data : undefined;
        const name = displayName(
          learner ? [learner.firstName, learner.lastName].filter(Boolean).join(" ") : undefined,
        );
        return [id, name] as const;
      }),
    ).then((resolved) => {
      if (cancelled) return;
      const next: Record<string, string> = {};
      for (const [id, name] of resolved) if (name) next[id] = name;
      if (Object.keys(next).length > 0) setNames((prev) => ({ ...prev, ...next }));
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [learners]);

  const nameFor = React.useCallback((learnerId: string) => names[learnerId] ?? null, [names]);

  const suspended = React.useMemo(
    () =>
      !!effective?.grants.find(
        (g) => g.relationship === "caregiver" && g.status === "SUSPENDED",
      ),
    [effective],
  );
  const revoked = React.useMemo(
    () =>
      !!effective?.grants.find(
        (g) => g.relationship === "caregiver" && g.status === "REVOKED",
      ) && !effective?.grants.find((g) => g.relationship === "caregiver" && g.status === "ACCEPTED"),
    [effective],
  );

  // D04: an ended grant means the learner is GONE, not missing — purge the
  // learner-scoped caches so a stale selection can't shadow the gate.
  React.useEffect(() => {
    if (endedGrants.length > 0) purgeEndedGrantStorage(endedGrants);
  }, [endedGrants]);

  const value = React.useMemo<CaregiverScopeValue>(
    () => ({
      status,
      learners,
      endedGrants,
      activeLearner,
      activeLearnerId,
      setActiveLearnerId: (id: string) => {
        if (id === activeLearnerId) return;
        setEffective(null);
        setStatus("loading");
        setActiveLearnerId(id);
      },
      effective,
      invitingParentName,
      nameFor,
      suspended,
      revoked,
      has: (key: string) => catalogueHasPermission(effective ?? undefined, key),
      reload: () => setVersion((v) => v + 1),
    }),
    [status, learners, endedGrants, activeLearner, activeLearnerId, effective, invitingParentName, nameFor, suspended, revoked],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Cache the permission catalogue at module scope. Endpoint is stable. */
let catalogueCache: { permissions: PermissionCatalogueDef[]; presets: PermissionPresetRow[] } | null = null;
export async function loadCatalogueCached() {
  if (catalogueCache) return catalogueCache;
  catalogueCache = await getCatalogue();
  return catalogueCache;
}
