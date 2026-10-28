import assert from "node:assert/strict";
import test from "node:test";
import { syncWorkspaceTheme } from "../workspaceThemeSync.ts";

test("syncs the public workspace theme for the next launch", async () => {
  const requested: string[] = [];
  const stored: string[] = [];

  await syncWorkspaceTheme({
    activeTheme: "warm",
    apiUrl: (path) => `https://api.example.test${path}`,
    fetcher: async (url) => {
      requested.push(url);
      return { ok: true, json: async () => ({ version: 1, theme: "classic" }) };
    },
    storeTheme: async (theme) => {
      stored.push(theme);
    },
    isMounted: () => true,
  });

  assert.deepEqual(requested, ["https://api.example.test/api/public/workspace-theme"]);
  assert.deepEqual(stored, ["classic"]);
});

test("keeps the cached theme when the response is invalid or the app unmounts", async () => {
  const stored: string[] = [];
  const dependencies = {
    activeTheme: "warm" as const,
    apiUrl: (path: string) => path,
    fetcher: async () => ({ ok: true, json: async () => ({ version: 1, theme: "classic" }) }),
    storeTheme: async (theme: "warm" | "classic") => {
      stored.push(theme);
    },
    isMounted: () => false,
  };

  await syncWorkspaceTheme({ ...dependencies, fetcher: async () => ({ ok: false, json: async () => null }) });
  await syncWorkspaceTheme(dependencies);

  assert.deepEqual(stored, []);
});

test("ignores null and unknown themes without replacing a cached classic theme", async () => {
  const stored: string[] = [];

  for (const theme of [null, "neon"] as const) {
    await syncWorkspaceTheme({
      activeTheme: "classic",
      apiUrl: (path) => path,
      fetcher: async () => ({ ok: true, json: async () => ({ version: 1, theme }) }),
      storeTheme: async (value) => {
        stored.push(value);
      },
      isMounted: () => true,
    });
  }

  assert.deepEqual(stored, []);
});
