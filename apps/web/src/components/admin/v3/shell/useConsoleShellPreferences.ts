"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { PinBinding } from "./ConsoleNav";

const MAX_PINNED_DESTINATIONS = 6;
const MAX_GROUPS = 32;

export interface ConsolePreferenceIdentity {
  /** Opaque authenticated user id (never name or email). */
  personId?: string | null;
  /** Opaque tenant/organization id (falls back to scope when absent). */
  organizationId?: string | null;
}

export interface GroupCollapseBinding {
  openById: Readonly<Record<string, boolean>>;
  setOpen: (groupId: string, open: boolean) => void;
}

interface StoredConsolePreferences {
  pins: string[];
  railOpen: boolean;
  groups: Record<string, boolean>;
}

function sanitizeSegment(raw: string | null | undefined, fallback: string): string {
  if (!raw) return fallback;
  const cleaned = raw.trim().replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 64);
  return cleaned || fallback;
}

/**
 * Versioned storage key per (personId, organizationId, scope) as specified in
 * admin-dashboards/interaction-spec.md §1 (no PII, opaque identifiers only).
 */
export function consolePreferencesStorageKey(
  scope: "district" | "school" | "sponsor",
  identity?: ConsolePreferenceIdentity,
): string {
  const person = sanitizeSegment(identity?.personId, "anon");
  const org = sanitizeSegment(identity?.organizationId, scope);
  return `aivo.admin.nav.v3:${person}:${org}:${scope}`;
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

function sanitizeGroupMap(raw: unknown): Record<string, boolean> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, boolean> = {};
  let count = 0;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value !== "boolean") continue;
    if (!/^[a-z0-9_-]{1,48}$/i.test(key)) continue;
    out[key] = value;
    count += 1;
    if (count >= MAX_GROUPS) break;
  }
  return out;
}

function readStoredPreferences(
  key: string,
  allowedHrefs: readonly string[],
): StoredConsolePreferences {
  const raw = safeReadStorage(key);
  if (!raw) return { pins: [], railOpen: true, groups: {} };
  try {
    const parsed = JSON.parse(raw) as Partial<StoredConsolePreferences>;
    return {
      pins: sanitizePinnedHrefs(parsed?.pins, allowedHrefs),
      railOpen: parsed?.railOpen !== false,
      groups: sanitizeGroupMap(parsed?.groups),
    };
  } catch {
    return { pins: [], railOpen: true, groups: {} };
  }
}

export interface ConsoleShellPreferences {
  pins: PinBinding;
  railOpen: boolean;
  setRailOpen: (open: boolean) => void;
  groups: GroupCollapseBinding;
}

/**
 * D14 step 7 shell interaction preferences (G4):
 *   - Persisted per (personId, organizationId, scope) so two admins on one
 *     browser or one admin across two orgs never share preferences
 *   - Server-authorized pinned destinations, sidebar rail state, and
 *     per-group expanded/collapsed map
 */
export function useConsoleShellPreferences(
  scope: "district" | "school" | "sponsor",
  allowedHrefs: readonly string[],
  identity?: ConsolePreferenceIdentity,
): ConsoleShellPreferences {
  const allowedKey = allowedHrefs.join("|");
  const storageKey = consolePreferencesStorageKey(scope, identity);
  const [state, setState] = useState<StoredConsolePreferences>({
    pins: [],
    railOpen: true,
    groups: {},
  });

  useEffect(() => {
    setState(readStoredPreferences(storageKey, allowedHrefs));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- allowedKey tracks destination changes without churning on fresh array identity
  }, [storageKey, allowedKey]);

  const hrefs = useMemo(
    () => sanitizePinnedHrefs(state.pins, allowedHrefs),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- allowedKey tracks allowedHrefs content
    [state.pins, allowedKey],
  );

  const toggle = useCallback(
    (href: string) => {
      if (!allowedHrefs.includes(href)) return;
      setState((prev) => {
        const clean = sanitizePinnedHrefs(prev.pins, allowedHrefs);
        const nextPins = clean.includes(href)
          ? clean.filter((entry) => entry !== href)
          : [...clean, href].slice(-MAX_PINNED_DESTINATIONS);
        const next: StoredConsolePreferences = { ...prev, pins: nextPins };
        safeWriteStorage(storageKey, JSON.stringify(next));
        return next;
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- allowedKey tracks allowedHrefs content
    [storageKey, allowedKey],
  );

  const setRailOpen = useCallback(
    (open: boolean) => {
      setState((prev) => {
        const next: StoredConsolePreferences = { ...prev, railOpen: open };
        safeWriteStorage(storageKey, JSON.stringify(next));
        return next;
      });
    },
    [storageKey],
  );

  const setGroupOpen = useCallback(
    (groupId: string, open: boolean) => {
      if (!/^[a-z0-9_-]{1,48}$/i.test(groupId)) return;
      setState((prev) => {
        if (prev.groups[groupId] === open) return prev;
        const nextGroups = sanitizeGroupMap({ ...prev.groups, [groupId]: open });
        const next: StoredConsolePreferences = { ...prev, groups: nextGroups };
        safeWriteStorage(storageKey, JSON.stringify(next));
        return next;
      });
    },
    [storageKey],
  );

  const pins = useMemo<PinBinding>(() => ({ hrefs, toggle }), [hrefs, toggle]);
  const groups = useMemo<GroupCollapseBinding>(
    () => ({ openById: state.groups, setOpen: setGroupOpen }),
    [state.groups, setGroupOpen],
  );
  return { pins, railOpen: state.railOpen, setRailOpen, groups };
}
