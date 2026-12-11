import labels from "./sections.json";

export function sectionLabel(locale: string, key: string) {
  const code = locale.toLowerCase().split(/[-_]/)[0];
  const dictionary: Record<string, string> = Object.hasOwn(labels, code)
    ? labels[code as keyof typeof labels] : labels.en;
  return dictionary[key] ?? key;
}

const headings = {
  "home": "Home",
  "setup": "Set up",
  "people": "People",
  "learning": "Learning",
  "special-education": "Special education",
  "safety": "Safety and compliance"
} as const;

// Navigation is a discovery list only. Record-specific routes remain within
// the authorized record. Content controls retain the separate release hold.
// "both" denotes school_admin and sped_lead within the school console.
type Entry = readonly ["district" | "school" | "both", keyof typeof headings, string, string];
const destinations: readonly Entry[] = [
  ["district", "setup", "Guided launch", "/admin/district/launch/da2"],
  ["district", "setup", "Launch readiness", "/admin/district/readiness"],
  ["district", "setup", "Staff and student sign-in", "/admin/district/sso"],
  ["district", "setup", "Automatic account provisioning", "/admin/district/scim"],
  ["district", "setup", "School system integrations", "/admin/district/integrations"],
  ["district", "setup", "Provisioning", "/admin/district/provisioning"],
  ["district", "setup", "School deployment", "/admin/district/deployment"],
  ["district", "setup", "Devices", "/admin/district/devices"],
  ["district", "setup", "Migration", "/admin/district/migration"],
  ["district", "setup", "District settings", "/admin/district/settings"],
  ["district", "setup", "School administrators", "/admin/district/admins"],
  ["district", "people", "Schools", "/admin/district/schools"],
  ["district", "people", "Import schools", "/admin/district/schools/import"],
  ["district", "people", "Staff and teachers", "/admin/district/staff"],
  ["district", "people", "Import teachers", "/admin/district/teachers/import"],
  ["district", "people", "Learners", "/admin/district/learners"],
  ["district", "people", "Add a learner", "/admin/district/learners/provision"],
  ["district", "people", "Families", "/admin/district/families"],
  ["district", "people", "Classrooms", "/admin/district/classrooms"],
  ["district", "people", "Invitations", "/admin/district/invitations"],
  ["district", "learning", "Learning overview", "/admin/district/analytics"],
  ["district", "learning", "Usage and licences", "/admin/district/usage"],
  ["district", "learning", "Curriculum", "/admin/district/curriculum"],
  ["district", "learning", "First-assessment policies", "/admin/district/baseline-policies"],
  ["district", "learning", "Measurement protocols", "/admin/district/measurement"],
  ["district", "learning", "Adaptive learning", "/admin/district/adaptive"],
  ["district", "special-education", "District caseload", "/admin/district/sped"],
  ["district", "special-education", "Plans and deadlines", "/admin/district/iep"],
  ["district", "special-education", "Interventions and tiers", "/admin/district/interventions"],
  ["district", "special-education", "Compliance packs", "/admin/district/compliance-packs"],
  ["district", "safety", "Safety concerns", "/admin/safety"],
  ["district", "safety", "Lesson corrections", "/admin/district/corrections"],
  ["district", "safety", "Activity and audit", "/admin/district/activity"],
  ["district", "safety", "Data exports", "/admin/district/exports"],
  ["district", "safety", "Compliance overview", "/admin/compliance"],
  ["district", "safety", "Data residency", "/admin/compliance/residency"],
  ["district", "safety", "Transition compliance", "/admin/compliance/transition"],
  ["district", "safety", "Learner continuity", "/admin/continuity"],
  ["district", "safety", "Evidence", "/admin/evidence"],
  ["school", "setup", "Guided launch", "/admin/school/launch/sa1"],
  ["school", "setup", "School integrations", "/admin/school/integrations"],
  ["school", "setup", "School notifications", "/admin/school/notifications"],
  ["school", "people", "Classes", "/admin/school/classes"],
  ["school", "people", "School staff", "/admin/school/staff"],
  ["school", "people", "Learners", "/admin/school/learners"],
  ["school", "people", "Add a learner", "/admin/school/learners/provision"],
  ["school", "people", "Import learners", "/admin/school/import"],
  ["school", "learning", "School reports", "/admin/school/reports"],
  ["both", "special-education", "Special education overview", "/admin/school/sped"],
  ["both", "special-education", "School caseload", "/admin/school/sped/caseload"],
  ["both", "special-education", "Reviews due", "/admin/school/sped/reviews"],
  ["both", "special-education", "School interventions", "/admin/school/sped/interventions"],
  ["school", "safety", "Safeguarding access", "/admin/school/safeguarding-access"],
  ["school", "safety", "Support cases", "/admin/school/support-cases"],
];

export function orgSections(role: string, locale: string) {
  if (role !== "district_admin" && role !== "school_admin" && role !== "sped_lead") return [];
  return Object.entries(headings).map(([id, title]) => ({
    id,
    label: sectionLabel(locale, title),
    href: id === "home" ? "/admin" : `/admin/workspace/${id}`,
    items: destinations
      .filter(([audience, group]) => group === id && (
        role === "district_admin" ? audience === "district"
        : role === "school_admin" ? audience !== "district" : audience === "both"))
      .map(([, , key, href]) => ({ label: sectionLabel(locale, key), href })),
  })).filter(({ id, items }) => id === "home" || items.length > 0);
}

export function workspaceHref(path: string, school?: string) {
  if (!school || !(path === "/admin" || path.startsWith("/admin/school/") ||
    path.startsWith("/admin/workspace/"))) return path;
  return path + "?" + new URLSearchParams({school}).toString();
}
