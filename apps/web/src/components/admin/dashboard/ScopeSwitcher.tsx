/**
 * IN-TENANT scope switcher (SPEC §14) — renders ONLY when the caller has
 * MULTIPLE real school assignments inside ONE tenant. With zero or one
 * assignment this renders nothing at all — no fake dropdown, no
 * single-item menu.
 *
 * LIVE as of Round 3: the web session now carries the identity token's
 * `schoolId` + `availableSchoolIds` claims (minted from the durable
 * school_admin_assignments table), and SchoolCampusScope feeds this
 * component real assignments-with-names from identity-svc
 * `GET /api/school/assignments` on the campus-scoped school surfaces.
 * The cross-workspace axis is covered separately by AdminScopeSwitcher
 * in the topbar (tenant memberships + server-side session re-mint).
 */
import { getTranslations } from "next-intl/server";

export interface RealScopeAssignment {
  id: string;
  name: string;
  href: string;
  active: boolean;
}

export async function ScopeSwitcher({ assignments }: { assignments: RealScopeAssignment[] }) {
  if (assignments.length < 2) return null;
  const t = await getTranslations();
  return (
    <details className="relative">
      <summary className="cursor-pointer list-none rounded-input border border-default bg-card px-3 py-2 text-sm font-semibold text-ink">
        {assignments.find((a) => a.active)?.name} <span aria-hidden="true">▾</span>
      </summary>
      <nav
        aria-label={t("admin.dashboard.scopeSwitcher.label")}
        className="absolute start-0 top-full z-20 mt-1 min-w-56 rounded-card border border-default bg-card p-1 shadow-card"
      >
        {assignments.map((a) => (
          <a
            key={a.id}
            href={a.href}
            aria-current={a.active ? "true" : undefined}
            className={`block rounded-input px-3 py-2 text-sm ${a.active ? "bg-surface font-semibold text-ink" : "text-muted hover:bg-surface-hover"}`}
          >
            {a.name}
          </a>
        ))}
      </nav>
    </details>
  );
}
