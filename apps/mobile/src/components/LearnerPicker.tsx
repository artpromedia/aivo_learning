/**
 * Role-aware learner selection — shared by every guardian/caregiver surface
 * that shows PER-LEARNER data (Sessions, Calendar, Reports, Progress,
 * Notifications, Work, Resources).
 *
 * The learner set is resolved by RELATIONSHIP, never by a single roster call:
 *   • parent/guardian → the parent's own roster (`api.listLearnersForParent`).
 *   • caregiver       → the caregiver's ACCEPTED access grants
 *                       (`listCaregiverLearners`, the same authority model
 *                       web's CaregiverScope uses). A caregiver's reach is NEVER
 *                       inferred from `listLearnersForParent(caregiverUserId)`
 *                       (CGV-01/CGV-03) — that would leak the family's whole
 *                       roster and ignore the family's per-grant permissions,
 *                       suspension, and revocation.
 *
 * Selection lives in AppContext so it follows the guardian across screens.
 * Multi-learner families render the same switcher chips. For caregivers with
 * more than one granted learner and no explicit choice, we DO NOT silently pin
 * the first learner — the surface renders a "choose a learner" prompt so a
 * cross-learner read is always an explicit, permission-checked action.
 *
 * Authority is re-checked at read time: grants and effective permissions are
 * re-fetched on every mount, and per-domain reads are gated on the caregiver's
 * REAL effective permission for the ACTIVE learner (same keys web's
 * PermissionGuarded checks). Nothing here caches a permission decision.
 */
import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { C, RADIUS, WORKSPACE } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { useData, present } from "@mobile/useData";
import {
  getCaregiverEffective,
  hasPermission,
  listCaregiverLearners,
  type CaregiverLearnerRef,
} from "@mobile/caregiverScope";
import type { EffectivePermissionResult } from "@/lib/contracts/learner-permissions";

export type LearnerScope = "parent" | "caregiver";

export interface ScopedLearners {
  /** parent → parent roster; caregiver → accepted access grants. */
  scope: LearnerScope;
  /** The learners this guardian/caregiver may select. */
  list: Learner[];
  /** The learner currently in view (undefined while a caregiver must choose). */
  active: Learner | undefined;
  activeId: string | undefined;
  setActiveLearnerId: (id: string) => void;
  /** caregiver, >1 granted learner, none chosen yet — force an explicit pick. */
  mustChoose: boolean;
  /** caregiver: grants/learners/effective-permissions still loading. */
  loading: boolean;
  /** caregiver: zero ACCEPTED grants — nothing has been shared with them. */
  noAccess: boolean;
  /** caregiver: reading the grant list failed. */
  grantsError: boolean;
  /** caregiver: effective-permissions read for the active learner is pending. */
  effectiveLoading: boolean;
  /** caregiver: effective-permissions read for the active learner failed. */
  effectiveError: boolean;
  /** Retry grant and permission reads after an error. */
  retry: () => void;
  /** Effective permissions for the ACTIVE learner (caregiver only; null for parent). */
  effective: EffectivePermissionResult | null;
  /** Permission check for the active learner. Parent → always true (owns the roster). */
  can: (key: string) => boolean;
  /** Convenience: the `permission` passed to the hook is granted on the active learner. */
  permitted: boolean;
}

/**
 * Resolve the guardian/caregiver's selectable learners and the active one.
 *
 * @param opts.permission canonical permission key for THIS surface's data
 *        domain (e.g. `caregiver.schedule.view`). For caregivers, `permitted`
 *        reflects whether that key is granted on the active learner; for
 *        parents it is always true.
 */
