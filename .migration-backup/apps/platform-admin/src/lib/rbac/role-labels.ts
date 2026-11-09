import { platformRoleFromWire, type PlatformRole } from "./roles";

/**
 * Catalog key (under `settings.profile.roles`) for a humanised, localized
 * platform-role label. Every PlatformRole has a label; an unrecognised wire
 * role fails closed to the `unknown` label, which shows the raw code instead
 * of guessing a role the operator may not hold.
 */
export type RoleLabelKey = `profile.roles.${PlatformRole}` | "profile.roles.unknown";

export function roleLabelKey(wireRole: string | null | undefined): RoleLabelKey {
  const role = wireRole ? platformRoleFromWire(wireRole.trim()) : null;
  return role ? `profile.roles.${role}` : "profile.roles.unknown";
}

/** Localized role label; `t` is the `settings` namespace translator. */
export function roleLabel(
  t: (key: RoleLabelKey, values?: { code: string }) => string,
  wireRole: string | null | undefined,
): string {
  return t(roleLabelKey(wireRole), { code: wireRole?.trim() || "—" });
}
