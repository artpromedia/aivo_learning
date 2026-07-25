/** The five product roles that have a navigable app shell. */
export type NavRole = "learner" | "parent" | "teacher" | "therapist" | "caregiver";

/** Where a destination sits in the priority order the shells collapse against. */
export type NavPriority = 0 | 1 | 2;

/** Which of the four phone tabs a destination owns, or null for the More menu. */
export type PhoneTab = 1 | 2 | 3 | 4 | null;

/** Real, server-backed counters. A badge never renders from a guess. */
export type BadgeSource =
  | "messages.unread"
  | "notifications.unread"
  | "iep.tasks"
  | "attention.count"
  | "notes.due";

export interface NavDestination {
  role: NavRole;
  /** Stable destination id — the analytics name and the mobile screen key. */
  id: string;
  /** Web route. "" means "the role root" (e.g. /teacher). */
  route: string;
  /** The routeParity mobileScreen this destination resolves to. */
  mobileScreen: string;
  /** i18n key for the web shells, under {role}.nav.*. */
  labelKey: string;
  /** i18n key for the native shells, under mobile.nav.* — the phone copy is
   *  deliberately shorter in places ("My class" vs "Students"). */
  nativeLabelKey: string;
  /** lucide-react icon name (web). */
  icon: string;
  /** ICON_PATHS key in apps/mobile/src/icons.tsx (native). */
  nativeIcon: string;
  /** Capability the server enforces. The UI mirrors it; it never grants. */
  capability?: string;
  /** Reads on this destination follow the active learner. */
  learnerScoped: boolean;
  /** 0 = phone tab, 1 = More top group, 2 = More utility group. */
  priority: NavPriority;
  /** Sidebar group heading key, under nav.section.*. */
  desktopSection: string;
  /** Tablet rail placement: always-visible rail item, or behind the drawer. */
  tablet: "rail" | "drawer";
  phoneTab: PhoneTab;
  /** Reached from a parent surface rather than primary nav (still deep-linkable). */
  contextualOnly?: boolean;
  /** Canonical deep-link pattern (web-shaped, [param] placeholders). */
  deepLink: string;
  badgeSource?: BadgeSource;
  /** Present on the listed platforms only. Every such row carries an `exception`. */
  platform?: "both" | "webOnly" | "mobileOnly";
  /** A documented, intentional platform difference. */
  exception?: string;
}

/** Sidebar group headings, in render order. */
export const NAV_SECTIONS = ["workspace", "family", "practice", "utility"] as const;
export type NavSection = (typeof NAV_SECTIONS)[number];
