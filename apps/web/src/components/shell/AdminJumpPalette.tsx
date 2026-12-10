"use client";

/**
 * "Jump to…" command palette. Two result kinds, both real:
 *  - navigation from the role-filtered registry, and
 *  - role-scoped LEARNER / STAFF search over the real directory endpoints.
 *
 * ── What changed in the admin-estate pass ─────────────────────────────────
 * 1. ENTITY RESULTS OPEN THE ENTITY. Every hit was built from `row.id` and
 *    then handed a collection href, so search could find a record but never
 *    open one. Hits now carry their own destination, and a result kind with no
 *    detail route is not offered as an entity at all (school staff opens the
 *    directory pre-filtered, and says so).
 * 2. THE TRIGGER EXISTS ON PHONES. It was `hidden … sm:inline-flex`, so below
 *    640px there was no way to open search. Below md it is a 44×44 icon-only
 *    button (forest focus outline) named by `admin.jump.triggerLabel`, which
 *    starts with the visible label; at md it grows into the labelled pill.
 *    Under 360px the topbar row cannot fit every 44px control, so only there
 *    may it narrow (as it did before), keeping its 44px height.
 * 3. FOCUS IS TRAPPED. The dialog handled Escape, arrows and focus restore but
 *    never trapped Tab — while `useFocusTrap` already existed in this repo and
 *    is used by StepUpDialog.
 * 4. SCHOOL SEARCH IS NOT A FULL-ROSTER DOWNLOAD. It went through
 *    `listSchoolLearnersDirectory()` and filtered in the browser; it now goes
 *    through the directory adapter, which is the single place that changes when
 *    the paginated endpoint (contract C-1) lands.
 * 5. RECENT DESTINATIONS, WITHOUT A PRIVACY PROBLEM. Recents hold NAVIGATION
 *    only — never a learner or staff hit. Caching "Imani B." in web storage
 *    would put a named learner in a shared browser for the next person to open
 *    the palette, which is not a trade we make for a convenience feature.
 *
 * Keyboard: Ctrl/⌘+K opens, arrows move, Enter goes, Escape closes and returns
 * focus to the trigger, Tab is trapped.
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Search, GraduationCap, UserRound, Clock3 } from "lucide-react";
import * as api from "@/lib/api";
import { listSchoolLearners, EMPTY_LEARNER_QUERY } from "@/lib/api/school-learners";
import { useFocusTrap } from "@/lib/a11y/useFocusTrap";
import type { Role } from "@/lib/contracts/types";
import { navItemsForRole, type NavItem } from "./nav-config";

const SEARCH_MIN_CHARS = 2;
const SEARCH_LIMIT = 5;
const SEARCH_DEBOUNCE_MS = 250;
const RECENTS_KEY = "aivo.admin.jump.recents";
const RECENTS_MAX = 3;

interface EntityHit {
  id: string;
  name: string;
  caption: string | null;
  href: string;
  /** True when the destination is a filtered collection, not the record. The
   *  UI says so rather than implying a record page exists. */
  collection?: boolean;
}
type SectionState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "ready"; hits: EntityHit[] };

type PaletteEntry =
  | { type: "nav"; item: NavItem; label: string }
  | { type: "recent"; href: string; label: string }
  | { type: "learner" | "staff"; hit: EntityHit };

/** Navigation-only recents. Never entity hits — see the header note. */
function readRecents(): { href: string; key: string }[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(RECENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((e): e is { href: string; key: string } =>
        typeof e === "object" && e !== null && typeof (e as { href?: unknown }).href === "string")
      .slice(0, RECENTS_MAX);
  } catch {
    return [];
  }
}

function pushRecent(entry: { href: string; key: string }) {
  if (typeof window === "undefined") return;
  try {
    const next = [entry, ...readRecents().filter((e) => e.href !== entry.href)].slice(0, RECENTS_MAX);
    window.sessionStorage.setItem(RECENTS_KEY, JSON.stringify(next));
  } catch {
    /* storage disabled or full — recents are a convenience, never a dependency */
  }
}

interface WorkspaceNavigation {
  destinations: readonly { href: string; label: string }[];
  searchLabel: string;
  /** Resolve the campus at navigation time. Never put it in recents. */
  hrefFor: (href: string) => string;
}

