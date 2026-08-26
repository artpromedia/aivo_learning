"use client";

/**
 * Persistent campus scope bar — shell furniture for /admin/school/*.
 *
 * The problem this replaces: SchoolCampusScope was mounted by each console
 * individually, so campus context was rebuilt per page and reset whenever an
 * administrator moved between learners, staff and SPED. Mounted once by the
 * layout, campus becomes shell state and `?school=` survives navigation.
 *
 * Two rules from the design principles are load-bearing here:
 *  · The organization and the campus are always both visible, and they never
 *    look like each other — the org is a name, the campus is a name, and
 *    neither is ever rendered as a UUID.
 *  · A single-campus administrator sees the same bar with the switcher absent
 *    rather than a different screen. Scope is still stated; it just cannot be
 *    changed.
 *
 * Selection stays link-based: the href carries `?school=`, the page validates
 * it against the session's assignment set, and identity-svc re-verifies the
 * override server-side. The URL is a preference, never an authority.
 */
import * as React from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Building2, ChevronDown, School } from "lucide-react";
import { cn } from "@/lib/cn";

export interface CampusOption {
  id: string;
  name: string;
}

export function SchoolScopeBar({
  orgName,
  campuses,
  current,
  roleLabel,
}: {
  /** The tenant's display name, or null when it cannot be read. The session
   *  carries tenantId but no display name (contract C-7), and an internal id
   *  is not an acceptable substitute in a scope control. */
  orgName: string | null;
  /** The caller's VERIFIED assignments, resolved server-side. */
  campuses: CampusOption[];
  current: string | null;
  roleLabel: string;
}) {
  const t = useTranslations("admin.scope");
  const pathname = usePathname();
  const params = useSearchParams();
  const [open, setOpen] = React.useState(false);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);

  // Layouts cannot read searchParams, so `current` is the session's
  // primary campus; the URL's ?school= (already validated server-side by
  // the page before any data was fetched) refines which campus this VIEW
  // is scoped to. Display only — never an authority.
  const urlSchool = params.get("school");
  const effective = urlSchool && campuses.some((c) => c.id === urlSchool) ? urlSchool : current;
  const active = campuses.find((c) => c.id === effective) ?? null;
  const switchable = campuses.length >= 2;

  // Preserve every other query parameter when switching campus: a saved view's
  // filters must survive a scope change, or the switch silently discards work.
  const hrefFor = (id: string) => {
    const next = new URLSearchParams(params.toString());
    next.set("school", id);
    return `${pathname}?${next.toString()}`;
  };

  React.useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (menuRef.current?.contains(event.target as Node)) return;
      if (buttonRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div
      aria-label={t("barLabel")}
      role="region"
      className="mb-4 flex flex-col gap-2 rounded-card border border-default bg-card px-3 py-2.5 sm:min-h-[56px] sm:flex-row sm:items-center sm:gap-4 sm:py-0"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <Building2 className="size-4 shrink-0 text-muted" aria-hidden />
        <span className="min-w-0">
          <span className="block text-[9.5px] font-extrabold uppercase tracking-[0.1em] leading-none text-muted-faint">
            {t("organization")}
          </span>
          {orgName ? (
            <span className="mt-0.5 block truncate text-[13px] font-extrabold text-ink">{orgName}</span>
          ) : (
            // Never the tenant id as a stand-in: an operator reading a UUID
            // here cannot tell which customer they are acting on.
            <span
              data-state-id="data.unavailable"
              className="mt-0.5 block truncate text-[12.5px] font-bold text-muted"
              title={t("organizationUnavailableHint")}
            >
              {t("organizationUnavailable")}
            </span>
          )}
        </span>
      </div>

      <span className="hidden h-6 shrink-0 border-l border-default sm:block" aria-hidden />

      {switchable ? (
        <div className="relative min-w-0 sm:min-w-[200px]">
          <button
            ref={buttonRef}
            type="button"
            aria-haspopup="listbox"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
            className="flex min-h-[44px] w-full items-center gap-2.5 rounded-input border border-primary/25 bg-primary/[0.06] px-3 text-start hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <School className="size-4 shrink-0 text-primary" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-[9.5px] font-extrabold uppercase tracking-[0.1em] leading-none text-primary">
                {t("campus")}
              </span>
              <span className="mt-0.5 block truncate text-[13px] font-extrabold text-ink">
                {active ? active.name : t("selectCampus")}
              </span>
            </span>
            <ChevronDown className="size-3.5 shrink-0 text-primary" aria-hidden />
          </button>
          {open ? (
            <div
              ref={menuRef}
              role="listbox"
              aria-label={t("campus")}
              className="absolute left-0 z-30 mt-1 w-full min-w-[240px] rounded-card border border-default bg-card p-1.5 shadow-modal"
            >
              {campuses.map((campus) => {
                const on = campus.id === effective;
                return (
                  <a
                    key={campus.id}
                    href={hrefFor(campus.id)}
                    role="option"
                    aria-selected={on}
                    className={cn(
                      "flex min-h-[44px] items-center rounded-xl px-3 text-[13px]",
                      on ? "bg-primary/10 font-extrabold text-primary" : "font-bold text-ink hover:bg-surface",
                    )}
                  >
                    {campus.name}
                  </a>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="flex min-w-0 items-center gap-2.5">
          <School className="size-4 shrink-0 text-muted" aria-hidden />
          <span className="min-w-0">
            <span className="block text-[9.5px] font-extrabold uppercase tracking-[0.1em] leading-none text-muted-faint">
              {t("campus")}
            </span>
            <span className="mt-0.5 block truncate text-[13px] font-extrabold text-ink">
              {active ? active.name : t("singleCampus")}
            </span>
          </span>
        </div>
      )}

      <span className="inline-flex shrink-0 items-center rounded-pill border border-default bg-surface px-2.5 py-1 text-[11.5px] font-extrabold text-muted-strong sm:ml-auto">
        {roleLabel}
      </span>
    </div>
  );
}
