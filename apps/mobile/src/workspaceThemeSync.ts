import { planThemeSync, type WorkspaceTheme } from "./workspaceTheme.ts";

interface ThemeResponse {
  ok: boolean;
  json(): Promise<unknown>;
}

interface WorkspaceThemeSyncOptions {
  activeTheme: WorkspaceTheme;
  apiUrl: (path: string) => string;
  fetcher: (url: string) => Promise<ThemeResponse>;
  storeTheme: (theme: WorkspaceTheme) => Promise<unknown>;
  isMounted: () => boolean;
}

export async function syncWorkspaceTheme(options: WorkspaceThemeSyncOptions): Promise<void> {
  try {
    const response = await options.fetcher(options.apiUrl("/api/public/workspace-theme"));
    if (!response.ok) return;
    const payload: unknown = await response.json();
    if (
      !payload ||
      typeof payload !== "object" ||
      !("version" in payload) ||
      payload.version !== 1 ||
      !("theme" in payload) ||
      (payload.theme !== "warm" && payload.theme !== "classic")
    ) {
      return;
    }
    const { store } = planThemeSync(options.activeTheme, payload.theme);
    if (options.isMounted() && store) await options.storeTheme(store);
  } catch {
    return;
  }
}
