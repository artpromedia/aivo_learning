import * as React from "react";
import { I18nManager } from "react-native";
import Svg, { Path } from "react-native-svg";
import { C } from "@mobile/theme";
import { useLocale } from "@mobile/i18n";

/** Stroke-icon paths ported from the mobile design (lucide-style, 24×24). */
export const ICON_PATHS: Record<string, string> = {
  home: "M3 11l9-8 9 8M5 10v10h14V10",
  stages: "M6 11h4M8 9v4M15 12h.01M18 10h.01M17 5a5 5 0 0 1 5 5v.5a4.5 4.5 0 0 1-8 2.8A4.5 4.5 0 0 1 6 10.5V10a5 5 0 0 1 5-5z",
  tutor: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z",
  complete: "M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11",
  calm: "M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.5 2 8a7 7 0 0 1-7 7z",
  rewards: "m12 2 2.9 6.1 6.6.9-4.8 4.6 1.2 6.6L12 18.5 6.1 20.8l1.2-6.6L2.5 9l6.6-.9z",
  learners: "M17 21v-2a4 4 0 0 0-3-3.9M9 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  sessions: "M12 7v5l3 2M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z",
  calendar: "M3 4h18v18H3zM16 2v4M8 2v4M3 10h18",
  messages: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z",
  reports: "M4 19h16M7 16v-5M12 16V8M17 16v-3",
  resources: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5Z",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.6 1.6 0 0 0 .3 1.8 1.6 1.6 0 1 1-2.3 2.3 1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5 1.6 1.6 0 0 1-3.2 0 1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3 1.6 1.6 0 1 1-2.3-2.3 1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1 1.6 1.6 0 0 1 0-3.2 1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8 1.6 1.6 0 1 1 2.3-2.3 1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5 1.6 1.6 0 0 1 3.2 0 1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3 1.6 1.6 0 1 1 2.3 2.3 1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1 1.6 1.6 0 0 1 0 3.2 1.6 1.6 0 0 0-1.5 1z",
  students: "M22 10v6M2 10l10-5 10 5-10 5zM6 12v5c3 3 9 3 12 0v-5",
  iep: "M9 12h6M9 16h6M9 8h2M5 3h11l4 4v14H5z",
  syllabus: "M12 3v18M5 7h4M5 11h4M15 7h4M15 11h4",
  progress: "M4 19h16M7 16v-5M12 16V8M17 16v-3",
  notes: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z",
  menu: "M3 6h18M3 12h18M3 18h18",
  more: "M4 6h16M4 12h16M4 18h16",
  // PIN pad delete key (lucide `delete`). Mirrored in RTL like other directional glyphs.
  backspace: "M10 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H10l-7-7zM18 9l-6 6M12 9l6 6",
  shield: "M12 2 4 5v6c0 5 3.5 8 8 11 4.5-3 8-6 8-11V5l-8-3Z",
  check: "M20 6 9 17l-5-5",
  chevron: "m9 6 6 6-6 6",
  // Back affordance. Mirrored for RTL by the Icon component, so an Arabic
  // layout gets a chevron that points the way "back" actually goes.
  chevronLeft: "m15 6-6 6 6 6",
  send: "m22 2-7 20-4-9-9-4ZM22 2 11 13",
  mic: "M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
  hash: "M4 9h16M4 15h16M10 3 8 21M16 3l-2 18",
  lock: "M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4",
  mail: "M4 4h16v16H4zM4 6l8 6 8-6",
  bell: "M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0",
  brain: "M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18ZM12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18ZM15 13a4.5 4.5 0 0 1-3-4 4.5 4.5 0 0 1-3 4",
  refresh: "M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5",
  // Language switcher trigger (lucide `globe`). Symbolic — never mirrored.
  globe:
    "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z",
  code: "m16 18 6-6-6-6M8 6l-6 6 6 6",
  wrench: "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z",
  palette: "M12 2a10 10 0 0 0 0 20c1.7 0 3-1.3 3-3 0-.8-.3-1.5-.8-2-.5-.5-.8-1.2-.8-2 0-1.7 1.3-3 3-3h1.6A4 4 0 0 0 22 8c0-3.3-4.5-6-10-6z",
  music: "M9 18V5l12-2v13M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 19a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  heart: "M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z",
  activity: "M22 12h-4l-3 9L9 3l-3 9H2",
  compass: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM16.2 7.8l-2 6.4-6.4 2 2-6.4 6.4-2z",
  flag: "M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7",
};

/**
 * Icons whose meaning is DIRECTIONAL — "forward", "back", "send". In a
 * right-to-left layout these must mirror or they point the wrong way: an
 * Arabic reader tapping a back chevron that still points left is being told to
 * go forward. Symbolic icons (home, bell, lock…) must NOT mirror, which is why
 * this is an explicit list rather than a blanket flip.
 */
const MIRROR_IN_RTL = new Set(["chevron", "chevronLeft", "send", "backspace"]);

export function Icon({
  name,
  size = 20,
  color = C.primary,
  strokeWidth = 2,
}: {
  name: string;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  const d = ICON_PATHS[name] || ICON_PATHS.home;
  const { layoutDirection } = useLocale();
  const renderedRTL = layoutDirection ? layoutDirection === "rtl" : I18nManager.isRTL;
  const mirror = renderedRTL && MIRROR_IN_RTL.has(name);
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d={d}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        // Mirror about the 24-unit viewBox centre.
        transform={mirror ? "translate(24, 0) scale(-1, 1)" : undefined}
      />
    </Svg>
  );
}
