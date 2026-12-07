import { getTranslations } from "next-intl/server";
import { requireRole } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { RoleDenied } from "@/components/shell/RoleDenied";
import { StaffProctorBaselineClient } from "./StaffProctorBaselineClient";

const ALLOWED_RETURN_PREFIXES = ["/teacher", "/admin/school"] as const;

function sanitizeStaffReturnHref(raw: string | undefined, fallback: string): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return fallback;
  const ok = ALLOWED_RETURN_PREFIXES.some(
    (prefix) => raw === prefix || raw.startsWith(`${prefix}/`) || raw.startsWith(`${prefix}?`),
  );
  return ok ? raw : fallback;
}

/**
 * `/discovery/[learnerId]` — school-proctored Discovery runner entry.
 *
 * Role-gated strictly to school staff (`teacher`, `school_admin`, `sped_lead`):
 *   • District admins set policy and never run Discovery.
 *   • Parents use `/onboarding/baseline-adaptive`; learners use `/learner/baseline`.
 *   • Per-learner authorization (`hasLiveTeacherLink` / campus scope +
 *     `schoolProctoring === "permitted"`) is enforced on every write by
 *     `assessment-svc` (`resolveBaselineRunAuthority`).
 */
export default async function StaffProctorDiscoveryPage({
  params,
  searchParams,
}: {
  params: Promise<{ learnerId: string }>;
  searchParams: Promise<{ name?: string; returnTo?: string; resume?: string }>;
}) {
  const { user, allowed } = await requireRole(["teacher", "school_admin", "sped_lead"]);
  if (!allowed) return <RoleDenied user={user} />;

  const [{ learnerId }, sp, tc] = await Promise.all([
    params,
    searchParams,
    getTranslations("common"),
  ]);

  const defaultHome =
    user.role === "teacher"
      ? `/teacher/students/${encodeURIComponent(learnerId)}/adaptive`
      : `/admin/school/learners/${encodeURIComponent(learnerId)}`;
  const returnHref = sanitizeStaffReturnHref(sp.returnTo, defaultHome || roleHome(user.role));
  const learnerName = sp.name?.trim() || tc("aLearner");

  const discoveryPlayerEnabled = process.env.NEXT_PUBLIC_AIVO_DISCOVERY_PLAYER_ENABLED === "true";

  return (
    <StaffProctorBaselineClient
      learnerId={learnerId}
      learnerName={learnerName}
      canOpenTeamPreparation={user.role === "teacher"}
      staffName={user.name}
      returnHref={returnHref}
      resume={sp.resume === "1"}
      discoveryPlayerEnabled={discoveryPlayerEnabled}
    />
  );
}