export function useGuardianLearners(opts: { permission?: string } = {}): ScopedLearners {
  const parentId = useSessionUserId();
  const { role, activeLearnerId, setActiveLearnerId } = useApp();
  const isCaregiver = role === "caregiver";

  // ── parent/guardian: the parent's own roster ──────────────────────────────
  const roster = useData<Learner[]>(
    () => (isCaregiver ? present<Learner[]>([]) : api.listLearnersForParent(parentId)),
    [isCaregiver, parentId],
    [],
  );

  // ── caregiver: ACCEPTED caregiver access grants — NEVER the parent roster ──
  const grantRefs = useData<CaregiverLearnerRef[]>(
    () => (isCaregiver ? listCaregiverLearners() : present<CaregiverLearnerRef[]>([])),
    [isCaregiver, parentId],
    [],
  );
  const grantIds = (grantRefs.data ?? []).map((g) => g.learnerId);
  const grantKey = grantIds.join(",");
  // Resolve grant learner ids → Learner objects. Each getLearner read is
  // re-authorized server-side, so a grant that was just revoked resolves to
  // nothing rather than leaking a name.
  const cgLearners = useData<Learner[]>(
    () =>
      isCaregiver && grantKey
        ? Promise.all(grantIds.map((id) => api.getLearner(id))).then((rs) => ({
            status: "success" as const,
            data: rs.flatMap((r) => (r.status === "success" && r.data ? [r.data] : [])),
          }))
        : present<Learner[]>([]),
    [isCaregiver, grantKey],
    [],
  );

  const list = isCaregiver ? cgLearners.data ?? [] : roster.data ?? [];
  const selected = list.find((l) => l.id === activeLearnerId);

  // Selection policy:
  //  • parent: explicit choice wins, else the first learner (parents own the roster).
  //  • caregiver: explicit choice wins; a single grant auto-selects; MULTIPLE
  //    grants with no explicit choice force an explicit pick — no silent
  //    first-child, so every cross-learner read is deliberate.
  const active = isCaregiver
    ? selected ?? (list.length === 1 ? list[0] : undefined)
    : selected ?? list[0];
  const mustChoose = isCaregiver && !active && list.length > 1;
  const grantsError = isCaregiver && grantRefs.status === "error";
  const noAccess = isCaregiver && grantRefs.status === "success" && (grantRefs.data ?? []).length === 0;

  // Effective permissions for the active learner (caregiver only), re-read on
  // every learner change so a suspended/revoked grant stops granting sections.
  const effectiveR = useData<EffectivePermissionResult | null>(
    () =>
      isCaregiver && active
        ? getCaregiverEffective(active.id)
        : present<EffectivePermissionResult | null>(null),
    [isCaregiver, active?.id],
    null,
  );
  const effectiveLoading = isCaregiver && Boolean(active) && effectiveR.status === "loading";
  const effectiveError = isCaregiver && Boolean(active) && effectiveR.status === "error";
  const loading = isCaregiver
    ? grantRefs.status === "loading" || cgLearners.status === "loading" || effectiveLoading
    : roster.status === "loading";
  const effective = effectiveR.data ?? null;
  const can = React.useCallback(
    (key: string) => (isCaregiver ? hasPermission(effective ?? undefined, key) : true),
    [isCaregiver, effective],
  );
  const permitted = opts.permission ? can(opts.permission) : true;
  const { reload: reloadGrantRefs } = grantRefs;
  const { reload: reloadCgLearners } = cgLearners;
  const { reload: reloadEffective } = effectiveR;
  const { reload: reloadRoster } = roster;
  const retry = React.useCallback(() => {
    if (isCaregiver) {
      reloadGrantRefs();
      reloadCgLearners();
      reloadEffective();
    } else {
      reloadRoster();
    }
  }, [isCaregiver, reloadGrantRefs, reloadCgLearners, reloadEffective, reloadRoster]);

  return {
    scope: isCaregiver ? "caregiver" : "parent",
    list,
    active,
    activeId: active?.id,
    setActiveLearnerId,
    mustChoose,
    loading,
    noAccess,
    grantsError,
    effectiveLoading,
    effectiveError,
    retry,
    effective,
    can,
    permitted,
  };
}

