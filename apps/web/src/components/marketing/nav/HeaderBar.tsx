"use client";

import * as React from "react";

/** Width at which the reference header switches from compact to the full desktop bar. */
export const DESKTOP_NAV_MIN_PX = 1100;

/**
 * The header's three-column grid: wordmark | centred nav | account actions.
 *
 * The two outer tracks are equal `minmax(0, 1fr)` columns around the nav's
 * intrinsic width, so the nav's centre sits on the bar's midpoint whatever
 * either side holds. The desktop breakpoint fits English; longer translations
 * can still overflow an outer track, so this island measures the rendered
 * columns and flags `data-crowded` (which swaps in the compact menu) before
 * the nav and an outer column collide.
 */
export function HeaderBar({ children }: { children: React.ReactNode }) {
  const ref = React.useRef<HTMLDivElement | null>(null);
  const [crowded, setCrowded] = React.useState(false);
  const crowdedAt = React.useRef<number | null>(null);

  React.useLayoutEffect(() => {
    const bar = ref.current;
    if (!bar || typeof ResizeObserver === "undefined") return;

    const measure = () => {
      const width = window.innerWidth;
      if (width < DESKTOP_NAV_MIN_PX) {
        crowdedAt.current = null;
        setCrowded(false);
        return;
      }
      if (crowdedAt.current !== null) {
        if (width <= crowdedAt.current) return;
        crowdedAt.current = null;
        setCrowded(false);
        return;
      }
      const nav = bar.querySelector<HTMLElement>("[data-header-nav]");
      const start = bar.querySelector<HTMLElement>("[data-header-start]");
      const end = bar.querySelector<HTMLElement>("[data-header-end]");
      if (!nav || !start || !end || nav.offsetParent === null) return;
      const style = getComputedStyle(bar);
      const gap = parseFloat(style.columnGap) || 0;
      const inner = bar.clientWidth - (parseFloat(style.paddingInlineStart) || 0) - (parseFloat(style.paddingInlineEnd) || 0);
      const side = Math.max(start.scrollWidth, end.scrollWidth);
      if (nav.scrollWidth + 2 * side + 2 * gap > inner) {
        crowdedAt.current = width;
        setCrowded(true);
      }
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      data-header-bar=""
      data-crowded={crowded ? "true" : "false"}
      className="group/bar relative mx-auto grid min-h-header-h-compact max-w-[1460px] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-[clamp(12px,1.5vw,26px)] min-[1100px]:min-h-[76px] min-[1100px]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] min-[1100px]:gap-x-3.5 min-[1100px]:data-[crowded=true]:grid-cols-[minmax(0,1fr)_auto]"
    >
      {children}
    </div>
  );
}
