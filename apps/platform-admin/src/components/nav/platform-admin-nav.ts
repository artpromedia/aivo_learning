import {
  LayoutDashboard, Building2, GraduationCap, UserCog, CreditCard, Flag, ShieldAlert,
  ScrollText, BrainCircuit, Activity, ListChecks, ClipboardCheck, LifeBuoy, BookOpen,
  SlidersHorizontal, KeyRound, Settings2, Mail, Rocket, ReceiptText, MapPinned, Armchair, Wand2,
  TicketPercent, Tablet, FileDown, BookOpenCheck, Gauge, LockKeyhole, Cable, Layers,
  Radar, Library, RefreshCcw, GitCompare, Scale, Database, FlaskConical,
  ShieldCheck, Ship, Route, BellRing, Bot, Megaphone, Inbox, type LucideIcon,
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
 *
 * i18n (unified language system, wave 6): the registry holds IDENTIFIERS only.
 * Display labels live in the message catalogs — `shell.nav.groups.<groupKey>`
 * and `shell.nav.items.<navKey>` — and are resolved at the server boundary
 * (PlatformShell) via {@link localizeNavGroups}, so ids are what code compares
 * and translated labels are what operators read. Never translate a value that
 * is compared.
 */
export interface PlatformNavItem {
  navKey: string;
  href: string;
  icon: LucideIcon;
}
export interface PlatformNavGroup {
  /** Stable id → catalog key `shell.nav.groups.<groupKey>`. Never displayed raw. */
  groupKey: string;
  items: PlatformNavItem[];
}

export const PLATFORM_NAV: PlatformNavGroup[] = [
  {
    groupKey: "commandCenter",
    items: [
      { navKey: "overview", href: "/platform", icon: LayoutDashboard },
      { navKey: "system-health", href: "/platform/system-health", icon: Activity },
      // Public status page operations (WS5): status-page-svc's component /
      // incident / maintenance store — what families see on the status page.
      { navKey: "status-page", href: "/platform/status", icon: Megaphone },
      { navKey: "jobs", href: "/platform/jobs", icon: ListChecks },
    ],
  },
  {
    // Intelligence Operations (design handoff): operational control over the
    // content-and-model pipeline — source sync → review → publication →
    // rights → datasets → campaigns → evals → deployments → policy → alerts.
    groupKey: "intelligence",
    items: [
      { navKey: "intel-overview", href: "/platform/intel", icon: Radar },
      { navKey: "intel-sources", href: "/platform/intel/sources", icon: Library },
      { navKey: "intel-sync", href: "/platform/intel/sync", icon: RefreshCcw },
      { navKey: "intel-review", href: "/platform/intel/review", icon: GitCompare },
      // "Coverage" was a permanent 404 in the sidebar of all seven platform
      // roles — /platform/intel/coverage has no route file. Either the
      // console exists or the item does not (admin-estate finding 12); the
      // destination-parity suite now enforces the choice. Jurisdiction
      // coverage is read on the intel overview and drills into Sources.
      { navKey: "intel-licenses", href: "/platform/intel/licenses", icon: Scale },
      { navKey: "intel-datasets", href: "/platform/intel/datasets", icon: Database },
      { navKey: "intel-campaigns", href: "/platform/intel/campaigns", icon: FlaskConical },
      { navKey: "intel-evals", href: "/platform/intel/evals", icon: ShieldCheck },
      { navKey: "intel-deployments", href: "/platform/intel/deployments", icon: Ship },
      { navKey: "intel-policy", href: "/platform/intel/policy", icon: Route },
      { navKey: "intel-alerts", href: "/platform/intel/alerts", icon: BellRing },
    ],
  },
  {
    groupKey: "customers",
    items: [
      { navKey: "tenants", href: "/platform/tenants", icon: Building2 },
      { navKey: "provision", href: "/platform/provision", icon: Wand2 },
      { navKey: "pilots", href: "/platform/pilots", icon: Rocket },
      // Sales inbox (D01 §5 / C12): the public discovery + partner enquiry
      // queue — reference, owner, lifecycle, CRM handoff state.
      { navKey: "leads", href: "/platform/leads", icon: Inbox },
      { navKey: "seats", href: "/platform/seats", icon: Armchair },
      { navKey: "billing", href: "/platform/billing", icon: CreditCard },
      { navKey: "subscriptions", href: "/platform/subscriptions", icon: ReceiptText },
      { navKey: "coupons", href: "/platform/coupons", icon: TicketPercent },
      { navKey: "campaigns", href: "/platform/coupons/campaigns", icon: Megaphone },
      { navKey: "padwaitlist", href: "/platform/pad-waitlist", icon: Tablet },
      { navKey: "collaboration-limits", href: "/platform/collaboration-limits", icon: SlidersHorizontal },
    ],
  },
  {
    groupKey: "learning",
    items: [
      { navKey: "learners", href: "/platform/learners", icon: GraduationCap },
      { navKey: "learning-evidence", href: "/platform/learning/evidence", icon: BookOpenCheck },
      { navKey: "content", href: "/platform/content", icon: BookOpen },
      { navKey: "item-bank", href: "/platform/item-bank", icon: Database },
      { navKey: "corrections", href: "/platform/corrections", icon: ShieldAlert },
      { navKey: "content-sufficiency", href: "/platform/content/sufficiency", icon: BookOpenCheck },
      { navKey: "curriculum-mappings", href: "/platform/curriculum-mappings", icon: MapPinned },
      // Curriculum alignment ops: ingestion parse queues, cross-tenant
      // coverage/fallback aggregates, stale sources, low-confidence drafts.
      { navKey: "curriculum-ops", href: "/platform/curriculum-ops", icon: BookOpenCheck },
      // ADR 0014 (board 1i): readiness/sync/generation operational health —
      // source-mode counters, outbox backlog, certification scorecards.
      { navKey: "generation-health", href: "/platform/generation-health", icon: Gauge },
      { navKey: "continuity", href: "/platform/continuity", icon: GitCompare },
    ],
  },
  {
    groupKey: "operations",
    items: [
      // Full notification feed (D-04): every operator's own read/dismiss state
      // over the platform signal feed; the topbar bell's "View all" target.
      { navKey: "notifications", href: "/platform/notifications", icon: BellRing },
      { navKey: "feature-flags", href: "/platform/feature-flags", icon: Flag },
      // Versioned configuration changes (draft → validate → diff → justify →
      // step-up → apply/schedule → receipt), split out of Settings so that
      // changing how the platform behaves is never a plain form save.
      { navKey: "platform-config", href: "/platform/config", icon: SlidersHorizontal },
      { navKey: "emails", href: "/platform/emails", icon: Mail },
      // AIVO Focus operational health (Phase 19): sessions/failure queues,
      // entitlement + store-reconciliation visibility, step-up-gated
      // cross-tenant release. PII-safe: opaque ids only at platform scope.
      { navKey: "focus-ops", href: "/platform/focus-ops", icon: LockKeyhole },
      // Classroom Sync fleet health (design A1, ADR 0044) — its own navKey
      // (command-center spec §3): unique React keys, its own icon, and a
      // doc-03 matrix row (read for every family, matching the de-facto
      // behavior it had while riding the `settings` key).
      { navKey: "integrations", href: "/platform/integrations", icon: Cable },
    ],
  },
  {
    groupKey: "trust",
    items: [
      { navKey: "security", href: "/platform/security", icon: ShieldAlert },
      { navKey: "ai-governance", href: "/platform/ai-governance", icon: BrainCircuit },
      // Tutor Agent Operations (design program Phase 5): the 14-tutor
      // readiness matrix over tutor-svc's REAL agent-ops API — per-tutor
      // pause/resume/kill/restore, sanitised decision traces. Renders only
      // instrumented signals; missing ones say "not yet instrumented".
      { navKey: "tutor-ops", href: "/platform/tutor-ops", icon: Bot },
      { navKey: "model-readiness", href: "/platform/model-readiness", icon: Layers },
      { navKey: "compliance", href: "/platform/compliance", icon: ClipboardCheck },
      { navKey: "audit", href: "/platform/audit", icon: ScrollText },
      { navKey: "impersonation", href: "/platform/impersonation", icon: UserCog },
      // The export job queue. Every sensitive extract in the control plane is
      // an asynchronous, policy-checked, audited job that lands here — there is
      // no synchronous "download everything" button anywhere.
      { navKey: "exports", href: "/platform/exports", icon: FileDown },
    ],
  },
  {
    groupKey: "administration",
    items: [
      { navKey: "access", href: "/platform/access", icon: KeyRound },
      { navKey: "support", href: "/platform/support", icon: LifeBuoy },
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
  href: "/platform/settings",
  icon: Settings2,
} as const;

/** A serialisable nav item (no icon; label already TRANSLATED at the server
 *  boundary) for crossing the server→client boundary. */
export interface SerializableNavItem {
  navKey: string;
  label: string;
  href: string;
}
export interface SerializableNavGroup {
  /** Stable id (compared, e.g. collapse persistence) — never displayed. */
  groupKey: string;
  /** Translated display label. */
  label: string;
  /** Translated short label for the top-level workflow pill. */
  pillLabel: string;
  items: SerializableNavItem[];
}

/** Minimal translate signature — next-intl's `t` (server or client) satisfies it. */
export type NavTranslator = (key: string) => string;

/**
 * Resolve display labels for role-filtered nav groups from the `shell` catalog
 * namespace. Ids stay ids (`groupKey`/`navKey` are compared downstream); the
 * translated label is attached as data, so client chrome renders it without
 * ever re-deriving copy from an identifier.
 */
export function localizeNavGroups(groups: PlatformNavGroup[], t: NavTranslator): SerializableNavGroup[] {
  return groups.map((g) => ({
    groupKey: g.groupKey,
    label: t(`nav.groups.${g.groupKey}`),
    pillLabel: t(`nav.pills.${g.groupKey}`),
    items: g.items.map((it) => ({ navKey: it.navKey, label: t(`nav.items.${it.navKey}`), href: it.href })),
  }));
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
  /** Stable id → catalog key `shell.palette.actions.<actionKey>`. */
  actionKey: string;
  navKey: string;
  href: string;
  /** Requires manage access on the console to appear. */
  manage?: boolean;
}
export const PALETTE_ACTIONS: PaletteAction[] = [
  // Org provisioning is the guided wizard (atomic tenant + seats + first-admin
  // invite).
  { actionKey: "provision", navKey: "provision", href: "/platform/provision", manage: true },
  { actionKey: "inviteOperator", navKey: "access", href: "/platform/access?new=operator", manage: true },
  { actionKey: "openIncident", navKey: "security", href: "/platform/security?new=incident", manage: true },
  { actionKey: "generateKey", navKey: "settings", href: "/platform/settings?new=key" },
  { actionKey: "reviewPadDeposits", navKey: "padwaitlist", href: "/platform/pad-waitlist?tab=Deposits" },
];
