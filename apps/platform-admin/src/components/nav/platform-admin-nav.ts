import {
  LayoutDashboard, Building2, GraduationCap, UserCog, CreditCard, Flag, ShieldAlert,
  ScrollText, BrainCircuit, Activity, ListChecks, ClipboardCheck, LifeBuoy, BookOpen,
  SlidersHorizontal, KeyRound, Settings2, Mail, Rocket, ReceiptText, MapPinned, Armchair, Wand2,
  TicketPercent, Tablet, FileDown, BookOpenCheck, Gauge, LockKeyhole, Cable, Layers,
  Radar, Library, RefreshCcw, GitCompare, Globe2, Scale, Database, FlaskConical,
  ShieldCheck, Ship, Route, BellRing, Bot, Boxes, PackageSearch, Trophy, Package,
  UsersRound, Waypoints, Cpu, Siren, Fingerprint, type LucideIcon,
} from "lucide-react";

/**
 * Platform Admin navigation registry — six WORKFLOW groups (command-center
 * spec §3). Route URLs are unchanged; only grouping moved. Items are filtered
 * by the operator's role server-side (see navForRole) BEFORE render — a
 * Finance operator never receives the markup/hrefs for tenant suspension.
 * `navKey` is the RBAC key used by lib/rbac/roles.ts; every key is UNIQUE
 * (the old two-groups-share-`settings` React-key/NAV_ICONS collision is gone:
 * Integrations health now carries its own `integrations` navKey, and account
 * Settings moved out of the sidebar into the topbar operator menu).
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
    label: "Command Center",
    items: [
      { navKey: "overview", label: "Overview", href: "/platform", icon: LayoutDashboard },
      { navKey: "system-health", label: "System health", href: "/platform/system-health", icon: Activity },
      { navKey: "jobs", label: "Background jobs", href: "/platform/jobs", icon: ListChecks },
    ],
  },
  {
    // Model Operations (EduCore Production design handoff, spec 01): the full
    // AIVO EduCore lifecycle — foundation-candidate governance → bake-off →
    // training data → campaigns → evaluation → artifacts → deployment ladder
    // → tutor readiness → routing → capacity/cost → incidents → audit. It
    // ABSORBS the four model-plane intel consoles (Training Data, Training
    // Campaigns, Evaluations, Deployments); their old /platform/intel/*
    // routes redirect here.
    label: "Model Operations",
    items: [
      { navKey: "model-ops-overview", label: "Overview", href: "/platform/model-ops", icon: Boxes },
      { navKey: "model-ops-candidates", label: "Foundation Candidates", href: "/platform/model-ops/candidates", icon: PackageSearch },
      { navKey: "model-ops-bakeoffs", label: "Candidate Bake-Offs", href: "/platform/model-ops/bake-offs", icon: Trophy },
      { navKey: "model-ops-datasets", label: "Training Data", href: "/platform/model-ops/datasets", icon: Database },
      { navKey: "model-ops-campaigns", label: "Training Campaigns", href: "/platform/model-ops/campaigns", icon: FlaskConical },
      { navKey: "model-ops-evals", label: "Evaluations", href: "/platform/model-ops/evaluations", icon: ShieldCheck },
      { navKey: "model-ops-artifacts", label: "Model Artifacts", href: "/platform/model-ops/artifacts", icon: Package },
      { navKey: "model-ops-deployments", label: "Deployments", href: "/platform/model-ops/deployments", icon: Ship },
      { navKey: "model-ops-tutors", label: "Tutor Readiness", href: "/platform/model-ops/tutors", icon: UsersRound },
      { navKey: "model-ops-routing", label: "Routing", href: "/platform/model-ops/routing", icon: Waypoints },
      { navKey: "model-ops-capacity", label: "Capacity & Cost", href: "/platform/model-ops/capacity", icon: Cpu },
      { navKey: "model-ops-incidents", label: "Incidents", href: "/platform/model-ops/incidents", icon: Siren },
      { navKey: "model-ops-audit", label: "Audit & Governance", href: "/platform/model-ops/audit", icon: Fingerprint },
    ],
  },
  {
    // Intelligence Operations (design handoff): the CURRICULUM side of the
    // pipeline — source sync → review → coverage → rights → policy → alerts.
    // The model-plane consoles (datasets/campaigns/evals/deployments) moved
    // to Model Operations above.
    label: "Intelligence Operations",
    items: [
      { navKey: "intel-overview", label: "Overview", href: "/platform/intel", icon: Radar },
      { navKey: "intel-sources", label: "Curriculum Sources", href: "/platform/intel/sources", icon: Library },
      { navKey: "intel-sync", label: "Sync Runs", href: "/platform/intel/sync", icon: RefreshCcw },
      { navKey: "intel-review", label: "Curriculum Review", href: "/platform/intel/review", icon: GitCompare },
      { navKey: "intel-coverage", label: "Coverage", href: "/platform/intel/coverage", icon: Globe2 },
      { navKey: "intel-licenses", label: "Licenses", href: "/platform/intel/licenses", icon: Scale },
      { navKey: "intel-policy", label: "Adaptive Policy", href: "/platform/intel/policy", icon: Route },
      { navKey: "intel-alerts", label: "Alerts & Audit", href: "/platform/intel/alerts", icon: BellRing },
    ],
  },
  {
    label: "Customers & Revenue",
    items: [
      { navKey: "tenants", label: "Tenants & districts", href: "/platform/tenants", icon: Building2 },
      { navKey: "provision", label: "Provision", href: "/platform/provision", icon: Wand2 },
      { navKey: "pilots", label: "Pilots", href: "/platform/pilots", icon: Rocket },
      { navKey: "seats", label: "Seat enforcement", href: "/platform/seats", icon: Armchair },
      { navKey: "billing", label: "Global billing", href: "/platform/billing", icon: CreditCard },
      { navKey: "subscriptions", label: "Subscriptions", href: "/platform/subscriptions", icon: ReceiptText },
      { navKey: "coupons", label: "Coupons & promotions", href: "/platform/coupons", icon: TicketPercent },
      { navKey: "padwaitlist", label: "AIVO Pad waitlist", href: "/platform/pad-waitlist", icon: Tablet },
      { navKey: "collaboration-limits", label: "Collaboration limits", href: "/platform/collaboration-limits", icon: SlidersHorizontal },
    ],
  },
  {
    label: "Learning & Content",
    items: [
      { navKey: "learners", label: "Learners", href: "/platform/learners", icon: GraduationCap },
      { navKey: "content", label: "Global content", href: "/platform/content", icon: BookOpen },
      { navKey: "curriculum-mappings", label: "Curriculum mappings", href: "/platform/curriculum-mappings", icon: MapPinned },
      // Curriculum alignment ops: ingestion parse queues, cross-tenant
      // coverage/fallback aggregates, stale sources, low-confidence drafts.
      { navKey: "curriculum-ops", label: "Curriculum ops", href: "/platform/curriculum-ops", icon: BookOpenCheck },
      // ADR 0014 (board 1i): readiness/sync/generation operational health —
      // source-mode counters, outbox backlog, certification scorecards.
      { navKey: "generation-health", label: "Baseline & Generation health", href: "/platform/generation-health", icon: Gauge },
    ],
  },
  {
    label: "Platform Operations",
    items: [
      // Full notification feed (D-04): every operator's own read/dismiss state
      // over the platform signal feed; the topbar bell's "View all" target.
      { navKey: "notifications", label: "Notifications", href: "/platform/notifications", icon: BellRing },
      { navKey: "feature-flags", label: "Feature flags", href: "/platform/feature-flags", icon: Flag },
      // Versioned configuration changes (draft → validate → diff → justify →
      // step-up → apply/schedule → receipt), split out of Settings so that
      // changing how the platform behaves is never a plain form save.
      { navKey: "platform-config", label: "Platform configuration", href: "/platform/config", icon: SlidersHorizontal },
      { navKey: "emails", label: "Email delivery", href: "/platform/emails", icon: Mail },
      // AIVO Focus operational health (Phase 19): sessions/failure queues,
      // entitlement + store-reconciliation visibility, step-up-gated
      // cross-tenant release. PII-safe: opaque ids only at platform scope.
      { navKey: "focus-ops", label: "Focus Ops", href: "/platform/focus-ops", icon: LockKeyhole },
      // Classroom Sync fleet health (design A1, ADR 0044) — its own navKey
      // (command-center spec §3): unique React keys, its own icon, and a
      // doc-03 matrix row (read for every family, matching the de-facto
      // behavior it had while riding the `settings` key).
      { navKey: "integrations", label: "Integrations health", href: "/platform/integrations", icon: Cable },
    ],
  },
  {
    label: "Trust & Governance",
    items: [
      { navKey: "security", label: "Security ops", href: "/platform/security", icon: ShieldAlert },
      { navKey: "ai-governance", label: "AI governance", href: "/platform/ai-governance", icon: BrainCircuit },
      // Tutor Agent Operations (design program Phase 5): the 14-tutor
      // readiness matrix over tutor-svc's REAL agent-ops API — per-tutor
      // pause/resume/kill/restore, sanitised decision traces. Renders only
      // instrumented signals; missing ones say "not yet instrumented".
      { navKey: "tutor-ops", label: "Tutor operations", href: "/platform/tutor-ops", icon: Bot },
      { navKey: "model-readiness", label: "Model readiness", href: "/platform/model-readiness", icon: Layers },
      { navKey: "compliance", label: "Compliance", href: "/platform/compliance", icon: ClipboardCheck },
      { navKey: "audit", label: "Global audit", href: "/platform/audit", icon: ScrollText },
      { navKey: "impersonation", label: "Impersonation", href: "/platform/impersonation", icon: UserCog },
      // The export job queue. Every sensitive extract in the control plane is
      // an asynchronous, policy-checked, audited job that lands here — there is
      // no synchronous "download everything" button anywhere.
      { navKey: "exports", label: "Exports", href: "/platform/exports", icon: FileDown },
    ],
  },
  {
    label: "Administration",
    items: [
      { navKey: "access", label: "Access & roles", href: "/platform/access", icon: KeyRound },
      { navKey: "support", label: "Support", href: "/platform/support", icon: LifeBuoy },
    ],
  },
];

/**
 * Account-scoped Settings (profile, sessions, API keys, webhooks, notification
 * prefs) is NOT an operational console — it lives in the topbar operator menu,
 * not the sidebar. The route and its `settings` navKey/permission gate are
 * unchanged.
 */
export const OPERATOR_MENU_ITEM = {
  navKey: "settings",
  label: "Settings & integrations",
  href: "/platform/settings",
  icon: Settings2,
} as const;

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
 * Every navKey is unique, so this map is collision-free by construction (the
 * nav-registry test pins that).
 */
export const NAV_ICONS: Record<string, LucideIcon> = Object.fromEntries(
  PLATFORM_NAV.flatMap((g) => g.items.map((it) => [it.navKey, it.icon] as const)).concat([
    [OPERATOR_MENU_ITEM.navKey, OPERATOR_MENU_ITEM.icon] as const,
  ]),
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
