/**
 * OneRoster 1.2 connector mapping (PROMPT 3). Ports the legacy integration-svc
 * connectors/oneroster/{rest,csv} mapping logic: normalize OneRoster `users`/`enrollments`
 * (REST JSON or CSV per the IMS spec) into AIVO roster records. Pure + spec-shaped + unit-tested.
 */
export interface RosterRecord {
  externalId: string;
  firstName: string;
  lastName: string;
  role: "student" | "teacher" | "aide" | "guardian" | "administrator";
  grade: string;
  email: string;
  orgIds: string[];
  status: "active" | "tobedeleted";
}

/** OneRoster `role` token → normalized role. */
function normalizeRole(role: string): RosterRecord["role"] {
  const r = role.toLowerCase();
  if (r === "student") return "student";
  if (r === "teacher" || r === "proctor") return "teacher";
  if (r === "aide" || r === "teachingassistant") return "aide";
  if (r === "guardian" || r === "parent" || r === "relative") return "guardian";
  return "administrator";
}

/** Map a OneRoster 1.2 REST `user` resource to a RosterRecord. */
export function mapOneRosterUser(u: Record<string, unknown>): RosterRecord {
  const roleObj = (Array.isArray(u.roles) && u.roles.length ? (u.roles[0] as Record<string, unknown>).role : u.role) as string | undefined;
  return {
    externalId: String(u.sourcedId ?? u.userId ?? ""),
    firstName: String(u.givenName ?? ""),
    lastName: String(u.familyName ?? ""),
    role: normalizeRole(String(roleObj ?? "student")),
    grade: Array.isArray(u.grades) ? String(u.grades[0] ?? "") : String(u.grade ?? ""),
    email: String(u.email ?? ""),
    orgIds: Array.isArray(u.orgs) ? u.orgs.map((o) => String((o as Record<string, unknown>).sourcedId ?? o)) : [],
    status: String(u.status ?? "active") === "tobedeleted" ? "tobedeleted" : "active",
  };
}

/** Minimal RFC-4180 line splitter (handles quoted fields + embedded commas/quotes). */
export function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "", inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') inQ = false;
      else cur += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ",") { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

/** Map a OneRoster CSV `users.csv` row (with its header) to a RosterRecord. */
export function mapOneRosterCsvRow(headers: string[], row: string[]): RosterRecord {
  const get = (k: string) => { const i = headers.indexOf(k); return i >= 0 ? row[i] ?? "" : ""; };
  return {
    externalId: get("sourcedId"),
    firstName: get("givenName"),
    lastName: get("familyName"),
    role: normalizeRole(get("role") || "student"),
    grade: (get("grades") || "").split(",")[0] ?? "",
    email: get("email"),
    orgIds: (get("orgSourcedIds") || "").split(",").filter(Boolean),
    status: get("status") === "tobedeleted" ? "tobedeleted" : "active",
  };
}

/** Parse a whole OneRoster users.csv document. */
export function parseOneRosterCsv(csv: string): RosterRecord[] {
  const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0]);
  return lines.slice(1).map((l) => mapOneRosterCsvRow(headers, parseCsvLine(l)));
}
