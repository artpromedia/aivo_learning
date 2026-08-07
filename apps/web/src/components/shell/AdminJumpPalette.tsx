"use client";

/**
 * "Jump to…" command palette (SPEC §14, Round 2). Two result kinds, both
 * real:
 *  - navigation from the role-filtered registry (as before), and
 *  - role-scoped LEARNER / STAFF search over the real directory endpoints:
 *    district admins hit the paginated `/api/district/learners|staff`
 *    server search; school admins search the school directory reads
 *    (`/api/school/learners`, `/api/school/teachers`) client-side; SPED
 *    leads search learners only (LearnerRead is the only directory
 *    permission their role holds — StaffRead is deliberately absent).
 *  An unreadable directory renders an explicit "search unavailable" line
 *  in that section — never an empty pretend-result.
 * Keyboard: Ctrl/⌘+K opens, arrows move, Enter goes, Escape closes.
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Search, GraduationCap, UserRound } from "lucide-react";
import * as api from "@/lib/api";
import type { Role } from "@/lib/contracts/types";
import { navItemsForRole, type NavItem } from "./nav-config";

const SEARCH_MIN_CHARS = 2;
const SEARCH_LIMIT = 5;
const SEARCH_DEBOUNCE_MS = 250;

interface EntityHit {
  id: string;
  name: string;
  caption: string | null;
  href: string;
}
type SectionState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "ready"; hits: EntityHit[] };

type PaletteEntry =
  | { type: "nav"; item: NavItem; label: string }
  | { type: "learner" | "staff"; hit: EntityHit };

export function AdminJumpPalette({ role }: { role: Role }) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [cursor, setCursor] = React.useState(0);
  const [learnerSection, setLearnerSection] = React.useState<SectionState>({ kind: "idle" });
  const [staffSection, setStaffSection] = React.useState<SectionState>({ kind: "idle" });
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const searchSeq = React.useRef(0);

  const items = React.useMemo(() => navItemsForRole("admin", role), [role]);
  const labelled = items.map((item) => ({ item, label: t(item.key) }));
  const q = query.trim().toLowerCase();
  const navMatches = q ? labelled.filter(({ label }) => label.toLowerCase().includes(q)) : labelled;

  const canSearchLearners = role === "district_admin" || role === "school_admin" || role === "sped_lead";
  const canSearchStaff = role === "district_admin" || role === "school_admin";
  const searching = q.length >= SEARCH_MIN_CHARS;

  // Role-scoped directory search, debounced; stale responses are dropped.
  React.useEffect(() => {
    if (!open || !searching) {
      setLearnerSection({ kind: "idle" });
      setStaffSection({ kind: "idle" });
      return;
    }
    const seq = ++searchSeq.current;
    if (canSearchLearners) setLearnerSection({ kind: "loading" });
    if (canSearchStaff) setStaffSection({ kind: "loading" });
    const handle = setTimeout(async () => {
      if (role === "district_admin") {
        const [learners, staff] = await Promise.all([
          api.listDistrictLearners({ search: query.trim(), pageSize: SEARCH_LIMIT }),
          api.listDistrictStaff({ search: query.trim(), pageSize: SEARCH_LIMIT }),
        ]);
        if (seq !== searchSeq.current) return;
        setLearnerSection(
          learners.status === "success"
            ? {
                kind: "ready",
                hits: (learners.data?.items ?? []).map((row) => ({
                  id: row.id,
                  name: row.name,
                  caption: row.school?.name ?? row.gradeLevel,
                  href: "/admin/district/learners",
                })),
              }
            : { kind: "unavailable" },
        );
        setStaffSection(
          staff.status === "success"
            ? {
                kind: "ready",
                hits: (staff.data?.items ?? []).map((row) => ({
                  id: row.id,
                  name: row.name,
                  caption: row.email || row.role,
                  href: "/admin/district/staff",
                })),
              }
            : { kind: "unavailable" },
        );
        return;
      }
      // School-scoped roles: filter the REAL directory reads client-side
      // (the school endpoints are full-list by design).
      const needle = query.trim().toLowerCase();
      const learnerPromise = canSearchLearners ? api.listSchoolLearnersDirectory() : null;
      const staffPromise = canSearchStaff ? api.listSchoolTeachers() : null;
      const [learners, staff] = await Promise.all([learnerPromise, staffPromise]);
      if (seq !== searchSeq.current) return;
      if (learners) {
        setLearnerSection(
          learners.status === "success"
            ? {
                kind: "ready",
                hits: (learners.data ?? [])
                  .filter((row) => row.name.toLowerCase().includes(needle))
                  .slice(0, SEARCH_LIMIT)
                  .map((row) => ({
                    id: row.id,
                    name: row.name,
                    caption: row.gradeLevel,
                    href: "/admin/school/learners",
                  })),
              }
            : { kind: "unavailable" },
        );
      }
      if (staff) {
        setStaffSection(
          staff.status === "success"
            ? {
                kind: "ready",
                hits: (staff.data?.teachers ?? [])
                  .filter(
                    (row) =>
                      (row.name ?? "").toLowerCase().includes(needle) ||
                      (row.email ?? "").toLowerCase().includes(needle),
                  )
                  .slice(0, SEARCH_LIMIT)
                  .map((row) => ({
                    id: row.id,
                    name: row.name || row.email || row.id,
                    caption: row.email,
                    href: "/admin/school/staff",
                  })),
              }
            : { kind: "unavailable" },
        );
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, query, role]);

  // One flat, ordered entry list drives keyboard navigation.
  const entries: PaletteEntry[] = [
    ...navMatches.map(({ item, label }) => ({ type: "nav" as const, item, label })),
    ...(learnerSection.kind === "ready"
      ? learnerSection.hits.map((hit) => ({ type: "learner" as const, hit }))
      : []),
    ...(staffSection.kind === "ready"
      ? staffSection.hits.map((hit) => ({ type: "staff" as const, hit }))
      : []),
  ];

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  React.useEffect(() => {
    if (open) {
      setQuery("");
      setCursor(0);
      // Focus lands in the input as soon as the dialog paints.
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const go = (entry: PaletteEntry) => {
    close();
    router.push(entry.type === "nav" ? entry.item.href : entry.hit.href);
  };

  const entryIndexOffsetLearners = navMatches.length;
  const entryIndexOffsetStaff =
    entryIndexOffsetLearners + (learnerSection.kind === "ready" ? learnerSection.hits.length : 0);

  const sectionStatus = (state: SectionState): string | null => {
    if (state.kind === "loading") return t("admin.jump.searching");
    if (state.kind === "unavailable") return t("admin.jump.searchUnavailable");
    if (state.kind === "ready" && state.hits.length === 0) return t("admin.jump.noResults");
    return null;
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="hidden items-center gap-2 rounded-pill border border-default bg-card px-3 py-2 text-xs font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:inline-flex"
      >
        <Search className="size-4" aria-hidden />
        {t("admin.jump.trigger")}
        <kbd className="rounded border border-default bg-surface px-1 text-[10px] font-semibold text-muted">⌘K</kbd>
      </button>
      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("admin.jump.dialogLabel")}
          className="fixed inset-0 z-[110]"
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setCursor((c) => Math.min(c + 1, entries.length - 1));
            }
            if (event.key === "ArrowUp") {
              event.preventDefault();
              setCursor((c) => Math.max(c - 1, 0));
            }
            if (event.key === "Enter" && entries[cursor]) {
              event.preventDefault();
              go(entries[cursor]);
            }
          }}
        >
          <div className="absolute inset-0 bg-ink/40" onClick={close} />
          <div className="absolute inset-x-4 top-[15vh] mx-auto max-w-lg rounded-card border border-default bg-card p-3 shadow-card">
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setCursor(0);
              }}
              placeholder={t(canSearchLearners ? "admin.jump.placeholderSearch" : "admin.jump.placeholder")}
              aria-label={t(canSearchLearners ? "admin.jump.placeholderSearch" : "admin.jump.placeholder")}
              role="combobox"
              aria-expanded="true"
              aria-controls="admin-jump-listbox"
              aria-activedescendant={entries[cursor] ? `admin-jump-${cursor}` : undefined}
              className="w-full rounded-input border border-default bg-surface px-3 py-2.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <ul id="admin-jump-listbox" role="listbox" className="mt-2 max-h-[44vh] overflow-y-auto">
              {entries.length === 0 && !searching ? (
                <li className="px-3 py-4 text-center text-sm text-muted">{t("admin.jump.noMatches")}</li>
              ) : null}
              {navMatches.map(({ item, label }, index) => {
                const Icon = item.icon;
                return (
                  <li key={item.href} role="option" id={`admin-jump-${index}`} aria-selected={index === cursor}>
                    <button
                      type="button"
                      onClick={() => go({ type: "nav", item, label })}
                      onMouseEnter={() => setCursor(index)}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm ${
                        index === cursor ? "bg-primary/10 font-extrabold text-primary" : "font-bold text-ink"
                      }`}
                    >
                      <Icon className="size-[18px] shrink-0" aria-hidden />
                      {label}
                    </button>
                  </li>
                );
              })}
              {searching && canSearchLearners ? (
                <li role="presentation">
                  <span className="block px-3 pb-1 pt-3 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                    {t("admin.jump.sectionLearners")}
                  </span>
                  {sectionStatus(learnerSection) ? (
                    <span className="block px-3 py-2 text-sm text-muted" role="status">
                      {sectionStatus(learnerSection)}
                    </span>
                  ) : null}
                </li>
              ) : null}
              {learnerSection.kind === "ready"
                ? learnerSection.hits.map((hit, i) => {
                    const index = entryIndexOffsetLearners + i;
                    return (
                      <li key={`learner-${hit.id}`} role="option" id={`admin-jump-${index}`} aria-selected={index === cursor}>
                        <button
                          type="button"
                          onClick={() => go({ type: "learner", hit })}
                          onMouseEnter={() => setCursor(index)}
                          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm ${
                            index === cursor ? "bg-primary/10 font-extrabold text-primary" : "font-bold text-ink"
                          }`}
                        >
                          <GraduationCap className="size-[18px] shrink-0" aria-hidden />
                          <span className="min-w-0 flex-1 truncate">{hit.name}</span>
                          {hit.caption ? <span className="shrink-0 text-xs font-medium text-muted">{hit.caption}</span> : null}
                        </button>
                      </li>
                    );
                  })
                : null}
              {searching && canSearchStaff ? (
                <li role="presentation">
                  <span className="block px-3 pb-1 pt-3 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                    {t("admin.jump.sectionStaff")}
                  </span>
                  {sectionStatus(staffSection) ? (
                    <span className="block px-3 py-2 text-sm text-muted" role="status">
                      {sectionStatus(staffSection)}
                    </span>
                  ) : null}
                </li>
              ) : null}
              {staffSection.kind === "ready"
                ? staffSection.hits.map((hit, i) => {
                    const index = entryIndexOffsetStaff + i;
                    return (
                      <li key={`staff-${hit.id}`} role="option" id={`admin-jump-${index}`} aria-selected={index === cursor}>
                        <button
                          type="button"
                          onClick={() => go({ type: "staff", hit })}
                          onMouseEnter={() => setCursor(index)}
                          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm ${
                            index === cursor ? "bg-primary/10 font-extrabold text-primary" : "font-bold text-ink"
                          }`}
                        >
                          <UserRound className="size-[18px] shrink-0" aria-hidden />
                          <span className="min-w-0 flex-1 truncate">{hit.name}</span>
                          {hit.caption ? <span className="shrink-0 text-xs font-medium text-muted">{hit.caption}</span> : null}
                        </button>
                      </li>
                    );
                  })
                : null}
            </ul>
          </div>
        </div>
      ) : null}
    </>
  );
}
