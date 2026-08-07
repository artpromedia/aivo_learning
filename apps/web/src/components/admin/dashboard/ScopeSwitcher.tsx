/**
 * Scope switcher (SPEC §14) — renders ONLY when the caller has MULTIPLE
 * real assignments. Assignments must come from a verified source (the
 * session's durable school-assignment set); with zero or one assignment
 * this renders nothing at all — no fake dropdown, no single-item menu.
 *
 * Today the web session carries no multi-school assignment set, so the
 * dashboard passes an empty list and this stays absent by construction
 * (SPEC §18-5: the switcher ships the day the assignment model does).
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
