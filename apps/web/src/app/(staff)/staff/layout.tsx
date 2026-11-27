import * as React from "react";
import { requireRole } from "@/lib/auth/session";
import { RoleDenied } from "@/components/shell/RoleDenied";

/**
 * `/staff/*` — case-manager-oriented canonical oversight surfaces (today:
 * the case-manager command center at `/staff/me/caseload`).
 *
 * Narrower than the shared `(staff)` group gate one level up
 * (teacher/therapist/parent): a caseload lists MANY OTHER learners' ids,
 * deadlines, and evidence gaps in one screen — exactly the cross-learner
 * aggregate a parent must never see (a parent's own scope is one child,
 * read-only, at `/family/:learnerId`). Case Manager maps to
 * TEACHER + `caseManager` relationship (design_handoff_iep_agent
 * `02-roles-and-permissions.md`); THERAPIST is admitted too since school
 * psychologists / related-service providers can also hold a `case_manager`
 * team membership server-side (`services/iep-svc/src/routes/team.ts`).
 */
export default async function StaffCaseManagerLayout({ children }: { children: React.ReactNode }) {
  const { user, allowed } = await requireRole(["teacher", "therapist", "case_manager", "counselor"]);
  if (!allowed) return <RoleDenied user={user} />;
  return <>{children}</>;
}
