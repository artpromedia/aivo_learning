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
type NavigationProps = {
  role: NavRole;
  user: ShellUser;
  activeLearnerId?: string | null;
  sidebarFooter?: React.ReactNode;
  /** Hides registry destinations the tenant's rollout turns off (Focus). */
  isVisible?: (destination: NavDestination) => boolean;
};

// A paraprofessional has just the read-only roster. Do not start teacher
// message or notification reads for destinations that role cannot open.
export function ResponsiveNavigation(props: NavigationProps) {
  if (props.role === "teacher" && props.user.role === "paraprofessional") {
    const visible = (destination: NavDestination) =>
      destination.route === "/teacher/students" && (!props.isVisible || props.isVisible(destination));
    return <NavigationFrame {...props} isVisible={visible} />;
  }
  return <NavigationWithBadges {...props} />;
}

function NavigationWithBadges(props: NavigationProps) {
  const badgeFor = useNavBadges(props.role);
  return <NavigationFrame {...props} badgeFor={badgeFor} />;
}

function NavigationFrame({
  role, user, activeLearnerId, sidebarFooter, isVisible, badgeFor,
}: NavigationProps & { badgeFor?: ReturnType<typeof useNavBadges> }) {
  const pathname = usePathname() ?? "";
  const [moreOpen, setMoreOpen] = React.useState(false);

  // Any navigation closes the sheet — a menu that survives a route change
  // leaves the user staring at the menu they just used.
  React.useEffect(() => setMoreOpen(false), [pathname]);

  const activeDestinationId = React.useMemo(
    () =>
      mostSpecificActiveId(
        isVisible ? webDestinations(role).filter(isVisible) : webDestinations(role),
        pathname,
      ),
    [role, pathname, isVisible],
  );

  const ctx = React.useMemo<NavContext>(
    () => ({
      pathname,
      activeLearnerId,
      activeDestinationId,
      badge: (destination: NavDestination) => badgeFor?.(destination.badgeSource) ?? null,
      visible: isVisible,
    }),
    [pathname, activeLearnerId, activeDestinationId, badgeFor, isVisible],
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
