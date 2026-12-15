"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { PinBinding } from "./ConsoleNav";

const MAX_PINNED_DESTINATIONS = 6;

function pinsStorageKey(scope: string): string {
  return `aivo.admin.v3.pins.${scope}`;
}

function railStorageKey(scope: string): string {
  return `aivo.admin.v3.rail.${scope}`;
}

function safeReadStorage(key: string): string | null {
  try {
    return typeof window !== "undefined" ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeWriteStorage(key: string, value: string): void {
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(key, value);
  } catch {
    // Storage quota or private browsing mode: keep in-memory state only.
  }
}

/**
 * Filter persisted pin hrefs strictly against this console's server-authorized
 * destinations so browser storage can never inject an unauthorized URL.
 */
export function sanitizePinnedHrefs(raw: unknown, allowedHrefs: readonly string[]): string[] {
  if (!Array.isArray(raw)) return [];
  const allowed = new Set(allowedHrefs);
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string") continue;
    if (!allowed.has(entry)) continue;
    if (out.includes(entry)) continue;
    out.push(entry);
    if (out.length >= MAX_PINNED_DESTINATIONS) break;
  }
  return out;
}

export interface ConsoleShellPreferences {
  pins: PinBinding;
  railOpen: boolean;
  setRailOpen: (open: boolean) => void;
}

/**
 * D14 step 7 shell interaction preferences:
 *   - Per-console pinned destinations (strictly filtered against authorized hrefs)
 *   - Persisted sidebar rail expanded/collapsed state across navigations & reloads
 */
export function useConsoleShellPreferences(
  scope: "district" | "school" | "sponsor",
  allowedHrefs: readonly string[],
): ConsoleShellPreferences {
  const allowedKey = allowedHrefs.join("|");
  const [rawPins, setRawPins] = useState<string[]>([]);
  const [railOpen, setRailOpenState] = useState<boolean>(true);

  useEffect(() => {
    const storedPins = safeReadStorage(pinsStorageKey(scope));
    if (storedPins) {
      try {
        setRawPins(sanitizePinnedHrefs(JSON.parse(storedPins), allowedHrefs));
      } catch {
        setRawPins([]);
      }
    } else {
      setRawPins([]);
    }
    const storedRail = safeReadStorage(railStorageKey(scope));
    setRailOpenState(storedRail !== "collapsed");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- allowedKey tracks destination changes without churning on fresh array identity
  }, [scope, allowedKey]);

  const hrefs = useMemo(
    () => sanitizePinnedHrefs(rawPins, allowedHrefs),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- allowedKey tracks allowedHrefs content
    [rawPins, allowedKey],
  );

  const toggle = useCallback(
    (href: string) => {
      if (!allowedHrefs.includes(href)) return;
      setRawPins((prev) => {
        const clean = sanitizePinnedHrefs(prev, allowedHrefs);
        const next = clean.includes(href)
          ? clean.filter((entry) => entry !== href)
          : [...clean, href].slice(-MAX_PINNED_DESTINATIONS);
        safeWriteStorage(pinsStorageKey(scope), JSON.stringify(next));
        return next;
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- allowedKey tracks allowedHrefs content
    [scope, allowedKey],
  );

  const setRailOpen = useCallback(
    (open: boolean) => {
      setRailOpenState(open);
      safeWriteStorage(railStorageKey(scope), open ? "open" : "collapsed");
    },
    [scope],
  );

  const pins = useMemo<PinBinding>(() => ({ hrefs, toggle }), [hrefs, toggle]);
  return { pins, railOpen, setRailOpen };
}
