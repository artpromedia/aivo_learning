"use client";
import { AssignmentBoard, patternGlyph, type P7Props } from "./p7Shared";

export function Classify(props: P7Props) {
  const a = props.scene.bandActivity;
  if (a?.kind !== "classify") return null;
  return <AssignmentBoard props={props} items={a.items} bins={a.bins.map(bin => ({ ...bin, glyph: bin.glyph ?? patternGlyph[bin.pattern ?? "plain"] }))} />;
}
