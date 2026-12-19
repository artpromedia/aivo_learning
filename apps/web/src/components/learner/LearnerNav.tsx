"use client";

/**
 * Learner navigation. Destinations come ONLY from @aivo/nav-registry (phone
 * tabs 1 to 4 = Home/Learn/Homework/Rewards) with Calm rendered as the pinned
 * regulation control from its registry row. Presentation: side rail (88px) on
 * wide viewports, sticky bottom bar on narrow; Pre-Symbolic and Non-Verbal
 * profiles render no nav at all (the caller gates on the shared presentation
 * contract).
 *
 * `hitTarget` is the resolved density floor from useLearnerPresentation. It
 * only ever RAISES a target: safe_unknown asks for 72px and the bar grows to
 * meet it, while a known standard profile keeps the designed 52px and 60px
 * cells. Every destination keeps a text label beside its glyph, in every
 * mode: an emoji is never the accessible name.
 */

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { CircleHelp, Compass, Home, MoreHorizontal, NotebookPen, Star, Wind, type LucideIcon } from "lucide-react";
import { destinationForPath, phoneTabs, webDestinations } from "@aivo/nav-registry";
import { useLearnerAccessTarget } from "@/components/learner/access/LearnerAccessInputProvider";

function NavAccessLink({
  targetId,
  label,
  href,
  className,
  style,
  title,
  ariaLabel,
  ariaCurrent,
  children,
}: {
  targetId: string;
  label: string;
  href: string;
  className: string;
  style?: React.CSSProperties;
  title?: string;
  ariaLabel?: string;
  ariaCurrent?: "page";
  children: React.ReactNode;
}) {
  const linkRef = React.useRef<HTMLAnchorElement | null>(null);
  const access = useLearnerAccessTarget(
    targetId,
    label,
    () => linkRef.current?.click(),
    true,
  );
  const setRef = React.useCallback(
    (el: HTMLAnchorElement | null) => {
      linkRef.current = el;
      access.ref(el);
    },
    [access],
  );
  return (
    <Link
      ref={setRef}
      href={href}
      title={title}
      aria-label={ariaLabel}
      aria-current={ariaCurrent}
      data-aac-highlighted={access.isHighlighted ? "true" : undefined}
      data-dwell-active={access.isDwelling ? "true" : undefined}
      className={`${className}${access.isHighlighted ? " ring-2 ring-primary ring-offset-2" : ""}`}
      style={style}
    >
      {children}
    </Link>
  );
}

const ICON_BY_ID: Record<string, LucideIcon> = {
  home: Home,
  tutors: Compass,
  // D10 renamed the homework destination to "work" (classwork and homework
  // are one list now); both ids are kept so neither shell loses its glyph.
  work: NotebookPen,
  homework: NotebookPen,
  rewards: Star,
  calm: Wind,
};

function calmDestination() {
  return webDestinations("learner").find((d) => d.id === "calm");
}

