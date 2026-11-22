import home from "./index.json";
import lesson from "./how-it-works.json";
import stories from "./family-stories.json";
import pricing from "./pricing.json";
import educators from "./educators.json";
export const content = {
  index: home,
  "how-it-works": lesson,
  "family-stories": stories,
  pricing,
  educators,
};
export function classes(n) {
  return (n?.a?.class || "").trim().split(/\s+/).filter(Boolean);
}
export function contains(n, c) {
  return classes(n).includes(c);
}
export function words(n) {
  return typeof n === "string" ? n : (n.c || []).map(words).join("");
}
export function elements(n) {
  return (n.c || []).filter((c) => typeof c === "object");
}