/** The switcher chip row — rendered by each surface when there is a choice. */
export function LearnerSwitcher({ list, activeId, onPick, workspace = false }: {
  list: Learner[];
  activeId: string | undefined;
  onPick: (id: string) => void;
  workspace?: boolean;
}) {
  if (list.length <= 1) return null;
  return (
    // learner-switcher: the CONTAINER id E2E scopes chip lookups to
    // (childOf), so a chip id is only ever matched inside the switcher that
    // drives the selection — never another surface's echo of the same id.
    <View style={s.row} accessibilityRole="tablist" testID="learner-switcher">
      {list.map((l) => {
        const selected = l.id === activeId;
        return (
          <Pressable
            key={l.id}
            onPress={() => onPick(l.id)}
            hitSlop={6}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={[
              s.chip,
              selected && s.chipActive,
              workspace && { borderColor: WORKSPACE.border },
              workspace && selected && { backgroundColor: WORKSPACE.pillActive, borderColor: WORKSPACE.border },
            ]}
            // Role-neutral contract id (this switcher serves parent, guardian
            // AND caregiver surfaces): first names on an accreted staging
            // roster duplicate and run far past the fold (nightly 525: 20+
            // parent chips, several "E2E"), so E2E scrolls to and picks the
            // canonical learner by id, never by the rendered name.
            testID={`learner-switch-chip-${l.id}`}
          >
            <Text
              style={[
                s.chipText,
                selected && s.chipTextActive,
                workspace && { color: WORKSPACE.ink },
                workspace && selected && { color: WORKSPACE.pillActiveFg },
              ]}
            >
              {l.firstName}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Gate a caregiver-routed surface on the caregiver's REAL authority for the
 * active learner. For parents this is a transparent pass-through (they own
 * their roster). For caregivers it renders the honest state instead of the
 * data whenever authority is absent:
 *   • grant/permission error    → unavailable notice with Retry
 *   • grants or effective busy  → loading state (never "Not shared")
 *   • no ACCEPTED grants        → "nothing shared with you yet"
 *   • multiple grants, no pick  → "choose a learner"
 *   • active learner, no key    → "not shared" (only after confirmed read)
 * so a caregiver read is impossible without a current, permission-checked grant.
 */
export function ScopeGate({
  scope,
  noAccess,
  mustChoose,
  hasActive,
  permitted,
  loading,
  grantsError = false,
  effectiveLoading = false,
  effectiveError = false,
  onRetry,
  sectionKey,
  children,
}: {
  scope: LearnerScope;
  noAccess: boolean;
  mustChoose: boolean;
  hasActive: boolean;
  permitted: boolean;
  loading: boolean;
  grantsError?: boolean;
  effectiveLoading?: boolean;
  effectiveError?: boolean;
  onRetry?: () => void;
  /** Section key under mobile.pages.scopeGate.sections. A KEY, not a phrase:
   *  it is interpolated into a sentence, and passing an English fragment
   *  ("the calendar") meant every locale produced a half-translated message
   *  with English grammar embedded in it. */
  sectionKey: string;
  children: React.ReactNode;
}) {
  const t = useTranslations("mobile.pages.scopeGate");
  if (scope === "parent") return <>{children}</>;
  if (grantsError || effectiveError) {
    return (
      <Notice
        testID="scope-gate-error"
        title={t("unavailableTitle")}
        body={t("unavailableBody")}
        retryLabel={onRetry ? t("retry") : undefined}
        onRetry={onRetry}
      />
    );
  }
  if (loading || effectiveLoading) {
    return <Notice testID="scope-gate-loading" title={t("loadingTitle")} body={t("loadingBody")} />;
  }
  if (noAccess) {
    return <Notice testID="scope-gate-no-access" title={t("noAccessTitle")} body={t("noAccessBody")} />;
  }
  if (mustChoose) {
    return <Notice testID="scope-gate-choose" title={t("chooseTitle")} body={t("chooseBody")} />;
  }
  if (hasActive && !permitted) {
    return (
      <Notice
        testID="scope-gate-not-shared"
        title={t("notSharedTitle")}
        body={t("notSharedBody", { section: t(`sections.${sectionKey}`) })}
      />
    );
  }
  if (!hasActive) return null;
  return <>{children}</>;
}

function Notice({
  title,
  body,
  retryLabel,
  onRetry,
  testID,
}: {
  title: string;
  body: string;
  retryLabel?: string;
  onRetry?: () => void;
  testID?: string;
}) {
  return (
    <View style={s.notice} accessibilityRole="summary" testID={testID}>
      <Text style={s.noticeTitle}>{title}</Text>
      <Text style={s.noticeBody}>{body}</Text>
      {retryLabel && onRetry ? (
        <Pressable
          onPress={onRetry}
          accessibilityRole="button"
          accessibilityLabel={retryLabel}
          testID="scope-gate-retry"
          style={s.retryBtn}
        >
          <Text style={s.retryText}>{retryLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  chip: { minHeight: 40, justifyContent: "center", borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipActive: { borderColor: C.primary, backgroundColor: C.primaryWash2 },
  chipText: { fontWeight: "800", fontSize: 12.5, color: C.muted },
  chipTextActive: { color: C.primary },
  notice: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.card, padding: 16 },
  noticeTitle: { fontWeight: "800", fontSize: 15, color: C.ink, marginBottom: 4 },
  noticeBody: { fontSize: 13, color: C.muted, lineHeight: 19 },
  retryBtn: {
    marginTop: 12,
    alignSelf: "flex-start",
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.primary,
    backgroundColor: C.primaryWash2,
  },
  retryText: { fontWeight: "800", fontSize: 13, color: C.primary },
});
