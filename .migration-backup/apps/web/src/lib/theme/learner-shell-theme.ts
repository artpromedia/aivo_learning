import type { WorkspaceTheme } from "./workspace-theme";

export function getLearnerShellThemeClasses(theme: WorkspaceTheme): string {
  return theme === "warm"
    ? "theme-warm bg-[var(--canvas)]"
    : "theme-cool bg-[radial-gradient(ellipse_90%_50%_at_80%_-5%,#EEE9FB_0%,transparent_55%),#F8F7FD] text-ink";
}
