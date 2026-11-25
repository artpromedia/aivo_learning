export type ProvisioningScreen = "DA4" | "DA5" | "SA2" | "SA3";
export type DirectoryScope = { screen: ProvisioningScreen; scopeId: string };
export type School = { id: string; name: string; code?: string };
export type StaffRow = {
  id: string;
  name: string;
  email: string;
  role: string;
  campuses: string[];
};
export type Invitation = {
  id: string;
  email: string;
  role: string;
  school: string;
  status: string;
  expiresAt: string | null;
};
export type Classroom = {
  id: string;
  name: string;
  grade: string | null;
  learners: number;
  instructors: number;
};
export type License = {
  used: number | null;
  total: number | null;
  source: string;
  status: string;
  ends: string | null;
};
export type Discrepancy = {
  id: string;
  classId: string;
  category: string;
  status: string;
  revision: string;
  readbackRef?: string;
};
export type CsvRow = {
  line: number;
  name: string;
  email: string;
  school_code: string;
};
export type Person = { name: string; email: string; schoolId: string };
export type BatchPreview = {
  id: string;
  hash: string;
  revision: string;
  expiresAt: string;
  included: number[];
  issues: string[];
};
export type Receipt = { id: string; description: string };
export type SyncResult = {
  id: string;
  status:
    | "queued"
    | "running"
    | "partial"
    | "reviewed"
    | "published"
    | "failed";
  detail: string;
};
export type CheckedRoster = {
  classId: string;
  revision: string;
  token: string;
  detail: string;
};

export interface ProvisioningGateway {
  exampleCsv?: string;
  schools(): Promise<School[]>;
  schoolSetup(scope: string): Promise<{ confirmed: boolean }>;
  schoolStaff(
    scope: string,
  ): Promise<{ school: School; invites: Invitation[] }>;
  invitations(
    scope: DirectoryScope,
    page: number,
  ): Promise<{ rows: Invitation[]; total: number; pageSize: number }>;
  districtStaff(
    page: number,
  ): Promise<{ rows: StaffRow[]; total: number; pageSize: number }>;
  license(): Promise<License>;
  classes(scope: string): Promise<Classroom[]>;
  createSchool(name: string): Promise<School>;
  invite(scope: DirectoryScope, person: Person, key: string): Promise<Receipt>;
  invitationAction(
    scope: DirectoryScope,
    invite: Invitation,
    action: "resend" | "revoke",
    key: string,
  ): Promise<Receipt>;
  previewBatch(
    scope: DirectoryScope,
    rows: CsvRow[],
    schools: School[],
  ): Promise<BatchPreview>;
  commitBatch(
    scope: DirectoryScope,
    preview: BatchPreview,
    key: string,
  ): Promise<Receipt>;
  // B09 and B10 need a reviewed campus mapping and teacher readback before publication.
  sync?: {
    start(scope: DirectoryScope, key: string): Promise<SyncResult>;
    status(scope: DirectoryScope, id: string): Promise<SyncResult>;
    publish(
      scope: DirectoryScope,
      id: string,
      key: string,
    ): Promise<SyncResult>;
  };
  roster?: {
    validate(scope: string, classId: string): Promise<CheckedRoster>;
    publish(
      scope: string,
      checked: CheckedRoster,
      key: string,
    ): Promise<Receipt>;
  };
  discrepancies(scope: string): Promise<Discrepancy[]>;
  resolve(scope: string, issue: Discrepancy, key: string): Promise<Receipt>;
}

export const schoolRole = (screen: ProvisioningScreen) =>
  screen === "SA2" || screen === "SA3";
export const schoolKey = (school: School) => school.code || school.id;
const fields = ["name", "email", "school_code"] as const;
export function parseStaffCsv(text: string): CsvRow[] {
  if (text.length > 1_000_000)
    throw new Error(
      "The CSV exceeds the 1 MB preview limit. Split it into smaller files.",
    );
  const source = text.replace(/^\uFEFF/, "");
  const records: { line: number; cells: string[] }[] = [];
  let cells: string[] = [],
    field = "",
    quoted = false,
    closed = false,
    line = 1,
    start = 1;
  const finish = () => {
    cells.push(field.trim());
    if (cells.some(Boolean)) records.push({ line: start, cells });
    cells = [];
    field = "";
    closed = false;
  };
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
        closed = true;
      } else {
        field += ch;
        if (ch === "\n" || (ch === "\r" && source[i + 1] !== "\n")) line++;
      }
    } else if (ch === ",") {
      cells.push(field.trim());
      field = "";
      closed = false;
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && source[i + 1] === "\n") i++;
      finish();
      line++;
      start = line;
    } else if (ch === '"' && field === "" && !closed) quoted = true;
    else if (ch === '"' || (closed && ch.trim()))
      throw new Error(`Check the CSV quoting at line ${line}.`);
    else field += ch;
  }
  if (quoted)
    throw new Error(`Close the quoted field starting on line ${start}.`);
  finish();
  if (records[0]?.cells.join(",") !== fields.join(","))
    throw new Error("Use the columns name,email,school_code in that order.");
  if (records.length < 2)
    throw new Error("Add at least one person after the header.");
  return records.slice(1).map(({ line, cells }) => {
    if (cells.length !== 3)
      throw new Error(`Line ${line} needs exactly three columns.`);
    return { line, name: cells[0], email: cells[1], school_code: cells[2] };
  });
}

export function validateStaffRows(
  rows: CsvRow[],
  schools: School[],
): string[][] {
  const occurrences = new Map<string, number>();
  const key = (row: CsvRow) =>
    JSON.stringify([row.email.trim().toLowerCase(), row.school_code.trim()]);
  for (const row of rows)
    occurrences.set(key(row), (occurrences.get(key(row)) || 0) + 1);
  const permitted = new Set(schools.map(schoolKey));
  return rows.map((row) => [
    ...(!row.name.trim() ? ["Enter a name."] : []),
    ...(!/^\S+@[^\s@]+\.[^\s@]+$/.test(row.email.trim()) ||
    row.email.trim().split("@").length !== 2
      ? ["Correct the email address."]
      : []),
    ...(!permitted.has(row.school_code.trim())
      ? ["Choose a school in your authorized scope."]
      : []),
    ...((occurrences.get(key(row)) || 0) > 1
      ? ["Repeated email and school in this file."]
      : []),
  ]);
}

export function usablePreview(
  preview: BatchPreview,
  lines: number[],
  now = Date.now(),
): boolean {
  const accepted = new Set(preview.included);
  return Boolean(
    preview.id &&
      preview.hash &&
      preview.revision &&
      Date.parse(preview.expiresAt) > now &&
      !preview.issues.length &&
      lines.length &&
      accepted.size === lines.length &&
      preview.included.length === lines.length &&
      lines.every((n) => accepted.has(n)),
  );
}
