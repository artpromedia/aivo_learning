/**
 * Help-center content permissions, mapped from AIVO roles. Deny-by-default:
 * a role only has the permissions explicitly granted here.
 *
 *   help.article.read | create | update | review | publish | archive
 *   help.category.manage | help.redirect.manage
 *   help.feedback.read | help.analytics.read
 *   help.support.read — support-request triage (requests view + CLEAN
 *   attachment downloads). Support staff and platform admins only; marketing
 *   content editors never see requester data.
 */
import type { AivoRole } from "@/lib/auth";

export type HelpPermission =
  | "help.article.read" | "help.article.create" | "help.article.update"
  | "help.article.review" | "help.article.publish" | "help.article.archive"
  | "help.category.manage" | "help.redirect.manage"
  | "help.feedback.read" | "help.analytics.read"
  | "help.support.read";

const EDITOR: HelpPermission[] = ["help.article.read", "help.article.create", "help.article.update", "help.feedback.read", "help.analytics.read"];
const REVIEWER: HelpPermission[] = [...EDITOR, "help.article.review"];
const PUBLISHER: HelpPermission[] = [...REVIEWER, "help.article.publish", "help.article.archive", "help.category.manage", "help.redirect.manage"];
const ALL: HelpPermission[] = [...PUBLISHER, "help.support.read"];

const ROLE_PERMISSIONS: Partial<Record<AivoRole, HelpPermission[]>> = {
  PLATFORM_ADMIN: ALL,
  MARKETING: PUBLISHER,   // marketing content editors can publish, but never read support requests
  SUPPORT: [...REVIEWER, "help.support.read"], // support: write + review + triage requests, NOT publish
};

export function helpPermissionsFor(role: AivoRole | undefined): HelpPermission[] {
  return role ? ROLE_PERMISSIONS[role] ?? [] : [];
}

export function hasHelpPermission(role: AivoRole | undefined, perm: HelpPermission): boolean {
  return helpPermissionsFor(role).includes(perm);
}
