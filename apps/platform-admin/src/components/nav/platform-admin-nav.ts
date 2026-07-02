import {
  LayoutDashboard, Building2, GraduationCap, UserCog, CreditCard, Flag, ShieldAlert,
  ScrollText, BrainCircuit, Activity, ListChecks, ClipboardCheck, LifeBuoy, BookOpen,
  SlidersHorizontal, KeyRound, Settings2, Mail, Rocket, ReceiptText, MapPinned, Armchair, Wand2,
  TicketPercent, type LucideIcon,
} from "lucide-react";

/**
 * Platform Admin navigation registry, grouped to mirror the design.
 * Items are filtered by the operator's role server-side (see navForRole) BEFORE
 * render — a Finance operator never receives the markup/hrefs for tenant
 * suspension, etc. `navKey` is the RBAC key used by lib/rbac/roles.ts.
 */
export interface PlatformNavItem {
  navKey: string;
  label: string;
  href: string;
  icon: LucideIcon;
}
export interface PlatformNavGroup {
  label: string;
  items: PlatformNavItem[];
}

export const PLATFORM_NAV: PlatformNavGroup[] = [
  {
    label: "Operations",
    items: [
      { navKey: "overview", label: "Overview", href: "/platform", icon: LayoutDashboard },
      { navKey: "system-health", label: "System health", href: "/platform/system-health", icon: Activity },
      { navKey: "jobs", label: "Background jobs", href: "/platform/jobs", icon: ListChecks },
    ],
  },
  {
    label: "Tenancy & billing",
    items: [
      { navKey: "tenants", label: "Tenants & districts", href: "/platform/tenants", icon: Building2 },
      { navKey: "provision", label: "Provision", href: "/platform/provision", icon: Wand2 },
      { navKey: "pilots", label: "Pilots", href: "/platform/pilots", icon: Rocket },
      { navKey: "learners", label: "Learners", href: "/platform/learners", icon: GraduationCap },
      { navKey: "billing", label: "Global billing", href: "/platform/billing", icon: CreditCard },
      { navKey: "subscriptions", label: "Subscriptions", href: "/platform/subscriptions", icon: ReceiptText },
      { navKey: "coupons", label: "Coupons & promotions", href: "/platform/coupons", icon: TicketPercent },
      { navKey: "seats", label: "Seat enforcement", href: "/platform/seats", icon: Armchair },
      { navKey: "collaboration-limits", label: "Collaboration limits", href: "/platform/collaboration-limits", icon: SlidersHorizontal },
    ],
  },
  {
    label: "Trust & safety",
    items: [
      { navKey: "security", label: "Security ops", href: "/platform/security", icon: ShieldAlert },
      { navKey: "ai-governance", label: "AI governance", href: "/platform/ai-governance", icon: BrainCircuit },
      { navKey: "compliance", label: "Compliance", href: "/platform/compliance", icon: ClipboardCheck },
      { navKey: "audit", label: "Global audit", href: "/platform/audit", icon: ScrollText },
    ],
  },
  {
    label: "Platform",
    items: [
      { navKey: "feature-flags", label: "Feature flags", href: "/platform/feature-flags", icon: Flag },
      { navKey: "impersonation", label: "Impersonation", href: "/platform/impersonation", icon: UserCog },
      { navKey: "support", label: "Support", href: "/platform/support", icon: LifeBuoy },
      { navKey: "content", label: "Global content", href: "/platform/content", icon: BookOpen },
      { navKey: "curriculum-mappings", label: "Curriculum mappings", href: "/platform/curriculum-mappings", icon: MapPinned },
      { navKey: "emails", label: "Email delivery", href: "/platform/emails", icon: Mail },
    ],
  },
  {
    label: "Governance",
    items: [{ navKey: "access", label: "Access & roles", href: "/platform/access", icon: KeyRound }],
  },
  {
    label: "Account",
    items: [{ navKey: "settings", label: "Settings & integrations", href: "/platform/settings", icon: Settings2 }],
  },
];

/** Count/severity chips shown in the sidebar (fetched live by the shell; this is the shape). */
export const NAV_BADGES: Record<string, { value: string; tone?: "danger" | "warn" }> = {
  tenants: { value: "412" },
  learners: { value: "186K" },
  billing: { value: "$2.18M" },
  security: { value: "4", tone: "danger" },
  "ai-governance": { value: "2", tone: "danger" },
  jobs: { value: "1", tone: "danger" },
  impersonation: { value: "2", tone: "warn" },
  compliance: { value: "1", tone: "danger" },
  "feature-flags": { value: "7" },
  support: { value: "5" },
  content: { value: "5" },
  access: { value: "32" },
};

/** A serialisable nav item (no icon) for crossing the server→client boundary. */
export interface SerializableNavItem {
  navKey: string;
  label: string;
  href: string;
}
export interface SerializableNavGroup {
  label: string;
  items: SerializableNavItem[];
}

/**
 * Client-safe navKey → icon map. Icons cannot cross the RSC boundary as props
 * (functions aren't serialisable), so the server passes serialisable groups and
 * the client sidebar looks the icon up here by navKey. Icons aren't secret —
 * only forbidden hrefs/labels matter, and those are filtered server-side.
 */
export const NAV_ICONS: Record<string, LucideIcon> = Object.fromEntries(
  PLATFORM_NAV.flatMap((g) => g.items.map((it) => [it.navKey, it.icon] as const)),
);

/** Quick-action launcher entries for the command palette, each tied to a console. */
export interface PaletteAction {
  navKey: string;
  label: string;
  href: string;
  /** Requires manage access on the console to appear. */
  manage?: boolean;
}
export const PALETTE_ACTIONS: PaletteAction[] = [
  // Org provisioning is the guided wizard (atomic tenant + seats + first-admin
  // invite).
  { navKey: "provision", label: "Provision organization", href: "/platform/provision", manage: true },
  { navKey: "access", label: "Invite operator", href: "/platform/access?new=operator", manage: true },
  { navKey: "security", label: "Open security incident", href: "/platform/security?new=incident", manage: true },
  { navKey: "feature-flags", label: "New feature flag", href: "/platform/feature-flags?new=flag", manage: true },
  { navKey: "settings", label: "Generate API key", href: "/platform/settings?new=key" },
];
