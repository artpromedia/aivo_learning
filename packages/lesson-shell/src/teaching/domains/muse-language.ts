export const hueWord = (n: number) => ["red", "orange", "yellow", "green", "green", "blue-green", "blue", "blue", "violet", "violet", "red-violet", "red"][Math.floor(n / 30) % 12]!;
export function describePaint(c: number[]): string {
  const [r, g, b] = c as [number, number, number], spread = Math.max(...c) - Math.min(...c);
  const name = spread < 60 ? r > b + 10 ? "warm gray" : b > r + 10 ? "cool gray" : "gray" : r > g && r > b ? g > b * 1.2 ? "orange-red" : "red" : b > r && b > g ? "blue" : g > r && g > b ? "green" : "yellow";
  const value = Math.round((r * .2126 + g * .7152 + b * .0722) / 255 * 100) / 10;
  return name + " (value " + value + " of 10)";
}
export function workshopText(text: string): string {
  return text.replace(/RGB(?:\s+recipe)?\s+(\d+)\s*[,/]\s*(\d+)\s*[,/]\s*(\d+)/gi, (_, r, g, b) => describePaint([+r, +g, +b]))
    .replace(/((?:lamp is|target records)\s+)(\d+),\s*(\d+),\s*(\d+)/gi, (_, prefix, r, g, b) => prefix + describePaint([+r, +g, +b]))
    .replace(/, hue \d+, value \d+(?:\.\d+)?, intensity (\d+(?:\.\d+)?)/gi, (_, n) => +n < .3 ? ", very muted" : +n < .45 ? ", muted" : ", vivid")
    .replace(/\bvalue (\d+\.\d+)(?!\d)(?! of 10)/gi, "value $1 of 10")
    .replace(/\bopacity\s+(\d+(?:\.\d+)?)/gi, (_, n) => +n <= .5 ? "see-through paint" : +n < 1 ? "partly covering paint" : "opaque paint")
    .replace(/\bload\s+(\d+(?:\.\d+)?)/gi, (_, n) => +n < .4 ? "a lightly loaded brush" : "a very wet brush")
    .replace(/\bHue (\d+)/g, (_, n) => hueWord(+n) + " hue")
    .replace(/\bretained\b/gi, "kept").replace(/\bretain\b/g, "keep").replace(/\bretaining\b/g, "keeping")
    .replace(/\bnonhazardous\b/g, "school-safe").replace(/\bdiscarding\b/g, "throwing away")
    .replace(/Physical tool control is not inferred\./g, "This does not show what your hands can do.")
    .replace(/committing the whole arrangement/g, "attaching the pieces").replace(/not learner-authored work/g, "not your own marks");
}
export const youngWorkshopCopy: Record<string, [string, string, string]> = {
  repair: ["Does the patch cover the tear?", "I keep my sky picture. I cover the tear with the patch. I check that no torn edge shows.", "A patch helps when it reaches the tear."],
  outline_families: ["Which shapes have straight sides?", "I trace each edge. I sort straight-sided shapes and curvy shapes.", "The edge tells me about the shape."],
  spacing: ["Do the paper pieces touch?", "I move the pieces apart. I leave gaps and room at the page edges.", "Gaps help each piece show."],
  repeat: ["What part of the pattern starts again?", "I repeat the leaf and sun together. I check each new pair.", "The whole pair starts again, not just one shape."],
  transfer: ["How many prints came from this stamp?", "I press the same stamp again. The print flips, but it keeps the stamp's shape.", "One stamp can make many prints."],
  line_weight: ["Which lines are thicker?", "I draw a thick outside edge. I add thin lines inside.", "Thick and thin lines help show different parts."],
  pressure_value: ["Which pencil mark is darker?", "I make one light mark and one firm mark. I compare how dark they look.", "One pencil can make light and dark marks."],
  implied_texture: ["What surface do these marks suggest?", "I use short lines for fur and dots for pebbles. The paper is still flat.", "Marks can suggest how a surface feels."],
  overlap_depth: ["Which thing covers part of another?", "I let one edge cross another. The unbroken edge shows the thing in front.", "Size alone does not tell what is in front."],
  wax_resist: ["What happens where the wax mark is?", "I make a wax mark first. I wash color over it and watch that mark stay.", "Wax can keep water-based color off its mark."],
  arrange_before_glue: ["What should I try before using glue?", "I move the pieces first. I compare two places before attaching them.", "Loose pieces are easy to move."],
  shape_assembly: ["Which shapes make this picture?", "I put the big shape down first. I add the small shapes that make the subject clear.", "Small parts can help show what a big shape means."],
  brush_clean: ["Does the new mark pick up old paint?", "I keep the old mark. I clean the brush before trying the new color.", "Old paint can change a new color."],
  line_type: ["How does the first line move?", "I trace the line with my eyes. I compare a bend with a sharp turn.", "A curve bends smoothly. A zigzag makes sharp turns."],
  adhesion: ["Are the paper corners flat?", "I use a thin layer of glue. I press the paper and check each corner.", "Too much glue can leave a wet puddle."],
  rubbing_sources: ["Which surface made this rubbing?", "I keep the rubbing beside its surface. I match the repeated ridges or grid.", "The rubbing keeps clues from the surface below."],
  tool_exploration: ["Which paint sample lets the old line show most?", "I keep the old line. I try each safe paint and look through the new mark.", "Different paints can cover the old line by different amounts."],
  proportion_observation: ["How many handle units fit the body?", "I use the same handle as my unit. I count how many fit along the body.", "The same unit helps me compare sizes fairly."],
};
