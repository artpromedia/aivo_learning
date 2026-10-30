export type WorkspaceTheme = "warm" | "classic";

export function parseWorkspaceTheme(raw: unknown): WorkspaceTheme {
  return raw === "classic" ? "classic" : "warm";
}

export function planThemeSync(
  cached: string | null | undefined,
  server: unknown,
): { store: WorkspaceTheme | null; needsRelaunch: boolean } {
  const cachedTheme = parseWorkspaceTheme(cached);
  const serverTheme = parseWorkspaceTheme(server);
  const needsRelaunch = cachedTheme !== serverTheme;
  return { store: needsRelaunch ? serverTheme : null, needsRelaunch };
}
