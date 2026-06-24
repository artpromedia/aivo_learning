import type { Role, User } from "@/lib/contracts/types";

/**
 * Mock identity directory for Phase 1. In Phase 3 these come from the real
 * auth provider; the `User` shape is the contract. The parent id "sarah"
 * matches the learners' `guardianIds` in fixtures so parent-scoping works.
 */
export const MOCK_USERS: Record<string, User> = {
  sarah: { id: "sarah", name: "Sarah Hill", email: "sarah.hill@example.com", role: "parent", initials: "SH", tenantId: "family", locale: "en" },
  "ms-johnson": { id: "ms-johnson", name: "Ms. Johnson", email: "a.johnson@school.edu", role: "teacher", initials: "MJ", tenantId: "lincoln", locale: "en" },
  "david-reyes": { id: "david-reyes", name: "David Reyes, SLP", email: "d.reyes@therapy.co", role: "therapist", initials: "DR", tenantId: "northside", locale: "en" },
  "grandma-lee": { id: "grandma-lee", name: "Grandma Lee", email: "lee.family@email.com", role: "caregiver", initials: "GL", tenantId: "family", locale: "en" },
  "admin-root": { id: "admin-root", name: "Alex Rivera", email: "alex@aivolearning.com", role: "platform_admin", initials: "AR", tenantId: "aivo", locale: "en" },
  "dist-okafor": { id: "dist-okafor", name: "Dr. Okafor", email: "okafor@oakland.k12", role: "district_admin", initials: "DO", tenantId: "oakland", locale: "en" },
  "school-lee": { id: "school-lee", name: "James Lee", email: "j.lee@lincoln.edu", role: "school_admin", initials: "JL", tenantId: "lincoln", locale: "en" },
  "sped-park": { id: "sped-park", name: "Dr. Park", email: "park@lincoln.edu", role: "sped_lead", initials: "DP", tenantId: "lincoln", locale: "en" },
  // learner profiles (PIN sign-in)
  ava: { id: "ava", name: "Ava", email: "", role: "learner", initials: "A", avatarUrl: "/assets/avatar-ava.png", tenantId: "family", locale: "en" },
  jay: { id: "jay", name: "Jay", email: "", role: "learner", initials: "J", avatarUrl: "/assets/avatar-jay.png", tenantId: "family", locale: "en" },
  noah: { id: "noah", name: "Noah", email: "", role: "learner", initials: "N", avatarUrl: "/assets/avatar-noah.png", tenantId: "family", locale: "en" },
  maya: { id: "maya", name: "Maya", email: "", role: "learner", initials: "M", avatarUrl: "/assets/avatar-maya.png", tenantId: "family", locale: "en" },
};

/** Which mock user is signed in when picking a role on the sign-in screen. */
export const ROLE_DEFAULT_USER: Record<Role, string> = {
  parent: "sarah",
  caregiver: "grandma-lee",
  teacher: "ms-johnson",
  therapist: "david-reyes",
  learner: "noah",
  platform_admin: "admin-root",
  district_admin: "dist-okafor",
  school_admin: "school-lee",
  sped_lead: "sped-park",
};

// Demo learner profiles for the PIN sign-in chooser. These are MOCKS and must NOT ship to
// production, where the chooser should list only real profiles registered on the device. Gated to
// development so a production build renders an empty chooser (just "Add profile") until the real
// device-account source is wired (Phase 3).
export const LEARNER_PROFILES: readonly string[] =
  process.env.NODE_ENV === "production" ? [] : ["ava", "jay", "noah", "maya"];
