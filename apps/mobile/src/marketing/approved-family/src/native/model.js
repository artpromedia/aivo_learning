export const initialCounts = { pizza: 8, triangle: 2, cake: 15 };
export const limits = { pizza: 8, triangle: 3, cake: 16 };
export const denom = { pizza: 8, triangle: 3, cake: 4 };
export function countWords(kind, count) {
  if (kind === "pizza")
    return count === 8
      ? "8 of 8 equal slices make one whole pizza."
      : count +
          " of 8 equal pizza slices " +
          (count === 1 ? "is" : "are") +
          " included.";
  if (kind === "triangle")
    return count === 1
      ? "1 of the 3 equal-area parts is shaded."
      : count + " of 3 equal-area parts are shaded.";
  if (!count) return "All four cakes are outlines. Zero quarters are included.";
  if (count === 1) return "1 quarter is one of the 4 equal pieces in a cake.";
  const wholes = Math.floor(count / 4),
    parts = count % 4;
  const full = wholes
    ? wholes + " whole " + (wholes === 1 ? "cake" : "cakes")
    : "";
  const rem = parts
    ? parts + (wholes ? " more " : " ") + (parts === 1 ? "quarter" : "quarters")
    : "";
  return (
    count + " quarters make " + [full, rem].filter(Boolean).join(" and ") + "."
  );
}
export const twelfthsHint =
  "Each new slice is one twelfth of the same-size pizza. Three quarters is nine twelfths. Two thirds is eight twelfths.";
export const answers = {
  a: "Yes. Three quarters covers more of the same whole. In twelfths, compare 9 parts with 8.",
  b: "Look at the striped part of each pizza. Which pizza has less missing? Use “Show equal twelfths” to check.",
};
