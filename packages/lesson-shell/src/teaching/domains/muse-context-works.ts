import { z } from "zod";
import { box, line, oval, path, panel } from "./muse-workshop.js";

export const describedWorkSchema = z.object({ title: z.string(), maker: z.string(), date: z.number().int(), place: z.string(), source: z.string().url(), context: z.string(), traits: z.array(z.string()).length(2), publicDomain: z.literal(true) }).strict();
export type DescribedWork = z.infer<typeof describedWorkSchema>;
export const describedWorks: DescribedWork[] = [
  { title: "Impression, Sunrise", maker: "Claude Monet", date: 1872, place: "Le Havre, France", source: "https://en.wikipedia.org/wiki/Impression,_Sunrise", context: "Impressionism; one painter's harbor study, not all French art", traits: ["broken strokes of reflected light", "a hazy harbor with an orange sun"], publicDomain: true },
  { title: "The Starry Night", maker: "Vincent van Gogh", date: 1889, place: "Saint-Remy-de-Provence, France", source: "https://en.wikipedia.org/wiki/The_Starry_Night", context: "Post-Impressionism; one painter's expressive night scene, not a universal emotion code", traits: ["swirling strokes around stars", "emphatic contours above a village"], publicDomain: true },
  { title: "Rain, Steam and Speed", maker: "J. M. W. Turner", date: 1844, place: "Maidenhead railway bridge, England", source: "https://en.wikipedia.org/wiki/Rain,_Steam_and_Speed_%E2%80%93_The_Great_Western_Railway", context: "Romanticism; a particular encounter with industrial change, not a rank of cultures", traits: ["a railway diagonal through mist", "atmospheric blur around a train"], publicDomain: true },
];
export function classifyDescribedWork(w: DescribedWork) {
  return w.traits.includes("broken strokes of reflected light") && w.traits.includes("a hazy harbor with an orange sun") ? "Impressionism" : w.traits.includes("swirling strokes around stars") && w.traits.includes("emphatic contours above a village") ? "Post-Impressionism" : w.traits.includes("a railway diagonal through mist") && w.traits.includes("atmospheric blur around a train") ? "Romanticism" : "a qualified attribution needing more evidence";
}
export function renderDescribedWork(w: DescribedWork, marked: boolean) {
  const group = classifyDescribedWork(w), marks = [box(8, 12, 224, 175, group === "Post-Impressionism" ? "#1e3a8a" : "#cbd5e1")];
  if (group === "Impressionism") { marks.push(oval(165, 40, 16, 16, "#f97316"), ...Array.from({ length: 12 }, (_, i) => line(20 + (i % 4) * 52, 100 + Math.floor(i / 4) * 25, 46 + (i % 4) * 52, 100 + Math.floor(i / 4) * 25, i % 2 ? "#64748b" : "#fb923c", 3))); }
  else if (group === "Post-Impressionism") marks.push(path("M20 90 Q60 30 110 80 Q165 130 210 50", "#fde047", 5), ...[30, 90, 160, 205].map(x => oval(x, 28, 10, 10, "#fde047")), box(15, 155, 205, 25, "#64748b"));
  else marks.push(line(15, 180, 215, 45, "#475569", 8), box(145, 70, 30, 18, "#334155"), oval(105, 30, 70, 30, "#e2e8f0"));
  return panel((marked ? "Marked description: " : "Comparison description: ") + w.title, marks, ["Schematic clue diagram, not a reproduction of the painting.", "Maker: " + w.maker + ". Date: " + w.date + ".", "Place: " + w.place + ".", "Observed description: " + w.traits.join("; ") + ".", "Source: " + w.source, "The original painting is public domain; this is MUSE's own brief description."]);
}
