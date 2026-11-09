import { z } from "zod";
import { box, line, oval, path, textMark, type WorkshopMark } from "./muse-workshop.js";
import { picture } from "./muse-pictures.js";

export const galleryArtSchema = z.object({ subject: z.string().min(1).max(30), ink: z.enum(["blue", "orange"]), line: z.enum(["curve", "zigzag"]), placement: z.enum(["left", "right"]), texture: z.enum(["dots", "dashes"]), gaps: z.array(z.number().int().min(1).max(5)).length(3), darkGround: z.boolean(), abstract: z.boolean(), muted: z.boolean() }).strict();
export type GalleryArt = z.infer<typeof galleryArtSchema>;
export function artFeatures(a: GalleryArt) {
  return { subject: a.abstract ? "nonrepresentational shapes" : a.subject, color: (a.muted ? "muted " : "bright ") + a.ink + " marks", line: a.line === "curve" ? "a long curved line" : "a line with sharp turns", placement: "the main shape on the " + a.placement, texture: a.texture === "dots" ? "a field of dots" : "a field of short dashes", contrast: a.darkGround ? "a light shape on a dark ground" : "a dark shape on a light ground", spacing: a.gaps.every(g => g === a.gaps[0]) ? "equal gaps" : "unequal gaps" };
}
export function drawGalleryArt(a: GalleryArt, annotated = false): WorkshopMark[] {
  const ink = a.muted ? a.ink === "blue" ? "#64748b" : "#a78b7a" : a.ink === "blue" ? "#2563eb" : "#c2410c", x = a.placement === "left" ? 40 : 145;
  const marks = [box(8, 8, 224, 185, a.darkGround ? "#334155" : "#f8fafc"), box(x - 8, 40, 60, 78, a.darkGround ? "#fef3c7" : "#475569"), ...(a.abstract ? [oval(x, 50, 45, 55, ink)] : picture(a.subject, x, 50, 45, 55))];
  marks.push(a.line === "curve" ? path("M20 150 Q75 105 115 150 Q170 185 220 130", ink, 4) : path("M20 155 L60 115 L100 165 L145 120 L185 165 L220 125", ink, 4));
  let px = 25;
  for (let i = 0; i < 4; i++) { marks.push(oval(px, 20, 8, 8, ink)); px += (a.gaps[i] ?? a.gaps[0]!) * 12; }
  for (let i = 0; i < 8; i++) marks.push(a.texture === "dots" ? oval(22 + i * 26, 177, 3, 3, ink) : line(18 + i * 26, 177, 25 + i * 26, 177, ink, 2));
  if (annotated) marks.push(oval(x - 12, 35, 70, 88), textMark(x + 60, 45, "A", 11), oval(100, 135, 30, 32), textMark(133, 160, "B", 11), oval(15, 168, 210, 18), textMark(15, 205, "C", 11));
  return marks;
}
export function galleryArt(subject: string, odd: boolean): GalleryArt {
  return { subject, ink: odd ? "orange" : "blue", line: odd ? "zigzag" : "curve", placement: odd ? "right" : "left", texture: odd ? "dashes" : "dots", gaps: odd ? [2, 3, 2] : [2, 2, 2], darkGround: odd, abstract: false, muted: false };
}
export function thumbnailArt(a: GalleryArt, x: number, y: number): WorkshopMark[] {
  return drawGalleryArt(a).map(m => {
    let n = 0;
    return { ...m, x: m.x / 4 + x, y: m.y / 5 + y, w: m.w / 4 + (m.type === "line" ? x : 0), h: m.h / 5 + (m.type === "line" ? y : 0), width: m.width / 2,
      path: m.path.replace(/-?\d*\.?\d+/g, value => String(n++ % 2 === 0 ? Number(value) / 4 + x : Number(value) / 5 + y)) };
  });
}
