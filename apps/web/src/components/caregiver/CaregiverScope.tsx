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
import {
  listAccessibleLearners,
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

interface AccessibleLearner {
  learnerId: string;
  relationship: RelationshipKind;
  status: string;
}

interface CaregiverScopeValue {
  status: "loading" | "ready" | "no-access" | "error";
  learners: AccessibleLearner[];
  activeLearner: AccessibleLearner | null;
  activeLearnerId: string | null;
  setActiveLearnerId: (id: string) => void;
  effective: EffectivePermissionResult | null;
  invitingParentName: string | null;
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
  const [activeLearnerId, setActiveLearnerId] = React.useState<string | null>(null);
  const [effective, setEffective] = React.useState<EffectivePermissionResult | null>(null);
  const [status, setStatus] = React.useState<CaregiverScopeValue["status"]>("loading");
  const [invitingParentName, setInvitingParentName] = React.useState<string | null>(null);
  const [version, setVersion] = React.useState(0);

  React.useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    listAccessibleLearners()
      .then(({ learners }) => {
        if (cancelled) return;
        const onlyCaregiver = learners.filter((l) => l.relationship === "caregiver");
        setLearners(onlyCaregiver);
        if (onlyCaregiver.length === 0) {
          setStatus("no-access");
          return;
        }
        const initial = activeLearnerId && onlyCaregiver.some((l) => l.learnerId === activeLearnerId)
          ? activeLearnerId
          : onlyCaregiver[0].learnerId;
        setActiveLearnerId(initial);
      })
      .catch(() => !cancelled && setStatus("error"));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  React.useEffect(() => {
    if (!activeLearnerId) return;
    let cancelled = false;
    getEffectivePermissions(activeLearnerId)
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
      .catch(() => !cancelled && setStatus("error"));
    return () => {
      cancelled = true;
    };
  }, [activeLearnerId, version]);

  const activeLearner = React.useMemo(
    () => learners.find((l) => l.learnerId === activeLearnerId) ?? null,
    [learners, activeLearnerId],
  );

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

  const value = React.useMemo<CaregiverScopeValue>(
    () => ({
      status,
      learners,
      activeLearner,
      activeLearnerId,
      setActiveLearnerId: (id: string) => setActiveLearnerId(id),
      effective,
      invitingParentName,
      suspended,
      revoked,
      has: (key: string) => catalogueHasPermission(effective ?? undefined, key),
      reload: () => setVersion((v) => v + 1),
    }),
    [status, learners, activeLearner, activeLearnerId, effective, invitingParentName, suspended, revoked],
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
