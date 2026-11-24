import type { DiscoverySupport } from "@aivo/aivo-intelligence-contracts";
export const supportChoices: [DiscoverySupport, string][] = [
  ["largeText", "Larger text"],
  ["quietLayout", "Quieter page"],
  ["readDirections", "Listen to directions"],
  ["readPassage", "Listen to reading when available"],
  ["breaks", "Breaks"],
  ["untimed", "Extra time"],
  ["aac", "Use my communication device"],
];
