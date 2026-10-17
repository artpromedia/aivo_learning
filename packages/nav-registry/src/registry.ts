import type { NavDestination } from "./types";

/**
 * THE navigation registry.
 *
 * Before this file there were three hand-synced lists — the web sidebar config,
 * the native nav list, and the route-parity table — and they had drifted: the
 * parent's mobile nav was missing Notifications, Team and Privacy (all three
 * screens existed and were reachable only by deep link); the therapist's mobile
 * nav listed a Calendar item; therapist Reports was missing; the caregiver's
 * Notifications was missing; and the web had two live routes for the therapist
 * caseload. Every shell now renders from this one list.
 *
 * The rule the tests enforce: for each role, every non-contextual destination
 * appears in the desktop sidebar, on the tablet (rail or drawer) AND on the
 * phone (a tab or the More menu). Nothing authorized is deep-link-only.
 *
 * Phone layout is exactly four labeled tabs plus More. `priority` decides what
 * survives each collapse: 0 = tab, 1 = More top group, 2 = More utility group.
 */
export const NAV_REGISTRY: readonly NavDestination[] = [
  // ── Learner ──────────────────────────────────────────────────────────────
  // Tabs prioritize regulation: Calm is always one tap away.
  {
    role: "learner", id: "home", route: "/learner", mobileScreen: "home",
    labelKey: "learner.nav.home", nativeLabelKey: "mobile.nav.home",
    icon: "Home", nativeIcon: "home",
    learnerScoped: false, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: 1,
    deepLink: "/learner",
  },
  {
    role: "learner", id: "tutors", route: "/learner/stages", mobileScreen: "tutors",
    labelKey: "learner.nav.stages", nativeLabelKey: "mobile.nav.stages",
    icon: "Sparkles", nativeIcon: "stages",
    learnerScoped: false, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: 2,
    deepLink: "/learner/stages",
  },
  {
    // Design handoff D10: homework and classwork merged into ONE learner
    // destination, "My work" (/learner/work). The tab keeps slot 3 and the
    // notebook glyph; what changed is that it now answers "what do I have to
    // do?" for BOTH synced classwork and AIVO-native homework instead of one
    // of the two. /learner/homework stays live as the capture surface the
    // feed links to, and /learner/classwork redirects to this route.
    role: "learner", id: "work", route: "/learner/work", mobileScreen: "work",
    labelKey: "learner.nav.work", nativeLabelKey: "mobile.nav.work",
    icon: "NotebookPen", nativeIcon: "notes",
    learnerScoped: false, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: 3,
    deepLink: "/learner/work",
  },
  {
    // Aivo redesign W1: Calm is the PINNED regulation control in both shells
    // (side-nav bottom slot on web/tablet, trailing circle on the phone bar)
    // rather than a numbered tab — Rewards takes tab 4. Shells key the pinned
    // treatment off this id; the destination itself stays registry-owned.
    role: "learner", id: "calm", route: "/learner/calm", mobileScreen: "calm",
    labelKey: "learner.nav.calm", nativeLabelKey: "mobile.nav.calm",
    icon: "Leaf", nativeIcon: "calm",
    learnerScoped: false, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: null,
    deepLink: "/learner/calm",
  },
  // Classroom Sync (ADR 0044) no longer has a learner destination of its own:
  // design handoff D10 merged the external-classwork feed into "My work"
  // above. Two nav rows landing on the same list is exactly the "where do I
  // look?" load the merge exists to remove, so /learner/classwork is an alias
  // (see ROUTE_ALIASES) rather than a second entry. The item detail at
  // /learner/classwork/[itemId] is unchanged and reached from the feed.
  {
    role: "learner", id: "quizzes", route: "/learner/quizzes", mobileScreen: "quizzes",
    labelKey: "learner.nav.quizzes", nativeLabelKey: "mobile.nav.quizzes",
    icon: "ListChecks", nativeIcon: "notes",
    learnerScoped: false, priority: 1, desktopSection: "workspace", tablet: "rail", phoneTab: null,
    deepLink: "/learner/quizzes",
  },
  {
    role: "learner", id: "rewards", route: "/learner/rewards", mobileScreen: "rewards",
    labelKey: "learner.nav.rewards", nativeLabelKey: "mobile.nav.rewards",
    icon: "Star", nativeIcon: "rewards",
    learnerScoped: false, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: 4,
    deepLink: "/learner/rewards",
  },
  {
    role: "learner", id: "play", route: "", mobileScreen: "play",
    labelKey: "learner.nav.play", nativeLabelKey: "mobile.nav.play",
    icon: "Gamepad2", nativeIcon: "tutor",
    learnerScoped: false, priority: 2, desktopSection: "utility", tablet: "drawer", phoneTab: null,
    deepLink: "/learner/rewards",
    platform: "mobileOnly",
    exception: "Native-only reward sub-surface; the web reaches the same rewards from /learner/rewards.",
  },
  {
    role: "learner", id: "surfaces", route: "/learner/surfaces", mobileScreen: "surfaces",
    labelKey: "learner.nav.surfaces", nativeLabelKey: "mobile.nav.surfaces",
    icon: "LayoutGrid", nativeIcon: "resources",
    learnerScoped: false, priority: 2, desktopSection: "utility", tablet: "drawer", phoneTab: null,
    deepLink: "/learner/surfaces",
  },
  {
    role: "learner", id: "special-needs", route: "/learner/special-needs", mobileScreen: "special-needs",
    labelKey: "learner.nav.supports", nativeLabelKey: "mobile.nav.supports",
    icon: "HeartHandshake", nativeIcon: "calm",
    learnerScoped: false, priority: 1, desktopSection: "utility", tablet: "rail", phoneTab: null,
    deepLink: "/learner/special-needs",
  },
  {
    // Design handoff D4: the learner's settings destination is My Learning
    // Setup (/learner/setup). /learner/settings still resolves, as a redirect
    // to this route, so existing deep links keep working. The mobile screen is
    // the dedicated "setup" surface (screens/LearnerSetup.tsx): the adult
    // shaped Settings screen is retired from the learner shell, exactly as the
    // web page retired the adult profile form.
    // Both shells speak the learner.nav.setup key ("My setup"): it is already
    // translated in all ten catalogs, and a second mobile.nav twin would say
    // the same thing twice (cross-namespace nativeLabelKey precedent: the
    // staff rows).
    role: "learner", id: "settings", route: "/learner/setup", mobileScreen: "setup",
    labelKey: "learner.nav.setup", nativeLabelKey: "learner.nav.setup",
    icon: "Settings", nativeIcon: "settings",
    learnerScoped: false, priority: 2, desktopSection: "utility", tablet: "drawer", phoneTab: null,
    deepLink: "/learner/setup",
  },

  // ── Parent ───────────────────────────────────────────────────────────────
  {
    role: "parent", id: "home", route: "/parent/home", mobileScreen: "home",
    labelKey: "parent.nav.home", nativeLabelKey: "mobile.nav.home",
    icon: "Home", nativeIcon: "home",
    learnerScoped: false, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: 1,
    deepLink: "/parent/home",
  },
  {
    // New frontend route (W7). Web previously reached progress only through
    // /parent/learners/[id]/progress while mobile carried it as a top-level
    // destination — that asymmetry is what this row closes.
    role: "parent", id: "progress", route: "/parent/progress", mobileScreen: "progress",
    labelKey: "parent.nav.progress", nativeLabelKey: "mobile.nav.progress",
    icon: "TrendingUp", nativeIcon: "progress",
    learnerScoped: true, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: 2,
    deepLink: "/parent/progress",
  },
  {
    role: "parent", id: "iep", route: "/parent/learners/[learnerId]/iep", mobileScreen: "iep-review",
    labelKey: "parent.nav.iep", nativeLabelKey: "mobile.nav.iepReview",
    icon: "ClipboardList", nativeIcon: "iep",
    learnerScoped: true, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: 3,
    deepLink: "/parent/learners/[learnerId]/iep", badgeSource: "iep.tasks",
  },
  {
    role: "parent", id: "messages", route: "/parent/messages", mobileScreen: "messages",
    labelKey: "parent.nav.messages", nativeLabelKey: "mobile.nav.messages",
    icon: "MessageSquare", nativeIcon: "messages",
    learnerScoped: false, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: 4,
    deepLink: "/parent/messages", badgeSource: "messages.unread",
  },
  {
    role: "parent", id: "learners", route: "/parent/learners", mobileScreen: "learners",
    labelKey: "parent.nav.learners", nativeLabelKey: "mobile.nav.learners",
    icon: "Users", nativeIcon: "learners",
    learnerScoped: false, priority: 1, desktopSection: "workspace", tablet: "rail", phoneTab: null,
    deepLink: "/parent/learners",
  },
  {
    role: "parent", id: "sessions", route: "/parent/sessions", mobileScreen: "sessions",
    labelKey: "parent.nav.sessions", nativeLabelKey: "mobile.nav.sessions",
    icon: "CalendarClock", nativeIcon: "sessions",
    learnerScoped: true, priority: 1, desktopSection: "workspace", tablet: "rail", phoneTab: null,
    deepLink: "/parent/sessions",
  },
  {
    role: "parent", id: "calendar", route: "/parent/calendar", mobileScreen: "calendar",
    labelKey: "parent.nav.calendar", nativeLabelKey: "mobile.nav.calendar",
    icon: "CalendarDays", nativeIcon: "calendar",
    learnerScoped: true, priority: 1, desktopSection: "workspace", tablet: "rail", phoneTab: null,
    deepLink: "/parent/calendar",
  },
  {
    role: "parent", id: "reports", route: "/parent/reports", mobileScreen: "reports",
    labelKey: "parent.nav.reports", nativeLabelKey: "mobile.nav.reports",
    icon: "FileBarChart", nativeIcon: "reports",
    learnerScoped: true, priority: 1, desktopSection: "workspace", tablet: "rail", phoneTab: null,
    deepLink: "/parent/reports",
  },
  {
    // The screen shipped; the native nav never listed it (deep-link only).
    role: "parent", id: "notifications", route: "/parent/notifications", mobileScreen: "notifications",
    labelKey: "parent.nav.notifications", nativeLabelKey: "mobile.nav.notifications",
    icon: "Bell", nativeIcon: "bell",
    learnerScoped: false, priority: 1, desktopSection: "workspace", tablet: "rail", phoneTab: null,
    deepLink: "/parent/notifications", badgeSource: "notifications.unread",
  },
  {
    role: "parent", id: "team", route: "/parent/team", mobileScreen: "care-team",
    labelKey: "parent.nav.team", nativeLabelKey: "mobile.nav.team",
    icon: "ShieldCheck", nativeIcon: "shield",
    learnerScoped: true, priority: 1, desktopSection: "family", tablet: "drawer", phoneTab: null,
    deepLink: "/parent/team",
  },
  {
    // AIVO Focus Center — the parent's in-app device/focus controls (pairing
    // consent, remote session release, per-device capability). The screen and
    // its web route shipped, but no shell ever listed it, so the app's
    // parental controls were deep-link-only — a violation of this registry's
    // rule that App Review reproduced (Guideline 2.3.6: "unable to find
    // Parental Controls").
    role: "parent", id: "focus", route: "/parent/focus", mobileScreen: "parent-focus",
    labelKey: "parent.nav.focus", nativeLabelKey: "mobile.nav.focus",
    icon: "Target", nativeIcon: "shield",
    learnerScoped: true, priority: 1, desktopSection: "family", tablet: "drawer", phoneTab: null,
    deepLink: "/parent/focus",
  },
  {
    role: "parent", id: "privacy", route: "/parent/privacy", mobileScreen: "privacy",
    labelKey: "parent.nav.privacy", nativeLabelKey: "mobile.nav.privacy",
    icon: "Lock", nativeIcon: "lock",
    learnerScoped: false, priority: 1, desktopSection: "family", tablet: "drawer", phoneTab: null,
    deepLink: "/parent/privacy",
  },
  {
    role: "parent", id: "resources", route: "/parent/resources", mobileScreen: "resources",
    labelKey: "parent.nav.resources", nativeLabelKey: "mobile.nav.tips",
    icon: "BookOpen", nativeIcon: "resources",
    learnerScoped: false, priority: 2, desktopSection: "utility", tablet: "drawer", phoneTab: null,
    deepLink: "/parent/resources",
  },
  {
    role: "parent", id: "settings", route: "/parent/settings", mobileScreen: "settings",
    labelKey: "parent.nav.settings", nativeLabelKey: "mobile.nav.settings",
    icon: "Settings", nativeIcon: "settings",
    learnerScoped: false, priority: 2, desktopSection: "family", tablet: "drawer", phoneTab: null,
    deepLink: "/parent/settings",
    exception: "Billing lives inside web Settings; the native Billing screen is the same surface, split out for store-IAP rules.",
  },

  // ── Teacher ──────────────────────────────────────────────────────────────
  {
    role: "teacher", id: "home", route: "/teacher", mobileScreen: "home",
    labelKey: "teacher.nav.home", nativeLabelKey: "mobile.nav.home",
    icon: "Home", nativeIcon: "home",
    learnerScoped: false, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: 1,
    deepLink: "/teacher", badgeSource: "attention.count",
  },
  {
    role: "teacher", id: "students", route: "/teacher/students", mobileScreen: "students",
    labelKey: "teacher.nav.students", nativeLabelKey: "mobile.nav.myClass",
    icon: "Users", nativeIcon: "students",
    learnerScoped: false, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: 2,
    deepLink: "/teacher/students",
  },
  {
    role: "teacher", id: "iep", route: "/teacher/iep", mobileScreen: "iep",
    labelKey: "teacher.nav.iep", nativeLabelKey: "mobile.nav.ieps",
    icon: "ClipboardList", nativeIcon: "iep",
    learnerScoped: false, priority: 0, desktopSection: "practice", tablet: "rail", phoneTab: 3,
    deepLink: "/teacher/iep", badgeSource: "iep.tasks",
  },
  {
    role: "teacher", id: "messages", route: "/teacher/messages", mobileScreen: "messages",
    labelKey: "teacher.nav.messages", nativeLabelKey: "mobile.nav.messages",
    icon: "MessageSquare", nativeIcon: "messages",
    learnerScoped: false, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: 4,
    deepLink: "/teacher/messages", badgeSource: "messages.unread",
  },
  {
    // Classroom Sync (ADR 0044): imported provider classwork review — course
    // cards, alignment inbox, per-item learner visibility. More-menu item;
    // the four teacher phone tabs stay as designed.
    role: "teacher", id: "classroom-sync", route: "/teacher/classroom-sync", mobileScreen: "classroom-sync",
    labelKey: "teacher.nav.classroomSync", nativeLabelKey: "mobile.nav.classroomSync",
    icon: "RefreshCcw", nativeIcon: "refresh",
    learnerScoped: false, priority: 1, desktopSection: "practice", tablet: "drawer", phoneTab: null,
    deepLink: "/teacher/classroom-sync",
  },
  {
    role: "teacher", id: "assignments", route: "/teacher/assignments", mobileScreen: "assignments",
    labelKey: "teacher.nav.assignments", nativeLabelKey: "mobile.nav.assignments",
    icon: "NotebookPen", nativeIcon: "notes",
    learnerScoped: false, priority: 1, desktopSection: "practice", tablet: "rail", phoneTab: null,
    deepLink: "/teacher/assignments",
  },
  {
    role: "teacher", id: "gradebook", route: "/teacher/gradebook", mobileScreen: "gradebook",
    labelKey: "teacher.nav.gradebook", nativeLabelKey: "mobile.nav.gradebook",
    icon: "GraduationCap", nativeIcon: "progress",
    learnerScoped: false, priority: 1, desktopSection: "practice", tablet: "rail", phoneTab: null,
    deepLink: "/teacher/gradebook",
  },
  {
    role: "teacher", id: "quizzes", route: "/teacher/quizzes", mobileScreen: "quizzes",
    labelKey: "teacher.nav.quizzes", nativeLabelKey: "mobile.nav.quizzes",
    icon: "ListChecks", nativeIcon: "notes",
    learnerScoped: false, priority: 1, desktopSection: "practice", tablet: "rail", phoneTab: null,
    deepLink: "/teacher/quizzes",
  },
  {
    role: "teacher", id: "syllabus", route: "/teacher/syllabus", mobileScreen: "syllabus",
    labelKey: "teacher.nav.syllabus", nativeLabelKey: "mobile.nav.syllabus",
    icon: "BookOpen", nativeIcon: "syllabus",
    learnerScoped: false, priority: 1, desktopSection: "practice", tablet: "drawer", phoneTab: null,
    deepLink: "/teacher/syllabus",
  },
  {
    role: "teacher", id: "calendar", route: "/teacher/calendar", mobileScreen: "calendar",
    labelKey: "teacher.nav.calendar", nativeLabelKey: "mobile.nav.calendar",
    icon: "CalendarDays", nativeIcon: "calendar",
    learnerScoped: false, priority: 1, desktopSection: "workspace", tablet: "rail", phoneTab: null,
    deepLink: "/teacher/calendar",
  },
  {
    // abc-design §A: adult-review queue for open-ended scored work
    // (writing, retell, expressive responses). Web console only — the
    // reviewer surface lands on mobile when the bank ships there.
    role: "teacher", id: "review-queue", route: "/teacher/review-queue", mobileScreen: "implementation",
    labelKey: "teacher.nav.reviewQueue", nativeLabelKey: "mobile.nav.reviewQueue",
    icon: "ListChecks", nativeIcon: "notes",
    learnerScoped: false, priority: 1, desktopSection: "practice", tablet: "drawer", phoneTab: null,
    deepLink: "/teacher/review-queue",
  },
  {
    role: "teacher", id: "reports", route: "/teacher/reports", mobileScreen: "reports",
    labelKey: "teacher.nav.reports", nativeLabelKey: "mobile.nav.reports",
    icon: "FileBarChart", nativeIcon: "reports",
    learnerScoped: false, priority: 1, desktopSection: "practice", tablet: "drawer", phoneTab: null,
    deepLink: "/teacher/reports",
  },
  {
    role: "teacher", id: "settings", route: "/teacher/settings", mobileScreen: "settings",
    labelKey: "teacher.nav.settings", nativeLabelKey: "mobile.nav.settings",
    icon: "Settings", nativeIcon: "settings",
    learnerScoped: false, priority: 2, desktopSection: "utility", tablet: "drawer", phoneTab: null,
    deepLink: "/teacher/settings",
  },

  // ── Therapist ────────────────────────────────────────────────────────────
  {
    role: "therapist", id: "home", route: "/therapist", mobileScreen: "home",
    labelKey: "therapist.nav.home", nativeLabelKey: "mobile.nav.home",
    icon: "Home", nativeIcon: "home",
    learnerScoped: false, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: 1,
    deepLink: "/therapist",
  },
  {
    // Canonical id. /therapist/clients stays live as a redirect — the app had
    // two real routes for one job; no route is deleted, one is now the alias.
    role: "therapist", id: "caseload", route: "/therapist/caseload", mobileScreen: "clients",
    labelKey: "therapist.nav.caseload", nativeLabelKey: "mobile.nav.clients",
    icon: "Users", nativeIcon: "students",
    learnerScoped: false, priority: 0, desktopSection: "practice", tablet: "rail", phoneTab: 2,
    deepLink: "/therapist/caseload",
  },
  {
    role: "therapist", id: "sessions", route: "/therapist/sessions", mobileScreen: "sessions",
    labelKey: "therapist.nav.sessions", nativeLabelKey: "mobile.nav.sessions",
    icon: "CalendarClock", nativeIcon: "sessions",
    learnerScoped: false, priority: 0, desktopSection: "practice", tablet: "rail", phoneTab: 3,
    deepLink: "/therapist/sessions",
  },
  {
    role: "therapist", id: "messages", route: "/therapist/messages", mobileScreen: "messages",
    labelKey: "therapist.nav.messages", nativeLabelKey: "mobile.nav.messages",
    icon: "MessageSquare", nativeIcon: "messages",
    learnerScoped: false, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: 4,
    deepLink: "/therapist/messages", badgeSource: "messages.unread",
  },
  {
    role: "therapist", id: "goals", route: "/therapist/goals", mobileScreen: "goals",
    labelKey: "therapist.nav.goals", nativeLabelKey: "mobile.nav.goals",
    icon: "Target", nativeIcon: "iep",
    learnerScoped: false, priority: 1, desktopSection: "practice", tablet: "rail", phoneTab: null,
    deepLink: "/therapist/goals",
  },
  {
    role: "therapist", id: "notes", route: "/therapist/notes", mobileScreen: "notes",
    labelKey: "therapist.nav.notes", nativeLabelKey: "mobile.nav.notes",
    icon: "NotebookPen", nativeIcon: "notes",
    learnerScoped: false, priority: 1, desktopSection: "practice", tablet: "rail", phoneTab: null,
    deepLink: "/therapist/notes", badgeSource: "notes.due",
  },
  {
    // Web route + native RoleReports screen both shipped; the native nav
    // never listed it.
    role: "therapist", id: "reports", route: "/therapist/reports", mobileScreen: "reports",
    labelKey: "therapist.nav.reports", nativeLabelKey: "mobile.nav.reports",
    icon: "FileBarChart", nativeIcon: "reports",
    learnerScoped: false, priority: 1, desktopSection: "practice", tablet: "drawer", phoneTab: null,
    deepLink: "/therapist/reports",
  },
  {
    // The design set folds the therapist calendar into Sessions. The native
    // TherapistCalendar screen is real (an agenda over the same
    // listTherapySessions read) and there is no web route for it, so it stays
    // reachable as a native-only secondary destination rather than being
    // deleted — it is demoted out of the primary set, not removed.
    role: "therapist", id: "calendar", route: "", mobileScreen: "calendar",
    labelKey: "therapist.nav.calendar", nativeLabelKey: "mobile.nav.calendar",
    icon: "CalendarDays", nativeIcon: "calendar",
    learnerScoped: false, priority: 2, desktopSection: "utility", tablet: "drawer", phoneTab: null,
    deepLink: "/therapist/sessions",
    platform: "mobileOnly",
    exception: "No web /therapist/calendar route exists; on web the same schedule is the Sessions surface.",
  },
  {
    role: "therapist", id: "access", route: "/therapist/access", mobileScreen: "access",
    labelKey: "therapist.nav.access", nativeLabelKey: "mobile.nav.access",
    icon: "ShieldCheck", nativeIcon: "shield",
    learnerScoped: false, priority: 2, desktopSection: "utility", tablet: "drawer", phoneTab: null,
    deepLink: "/therapist/access",
  },
  {
    role: "therapist", id: "settings", route: "/therapist/settings", mobileScreen: "settings",
    labelKey: "therapist.nav.settings", nativeLabelKey: "mobile.nav.settings",
    icon: "Settings", nativeIcon: "settings",
    learnerScoped: false, priority: 2, desktopSection: "utility", tablet: "drawer", phoneTab: null,
    deepLink: "/therapist/settings",
  },

  // ── Caregiver ────────────────────────────────────────────────────────────
  // Low cognitive load: four tabs, everything else one tap away in More. No
  // billing and no privacy administration anywhere in caregiver navigation.
  {
    role: "caregiver", id: "home", route: "/caregiver", mobileScreen: "home",
    labelKey: "caregiver.nav.home", nativeLabelKey: "mobile.nav.home",
    icon: "Home", nativeIcon: "home",
    learnerScoped: true, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: 1,
    deepLink: "/caregiver",
  },
  {
    role: "caregiver", id: "progress", route: "/caregiver/progress", mobileScreen: "progress",
    labelKey: "caregiver.nav.progress", nativeLabelKey: "mobile.nav.progress",
    icon: "TrendingUp", nativeIcon: "progress",
    learnerScoped: true, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: 2,
    deepLink: "/caregiver/progress",
  },
  {
    role: "caregiver", id: "assignments", route: "/caregiver/assignments", mobileScreen: "assignments",
    labelKey: "caregiver.nav.assignments", nativeLabelKey: "mobile.nav.assignments",
    icon: "NotebookPen", nativeIcon: "notes",
    learnerScoped: true, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: 3,
    deepLink: "/caregiver/assignments",
  },
  {
    role: "caregiver", id: "messages", route: "/caregiver/messages", mobileScreen: "messages",
    labelKey: "caregiver.nav.messages", nativeLabelKey: "mobile.nav.messages",
    icon: "MessageSquare", nativeIcon: "messages",
    learnerScoped: false, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: 4,
    deepLink: "/caregiver/messages", badgeSource: "messages.unread",
  },
  {
    role: "caregiver", id: "learners", route: "/caregiver/learners", mobileScreen: "home",
    labelKey: "caregiver.nav.learners", nativeLabelKey: "mobile.nav.learners",
    icon: "Users", nativeIcon: "learners",
    learnerScoped: false, priority: 1, desktopSection: "workspace", tablet: "rail", phoneTab: null,
    deepLink: "/caregiver/learners",
    platform: "webOnly",
    exception: "On phone the granted-learner switch lives in the header chip rather than a roster page.",
  },
  {
    role: "caregiver", id: "goals", route: "/caregiver/goals", mobileScreen: "goals",
    labelKey: "caregiver.nav.goals", nativeLabelKey: "mobile.nav.goals",
    icon: "Target", nativeIcon: "iep",
    learnerScoped: true, priority: 1, desktopSection: "workspace", tablet: "rail", phoneTab: null,
    deepLink: "/caregiver/goals",
  },
  {
    // Main Brain caregiver view (design handoff MB-05/MB-11): assigned tasks +
    // caregiver-projected findings. Parent-approved scope only — the server
    // strips professional detail by relationship.
    role: "caregiver", id: "brain", route: "/caregiver/brain", mobileScreen: "brain",
    labelKey: "caregiver.nav.brain", nativeLabelKey: "mobile.nav.brain",
    icon: "Brain", nativeIcon: "brain",
    learnerScoped: true, priority: 1, desktopSection: "workspace", tablet: "rail", phoneTab: null,
    deepLink: "/caregiver/brain",
  },
  {
    role: "caregiver", id: "sessions", route: "/caregiver/sessions", mobileScreen: "sessions",
    labelKey: "caregiver.nav.sessions", nativeLabelKey: "mobile.nav.sessions",
    icon: "CalendarClock", nativeIcon: "sessions",
    learnerScoped: true, priority: 1, desktopSection: "workspace", tablet: "rail", phoneTab: null,
    deepLink: "/caregiver/sessions",
  },
  {
    role: "caregiver", id: "calendar", route: "/caregiver/calendar", mobileScreen: "calendar",
    labelKey: "caregiver.nav.calendar", nativeLabelKey: "mobile.nav.calendar",
    icon: "CalendarDays", nativeIcon: "calendar",
    learnerScoped: true, priority: 1, desktopSection: "workspace", tablet: "rail", phoneTab: null,
    deepLink: "/caregiver/calendar",
  },
  {
    role: "caregiver", id: "reports", route: "/caregiver/reports", mobileScreen: "reports",
    labelKey: "caregiver.nav.reports", nativeLabelKey: "mobile.nav.reports",
    icon: "FileBarChart", nativeIcon: "reports",
    learnerScoped: true, priority: 1, desktopSection: "workspace", tablet: "drawer", phoneTab: null,
    deepLink: "/caregiver/reports",
  },
  {
    // Screen shipped; the native nav never listed it.
    role: "caregiver", id: "notifications", route: "/caregiver/notifications", mobileScreen: "notifications",
    labelKey: "caregiver.nav.notifications", nativeLabelKey: "mobile.nav.notifications",
    icon: "Bell", nativeIcon: "bell",
    learnerScoped: false, priority: 1, desktopSection: "workspace", tablet: "drawer", phoneTab: null,
    deepLink: "/caregiver/notifications", badgeSource: "notifications.unread",
  },
  {
    role: "caregiver", id: "access", route: "/caregiver/access", mobileScreen: "access",
    labelKey: "caregiver.nav.access", nativeLabelKey: "mobile.nav.access",
    icon: "ShieldCheck", nativeIcon: "shield",
    learnerScoped: false, priority: 1, desktopSection: "family", tablet: "drawer", phoneTab: null,
    deepLink: "/caregiver/access",
  },
  {
    role: "caregiver", id: "resources", route: "/caregiver/resources", mobileScreen: "resources",
    labelKey: "caregiver.nav.resources", nativeLabelKey: "mobile.nav.tips",
    icon: "Lightbulb", nativeIcon: "resources",
    learnerScoped: false, priority: 2, desktopSection: "utility", tablet: "drawer", phoneTab: null,
    deepLink: "/caregiver/resources",
  },
  {
    role: "caregiver", id: "settings", route: "/caregiver/settings", mobileScreen: "settings",
    labelKey: "caregiver.nav.settings", nativeLabelKey: "mobile.nav.settings",
    icon: "Settings", nativeIcon: "settings",
    learnerScoped: false, priority: 2, desktopSection: "utility", tablet: "drawer", phoneTab: null,
    deepLink: "/caregiver/settings",
  },

  // ── Staff (W4 IEP platform role homes — aivo redesign Phase 7) ───────────
  // Web-only by construction: the staff IEP plane has no native shell and no
  // routeParity block, so every row is `platform: "webOnly"` with the same
  // documented exception. `mobileScreen` is empty — there is no native screen
  // to name, and inventing one would register a phantom destination. The
  // role-keyed web shells (NavGroup) do not render this group yet; these rows
  // exist so the W4 staff IA has exactly ONE navigation source of truth (the
  // route audit treats each `deepLink` as a real entry point), per the "all
  // navigation changes go through @aivo/nav-registry" rule in
  // docs/design-implementation/route-migration-map.md.
  //
  // /staff/school and /staff/district are tested redirect aliases onto the
  // canonical admin console routes (see their route.ts files); they are
  // listed with their REDIRECT TARGETS as deepLink so the registry never
  // documents a link that dead-ends for its audience.
  {
    role: "staff", id: "caseload", route: "/staff/caseload", mobileScreen: "",
    labelKey: "staffIep.homes.nav.caseload", nativeLabelKey: "staffIep.homes.nav.caseload",
    icon: "ClipboardList", nativeIcon: "iep",
    learnerScoped: false, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: null,
    deepLink: "/staff/caseload",
    platform: "webOnly",
    exception: "W4 staff role home — web-only staff surface with no native shell or parity row.",
  },
  {
    role: "staff", id: "teacher", route: "/staff/teacher", mobileScreen: "",
    labelKey: "staffIep.homes.nav.teacher", nativeLabelKey: "staffIep.homes.nav.teacher",
    icon: "GraduationCap", nativeIcon: "iep",
    learnerScoped: false, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: null,
    deepLink: "/staff/teacher",
    platform: "webOnly",
    exception: "W4 staff role home — web-only staff surface with no native shell or parity row.",
  },
  // Day-One Adaptive Intelligence teacher surfaces
  // (design_handoff_aivo_day_one_intelligence TEACHER-01/02/07).
  {
    role: "staff", id: "teacher-adaptive", route: "/staff/teacher/adaptive", mobileScreen: "",
    labelKey: "teacherAdaptive.overview.title", nativeLabelKey: "teacherAdaptive.overview.title",
    icon: "ListChecks", nativeIcon: "iep",
    learnerScoped: false, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: null,
    deepLink: "/staff/teacher/adaptive",
    platform: "webOnly",
    exception: "Day-One teacher surface — web-only staff console with no native shell or parity row.",
  },
  {
    role: "staff", id: "teacher-adaptive-reports", route: "/staff/teacher/adaptive/reports", mobileScreen: "",
    labelKey: "teacherAdaptive.report.title", nativeLabelKey: "teacherAdaptive.report.title",
    icon: "FileBarChart", nativeIcon: "iep",
    learnerScoped: false, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: null,
    deepLink: "/staff/teacher/adaptive/reports",
    platform: "webOnly",
    exception: "Day-One teacher surface — web-only staff console with no native shell or parity row.",
  },
  {
    role: "staff", id: "provider", route: "/staff/provider", mobileScreen: "",
    labelKey: "staffIep.homes.nav.provider", nativeLabelKey: "staffIep.homes.nav.provider",
    icon: "CalendarClock", nativeIcon: "iep",
    learnerScoped: false, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: null,
    deepLink: "/staff/provider",
    platform: "webOnly",
    exception: "W4 staff role home — web-only staff surface with no native shell or parity row.",
  },
  {
    role: "staff", id: "school", route: "/staff/school", mobileScreen: "",
    labelKey: "staffIep.homes.nav.school", nativeLabelKey: "staffIep.homes.nav.school",
    icon: "Building2", nativeIcon: "iep",
    learnerScoped: false, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: null,
    deepLink: "/admin/school/[schoolId]/sped",
    platform: "webOnly",
    exception: "W4 target route; tested redirect to the canonical /admin/school/[schoolId]/sped workspace.",
  },
  {
    role: "staff", id: "district", route: "/staff/district", mobileScreen: "",
    labelKey: "staffIep.homes.nav.district", nativeLabelKey: "staffIep.homes.nav.district",
    icon: "LayoutDashboard", nativeIcon: "iep",
    learnerScoped: false, priority: 0, desktopSection: "workspace", tablet: "rail", phoneTab: null,
    deepLink: "/admin/district/sped",
    platform: "webOnly",
    exception: "W4 target route; tested redirect to the canonical /admin/district/sped command center.",
  },
];

/**
 * Web routes kept alive purely as aliases. Deleting a route breaks links people
 * have already sent each other, so duplicates redirect instead.
 */
export const ROUTE_ALIASES: Readonly<Record<string, string>> = {
  "/therapist/clients": "/therapist/caseload",
  // Design handoff D10: classwork merged into "My work". Teacher messages,
  // notification deep links and bookmarks still point at the old list.
  "/learner/classwork": "/learner/work",
};
