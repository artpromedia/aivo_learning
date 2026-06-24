/**
 * Google Classroom roster connector mapping (web integrations domain). Mirrors the canonical
 * connector in integration-svc: normalize a Classroom teacher/student record (from
 * courses.teachers / courses.students) into the shared RosterRecord. Pure + unit-tested.
 */
import type { RosterRecord } from "./oneroster";

/** Map a Google Classroom member (`{ userId, profile: { name, emailAddress } }`) → RosterRecord. */
export function mapGoogleClassroomMember(m: Record<string, unknown>, role: "student" | "teacher"): RosterRecord {
  const profile = (m.profile ?? {}) as { name?: { givenName?: string; familyName?: string; fullName?: string }; emailAddress?: string };
  const name = profile.name ?? {};
  const full = String(name.fullName ?? "").trim();
  const parts = full.split(/\s+/).filter(Boolean);
  return {
    externalId: String(m.userId ?? ""),
    firstName: String(name.givenName ?? parts[0] ?? ""),
    lastName: String(name.familyName ?? (parts.length > 1 ? parts.slice(1).join(" ") : "")),
    role,
    grade: "",
    email: String(profile.emailAddress ?? ""),
    orgIds: [],
    status: "active",
  };
}
