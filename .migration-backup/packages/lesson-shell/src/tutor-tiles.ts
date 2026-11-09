/**
 * D07 — the typed tutor-tile manifest. One entry per canonical tutor key (the
 * 14 TUTORS): name, subject label, tint, reserved art box and the explicit
 * rights state of the artwork. `art` is null for every tutor today — no art
 * exists yet — so every tile renders the documented fallback (the initial on
 * the tutor tint), and `rights: "pending"` says why, honestly. When art lands
 * it enters through this manifest with its rights cleared; nothing else ever
 * invents a tile identity.
 */
import type { TutorKey } from "@aivo/billing-entitlements";
export type { TutorKey };

export interface TutorTileEntry {
  key: TutorKey;
  name: string;
  subject: string;
  /** Tutor accent colour — the colour bar and the fallback tile tint. */
  color: string;
  /** Artwork URL; null while no art exists (every tutor today). */
  art: string | null;
  /** Alt text for `art`; the empty string means the image is decorative. */
  artAlt: string;
  /** What renders when art is absent or fails to load. */
  fallback: "initial";
  /** The reserved square box in px — layout never shifts on art load. */
  box: 52;
  /** Artwork rights state; "pending" blocks shipping art implicitly. */
  rights: "pending";
}

const tile = (key: TutorKey, name: string, subject: string, color: string): TutorTileEntry => ({
  key,
  name,
  subject,
  color,
  art: null,
  artAlt: "",
  fallback: "initial",
  box: 52,
  rights: "pending",
});

/** Mirrors apps/web/src/server/brain/tutors.ts TUTORS (name · subject · color). */
export const TUTOR_TILES: Record<TutorKey, TutorTileEntry> = {
  nova: tile("nova", "Nova", "math", "#7C3AED"),
  sage: tile("sage", "Sage", "ela", "#10B981"),
  spark: tile("spark", "Spark", "science", "#F59E0B"),
  chrono: tile("chrono", "Chrono", "history", "#0EA5E9"),
  pixel: tile("pixel", "Pixel", "coding", "#6366F1"),
  echo: tile("echo", "Echo", "speech", "#BE185D"),
  harmony: tile("harmony", "Harmony", "sel", "#EC4899"),
  atlas: tile("atlas", "Atlas", "geography", "#0D9488"),
  cadence: tile("cadence", "Cadence", "music", "#8B5CF6"),
  vigor: tile("vigor", "Vigor", "pe", "#22C55E"),
  lingua: tile("lingua", "Lingua", "languages", "#F97316"),
  forge: tile("forge", "Forge", "stem", "#64748B"),
  compass: tile("compass", "Compass", "life_skills", "#14B8A6"),
  muse: tile("muse", "Muse", "creative", "#D946EF"),
};

export const TUTOR_TILE_KEYS = Object.keys(TUTOR_TILES) as TutorKey[];
