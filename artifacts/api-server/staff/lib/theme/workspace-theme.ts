export type WorkspaceTheme = "warm" | "classic";

export function resolveWorkspaceTheme(
  env: Readonly<Record<string, string | undefined>> = process.env,
): WorkspaceTheme {
  return env.AIVO_WORKSPACE_THEME === "classic" ? "classic" : "warm";
}
