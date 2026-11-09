/**
 * Canonical provider identity (CC-02, fixes R11) — the ONE place provider
 * IDs are normalized. Every layer (local mirror rows, catalog joins,
 * canonical connector calls) goes through `canonicalProviderId`; legacy
 * stored values ("canvas", "google") keep working through the alias map
 * instead of scattered string substitutions, and new writes always store
 * the canonical form.
 */

/** Legacy/local spellings → canonical integration-svc connector ids. */
const PROVIDER_ALIASES: Record<string, string> = {
  canvas: "canvas_lms",
  google: "google_classroom",
};

export function canonicalProviderId(id: string): string {
  const key = String(id ?? "").toLowerCase();
  return PROVIDER_ALIASES[key] ?? key;
}

/** Providers whose canonical connection lives in integration-svc. */
export const REMOTE_CONNECTOR_IDS = new Set([
  "clever",
  "classlink",
  "google_classroom",
  "canvas_lms",
  "schoology",
  "powerschool",
]);

/**
 * Display metadata for synthesizing a catalog row when a fresh district has
 * NO local mirror row yet (R02: published providers render independently of
 * connections).
 */
export const PROVIDER_DISPLAY: Record<
  string,
  { name: string; mark: string; brand: string; detail: string }
> = {
  google_classroom: {
    name: "Google Classroom",
    mark: "GC",
    brand: "#188038",
    detail: "Classwork sync · OAuth grant by your Google admin",
  },
  canvas_lms: {
    name: "Canvas",
    mark: "Cv",
    brand: "#E72429",
    detail: "Classwork sync · API token + your Canvas base URL",
  },
  schoology: {
    name: "Schoology",
    mark: "Sg",
    brand: "#0077C8",
    detail: "Classwork sync · API credentials",
  },
  clever: {
    name: "Clever",
    mark: "Cl",
    brand: "#436CF2",
    detail: "Rostering · Secure Sync",
  },
  classlink: {
    name: "ClassLink",
    mark: "CL",
    brand: "#0F9D58",
    detail: "Rostering · OneRoster",
  },
  powerschool: {
    name: "PowerSchool",
    mark: "PS",
    brand: "#00427C",
    detail: "SIS rostering",
  },
};
