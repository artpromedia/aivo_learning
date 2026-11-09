/**
 * Google Classroom CLIENT-PAYLOAD validator (web integrations domain).
 *
 * NOT a provider connector. This never calls the Classroom API — it only
 * normalizes a client-supplied roster payload (the CSV/manual roster-import
 * path) into the shared RosterRecord before handing it to the canonical
 * importer via remoteSisImport. ALL real provider behaviour — OAuth,
 * extraction, capability discovery, instructional sync — is owned by
 * services/integration-svc (roster: connectors/google_classroom;
 * instructional: instructional/google-classroom, ADR 0016). Do not grow
 * provider logic here; extend the canonical service instead.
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
