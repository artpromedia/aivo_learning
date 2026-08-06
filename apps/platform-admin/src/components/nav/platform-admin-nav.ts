import {
  LayoutDashboard, Building2, GraduationCap, UserCog, CreditCard, Flag, ShieldAlert,
  ScrollText, BrainCircuit, Activity, ListChecks, ClipboardCheck, LifeBuoy, BookOpen,
  SlidersHorizontal, KeyRound, Settings2, Mail, Rocket, ReceiptText, MapPinned, Armchair, Wand2,
  TicketPercent, Tablet, FileDown, BookOpenCheck, Gauge, LockKeyhole, type LucideIcon,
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
      { navKey: "padwaitlist", label: "AIVO Pad waitlist", href: "/platform/pad-waitlist", icon: Tablet },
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
      // ADR 0014 (board 1i): readiness/sync/generation operational health —
      // source-mode counters, outbox backlog, certification scorecards.
      { navKey: "generation-health", label: "Baseline & Generation health", href: "/platform/generation-health", icon: Gauge },
      { navKey: "compliance", label: "Compliance", href: "/platform/compliance", icon: ClipboardCheck },
      { navKey: "audit", label: "Global audit", href: "/platform/audit", icon: ScrollText },
      // AIVO Focus operational health (Phase 19): sessions/failure queues,
      // entitlement + store-reconciliation visibility, step-up-gated
      // cross-tenant release. PII-safe: opaque ids only at platform scope.
      { navKey: "focus-ops", label: "Focus Ops", href: "/platform/focus-ops", icon: LockKeyhole },
    ],
  },
  {
    label: "Platform",
    items: [
      { navKey: "feature-flags", label: "Feature flags", href: "/platform/feature-flags", icon: Flag },
      // Versioned configuration changes (draft → validate → diff → justify →
      // step-up → apply/schedule → receipt), split out of Settings so that
      // changing how the platform behaves is never a plain form save.
      { navKey: "platform-config", label: "Platform configuration", href: "/platform/config", icon: SlidersHorizontal },
      { navKey: "impersonation", label: "Impersonation", href: "/platform/impersonation", icon: UserCog },
      { navKey: "support", label: "Support", href: "/platform/support", icon: LifeBuoy },
      { navKey: "content", label: "Global content", href: "/platform/content", icon: BookOpen },
      { navKey: "curriculum-mappings", label: "Curriculum mappings", href: "/platform/curriculum-mappings", icon: MapPinned },
      // Curriculum alignment ops: ingestion parse queues, cross-tenant
      // coverage/fallback aggregates, stale sources, low-confidence drafts.
      { navKey: "curriculum-ops", label: "Curriculum ops", href: "/platform/curriculum-ops", icon: BookOpenCheck },
      { navKey: "emails", label: "Email delivery", href: "/platform/emails", icon: Mail },
    ],
  },
  {
    label: "Governance",
    items: [
      { navKey: "access", label: "Access & roles", href: "/platform/access", icon: KeyRound },
      // The export job queue. Every sensitive extract in the control plane is
      // an asynchronous, policy-checked, audited job that lands here — there is
      // no synchronous "download everything" button anywhere.
      { navKey: "exports", label: "Exports", href: "/platform/exports", icon: FileDown },
    ],
  },
  {
    // Classroom Sync fleet health (design A1, ADR 0044). Deliberately rides
    // the `settings` navKey: doc 03's access matrix has no `integrations` row,
    // and the console is content-free aggregates every operator family may
    // see — the same PlatformRead grant Settings carries. Own group so the
    // per-group React keys (navKey) stay unique; NAV_ICONS is keyed by navKey
    // too, so both rows share the Settings2 glyph (last write wins).
    label: "Integrations",
    items: [{ navKey: "settings", label: "Integrations health", href: "/platform/integrations", icon: Settings2 }],
  },
  {
    label: "Account",
    items: [{ navKey: "settings", label: "Settings & integrations", href: "/platform/settings", icon: Settings2 }],
  },
];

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

/**
 * Create-intent contract (command-center spec, Phase 1 §3). Every `?new=<key>`
 * a palette action may emit is registered here with the console that consumes
 * it (via `useCreateIntent(<key>)` in that console's client island). The
 * route-intent test asserts the two sides agree, and the clicks auditor fails
 * any `?new=` intent that no destination consumes — a palette action can no
 * longer navigate somewhere and silently do nothing.
 *
 * "New feature flag" was REMOVED (not registered): the flag catalog is a
 * static, code-defined map (admin-svc feature-flags.ts rejects unknown keys
 * with 404) — there is no create-flag backend, so there is no create-flag
 * affordance anywhere.
 */
export const CREATE_INTENTS = {
  operator: { navKey: "access", href: "/platform/access" },
  incident: { navKey: "security", href: "/platform/security" },
  key: { navKey: "settings", href: "/platform/settings" },
} as const;
export type CreateIntent = keyof typeof CREATE_INTENTS;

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
  { navKey: "settings", label: "Generate API key", href: "/platform/settings?new=key" },
  { navKey: "padwaitlist", label: "Review Pad deposits", href: "/platform/pad-waitlist?tab=Deposits" },
];
