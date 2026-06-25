/**
 * Help-center content permissions, mapped from AIVO roles. Deny-by-default:
 * a role only has the permissions explicitly granted here.
 *
 *   help.article.read | create | update | review | publish | archive
 *   help.category.manage | help.redirect.manage
 *   help.feedback.read | help.analytics.read
 */
import type { AivoRole } from "@/lib/auth";

export type HelpPermission =
  | "help.article.read" | "help.article.create" | "help.article.update"
  | "help.article.review" | "help.article.publish" | "help.article.archive"
  | "help.category.manage" | "help.redirect.manage"
  | "help.feedback.read" | "help.analytics.read";

const EDITOR: HelpPermission[] = ["help.article.read", "help.article.create", "help.article.update", "help.feedback.read", "help.analytics.read"];
const REVIEWER: HelpPermission[] = [...EDITOR, "help.article.review"];
const PUBLISHER: HelpPermission[] = [...REVIEWER, "help.article.publish", "help.article.archive", "help.category.manage", "help.redirect.manage"];
const ALL: HelpPermission[] = [...PUBLISHER];

const ROLE_PERMISSIONS: Partial<Record<AivoRole, HelpPermission[]>> = {
  PLATFORM_ADMIN: ALL,
  MARKETING: PUBLISHER,   // marketing content editors can publish
  SUPPORT: REVIEWER,      // support content editors can write + review, but NOT publish
};

export function helpPermissionsFor(role: AivoRole | undefined): HelpPermission[] {
  return role ? ROLE_PERMISSIONS[role] ?? [] : [];
}

export function hasHelpPermission(role: AivoRole | undefined, perm: HelpPermission): boolean {
  return helpPermissionsFor(role).includes(perm);
}