export function LearnerNav({
  placement,
  showMascot,
  hitTarget = 0,
  learnerSubjectsV1 = false,
}: {
  placement: "side" | "bottom";
  showMascot: boolean;
  /** Minimum interactive target from the resolved density. Raises, never lowers. */
  hitTarget?: number;
  learnerSubjectsV1?: boolean;
}) {
  const t = useTranslations();
  const pathname = usePathname();
  const tabs = phoneTabs("learner").filter((d) => d.route);
  const calm = calmDestination();
  const tabIds = new Set(tabs.map((d) => d.id));
  const more = webDestinations("learner").filter(
    (d) => d.route && !tabIds.has(d.id) && d.id !== "calm",
  );
  const activeId = destinationForPath("learner", pathname ?? "")?.id;
  const sideCell = Math.max(60, hitTarget);
  const bottomCell = Math.max(52, hitTarget);
  const labelFor = (d: { id: string; labelKey: string }) =>
    d.id === "tutors" && learnerSubjectsV1 ? t("learner.subjects.navLabel") : t(d.labelKey as never);

  if (placement === "side") {
    return (
      <nav
        aria-label={t("learner.nav.ariaLabel")}
        className="sticky top-0 flex h-screen w-[88px] flex-none flex-col items-center gap-1.5 self-start bg-white px-2 py-3"
        style={{ borderRight: "1px solid var(--learner-warm-divider)" }}
      >
        {showMascot && (
          <img src="/assets/cloud-coach/icon.svg" alt="" aria-hidden className="mb-1 h-[42px] w-auto" />
        )}
        {tabs.map((d) => {
          const active = activeId === d.id;
          const Icon = ICON_BY_ID[d.id];
          const label = labelFor(d);
          return (
            <NavAccessLink
              key={d.id}
              targetId={`learner-nav-side-${d.id}`}
              label={label}
              href={d.route}
              ariaCurrent={active ? "page" : undefined}
              className="flex w-16 flex-col items-center justify-center gap-1 rounded-2xl text-xs font-bold"
              style={
                active
                  ? { minHeight: sideCell, background: "var(--brand-wash)", color: "var(--brand-800)" }
                  : { minHeight: sideCell, color: "var(--learner-warm-ink-soft)" }
              }
            >
              <Icon size={24} strokeWidth={1.75} aria-hidden />
              {label}
            </NavAccessLink>
          );
        })}
        <span className="flex-1" />
        {calm && (
          <NavAccessLink
            targetId="learner-nav-side-calm"
            label={t(calm.labelKey as never)}
            href={calm.route}
            title={t("learner.home.calmCorner")}
            ariaCurrent={activeId === "calm" ? "page" : undefined}
            className="mb-1 flex w-14 flex-col items-center justify-center gap-0.5 rounded-lg text-xs font-bold"
            style={{
              minHeight: Math.max(56, hitTarget),
              border: "1.5px solid var(--learner-warm-calm-border)",
              background: "var(--learner-warm-calm-bg)",
              color: "var(--learner-warm-calm-fg)",
            }}
          >
            <Wind size={24} strokeWidth={1.75} aria-hidden />
            {t(calm.labelKey as never)}
          </NavAccessLink>
        )}
        {more.length > 0 && (
          <details className="w-full">
            <summary className="flex min-h-12 cursor-pointer list-none flex-col items-center justify-center gap-1 rounded-xl text-xs font-bold text-muted-strong hover:bg-surface">
              <MoreHorizontal size={22} aria-hidden />
              {t("nav.more")}
            </summary>
            <div className="mt-1 rounded-xl border border-subtle bg-white p-1 shadow-lg">
              {more.map((d) => {
                const Icon = ICON_BY_ID[d.id] ?? CircleHelp;
                return (
                  <Link key={d.id} href={d.route} className="flex items-center gap-2 rounded-lg px-2 py-2 text-xs font-bold text-ink hover:bg-surface">
                    <Icon size={18} aria-hidden />
                    {t(d.labelKey as never)}
                  </Link>
                );
              })}
            </div>
          </details>
        )}
      </nav>
    );
  }

  // The shell contains this bar as a fixed flex-column footer (the content
  // scrolls in its own box above it), so nothing can render underneath it;
  // sticky stays as a harmless fallback for any non-contained composition.
  return (
    <nav
      aria-label={t("learner.nav.ariaLabel")}
      className="sticky bottom-0 z-20 flex flex-none items-center gap-1 bg-white px-2 pt-1.5"
      style={{
        borderTop: "1px solid var(--learner-warm-divider)",
        paddingBottom: "calc(6px + env(safe-area-inset-bottom))",
      }}
    >
      {tabs.map((d) => {
        const active = activeId === d.id;
        const Icon = ICON_BY_ID[d.id];
        const label = labelFor(d);
        return (
          <NavAccessLink
            key={d.id}
            targetId={`learner-nav-bottom-${d.id}`}
            label={label}
            href={d.route}
            ariaCurrent={active ? "page" : undefined}
            className="flex flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-xs font-extrabold"
            style={
              active
                ? { minHeight: bottomCell, background: "var(--brand-wash)", color: "var(--brand-800)" }
                : { minHeight: bottomCell, color: "var(--learner-warm-ink-soft)" }
            }
          >
            <Icon size={24} strokeWidth={1.75} aria-hidden />
            {label}
          </NavAccessLink>
        );
      })}
      {calm && (
        <NavAccessLink
          targetId="learner-nav-bottom-calm"
          label={t("learner.home.calmCorner")}
          href={calm.route}
          ariaLabel={t("learner.home.calmCorner")}
          ariaCurrent={activeId === "calm" ? "page" : undefined}
          className="grid w-[52px] flex-none place-items-center rounded-2xl text-xl"
          style={{
            minHeight: bottomCell,
            border: "1.5px solid var(--learner-warm-calm-border)",
            background: "var(--learner-warm-calm-bg)",
          }}
        >
          <Wind size={24} strokeWidth={1.75} aria-hidden />
        </NavAccessLink>
      )}
      {more.length > 0 && (
        <details className="relative flex-none">
          <summary className="flex min-h-[52px] w-[52px] cursor-pointer list-none flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-extrabold text-muted-strong">
            <MoreHorizontal size={22} aria-hidden />
            {t("nav.more")}
          </summary>
          <div className="absolute bottom-full end-0 mb-2 min-w-48 rounded-xl border border-subtle bg-white p-1 shadow-lg">
            {more.map((d) => {
              const Icon = ICON_BY_ID[d.id] ?? CircleHelp;
              return (
                <Link key={d.id} href={d.route} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold text-ink hover:bg-surface">
                  <Icon size={18} aria-hidden />
                  {t(d.labelKey as never)}
                </Link>
              );
            })}
          </div>
        </details>
      )}
    </nav>
  );
}
