/**
 * D07 tutor-tile manifest (AR01): every canonical tutor key has a tile with
 * art:null + rights:"pending" today, a 52px reserved box and the initial
 * fallback — missing art and art errors always render the same fallback.
 */
import { describe, expect, it } from "vitest";
import { TUTOR_TILES, TUTOR_TILE_KEYS } from "./tutor-tiles";

describe("TUTOR_TILES (D07 / AR01)", () => {
  it("covers exactly the 14 canonical tutor keys", () => {
    expect(TUTOR_TILE_KEYS).toHaveLength(14);
    for (const k of ["nova", "sage", "spark", "chrono", "pixel", "echo", "harmony", "atlas", "cadence", "vigor", "lingua", "forge", "compass", "muse"]) {
      expect(TUTOR_TILE_KEYS).toContain(k);
    }
  });

  it("every tile reserves a 52px box, an initial fallback and pending art rights", () => {
    for (const tile of Object.values(TUTOR_TILES)) {
      expect(tile.art).toBeNull();
      expect(tile.artAlt).toBe("");
      expect(tile.fallback).toBe("initial");
      expect(tile.box).toBe(52);
      expect(tile.rights).toBe("pending");
      expect(tile.name.length).toBeGreaterThan(0);
      expect(tile.color).toMatch(/^#/);
    }
  });
});
