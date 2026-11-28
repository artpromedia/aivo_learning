/**
 * LJ WS2 — Deterministic reading-load classifier for item-bank reading items.
 *
 * Distinguishes concise decoding/phonics/short-stem items ("light") from
 * multi-sentence passages, excerpts, and dense comprehension items ("heavy"),
 * so baseline routing can pair read-aloud and partner/switch access supports
 * accurately without altering ability estimation (ADR 0009 Rule A).
 */
import type { ReadingLoadTag } from "./types.js";

const HEAVY_WORD_THRESHOLD = 28;

export function classifyReadingLoad(body: Record<string, unknown>): ReadingLoadTag {
  const passage = typeof body.passage === "string" ? body.passage.trim() : "";
  const stem = typeof body.stem === "string" ? body.stem.trim() : "";
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  const combined = [passage, stem, prompt].filter(Boolean).join(" ");
  const wordCount = combined.split(/\s+/).filter(Boolean).length;
  const sentenceCount = combined.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean).length;

  if (passage.length > 0 || wordCount >= HEAVY_WORD_THRESHOLD || sentenceCount >= 3) {
    return "heavy";
  }
  return "light";
}
