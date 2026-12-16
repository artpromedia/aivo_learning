"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { webDestinations, type NavDestination, type NavRole } from "@aivo/nav-registry";
import { DesktopSidebar } from "./DesktopSidebar";
import { MobileBottomNav } from "./MobileBottomNav";
import { MoreMenu, type ShellUser } from "./MoreMenu";
import { TabletRail } from "./TabletRail";
import { useNavBadges } from "./useNavBadges";
import { mostSpecificActiveId, type NavContext } from "./navPrimitives";

/**
 * One navigation system for every breakpoint, driven by @aivo/nav-registry.
 *
 *   ≥1024px  DesktopSidebar (256px, collapsible to a 72px icon rail)
 *   834–1023 TabletRail (88px, icon + label) + More drawer
 *   <834px   MobileBottomNav (4 labeled tabs + More sheet)
 *
 * The breakpoint switch is pure CSS so the server-rendered markup is correct
 * before hydration — there is no layout flash and no JS-measured viewport.
 */
export function ResponsiveNavigation({
  role,
  user,
  activeLearnerId,
  sidebarFooter,
  isVisible,
}: {
  role: NavRole;
  user: ShellUser;
  activeLearnerId?: string | null;
  sidebarFooter?: React.ReactNode;
  /** Hides registry destinations the tenant's rollout turns off (Focus). */
  isVisible?: (destination: NavDestination) => boolean;
}) {
  const pathname = usePathname() ?? "";
  const badgeFor = useNavBadges(role);
  const [moreOpen, setMoreOpen] = React.useState(false);

  // Any navigation closes the sheet — a menu that survives a route change
  // leaves the user staring at the menu they just used.
  React.useEffect(() => setMoreOpen(false), [pathname]);

  // D15 Choice 7 (E7): paraprofessionals in the teacher shell see only the
  // single read-only learner list entry (/teacher/students).
  const effectiveIsVisible = React.useMemo(() => {
    if (role === "teacher" && user.role === "paraprofessional") {
      return (destination: NavDestination) =>
        (destination.route === "/students" || destination.route === "/teacher/students") &&
        (!isVisible || isVisible(destination));
    }
    return isVisible;
  }, [role, user.role, isVisible]);

  const activeDestinationId = React.useMemo(
    () =>
      mostSpecificActiveId(
        effectiveIsVisible ? webDestinations(role).filter(effectiveIsVisible) : webDestinations(role),
        pathname,
      ),
    [role, pathname, effectiveIsVisible],
  );

  const ctx = React.useMemo<NavContext>(
    () => ({
      pathname,
      activeLearnerId,
      activeDestinationId,
      badge: (destination: NavDestination) => badgeFor(destination.badgeSource),
      visible: effectiveIsVisible,
    }),
    [pathname, activeLearnerId, activeDestinationId, badgeFor, effectiveIsVisible],
  );

  return (
    <>
      <DesktopSidebar role={role} ctx={ctx} footer={sidebarFooter} />
      <TabletRail role={role} ctx={ctx} onOpenMore={() => setMoreOpen(true)} />
      <MobileBottomNav role={role} ctx={ctx} onOpenMore={() => setMoreOpen(true)} moreOpen={moreOpen} />
      <MoreMenu role={role} user={user} ctx={ctx} open={moreOpen} onClose={() => setMoreOpen(false)} />
    </>
  );
}

/**
 * Bottom padding for the scroll container so the fixed phone tab bar never
 * covers the last row of content.
 */
export const CONTENT_BOTTOM_PADDING = "pb-[76px] min-[834px]:pb-8";
