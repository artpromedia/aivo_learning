/**
 * Marketing information architecture — the single source for the header mega
 * menu, the mobile drawer, and the footer. One model so the three can never
 * drift apart (the pre-redesign layout kept nav and footer as separate literals
 * and they did drift).
 *
 * Labels are i18n keys under `marketing.nav.*`; nothing here is display copy.
 * Routes are the post-consolidation IA from
 * docs/design/marketing-gtm-aligned-v2.md §5.
 */

export type NavGroupId = "families" | "institutions" | "trust";

export interface NavItem {
  /** i18n key suffix under `marketing.nav.items`. */
  key: string;
  href: string;
  /** i18n key suffix under `marketing.nav.notes` — a small qualifier chip. */
  note?: "readinessGated" | "device";
  /** i18n key suffix under `marketing.nav.descriptions`. */
  description?: string;
  /** Hidden until the named approval flag is on. */
  requiresFlag?: "locale.ar.published";
  /** Footer-only label from a nav group. */
  labelGroup?: "platform" | "partners";
}

export interface NavGroup {
  kind: "group";
  id: NavGroupId;
  /** i18n key suffix under `marketing.nav.groups`. */
  key: NavGroupId;
  items: NavItem[];
}

export interface NavLink {
  kind: "link";
  /** i18n key suffix under `marketing.nav.items`. */
  key: "howItWorks" | "familyExperiences" | "pricing";
  href: string;
}

export type NavEntry = NavGroup | NavLink;

export const SHOP_URL = "https://shop.aivolearning.com/";

/**
 * Header order is fixed by the approved reference: How Aivo works, Families,
 * Family experiences, Pricing, Schools & districts, Trust. Each disclosure
 * group leads with its overview page so the group label's destination stays
 * one activation away.
 */
export const NAV: readonly NavEntry[] = [
  { kind: "link", key: "howItWorks", href: "/platform" },
  {
    kind: "group",
    id: "families",
    key: "families",
    items: [
      { key: "familiesOverview", href: "/families" },
      { key: "iepNeurodiverse", href: "/families/iep-support" },
      { key: "homeschool", href: "/families/homeschool" },
      { key: "getStarted", href: "/families/get-started" },
    ],
  },
  { kind: "link", key: "familyExperiences", href: "/families/experiences" },
  { kind: "link", key: "pricing", href: "/pricing" },
  {
    kind: "group",
    id: "institutions",
    key: "institutions",
    items: [
      { key: "institutionsOverview", href: "/institutions" },
      { key: "schoolsDistricts", href: "/institutions/schools-districts" },
      { key: "specialEducation", href: "/institutions/special-education" },
      { key: "providers", href: "/institutions/providers" },
      { key: "pilots", href: "/institutions/pilots" },
      { key: "implementation", href: "/institutions/implementation" },
    ],
  },
  {
    kind: "group",
    id: "trust",
    key: "trust",
    items: [
      { key: "trustCenter", href: "/trust" },
      { key: "privacyChildData", href: "/trust/privacy-child-data" },
      { key: "security", href: "/trust/security" },
      { key: "accessibility", href: "/trust/accessibility" },
      { key: "aiGovernance", href: "/trust/ai-governance" },
      { key: "evidence", href: "/trust/evidence" },
    ],
  },
] as const;

/** Footer keeps destinations removed from the acquisition header. */
export const FOOTER_EXTRA: readonly NavItem[] = [
  { key: "howItWorks", href: "/platform" },
  { key: "familyExperiences", href: "/families/experiences" },
  { key: "pricing", href: "/pricing" },
  { key: "foundations", href: "/partners", labelGroup: "partners" },
  { key: "whyAivo", href: "/why-aivo" },
  { key: "aivoPad", href: "/aivo-pad" },
  { key: "contact", href: "/contact" },
  { key: "shop", href: SHOP_URL },
] as const;

export const FOOTER_LEGAL: readonly NavItem[] = [
  { key: "privacy", href: "/legal/privacy" },
  { key: "terms", href: "/legal/terms" },
  { key: "coppa", href: "/legal/coppa" },
  { key: "ferpa", href: "/legal/ferpa" },
  { key: "accessibility", href: "/trust/accessibility" },
] as const;

/**
 * Redirects introduced by the IA consolidation (PR 1). Wire in next.config.mjs
 * as permanent redirects so inbound links and search equity survive.
 */
export const LEGACY_REDIRECTS: readonly { from: string; to: string }[] = [
  { from: "/virtual-brain", to: "/platform/learner-profile" },
  { from: "/features", to: "/platform" },
  { from: "/functioning-levels", to: "/institutions/special-education" },
  { from: "/tutors", to: "/platform/tutors" },
  { from: "/focus", to: "/platform/focus" },
  { from: "/how-it-works", to: "/platform" },
  { from: "/for-families", to: "/families/iep-support" },
  { from: "/for-schools", to: "/institutions/schools-districts" },
  { from: "/for-districts", to: "/institutions/schools-districts" },
  { from: "/for-special-education", to: "/institutions/special-education" },
  { from: "/for-iep-integration", to: "/platform/iep-support" },
  { from: "/pricing/family", to: "/families/pricing" },
] as const;

/** True when `href` is the active route or an ancestor of it. */
export function isActive(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * True when a direct header link owns `pathname`. A deeper direct link wins
 * over a group overview, so /families/experiences marks "Family experiences"
 * and not the Families group whose overview is /families.
 */
export function isLinkActive(href: string, pathname: string): boolean {
  if (!isActive(href, pathname)) return false;
  return !NAV.some(
    (entry) => entry.kind === "link" && entry.href !== href && entry.href.startsWith(`${href}/`) && isActive(entry.href, pathname),
  );
}

/** The group a route belongs to, for the active-group treatment in the header. */
export function groupForRoute(pathname: string): NavGroupId | null {
  if (NAV.some((entry) => entry.kind === "link" && isActive(entry.href, pathname))) return null;
  let best: { id: NavGroupId; length: number } | null = null;
  for (const group of NAV) {
    if (group.kind !== "group") continue;
    for (const item of group.items) {
      if (isActive(item.href, pathname) && (!best || item.href.length > best.length)) {
        best = { id: group.id, length: item.href.length };
      }
    }
  }
  return best?.id ?? null;
}

/** Item links inside a group that mark `aria-current="page"`: exact or deepest-prefix match only. */
export function isItemCurrent(href: string, items: readonly NavItem[], pathname: string): boolean {
  if (!isActive(href, pathname)) return false;
  if (NAV.some((entry) => entry.kind === "link" && isActive(entry.href, pathname))) return false;
  return !items.some((other) => other.href !== href && other.href.startsWith(`${href}/`) && isActive(other.href, pathname));
}
