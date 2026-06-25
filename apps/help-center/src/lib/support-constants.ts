/** Client-safe constants shared by the Contact form (client) and the support
 *  service (server). Kept separate so the client bundle never imports fs/zod. */

export const SUPPORT_TOPICS = [
  { id: "getting-started", label: "Getting started" },
  { id: "account-billing", label: "Account & billing" },
  { id: "tutors-lessons", label: "Tutors & lessons" },
  { id: "families-care-team", label: "Families & care team" },
  { id: "schools-districts", label: "Schools & districts" },
  { id: "privacy-data", label: "Privacy & data" },
  { id: "accessibility", label: "Accessibility" },
  { id: "technical", label: "Technical problem" },
  { id: "security", label: "Security / Privacy concern" },
  { id: "sales-enterprise", label: "Sales / Enterprise" },
  { id: "other", label: "Something else" },
] as const;

export const SUPPORT_ROLES = [
  { id: "parent", label: "Parent / Guardian" },
  { id: "learner", label: "Learner" },
  { id: "caregiver", label: "Caregiver" },
  { id: "teacher", label: "Teacher" },
  { id: "therapist", label: "Therapist" },
  { id: "school_admin", label: "School admin / SPED lead" },
  { id: "district_admin", label: "District admin" },
  { id: "other", label: "Other" },
] as const;

export const SUPPORT_TOPIC_IDS = SUPPORT_TOPICS.map((t) => t.id) as readonly string[];
export const SUPPORT_ROLE_IDS = SUPPORT_ROLES.map((r) => r.id) as readonly string[];