export function AdminJumpPalette({ role, schoolId = null, workspace }: {
  role: Role;
  schoolId?: string | null;
  workspace?: WorkspaceNavigation;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [cursor, setCursor] = React.useState(0);
  const [learnerSection, setLearnerSection] = React.useState<SectionState>({ kind: "idle" });
  const [staffSection, setStaffSection] = React.useState<SectionState>({ kind: "idle" });
  const [recents, setRecents] = React.useState<{ href: string; key: string }[]>([]);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const searchSeq = React.useRef(0);

  const close = React.useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);
  // The repo's own focus trap — restores focus to the opener on close.
  const panelRef = useFocusTrap<HTMLDivElement>({ active: open, onClose: close });

  const labelled = React.useMemo(() => workspace
    ? workspace.destinations.map(({ href, label }) => ({
        item: { href, key: href, icon: Search }, label,
      }))
    : navItemsForRole("admin", role).map((item) => ({ item, label: t(item.key) })),
    [workspace, role, t],
  );
  const q = query.trim().toLowerCase();
  const navMatches = q ? labelled.filter(({ label }) => label.toLowerCase().includes(q)) : labelled;

  // V2 offers only directories actually present in the server-selected
  // workspace. Do not fall back to the primary campus on an invalid override.
  const hasCampus = !workspace || role === "district_admin" || !!schoolId;
  const hasDirectory = (path: string) =>
    hasCampus && (!workspace || labelled.some(({ item }) => item.href === path));
  const canSearchLearners = role === "district_admin"
    ? hasDirectory("/admin/district/learners")
    : (role === "school_admin" || role === "sped_lead") && hasDirectory("/admin/school/learners");
  const canSearchStaff = role === "district_admin"
    ? hasDirectory("/admin/district/staff")
    : role === "school_admin" && hasDirectory("/admin/school/staff");
  const searching = q.length >= SEARCH_MIN_CHARS;

  // Role-scoped directory search, debounced; stale responses are dropped.
  React.useEffect(() => {
    if (!open || !searching) {
      setLearnerSection({ kind: "idle" });
      setStaffSection({ kind: "idle" });
      return;
    }
    if (!canSearchLearners && !canSearchStaff) return;
    const seq = ++searchSeq.current;
    if (canSearchLearners) setLearnerSection({ kind: "loading" });
    if (canSearchStaff) setStaffSection({ kind: "loading" });
    const handle = setTimeout(async () => {
      if (role === "district_admin") {
        const [learners, staff] = await Promise.all([
          canSearchLearners ? api.listDistrictLearners({ search: query.trim(), pageSize: SEARCH_LIMIT }) : null,
          canSearchStaff ? api.listDistrictStaff({ search: query.trim(), pageSize: SEARCH_LIMIT }) : null,
        ]);
        if (seq !== searchSeq.current) return;
        if (learners) setLearnerSection(
          learners.status === "success"
            ? {
                kind: "ready",
                hits: (learners.data?.items ?? []).map((row) => ({
                  id: row.id,
                  name: row.name,
                  caption: row.school?.name ?? row.gradeLevel,
                  // The detail route has existed all along.
                  href: `/admin/district/learners/${encodeURIComponent(row.id)}`,
                })),
              }
            : { kind: "unavailable" },
        );
        if (staff) setStaffSection(
          staff.status === "success"
            ? {
                kind: "ready",
                hits: (staff.data?.items ?? []).map((row) => ({
                  id: row.id,
                  name: row.name,
                  caption: row.email || row.role,
                  href: `/admin/district/staff/${encodeURIComponent(row.id)}`,
                })),
              }
            : { kind: "unavailable" },
        );
        return;
      }

      // School-scoped roles. Learners go through the directory adapter (one
      // place to change when contract C-1 lands); staff use the PAGED
      // server search — at 5,000-staff scale the palette asks for its
      // handful of hits, never the roster (Prompt 5 performance target).
      const needle = query.trim();
      const [learners, staff] = await Promise.all([
        canSearchLearners
          ? listSchoolLearners(schoolId, { ...EMPTY_LEARNER_QUERY, search: needle, pageSize: SEARCH_LIMIT })
          : null,
        canSearchStaff ? api.fetchSchoolStaffPage(schoolId, { q: needle, limit: SEARCH_LIMIT }) : null,
      ]);
      if (seq !== searchSeq.current) return;

      if (learners) {
        const campusQs = schoolId ? `?school=${encodeURIComponent(schoolId)}` : "";
        setLearnerSection(
          learners.status === "success"
            ? {
                kind: "ready",
                hits: learners.data.rows.slice(0, SEARCH_LIMIT).map((row) => ({
                  id: row.id,
                  name: row.name,
                  caption: row.gradeLevel,
                  // Campus-aware URL: the destination resolves the SAME
                  // campus this search ran in.
                  href: `/admin/school/learners/${encodeURIComponent(row.id)}${campusQs}`,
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
                hits: (staff.data?.rows ?? [])
                  .slice(0, SEARCH_LIMIT)
                  .map((row) => ({
                    id: row.id,
                    name: row.name || row.email || row.id,
                    caption: row.email,
                    // No school staff detail route exists. Rather than fake an
                    // entity destination, open the directory filtered to them,
                    // in the campus this search ran in.
                    href: `/admin/school/staff?q=${encodeURIComponent(row.name || row.email || row.id)}${
                      schoolId ? `&school=${encodeURIComponent(schoolId)}` : ""
                    }`,
                    collection: true,
                  })),
              }
            : { kind: "unavailable" },
        );
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(handle);
      ++searchSeq.current;
    };
  }, [open, query, role, schoolId, canSearchStaff, canSearchLearners, searching]);

  // One flat, ordered entry list drives keyboard navigation.
  const recentEntries: PaletteEntry[] =
    !searching && recents.length > 0
      ? recents
          .map((r) => {
            const match = labelled.find(({ item }) => item.href === r.href);
            return match ? { type: "recent" as const, href: r.href, label: match.label } : null;
          })
          .filter((e): e is { type: "recent"; href: string; label: string } => e !== null)
      : [];

  const entries: PaletteEntry[] = [
    ...recentEntries,
    ...navMatches.map(({ item, label }) => ({ type: "nav" as const, item, label })),
    ...(learnerSection.kind === "ready" ? learnerSection.hits.map((hit) => ({ type: "learner" as const, hit })) : []),
    ...(staffSection.kind === "ready" ? staffSection.hits.map((hit) => ({ type: "staff" as const, hit })) : []),
  ];

  React.useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        if (workspace && document.querySelector('[aria-modal="true"]')) return;
        event.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [workspace]);

  React.useEffect(() => {
    if (open) {
      setQuery("");
      setCursor(0);
      setRecents(readRecents());
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  React.useEffect(() => {
    if (open && workspace) document.getElementById(`admin-jump-${cursor}`)?.scrollIntoView?.({ block: "nearest" });
  }, [open, cursor, workspace]);

  const go = (entry: PaletteEntry) => {
    close();
    if (entry.type === "nav") {
      pushRecent({ href: entry.item.href, key: entry.item.key });
      router.push(workspace ? workspace.hrefFor(entry.item.href) : entry.item.href);
      return;
    }
    if (entry.type === "recent") {
      router.push(workspace ? workspace.hrefFor(entry.href) : entry.href);
      return;
    }
    // Entity hits are deliberately NOT recorded: recents must not cache a
    // learner's name in a browser other people use.
    router.push(entry.hit.href);
  };

  const offsetNav = recentEntries.length;
  const offsetLearners = offsetNav + navMatches.length;
  const offsetStaff = offsetLearners + (learnerSection.kind === "ready" ? learnerSection.hits.length : 0);

  const sectionStatus = (state: SectionState): string | null => {
    if (state.kind === "loading") return t("admin.jump.searching");
    if (state.kind === "unavailable") return t("admin.jump.searchUnavailable");
    if (state.kind === "ready" && state.hits.length === 0) return t("admin.jump.noResults");
    return null;
  };

  const renderHit = (hit: EntityHit, index: number, type: "learner" | "staff") => {
    const Icon = type === "learner" ? GraduationCap : UserRound;
    return (
      <li key={`${type}-${hit.id}`} role="option" id={`admin-jump-${index}`} aria-selected={index === cursor}>
        <button
          type="button"
          onClick={() => go({ type, hit })}
          onMouseEnter={() => setCursor(index)}
          className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm ${
            index === cursor ? "bg-primary/10 font-extrabold text-primary" : "font-bold text-ink"
          }`}
        >
          <Icon className="size-[18px] shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 truncate">{hit.name}</span>
          {hit.collection ? (
            <span className="shrink-0 rounded-pill bg-surface px-1.5 text-xs font-extrabold uppercase tracking-[0.06em] text-muted">
              {t("admin.jump.inDirectory")}
            </span>
          ) : null}
          {hit.caption ? <span className="shrink-0 text-xs font-medium text-muted">{hit.caption}</span> : null}
        </button>
      </li>
    );
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={workspace?.searchLabel ?? t("admin.jump.triggerLabel")}
        aria-keyshortcuts="Control+K Meta+K"
        className="inline-flex size-11 shrink-0 items-center justify-center gap-2 rounded-full border border-default bg-card text-xs font-extrabold text-muted-strong hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action md:size-auto md:shrink md:px-3 md:py-2"
      >
        <Search className="size-4" aria-hidden />
        <span className="hidden md:inline">{workspace?.searchLabel ?? t("admin.jump.trigger")}</span>
        <kbd aria-hidden data-hint="⌘K" className="hidden rounded border border-default bg-surface px-1 text-xs font-semibold text-muted before:content-[attr(data-hint)] md:inline" />
      </button>
      {open ? (
        <div role="presentation" className="fixed inset-0 z-[110]">
          <div className="absolute inset-0 bg-ink/40" onClick={close} />
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={t("admin.jump.dialogLabel")}
            className="absolute inset-x-4 top-[15vh] mx-auto max-w-lg rounded-card border border-default bg-card p-3 shadow-card"
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || (event.key === "Enter" && event.target !== inputRef.current)) return;
              if (event.key === "ArrowDown" && entries.length) {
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
              {entries.length === 0 && (!searching || (!canSearchStaff && !canSearchLearners)) ? (
                <li className="px-3 py-4 text-center text-sm text-muted">{t("admin.jump.noMatches")}</li>
              ) : null}

              {recentEntries.length > 0 ? (
                <li role="presentation">
                  <span className="block px-3 pb-1 pt-2 text-xs font-extrabold uppercase tracking-wide text-muted-faint">
                    {t("admin.jump.sectionRecent")}
                  </span>
                </li>
              ) : null}
              {recentEntries.map((entry, i) => (
                <li key={`recent-${entry.type === "recent" ? entry.href : i}`} role="option" id={`admin-jump-${i}`} aria-selected={i === cursor}>
                  <button
                    type="button"
                    onClick={() => go(entry)}
                    onMouseEnter={() => setCursor(i)}
                    className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm ${
                      i === cursor ? "bg-primary/10 font-extrabold text-primary" : "font-bold text-ink"
                    }`}
                  >
                    <Clock3 className="size-[18px] shrink-0" aria-hidden />
                    {entry.type === "recent" ? entry.label : null}
                  </button>
                </li>
              ))}

              {navMatches.map(({ item, label }, i) => {
                const Icon = item.icon;
                const index = offsetNav + i;
                return (
                  <li key={item.href} role="option" id={`admin-jump-${index}`} aria-selected={index === cursor}>
                    <button
                      type="button"
                      onClick={() => go({ type: "nav", item, label })}
                      onMouseEnter={() => setCursor(index)}
                      className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm ${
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
                  <span className="block px-3 pb-1 pt-3 text-xs font-extrabold uppercase tracking-wide text-muted-faint">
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
                ? learnerSection.hits.map((hit, i) => renderHit(hit, offsetLearners + i, "learner"))
                : null}

              {searching && canSearchStaff ? (
                <li role="presentation">
                  <span className="block px-3 pb-1 pt-3 text-xs font-extrabold uppercase tracking-wide text-muted-faint">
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
                ? staffSection.hits.map((hit, i) => renderHit(hit, offsetStaff + i, "staff"))
                : null}
            </ul>
          </div>
        </div>
      ) : null}
    </>
  );
}
