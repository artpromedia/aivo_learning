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

export type NavGroupId = "platform" | "families" | "institutions" | "trust" | "partners";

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
}

export interface NavGroup {
  id: NavGroupId;
  /** i18n key suffix under `marketing.nav.groups`. */
  key: NavGroupId;
  items: NavItem[];
}

export const SHOP_URL = "https://shop.aivolearning.com/";

export const NAV: readonly NavGroup[] = [
  {
    id: "platform",
    key: "platform",
    items: [
      { key: "howItWorks", href: "/platform", description: "howItWorks" },
      { key: "learnerProfile", href: "/platform/learner-profile", description: "learnerProfile" },
      { key: "tutors", href: "/platform/tutors", description: "tutors" },
      { key: "teams", href: "/platform/teams", description: "teams" },
      { key: "insights", href: "/platform/insights", description: "insights" },
      { key: "iepSupport", href: "/platform/iep-support", description: "iepSupport" },
      { key: "focus", href: "/platform/focus", note: "readinessGated", description: "focus" },
      { key: "aivoPad", href: "/aivo-pad", note: "device", description: "aivoPad" },
      { key: "whyAivo", href: "/why-aivo", description: "whyAivo" },
    ],
  },
  {
    id: "families",
    key: "families",
    items: [
      { key: "iepNeurodiverse", href: "/families/iep-neurodiverse" },
      { key: "homeschool", href: "/families/homeschool" },
      { key: "familyPricing", href: "/families/pricing" },
      { key: "getStarted", href: "/families/get-started" },
    ],
  },
  {
    id: "institutions",
    key: "institutions",
    items: [
      { key: "schoolsDistricts", href: "/institutions/schools-districts" },
      { key: "specialEducation", href: "/institutions/special-education" },
      { key: "providers", href: "/institutions/providers" },
      { key: "pilots", href: "/institutions/pilots" },
      { key: "implementation", href: "/institutions/implementation" },
    ],
  },
  {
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
  {
    id: "partners",
    key: "partners",
    items: [
      { key: "foundations", href: "/partners/foundations" },
      { key: "referral", href: "/partners/referral" },
      { key: "research", href: "/partners/research" },
      { key: "government", href: "/partners/government" },
    ],
  },
] as const;

/** Footer gets the nav groups plus a "More" column that is not a mega menu. */
export const FOOTER_EXTRA: readonly NavItem[] = [
  { key: "pricing", href: "/pricing" },
  { key: "whyAivo", href: "/why-aivo" },
  { key: "aivoPad", href: "/aivo-pad" },
  { key: "contact", href: "/contact" },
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
  { from: "/for-families", to: "/families/iep-neurodiverse" },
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

/** The group a route belongs to, for the active-group treatment in the header. */
export function groupForRoute(pathname: string): NavGroupId | null {
  for (const group of NAV) {
    if (group.items.some((i) => isActive(i.href, pathname))) return group.id;
  }
  return null;
}
