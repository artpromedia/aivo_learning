import type { WorkspaceTheme } from "./workspace-theme";

export function getLearnerShellThemeClasses(theme: WorkspaceTheme): string {
  return theme === "warm"
    ? "theme-warm bg-[var(--canvas)]"
    : "theme-cool bg-[var(--canvas)] text-ink";
}
