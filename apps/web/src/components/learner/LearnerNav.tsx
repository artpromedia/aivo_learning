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
import { destinationForPath, phoneTabs, webDestinations } from "@aivo/nav-registry";

/** The learner-register glyphs for the registry destinations. */
const EMOJI_BY_ID: Record<string, string> = {
  home: "🏠",
  tutors: "🧭",
  // D10 renamed the homework destination to "work" (classwork and homework
  // are one list now); both ids are kept so neither shell loses its glyph.
  work: "📝",
  homework: "📝",
  rewards: "⭐",
  calm: "🫧",
};

function calmDestination() {
  return webDestinations("learner").find((d) => d.id === "calm");
}

export function LearnerNav({
  placement,
  showMascot,
  hitTarget = 0,
}: {
  placement: "side" | "bottom";
  showMascot: boolean;
  /** Minimum interactive target from the resolved density. Raises, never lowers. */
  hitTarget?: number;
}) {
  const t = useTranslations();
  const pathname = usePathname();
  const tabs = phoneTabs("learner").filter((d) => d.route);
  const calm = calmDestination();
  const activeId = destinationForPath("learner", pathname ?? "")?.id;
  const sideCell = Math.max(60, hitTarget);
  const bottomCell = Math.max(52, hitTarget);

  if (placement === "side") {
    return (
      <nav
        aria-label={t("learner.nav.ariaLabel")}
        className="sticky top-0 flex h-screen w-[88px] flex-none flex-col items-center gap-1.5 self-start bg-white px-2 py-3"
        style={{ borderRight: "1px solid var(--learner-warm-divider, #EDE7DF)" }}
      >
        {showMascot && (
          <img src="/assets/cloud-coach.png" alt="" aria-hidden className="mb-1 h-[42px] w-auto" />
        )}
        {tabs.map((d) => {
          const active = activeId === d.id;
          return (
            <Link
              key={d.id}
              href={d.route}
              aria-current={active ? "page" : undefined}
              className="flex w-16 flex-col items-center justify-center gap-1 rounded-2xl text-[10.5px] font-bold"
              style={
                active
                  ? { minHeight: sideCell, background: "var(--brand-wash, #F3EEFE)", color: "var(--brand-800, #5B21B6)" }
                  : { minHeight: sideCell, color: "var(--learner-warm-ink-soft, #6B6459)" }
              }
            >
              <span aria-hidden className="text-[19px]">{EMOJI_BY_ID[d.id] ?? "•"}</span>
              {t(d.labelKey as never)}
            </Link>
          );
        })}
        <span className="flex-1" />
        {calm && (
          <Link
            href={calm.route}
            title={t("learner.home.calmCorner")}
            aria-current={activeId === "calm" ? "page" : undefined}
            className="mb-1 flex w-14 flex-col items-center justify-center gap-0.5 rounded-[18px] text-[11px] font-bold"
            style={{
              minHeight: Math.max(56, hitTarget),
              border: "1.5px solid var(--learner-warm-calm-border, #BFE3E8)",
              background: "var(--learner-warm-calm-bg, #EBF7F8)",
              color: "var(--learner-warm-calm-fg, #0E7490)",
            }}
          >
            <span aria-hidden className="text-[17px]">🫧</span>
            {t(calm.labelKey as never)}
          </Link>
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
        borderTop: "1px solid var(--learner-warm-divider, #EDE7DF)",
        paddingBottom: "calc(6px + env(safe-area-inset-bottom))",
      }}
    >
      {tabs.map((d) => {
        const active = activeId === d.id;
        return (
          <Link
            key={d.id}
            href={d.route}
            aria-current={active ? "page" : undefined}
            className="flex flex-1 flex-col items-center justify-center gap-0.5 rounded-[14px] text-[10.5px] font-extrabold"
            style={
              active
                ? { minHeight: bottomCell, background: "var(--brand-wash, #F3EEFE)", color: "var(--brand-800, #5B21B6)" }
                : { minHeight: bottomCell, color: "var(--learner-warm-ink-soft, #6B6459)" }
            }
          >
            <span aria-hidden className="text-xl">{EMOJI_BY_ID[d.id] ?? "•"}</span>
            {t(d.labelKey as never)}
          </Link>
        );
      })}
      {calm && (
        <Link
          href={calm.route}
          aria-label={t("learner.home.calmCorner")}
          aria-current={activeId === "calm" ? "page" : undefined}
          className="grid w-[52px] flex-none place-items-center rounded-2xl text-[20px]"
          style={{
            minHeight: bottomCell,
            border: "1.5px solid var(--learner-warm-calm-border, #BFE3E8)",
            background: "var(--learner-warm-calm-bg, #EBF7F8)",
          }}
        >
          <span aria-hidden>🫧</span>
        </Link>
      )}
    </nav>
  );
}
