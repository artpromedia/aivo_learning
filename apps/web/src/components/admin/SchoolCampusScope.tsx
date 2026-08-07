import "server-only";

/**
 * In-tenant campus scope bar (Round 3) — the second axis of scope switching
 * (the topbar's AdminScopeSwitcher covers cross-workspace tenants).
 *
 * Renders ONLY when the VERIFIED session carries ≥2 durable school
 * assignments (`availableSchoolIds`, minted from school_admin_assignments)
 * AND the assignment names can actually be read from identity-svc
 * (`GET /api/school/assignments` — the same resolver `hasSchoolAssignment`
 * authorizes against). Zero/one assignment or an unreadable read renders
 * nothing: no fake dropdown, no single-item menu, no name-less guesses.
 *
 * Selection is link-based (`?school=<id>`): the page validates the param
 * against the session's assignment set before using it, and identity-svc
 * re-verifies the override server-side on every request — the URL is a
 * preference, never an authority.
 */
import { getSession } from "@/lib/auth/session";
import { readService } from "@/lib/admin-dashboard/sources/server";
import { ScopeSwitcher } from "@/components/admin/dashboard/ScopeSwitcher";

interface AssignmentsPayload {
  assignments?: Array<{ schoolId: string; schoolName: string | null; role: string }>;
  primarySchoolId?: string | null;
}

export async function SchoolCampusScope({
  basePath,
  current,
}: {
  basePath: string;
  /** The campus the page ACTUALLY scoped to (already session-validated). */
  current: string | null;
}) {
  const session = await getSession();
  if (!session) return null;
  const available = session.availableSchoolIds ?? [];
  if (available.length < 2) return null;

  const read = await readService<AssignmentsPayload>("identity", "/api/school/assignments", session);
  if (read.kind === "failed") return null;
  const rows = (read.body.assignments ?? []).filter((a) => available.includes(a.schoolId));
  if (rows.length < 2) return null;

  return (
    <div className="mb-4">
      <ScopeSwitcher
        assignments={rows.map((a) => ({
          id: a.schoolId,
          name: a.schoolName ?? a.schoolId,
          href: `${basePath}?school=${encodeURIComponent(a.schoolId)}`,
          active: a.schoolId === current,
        }))}
      />
    </div>
  );
}
